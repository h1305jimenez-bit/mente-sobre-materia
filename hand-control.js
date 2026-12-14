/* Coordinates are mirrored once. Only calibration numbers and the aiming hand's label are saved. */
window.createGameHand = function ({video, preview, overlay, label, onAim, onGrab, onDepth, onRelease, onPower, onMenuAim, onScanChange, onScanCount, onStatus, gripHint}) {
  const visionUrl = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  const modelUrl = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
  const storageKey = 'mente.handProfile.v1';
  const ctx = overlay.getContext('2d');
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  let enabled = false, generation = 0, stream = null, detector = null;
  let lastFrame = -1, lastScan = -Infinity, lastSeen = -Infinity;
  let menuCursor = null, menuSeen = -Infinity;
  let cursor = null, closed = false, armed = false, consecutive = 0;
  let startScale = 0, startDistance = 0, scale = 0;
  let profile = null, scanStep = '', stableSince = null, scanSide = -1;
  let openSamples = [null, null], previousAim = null, previousOther = null;
  let powerArmed = false, pendingPower = '', powerSince = 0;

  try {
    const p = JSON.parse(localStorage.getItem(storageKey));
    if (p && ['cx','cy','pinOn','pinOff'].every(k => Number.isFinite(p[k])) &&
        p.cx >= .08 && p.cx <= .92 && p.cy >= .08 && p.cy <= .92 &&
        p.pinOn >= .18 && p.pinOff > p.pinOn && p.pinOff <= 1 &&
        ['Left','Right',''].includes(p.lab) && [0,1].includes(p.side)) profile = p;
  } catch (_) {}

  function resetMenu() {
    if (menuCursor) onMenuAim?.(null);
    menuCursor=null;menuSeen=-Infinity;
  }
  function resetAim() {
    if (closed || cursor) onRelease(false);
    if (cursor) onAim(null);
    cursor = null;
    armed = closed = false;
    consecutive = startDistance = scale = 0;
    lastSeen = -Infinity;
  }
  function resetPower() { powerArmed = false; pendingPower = ''; }
  function guide(message) { label.textContent = message; onStatus(true, message); }
  function beginScan() {
    resetAim(); resetPower(); resetMenu();
    previousAim = previousOther = null;
    stableSince = null; scanSide = -1; openSamples = [null, null]; scanStep = 'open';
    onScanChange?.(true);
    guide('Escaneo 1/2 · Muestra las dos palmas abiertas, separadas y a una altura cómoda.');
  }
  function stop(message = 'Cámara apagada.') {
    generation++; enabled = false;
    if (stream) stream.getTracks().forEach(track => track.stop());
    stream = null; video.srcObject = null;
    if (detector) detector.close();
    detector = null; preview.hidden = true; onScanChange?.(false);
    lastFrame = -1; lastScan = -Infinity; scanStep = '';
    previousAim = previousOther = null; resetAim(); resetPower(); resetMenu();
    onStatus(false, message);
  }
  async function start() {
    if (enabled) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      onStatus(false, 'La cámara necesita HTTPS o localhost y un navegador compatible.'); return;
    }
    enabled = true;
    const session = ++generation;
    onStatus(true, 'Esperando permiso de cámara…');
    try {
      const next = await navigator.mediaDevices.getUserMedia({
        video: {facingMode: 'user', width: {ideal: 640}, height: {ideal: 480}}, audio: false
      });
      if (session !== generation) { next.getTracks().forEach(track => track.stop()); return; }
      stream = next;
      stream.getVideoTracks()[0].addEventListener('ended', () => {
        if (session === generation) stop('La cámara se desconectó. Puedes volver a activarla.');
      });
      preview.hidden = false; video.srcObject = stream; label.textContent = 'Cargando detector…';
      if (!profile || scanStep) onScanChange?.(true);
      await video.play();
      if (session !== generation) return;
      onStatus(true, 'Cargando el detector de manos…');
      const {FilesetResolver, HandLandmarker} = await import(visionUrl + '/vision_bundle.mjs');
      const files = await FilesetResolver.forVisionTasks(visionUrl + '/wasm');
      const options = {runningMode:'VIDEO', numHands:2, baseOptions:{modelAssetPath:modelUrl, delegate:'GPU'}};
      if (session !== generation) return;
      let loaded;
      try { loaded = await HandLandmarker.createFromOptions(files, options); }
      catch (error) {
        if (session !== generation) return;
        options.baseOptions.delegate = 'CPU';
        loaded = await HandLandmarker.createFromOptions(files, options);
      }
      if (session !== generation) { loaded.close(); return; }
      detector = loaded;
      if (!profile || scanStep) beginScan();
      else guide('Cámara lista · Muestra las manos. Puedes repetir el escaneo.');
    } catch (error) {
      if (session !== generation) return;
      const messages = {NotAllowedError:'Permite la cámara en tu navegador y vuelve a activarla.', NotFoundError:'No se encontró una cámara.'};
      stop(messages[error.name] || 'No se pudo iniciar el seguimiento. Comprueba la cámara y la conexión.');
    }
  }

  function measure(points, category, aspect) {
    const dist = (a,b) => Math.hypot((points[a].x-points[b].x)*aspect, points[a].y-points[b].y);
    const palm = Math.max(.01, (dist(0,9)+dist(5,17))/2);
    const pinch = dist(4,8)/palm;
    const extended = [8,12,16,20].map(tip => dist(0,tip) > dist(0,tip-2)*1.12);
    const count = extended.filter(Boolean).length;
    return {points, palm, pinch, extended, count, open:count>=3 && pinch>.58,
      x:1-points[9].x, y:points[9].y,
      lab:category && category.score>=.58 ? category.categoryName : '',
      roll:clamp(Math.atan2((points[0].x-points[9].x)*aspect,points[0].y-points[9].y),-1.3,1.3)};
  }
  function mark(hand, color, title) {
    for (const i of [4,8,9]) {
      const p=hand.points[i]; ctx.beginPath();
      ctx.arc(p.x*overlay.width,p.y*overlay.height,Math.max(2,overlay.width * (scanStep ? .007 : .022)),0,Math.PI*2); ctx.fillStyle=color;ctx.fill();
    }
    // The overlay itself is mirrored by CSS. Unmirror labels at their anchor.
    ctx.save(); ctx.translate(hand.points[0].x*overlay.width,hand.points[0].y*overlay.height);
    ctx.scale(-1,1);ctx.font='bold '+Math.round(overlay.width*.085)+'px sans-serif';ctx.textAlign='center';ctx.fillText(title,0,-5);ctx.restore();
  }
  function calibrate(hands, now) {
    const sorted = hands.slice().sort((a,b)=>a.x-b.x);
    onScanCount?.(hands.length);
    sorted.forEach(h=>mark(h,'#ffcc89',''));
    if (sorted.length!==2 || sorted[1].x-sorted[0].x<.12) { stableSince=null; return; }
    if (scanStep==='open') {
      if (!sorted.every(h=>h.open)) {stableSince=null; return;}
      if (stableSince===null) stableSince=now;
      openSamples=sorted;
      if (now-stableSince<450) return;
      scanStep='pinch'; stableSince=null;
      guide('Escaneo 2/2 · Pellizca con la mano que usará los objetos. Mantén abierta la otra.');
      return;
    }
    const side=sorted.findIndex((h,i)=>h.pinch<.40 && sorted[1-i].open);
    if (side<0) {stableSince=null; return;}
    if (side!==scanSide || stableSince===null) {scanSide=side; stableSince=now;}
    if (now-stableSince<380) return;
    const aim=sorted[side], rest=openSamples[side];
    const gap=Math.max(.23,rest.pinch-aim.pinch);
    const pinOn=clamp(aim.pinch+.26*gap,.18,.45);
    profile={lab:aim.lab || rest.lab,side,cx:clamp(rest.x,.08,.92),cy:clamp(rest.y,.08,.92),
      pinOn,pinOff:clamp(aim.pinch+.58*gap,pinOn+.13,.85)};
    try { localStorage.setItem(storageKey,JSON.stringify(profile)); } catch (_) {}
    scanStep=''; previousAim={...aim,time:now}; previousOther={...sorted[1-side],time:now};
    onScanChange?.(false);
    guide('Escaneo listo · Abre las dos manos para empezar.');
  }

  function roleCost(hand, previous, aim, now) {
    const recent=previous && now-previous.time<550;
    const expected=aim?profile.lab:profile.lab==='Left'?'Right':profile.lab==='Right'?'Left':'';
    const neutralX=aim?profile.cx:(profile.side===1?.25:.75);
    const x=recent?previous.x:neutralX, y=recent?previous.y:profile.cy;
    return Math.hypot(hand.x-x,hand.y-y)+(expected && hand.lab && expected!==hand.lab?(recent?.42:1.2):0);
  }
  function roles(hands,now) {
    if (!hands.length) return [null,null];
    const [a,b]=hands;
    const diff=h=>roleCost(h,previousAim,true,now)-roleCost(h,previousOther,false,now);
    if (b) return diff(a)<=diff(b)?[a,b]:[b,a];
    // With just one ambiguous hand, never convert an auxiliary gesture to a grab.
    const score=diff(a);
    if (Math.abs(score)<.065 || (profile.lab && a.lab && a.lab!==profile.lab)) return [null,a];
    return score<0?[a,null]:[null,a];
  }
  function updatePower(h, now) {
    const [index,middle,ring,little]=h.extended;
    let pose='';
    if (h.open) pose='open';
    else if (h.pinch<.35 && (middle || ring || little)) pose='nextGear';
    else if (index && middle && !ring && !little) pose='stop';
    else if (!h.count) pose='push';
    if (pose!==pendingPower) { pendingPower=pose; powerSince=now; return; }
    if (now-powerSince<160) return;
    if (pose==='open') powerArmed=true;
    else if (pose && powerArmed) {powerArmed=false; onPower?.(pose);}
  }
  function mapAim(h) {
    // Span the viewport around the resting knuckle measured during the scan.
    const halfX=Math.max(.13,Math.min(.27,profile.cx,1-profile.cx));
    const halfY=Math.max(.14,Math.min(.31,profile.cy,1-profile.cy));
    const x=clamp(.5+(h.x-profile.cx)/(2*halfX),0,1);
    const y=clamp(.5+(h.y-profile.cy)/(2*halfY),0,1);
    return {x,y,roll:h.roll};
  }
  function updateAim(h,now) {
    const {x,y}=mapAim(h);
    const blend=1-Math.exp(-(now-lastSeen)/55);
    if (!cursor) {cursor={x,y,roll:h.roll}; scale=h.palm;}
    lastSeen=now;
    cursor.x+=(x-cursor.x)*blend;cursor.y+=(y-cursor.y)*blend;
    cursor.roll+=(h.roll-cursor.roll)*blend; scale+=(h.palm-scale)*blend;
    onAim(cursor);
    if (!closed && h.pinch>profile.pinOff) armed=true;
    const crossed=closed?h.pinch>profile.pinOff:armed && h.pinch<profile.pinOn;
    consecutive=crossed?consecutive+1:0;
    if (consecutive>=2) {
      closed=!closed;consecutive=0;
      if (closed) { startScale=scale;startDistance=onGrab()||0; }
      else { onRelease(true);startDistance=0; }
    }
    if (closed && startDistance) onDepth(clamp(startDistance*startScale/scale,.7,40));
  }
  function tick(now,playing) {
    if (!detector) return;
    if (playing || now-menuSeen>200) resetMenu();
    if (now-lastScan>300) {stableSince=null; resetPower();}
    if (!playing || now-lastSeen>300) resetAim();
    if (!playing || (previousOther && now-previousOther.time>300)) resetPower();
    if (video.readyState<2 || video.currentTime===lastFrame || now-lastScan<45) return;
    lastFrame=video.currentTime;lastScan=now;
    let result;
    try { result=detector.detectForVideo(video,now); }
    catch (_) {stop('Se interrumpió el seguimiento. Vuelve a activar la cámara.');return;}
    if(video.videoWidth && video.videoHeight && (overlay.width!==video.videoWidth || overlay.height!==video.videoHeight)){
      overlay.width=video.videoWidth;overlay.height=video.videoHeight;
    }
    ctx.clearRect(0,0,overlay.width,overlay.height);
    const labels=result.handedness || result.handednesses || [];
    const hands=(result.landmarks||[]).slice(0,2).map((p,i)=>measure(p,labels[i]?.[0],video.videoWidth/video.videoHeight||1));
    if (scanStep) {calibrate(hands,now);return;}
    const [aim,other]=roles(hands,now);
    if (aim) {previousAim={x:aim.x,y:aim.y,time:now}; mark(aim,'#65dcff','Objetos');}
    if (other) {previousOther={x:other.x,y:other.y,time:now};mark(other,'#ffbd78','Poderes');}
    if (!playing) {
      if (aim){
        const point=mapAim(aim), blend=1-Math.exp(-(now-menuSeen)/70);
        if (!menuCursor) menuCursor={...point};
        menuCursor.x+=(point.x-menuCursor.x)*blend;menuCursor.y+=(point.y-menuCursor.y)*blend;
        menuSeen=now;onMenuAim?.(menuCursor);
      } else resetMenu();
      label.textContent=aim&&other?'Dos manos detectadas':hands.length?'Mano detectada':'Muestra las dos manos';return;
    }
    if (aim) updateAim(aim,now); else resetAim();
    if (aim && other) updatePower(other,now); else resetPower();
    label.textContent=aim?gripHint(closed)+(other?' · Poderes listos':' · Muestra la mano de poderes'):'Muestra la mano de objetos';
  }
  async function scan() {
    if (detector) beginScan();
    else { scanStep='open'; if (!enabled) await start(); }
  }
  return {start,stop,scan,tick,toggle:()=>enabled?stop():start()};
};
