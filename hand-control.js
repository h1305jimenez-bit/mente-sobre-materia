/* Webcam input for the school and city. Coordinates are mirrored once, like the preview. */
window.createGameHand = function ({video, preview, overlay, label, onAim, onGrab, onDepth, onRelease, onStatus, gripHint}) {
  const visionUrl = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  const modelUrl = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
  const ctx = overlay.getContext('2d');
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  let enabled = false, generation = 0, stream = null, detector = null;
  let lastFrame = -1, lastScan = -Infinity, lastSeen = -Infinity;
  let cursor = null, closed = false, armed = false, consecutive = 0;
  let startScale = 0, startDistance = 0, scale = 0;

  function resetPose() {
    onRelease();
    onAim(null);
    cursor = null;
    armed = closed = false;
    consecutive = startDistance = scale = 0;
    lastSeen = -Infinity;
  }

  function stop(message = 'Cámara apagada.') {
    generation++;
    enabled = false;
    if (stream) stream.getTracks().forEach(track => track.stop());
    stream = null;
    video.srcObject = null;
    if (detector) detector.close();
    detector = null;
    preview.hidden = true;
    lastFrame = -1;
    resetPose();
    onStatus(false, message);
  }

  async function start() {
    if (enabled) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      onStatus(false, 'La cámara necesita HTTPS o localhost y un navegador compatible.');
      return;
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
      preview.hidden = false;
      video.srcObject = stream;
      label.textContent = 'Cargando detector…';
      await video.play();
      if (session !== generation) return;
      onStatus(true, 'Cargando el detector de manos…');
      const {FilesetResolver, HandLandmarker} = await import(visionUrl + '/vision_bundle.mjs');
      const files = await FilesetResolver.forVisionTasks(visionUrl + '/wasm');
      const options = {runningMode: 'VIDEO', numHands: 1, baseOptions: {modelAssetPath: modelUrl, delegate: 'GPU'}};
      if (session !== generation) return;
      let loaded;
      try {
        loaded = await HandLandmarker.createFromOptions(files, options);
      } catch (error) {
        if (session !== generation) return;
        options.baseOptions.delegate = 'CPU';
        loaded = await HandLandmarker.createFromOptions(files, options);
      }
      if (session !== generation) { loaded.close(); return; }
      detector = loaded;
      label.textContent = 'Muestra la mano abierta';
      onStatus(true, 'Cámara lista. Muestra la mano abierta.');
    } catch (error) {
      if (session !== generation) return;
      const messages = {
        NotAllowedError: 'Permite la cámara en tu navegador y vuelve a activarla.',
        NotFoundError: 'No se encontró una cámara. Puedes jugar con el ratón o la pantalla.'
      };
      stop(messages[error.name] || 'No se pudo iniciar el seguimiento. Comprueba la cámara y la conexión, y vuelve a intentarlo.');
    }
  }

  function tick(now, playing) {
    if (!detector) return;
    if (video.readyState < 2 || video.currentTime === lastFrame) {
      if (cursor && now - lastSeen > 350) resetPose();
      return;
    }
    if (now - lastScan < 45) return;
    lastFrame = video.currentTime;
    lastScan = now;
    let points;
    try {
      points = detector.detectForVideo(video, now).landmarks[0];
    } catch (error) {
      stop('Se interrumpió el seguimiento. Vuelve a activar la cámara.');
      return;
    }
    ctx.clearRect(0, 0, overlay.width, overlay.height);
    if (!points) {
      if (cursor && now - lastSeen > 350) resetPose();
      consecutive = 0;
      label.textContent = 'Muestra la mano abierta';
      return;
    }
    const aspect = video.videoWidth / video.videoHeight;
    const distance = (a, b) => Math.hypot((points[a].x - points[b].x) * aspect, points[a].y - points[b].y);
    const palm = Math.max(0.01, (distance(0, 9) + distance(5, 17)) / 2);
    const pinch = distance(4, 8) / palm;
    const anchor = points[9]; // The knuckle stays steady when the fingertips meet.
    const x = clamp((0.85 - anchor.x) / 0.70, 0, 1);
    const y = clamp((anchor.y - 0.15) / 0.70, 0, 1);
    const blend = 1 - Math.exp(-Math.max(0, now - lastSeen) / 55);
    lastSeen = now;
    if (!cursor) { cursor = {x, y}; scale = palm; }
    cursor.x += (x - cursor.x) * blend;
    cursor.y += (y - cursor.y) * blend;
    const roll = clamp(Math.atan2((points[0].x - anchor.x) * aspect, points[0].y - anchor.y), -1.3, 1.3);
    cursor.roll = (cursor.roll || 0) + (roll - (cursor.roll || 0)) * blend;
    scale += (palm - scale) * blend;
    for (const i of [4, 8, 9]) {
      ctx.beginPath();
      ctx.arc(points[i].x * overlay.width, points[i].y * overlay.height, 4, 0, Math.PI * 2);
      ctx.fillStyle = i === 9 ? '#65dcff' : '#ffbd78';
      ctx.fill();
    }
    if (!playing) {
      resetPose();
      label.textContent = 'Mano detectada';
      return;
    }
    onAim(cursor);
    if (!closed && pinch > 0.54) armed = true;
    const crossed = closed ? pinch > 0.54 : armed && pinch < 0.32;
    consecutive = crossed ? consecutive + 1 : 0;
    if (consecutive >= 2) {
      closed = !closed;
      consecutive = 0;
      if (closed) {
        startScale = scale;
        startDistance = onGrab() || 0;
      } else {
        onRelease(true);
        startDistance = 0;
      }
    }
    if (closed && startDistance) onDepth(clamp(startDistance * startScale / scale, 0.7, 40));
    label.textContent = gripHint(closed);
  }

  return {toggle: () => enabled ? stop() : start(), stop, tick};
};
