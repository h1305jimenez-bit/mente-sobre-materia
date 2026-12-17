// Ejecutar con Node y Playwright. Ver README.md.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');

async function openGame(t,{brokenModels=false,touch=false}={}) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--enable-unsafe-swiftshader']
  });
  t.after(() => browser.close());
  const page = await browser.newPage({viewport:{width:1024,height:670},hasTouch:touch});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

  // Entregar solo los archivos del juego, incluso al cargar el módulo de Rapier.
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(__dirname, '..', '..', url.pathname);
    if(brokenModels&&file.endsWith('.glb'))return route.fulfill({body:'incompleto'});
    return route.fulfill({path:file, ...(file.endsWith('.mjs') ? {contentType:'text/javascript'} : {})});
  });
  await page.addInitScript(() => { window.requestAnimationFrame = () => {}; });
  await page.goto('http://localhost/index.html', {timeout:90000});
  await page.evaluate(async () => {
    await AVENIDA.ready;
    // Avanzar el reloj explícitamente, conservando la proyección 3D y la física real.
    window.renderWebGL = R.render.bind(R);
    R.render = () => { cam.updateMatrixWorld(); S.updateMatrixWorld(); };
    window.advance = (frames, hz=60) => {
      for(let i=0;i<frames;i++) loop(last + 1000/hz);
    };
    window.grip = o => {
      [H.x,H.y] = toScreen(o.p);
      H.ok = mouseDown = 1;
      advance(3);
      if (held !== o) throw Error('Se esperaba ' + o.kind + ', seleccionado ' + held?.kind);
    };
    window.release = () => { mouseDown = 0; advance(3); };
  });
  return {page, errors};
}

test('La avenida se puede completar, salir y volver a jugar sin sensores', async t => {
  const {page, errors} = await openGame(t);
  await page.evaluate(() => { $('mision').click(); $('m_avenida').click(); });
  const status = () => page.evaluate(() => AVENIDA.state());
  const initial = await status();
  assert.equal(initial.stage, 1);
  assert.ok(initial.dynamicBodyCount > 0);
  assert.ok(await page.isVisible('#pauseButton'));
  assert.equal(await page.locator('#arenaPowers').count(),0);
  assert.equal(await page.evaluate(() => !!(useCam || vid.srcObject)), false);
  await page.evaluate(() => {
    advance(2);
    const bottle = objs.find(o => o.kind === 'avBotella');
    grip(bottle); release();
    grip(bottle); release();
  });
  assert.equal((await status()).grabs, 1);
  await page.evaluate(() => {
    const cans = objs.filter(o => o.kind === 'avLata');
    grip(cans[0]); release();
    grip(cans[1]);
  });
  assert.match(await page.textContent('#objective'), /3\/3/);
  await page.keyboard.press('2');
  await page.evaluate(() => release());
  assert.equal((await status()).stage, 2);
  const traveled = await page.evaluate(() => {
    const car = objs.find(o => o.avDrive);
    const z = car.p.z;
    advance(120,120);
    return car.p.z - z;
  });
  assert.ok(Math.abs(traveled-17)<0.4, 'La velocidad debe ser independiente de los FPS');
  await page.evaluate(() => {
    advance(165);
    grip(objs.find(o => o.avDrive));
    throwHeld(true); release();
    for (const officer of objs.filter(o => o.cop && !o.cop.down)) {
      grip(officer); release();
    }
    advance(3);
  });
  assert.equal((await status()).stage, 3);
  await page.evaluate(() => {
    advance(300);
    for (const car of objs.filter(o => o.avDrive?.role === 'blocker')) {
      grip(car); release();
    }
  });
  assert.equal((await status()).patrolsStopped, 2);
  assert.equal((await status()).stage, 3, 'Aún falta colocar el árbol');
  await page.evaluate(() => {
    const tree = objs.find(o => o.avTree);
    grip(tree);
    H.x=innerWidth/2;
    H.y=innerHeight*.38;
    advance(130);
    release();
    advance(80);
  });
  assert.equal((await status()).stage, 4);
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.evaluate(() => {
    resize();
    const panel = objs.find(o => o.avPanel?.row === 3);
    grip(panel); release();
    return panel.rb.isFixed() && H.x < innerWidth && H.x > 0;
  }), true, 'En vertical la fachada debe estar a la vista y resistir con una sola mano');
  await page.evaluate(() => {
    kb.f = 1;
    grip(objs.find(o => o.avPanel?.row === 3));
    kb.f = 0; release();
    advance(720);
  });
  const end = await status();
  assert.equal(end.finished, true, JSON.stringify(end));
  assert.equal(end.rapierBodyCount, 0);
  await page.evaluate(() => $('again').click());
  assert.equal((await status()).rapierBodyCount, initial.rapierBodyCount);
  assert.equal((await status()).grabs, 0);
  await page.evaluate(() => { $('pauseButton').click(); $('bMenu').click(); });
  assert.equal((await status()).active, false);
  assert.ok(await page.isVisible('#menu'));
  assert.deepEqual(errors, []);
});

async function installHands(page) {
  await page.evaluate(() => {
    // Entramos después del permiso. Inyectamos los 21 puntos que entrega MediaPipe
    // y alternamos el orden del detector para comprobar la asignación de manos.
    useCam = 1;
    const hand = ([px,py],pose) => {
      const x=1-CAL.x0-px/innerWidth*(CAL.x1-CAL.x0);
      const y=CAL.y0+py/innerHeight*(CAL.y1-CAL.y0)-.025;
      const points=Array.from({length:21},()=>({x,y}));
      points[0].y+=.1;
      points[4].x-=.105;
      for(const [i,dx] of [[5,-.04],[9,0],[13,.02],[17,.04]]){
        points[i]={x:x+dx,y};
        points[i+1]={x:x+dx,y:y-.035};
        const bent=pose==='fist'||(pose==='relaxed'&&i>=13)||
          ((pose==='indexUp'||pose==='sideways')&&i!==5)||(pose==='middle'&&i!==9);
        points[i+2]={x:x+dx,y:y+(bent?-.026:-.068),z:bent?-.02:0};
        points[i+3]={x:x+dx,y:y+(bent?.012:-.10)};
      }
      if(pose==='sideways'){
        for(let j=6;j<=8;j++){
          points[j].x=points[5].x+(points[j].y-y);
          points[j].y=y;
        }
      }
      return points;
    };
    window.pose = (count,point,lead='open',other='relaxed',transform=points=>points,left=[230,310]) => {
      for(let i=0;i<count;i++){
        const hands=[];
        if(lead)hands.push(['Right',transform(hand(point,lead))]);
        if(other)hands.push(['Left',hand(left,other)]);
        if(i%2)hands.reverse();
        readHands(hands.map(h=>h[1]),last+17,hands.map(h=>[{categoryName:h[0],score:1}]));
        advance(1);
      }
    };
    window.hover = id => {
      const r=$(id).getBoundingClientRect();
      if(!r.width)throw Error('Botón oculto '+id);
      pose(90,[r.x+r.width/2,r.y+r.height/2],'open',null);
    };
  });
}

test('Dos manos permiten calibrar, jugar, pausar, reiniciar y salir sin pulsar teclas', async t => {
  const {page, errors} = await openGame(t);
  await installHands(page);
  await page.evaluate(() => {
    hover('mision');
    hover('arenaCam');
  });
  const stateIs = async expected => assert.equal(await page.evaluate(()=>state), expected);
  await stateIs('cal');
  await page.evaluate(() => {
    pose(155,[720,315],'open','open');
    pose(125,[720,315],'fist','open');
    for(const p of [[80,70],[900,70],[900,565],[80,565]])pose(60,p);
  });
  await stateIs('play');
  assert.equal(await page.evaluate(()=>CAL.hand),'Right');
  assert.equal(await page.evaluate(() => {
    advance(3);
    const can=objs.find(o=>o.kind==='avLata');
    const point=toScreen(can.p);
    pose(30,point);
    pose(15,point,'fist');
    pose(10,[600,260],'fist');
    return held===can && AVENIDA.state().throws===0;
  }),true,'Mover la mano deprisa conserva el agarre');
  assert.equal(await page.evaluate(() => {
    pose(30,[600,260],'fist','indexUp');
    const other=objs.find(o=>o.kind==='avBotella');
    const fixed=other.p.clone(),start=held.p.clone();
    pose(36,[380,160],'fist','indexUp');
    return !!stopOn && other.rb.isFixed() && fixed.equals(other.p) && held.p.distanceTo(start)>.5;
  }),true);
  assert.equal(await page.evaluate(() => {
    pose(35,[380,160],'fist','fist');
    if(!held||stopOn||AVENIDA.state().throws!==0)return false;
    pose(35,[380,160],'open',null);
    return !held && !stopOn && AVENIDA.state().throws===1;
  }),true,'Cerrar la izquierda reanuda el tiempo. Abrir solo la derecha lanza una vez');
  await page.evaluate(() => pose(106,null,null,null));
  await stateIs('paused');
  await page.evaluate(() => hover('resume'));
  await stateIs('play');
  assert.equal(await page.evaluate(() => {
    const point=toScreen(objs.find(o=>o.kind==='avBotella').p);
    pose(25,null,null,null);
    pose(20,point,'fist');
    if(held)return false;
    pose(18,point);
    pose(18,point,'fist');
    if(!held)return false;
    pose(12,point,'relaxed');
    return !held && AVENIDA.state().throws===1;
  }),true,'Tras perder la mano hay que abrirla antes de volver a agarrar');
  await page.evaluate(() => hover('pauseButton'));
  await stateIs('paused');
  await page.evaluate(() => hover('againPause'));
  await stateIs('play');
  assert.equal(await page.evaluate(()=>AVENIDA.state().grabs),0);
  assert.equal(await page.evaluate(()=>{
    const take=o=>{
      const p=toScreen(o.p);
      pose(36,p);
      pose(12,p,'fist');
      if(held!==o)throw Error('Se esperaba '+o.kind+', seleccionado '+held?.kind);
      return p;
    };
    const letGo=p=>pose(12,p,'relaxed');
    const send=p=>pose(18,p,'open',null);
    const requireStage=n=>{
      if(AVENIDA.state().stage!==n)throw Error('Falta la etapa '+n+' '+JSON.stringify(AVENIDA.state()));
    };
    advance(3);
    const cans=objs.filter(o=>o.kind==='avLata');
    letGo(take(cans[0]));
    letGo(take(cans[1]));
    send(take(objs.find(o=>o.kind==='avBotella')));
    requireStage(2);
    const car=objs.find(o=>o.avDrive);
    pose(75,[440,300]);
    pose(28,[440,300],'open','indexUp');
    const z=car.p.z;
    pose(65,[440,300],'open','indexUp');
    if(!stopOn||car.p.z!==z)throw Error('La patrulla avanzó durante el alto');
    pose(150,[440,300],'open','indexUp');
    if(stopOn||car.p.z<=z)throw Error('El tiempo debe volver a correr tras 3,5 s');
    pose(180,[440,300]);
    take(car);
    pose(55,[510,140],'fist');
    send([510,140]);
    for(const agent of objs.filter(o=>o.cop&&!o.cop.down))letGo(take(agent));
    requireStage(3);
    take(objs.find(o=>o.avTree));
    pose(140,[512,250],'fist');
    letGo([512,250]);
    pose(580,[500,310]);
    requireStage(4);
    const point=toScreen(objs.find(o=>o.avPanel?.row===3).p);
    pose(30,point);
    pose(18,point,'fist');
    pose(25,point,'fist','fist');
    return AVENIDA.state().panelsLoose>0 && AVENIDA.state().throws===2;
  }),true,'La fachada requiere ambos puños');
  await page.evaluate(() => pose(660,[500,320]));
  await stateIs('end');
  assert.equal(await page.evaluate(()=>AVENIDA.state().finished),true);
  await page.evaluate(() => hover('again'));
  await stateIs('play');
  await page.evaluate(() => {pose(10,[500,320]);hover('pauseButton');hover('bMenu');});
  await stateIs('menu');
  assert.deepEqual(errors,[]);
});

test('Solicita solo vídeo y detiene una cámara que llega después de elegir Sin cámara', async t => {
  const {page,errors} = await openGame(t);
  await page.evaluate(async()=>{
    const devices=navigator.mediaDevices;
    window.requests=[];
    devices.getUserMedia=async opts=>{
      requests.push(opts);
      throw new DOMException('Permiso denegado','NotAllowedError');
    };
    await withCamera('play');
  });
  assert.match(await page.textContent('#msg'),/permiso/);
  assert.equal(await page.evaluate(()=>requests.length===1 && requests[0].audio===false),true);
  assert.equal(await page.isEnabled('#arenaCam'),true);
  assert.equal(await page.evaluate(async()=>{
    let accept,stopped=false;
    navigator.mediaDevices.getUserMedia=()=>new Promise(resolve=>{accept=resolve});
    const loading=withCamera('play');
    $('m_avenida').click();
    accept({getTracks:()=>[{stop(){stopped=true}}]});
    await loading;
    return stopped && state==='play' && !useCam && !vid.srcObject && !HL;
  }),true);
  assert.deepEqual(errors,[]);
});

test('Duelo vertical con gestos, tiempo detenido, órbita y revancha', async t => {
  const {page,errors}=await openGame(t);
  await page.setViewportSize({width:390,height:844});
  await installHands(page);
  await page.evaluate(()=>{
    resize();
    Object.assign(CAL,{hand:'Right',supHand:'Left',done:1});
    hover('arenaCam');
  });
  assert.equal(await page.evaluate(()=>PULSO.duel),true);
  const outcome=await page.evaluate(()=>{
    const rest=[210,355];
    for(let turn=0;turn<6 && state==='play';turn++){
      for(let i=0;i<50 && PULSO.state().phase!=='incoming';i++)pose(6,rest);
      pose(30,rest,'open','indexUp');
      const {sphere}=PULSO.state();
      if(!sphere || sphere[0]<48 || sphere[0]>innerWidth-48)throw Error('Esfera fuera de alcance');
      pose(25,sphere,'open','indexUp');
      if(!stopOn||PULSO.state().sphere[0]!==sphere[0])throw Error('El vuelo no se detuvo');
      pose(14,sphere,'fist','indexUp');
      if(held?.kind!=='esfera')throw Error('No atrapó la esfera');
      if(held.plasma.uniforms.caught.value!==1)throw Error('La captura no se iluminó al detener el tiempo');
      if(!turn){
        pose(80,rest,'fist','indexUp');
        if(PULSO.state().orbit!==4)throw Error('La órbita no reunió cuatro objetos');
      }
      pose(18,rest,'open','relaxed');
      pose(65,rest);
      if(!turn && PULSO.state().shield!==7)throw Error('Faltó la bonificación por la órbita');
    }
    if(state==='victory')advance(80);
    return {state,hp:P.hp,title:$('endT').textContent,record:+localStorage.getItem('mente.duelo.record.v1')};
  });
  assert.equal(outcome.state,'end');
  assert.equal(outcome.hp,100);
  assert.equal(outcome.title,'Escudo roto');
  assert.ok(outcome.record>1000);
  await page.evaluate(()=>hover('again'));
  assert.equal(await page.evaluate(()=>PULSO.state().shield),10);
  assert.deepEqual(errors,[]);
});

test('Nyra permite bloquear, lanzar objetos, perder y reintentar sin arrastrar el marcador', async t=>{
  const {page,errors}=await openGame(t);
  await page.evaluate(()=>$('m_avenida').click());
  const guard=await page.evaluate(()=>{
    advance(183);
    kb.f=1;
    advance(3);
    grip(objs.find(o=>o.kind==='coche'));
    [H.x,H.y]=PULSO.state().sphere;
    advance(115);
    return PULSO.state();
  });
  assert.equal(guard.blocks,1);
  assert.equal(guard.orbit,4);
  await page.evaluate(()=>{kb.f=0;advance(3)});
  await page.keyboard.press('2');
  const launch=await page.evaluate(()=>{release();advance(100);return PULSO.state()});
  assert.equal(launch.shield,7);
  assert.equal(launch.streak,2);
  assert.equal(launch.orbit,0);
  await page.evaluate(()=>advance(1800));
  assert.equal(await page.textContent('#endT'),'Nyra ganó el duelo');
  assert.equal(await page.evaluate(()=>AVENIDA.state().rapierBodyCount),0);
  await page.evaluate(()=>$('again').click());
  assert.equal(await page.evaluate(()=>PULSO.state().points),0);
  assert.deepEqual(errors,[]);
});

test('Libre permite soltar una órbita, lanzar otra y volver a la misión',async t=>{
  const {page,errors}=await openGame(t);
  await page.evaluate(()=>{$('libre').click();$('m_avenida').click()});
  const free=await page.evaluate(()=>{
    advance(3);
    grip(objs.find(o=>o.kind==='avLata'));
    H.x=425;H.y=240;
    advance(130);
    const orbit=objs.filter(o=>o.orbit);
    if(orbit.length!==4 || !orbit.some(o=>o.p.y>1))throw Error('Los objetos no se elevaron');
    release();
    if(objs.some(o=>o.orbit||o.held)||PULSO.state().total)throw Error('Soltar no debe contar como lanzamiento');
    grip(objs.find(o=>o.kind==='coche'));
    advance(90);
    tapKey('2');release();
    return PULSO.state();
  });
  assert.equal(free.total,5);
  assert.equal(free.mode,'libre');
  await page.evaluate(()=>{
    $('pauseButton').click();$('bMenu').click();$('mision').click();$('m_avenida').click();
  });
  assert.equal(await page.evaluate(()=>AVENIDA.state().stage),1);
  assert.equal(await page.evaluate(()=>PULSO.active),false);
  assert.deepEqual(errors,[]);
});


test('Girar la palma conserva la distancia y acercarla atrae el objeto sin saltos',async t=>{
  const {page,errors}=await openGame(t);
  await installHands(page);
  await page.evaluate(()=>{
    Object.assign(CAL,{hand:'Right',supHand:'Left',done:1});
    hover('libre');
    hover('arenaCam');
  });
  const depth=await page.evaluate(()=>{
    advance(3);
    const can=objs.find(o=>o.kind==='avLata'), point=toScreen(can.p);
    pose(30,point);
    pose(10,point,'fist');
    const distance=holdD;
    const transform=scale=>points=>{
      const {x,y}=points[9];
      return points.map(p=>({
        x:x+(p.x-x)*.5*scale, y:y+(p.y-y)*scale, z:(p.x-x)*Math.sin(Math.PI/3)*scale
      }));
    };
    pose(30,point,'fist','relaxed',transform(1));
    const tilted=holdD;
    pose(1,point,'fist','relaxed',transform(1.5));
    const first=holdD;
    pose(35,point,'fist','relaxed',transform(1.5));
    return {distance,tilted,first,close:holdD,held:held===can,throws:AVENIDA.state().throws};
  });
  assert.ok(depth.held);
  assert.equal(depth.throws,0);
  assert.equal(depth.distance,depth.tilted);
  assert.ok(depth.first>depth.distance*.96);
  assert.ok(depth.close<depth.distance*.7);
  assert.deepEqual(errors,[]);
});

test('Al levantar un coche la sombra permanece en el suelo y el balanceo se amortigua',async t=>{
  const {page,errors}=await openGame(t);
  await page.evaluate(()=>{$('libre').click();$('m_avenida').click()});
  const lift=await page.evaluate(()=>{
    advance(3);
    const car=objs.find(o=>o.kind==='coche');
    const shadow=car._av.shadow;
    const initial=shadow.getWorldPosition(new V());
    const opacity=shadow.material.opacity;
    grip(car);
    H.x=innerWidth*.55;H.y=innerHeight*.33;
    const tilt=()=>Math.hypot(car.m.quaternion.x,car.m.quaternion.z);
    advance(14);
    const leaning=tilt();
    advance(125);
    const end=shadow.getWorldPosition(new V());
    return {mass:car.rb.mass(),height:car.p.y,leaning,settled:tilt(),
      grounded:initial.y===end.y && Math.abs(end.x-car.p.x)<.001 && Math.abs(end.z-car.p.z)<.001,
      softer:shadow.material.opacity<opacity && shadow.visible};
  });
  assert.ok(lift.grounded && lift.softer && lift.height>2);
  assert.ok(lift.leaning>.02 && lift.settled<.01);
  assert.ok(Math.abs(lift.mass-150)<.01);
  await page.evaluate(()=>$('bMenu').click());
  assert.equal(await page.evaluate(()=>!!S.getObjectByName('contactShadow')),false);
  assert.deepEqual(errors,[]);
});

test('Detener el tiempo inmoviliza la pose de Nyra y la esfera que está cargando',async t=>{
  const {page,errors}=await openGame(t);
  await page.evaluate(()=>$('m_avenida').click());
  const pose=await page.evaluate(()=>{
    advance(39);
    const model=S.getObjectByName('Nyra'), orb=model.getObjectByName('Carga');
    const frame=()=>orb.getWorldPosition(new V());
    const start=frame();
    advance(20);
    kb.f=1;
    advance(4);
    const middle=frame(), scale=orb.scale.x, clock=PULSO.state().elapsed;
    advance(30);
    const still=stopOn && orb.visible && middle.equals(frame()) && scale===orb.scale.x && clock===PULSO.state().elapsed;
    kb.f=0;
    advance(25);
    return {still,moved:start.distanceTo(middle),resumed:frame().distanceTo(middle)};
  });
  assert.ok(pose.still && pose.moved>.1 && pose.resumed>.05);
  assert.deepEqual(errors,[]);
});

test('Nyra esquiva y devuelve la misma lata, que se puede detener y recuperar',async t=>{
  const {page,errors}=await openGame(t);
  await page.evaluate(async()=>{await ACTORES.ready;$('m_avenida').click()});
  const match=await page.evaluate(()=>{
    advance(5);
    const cans=objs.filter(o=>o.kind==='avLata');
    const send=o=>{grip(o);throwHeld(true);release()};
    send(cans[0]);
    advance(34);
    const first=PULSO.state();
    send(cans[1]);
    advance(18);
    const evade=PULSO.state();
    send(cans[2]);
    for(let i=0;i<90&&!PULSO.state().counter;i++)advance(1);
    if(!PULSO.state().counter)throw Error('Nyra no devolvió la lata');
    advance(30);
    kb.f=1;
    advance(4);
    const stopped=cans[2].p.clone();
    const clock=PULSO.state().clock;
    advance(15);
    const frozen=clock===PULSO.state().clock&&cans[2].p.equals(stopped);
    grip(cans[2]);
    const caught=held===cans[2]&&!PULSO.state().counter;
    H.x=400;H.y=245;
    advance(72);
    kb.f=0;
    throwHeld(true);release();
    advance(125);
    return {first,evade,frozen,caught,end:PULSO.state(),hp:P.hp};
  });
  assert.equal(match.first.shield,9);
  assert.equal(match.evade.shield,9);
  assert.ok(match.evade.dodge>0);
  assert.ok(match.frozen&&match.caught);
  assert.equal(match.end.shield,7);
  assert.equal(match.hp,100);
  assert.deepEqual(errors,[]);
});

test('Las manos usan esqueletos independientes y desaparecen al perder el seguimiento',async t=>{
  const {page,errors}=await openGame(t);
  await installHands(page);
  await page.evaluate(async()=>{
    await ACTORES.ready;
    const original=R.render;
    R.render=(scene,...args)=>{
      if(scene!==S)window.gloves=scene;
      original(scene,...args);
    };
    Object.assign(CAL,{hand:'Right',handSide:1,supHand:'Left',done:1});
    hover('arenaCam');
  });
  const result=await page.evaluate(()=>{
    pose(16,[520,280],'open','open');
    const right=gloves.getObjectByName('Mano derecha'),left=gloves.getObjectByName('Mano izquierda');
    const finger=side=>side.getObjectByName('index_02_r');
    const rest=finger(right).rotation.x;
    pose(12,[520,280],'fist','open');
    const flex=finger(right).rotation.x;
    const independent=finger(right)!==finger(left)&&Math.abs(finger(left).rotation.x-rest)<.05;
    const normal=!stopOn&&!S.getObjectByName('Gotas suspendidas').visible;
    pose(22,[520,280],'fist','indexUp');
    const drops=normal&&S.getObjectByName('Gotas suspendidas').visible;
    pose(5,[520,280],'open',null);
    const lost=right.visible&&!left.visible;
    const model=S.getObjectByName('NyraRig');
    return {independent,rest,flex,drops,lost,rig:!!model?.getObjectByName('hand_l')};
  });
  assert.ok(result.rig&&result.independent&&result.lost&&result.drops);
  assert.ok(result.flex<result.rest-.5);
  assert.deepEqual(errors,[]);
});

test('Si fallan los modelos 3D, la rival de respaldo sigue lanzando esferas',async t=>{
  const {page,errors}=await openGame(t,{brokenModels:true});
  await page.evaluate(async()=>{await ACTORES.ready;$('m_avenida').click()});
  await page.waitForFunction(()=>AVENIDA.state().active,null,{polling:50,timeout:5000});
  const result=await page.evaluate(()=>{
    advance(150);
    return {fallback:!S.getObjectByName('NyraRig'),target:PULSO.state().sphere};
  });
  assert.ok(result.fallback&&result.target?.every(Number.isFinite));
  assert.deepEqual(errors,[]);
});

test('El audio local sigue la posición del objeto en estéreo',async t=>{
  const {page,errors}=await openGame(t);
  const samples=await page.evaluate(async()=>{
    AC=new OfflineAudioContext(2,44100*3,44100);
    state='play';
    cam.updateMatrixWorld();
    const can={kind:'avLata',mass:.3,p:new V(-5,1.6,-3)};
    RESONANCIA.lift(can);
    const pause=AC.suspend(1.15);
    const rendering=AC.startRendering();
    await pause;
    RESONANCIA.lift({kind:'coche',mass:150,p:new V(5,1.6,-3)});
    await AC.resume();
    const audio=await rendering;
    return [0,1].map(channel=>{
      const data=audio.getChannelData(channel);
      const level=part=>part.reduce((sum,n)=>sum+n*n,0);
      return [level(data.slice(0,44100)),level(data.slice(55000))];
    });
  });
  assert.ok(samples[0][0]>samples[1][0]*2);
  assert.ok(samples[1][1]>samples[0][1]*2);
  assert.deepEqual(errors,[]);
});

test('Tormenta permite encadenar dos impactos y terminar las tres oleadas',async t=>{
  const {page,errors}=await openGame(t);
  await page.goto('http://localhost/index.html#tormenta');
  await page.waitForFunction(()=>PULSO.selected==='tormenta',null,{polling:50,timeout:5000});
  assert.equal(await page.evaluate(()=>state==='menu'&&!useCam&&!vid.srcObject),true);
  await page.evaluate(()=>$('m_avenida').click());
  const data=await page.evaluate(()=>{
    advance(2);
    const initial=PULSO.state();
    let double=false;
    for(let n=0;n<24&&state==='play';n++){
      const before=PULSO.state();
      if(!before.cores.length){advance(85);continue}
      const core=before.cores.find(o=>o.phase==='in');
      if(!core)throw Error('Sin núcleo para apuntar');
      [H.x,H.y]=core.xy;
      H.ok=mouseDown=1;
      advance(4);
      if(held?.kind!=='nucleo')throw Error('No se atrapó el núcleo');
      const multiple=before.cores.length>=3;
      if(multiple)advance(65);
      tapKey('2');
      release();
      advance(32);
      if(multiple&&PULSO.state().cleared===before.cleared+3)double=true;
    }
    return {initial,double,state,summary:$('endP').textContent,title:$('endT').textContent,
      best:JSON.parse(localStorage.getItem('mente.tormenta.v1')),bodies:AVENIDA.state().rapierBodyCount};
  });
  assert.ok(data.double);
  assert.equal(data.state,'end');
  assert.match(data.summary,/18\/18/);
  assert.equal(data.title,'Tormenta perfecta');
  assert.ok(data.best.points>=4000&&data.best.day===data.initial.day);
  assert.equal(data.bodies,0);
  await page.evaluate(()=>$('again').click());
  const replay=await page.evaluate(()=>{advance(2);return PULSO.state().cores});
  assert.equal(replay.length,data.initial.cores.length);
  replay.forEach((o,i)=>{
    const first=data.initial.cores[i];
    assert.equal(o.limit,first.limit);
    assert.ok(Math.hypot(o.xy[0]-first.xy[0],o.xy[1]-first.xy[1])<.01);
  });
  await page.evaluate(()=>advance(2300));
  assert.equal(await page.textContent('#endT'),'La tormenta te alcanzó');
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('mente.tormenta.v1')).points),data.best.points);
  assert.deepEqual(errors,[]);
});

test('Tormenta en vertical con dos manos, suspensión, lanzamiento y salida',async t=>{
  const {page,errors}=await openGame(t);
  await page.setViewportSize({width:390,height:844});
  await installHands(page);
  await page.evaluate(()=>{
    resize();
    Object.assign(CAL,{hand:'Right',handSide:1,supHand:'Left',done:1});
    hover('tormenta');
    hover('arenaCam');
  });
  const status=await page.evaluate(()=>{
    const middle=[200,300];
    pose(30,middle,'open','indexUp');
    const frozen=PULSO.state();
    const [a,b]=frozen.cores;
    pose(40,a.xy,'open','indexUp');
    const still=stopOn&&PULSO.state().cores.every((o,i)=>o.time===frozen.cores[i].time);
    pose(12,a.xy,'fist','indexUp');
    const caught=held?.kind==='nucleo';
    pose(26,b.xy,'fist','indexUp');
    pose(22,b.xy,'open','relaxed');
    pose(60,middle);
    return {still,caught,cleared:PULSO.state().cleared,throws:AVENIDA.state().throws};
  });
  assert.deepEqual(status,{still:true,caught:true,cleared:2,throws:1});
  await page.evaluate(()=>{hover('pauseButton');hover('bMenu')});
  assert.ok(await page.evaluate(()=>state==='menu'&&!S.getObjectByName('Tormenta')&&!PULSO.active));
  assert.deepEqual(errors,[]);
});

test('Tormenta admite objetos de la calle y solo ilumina los núcleos activos',async t=>{
  const {page,errors}=await openGame(t);
  await page.evaluate(()=>{$('tormenta').click();$('m_avenida').click()});
  const result=await page.evaluate(()=>{
    advance(6);
    const group=S.getObjectByName('Tormenta');
    const arcs=group.children.filter(o=>o.isLineSegments&&o.visible).length;
    const first=PULSO.state().cores[0];
    grip(objs.find(o=>o.kind==='avLata'));
    [H.x,H.y]=first.xy;
    advance(24);
    tapKey('2');
    release();
    advance(95);
    return {arcs,cleared:PULSO.state().cleared,points:PULSO.state().points};
  });
  assert.deepEqual(result,{arcs:2,cleared:1,points:150});
  assert.deepEqual(errors,[]);
});

test('El detector mantiene un solo fotograma en curso e ignora respuestas tras el cierre',async t=>{
  const {page,errors}=await openGame(t);
  const result=await page.evaluate(async()=>{
    let count=0,delivered=0,worker=null;
    window.Worker=class {
      constructor(){worker=this}
      postMessage({frame}){
        if(!frame)queueMicrotask(()=>this.onmessage({data:{ready:true}}));
        else count++;
      }
      terminate(){this.closed=true}
    };
    window.createImageBitmap=async()=>({close(){}});
    const handle=CAMARA.open();
    await handle.started;
    const send=()=>handle.read(vid,performance.now(),()=>delivered++);
    send();send();send();
    await Promise.resolve();
    worker.onmessage({data:{landmarks:[]}});
    send();
    await Promise.resolve();
    handle.close();
    worker.onmessage({data:{landmarks:[]}});
    return {count,delivered,closed:worker.closed};
  });
  assert.deepEqual(result,{count:2,delivered:1,closed:true});
  assert.deepEqual(errors,[]);
});

test('Una sola imagen de la derecha abierta no lanza al repetir el dibujo',async t=>{
  const {page,errors}=await openGame(t);
  await installHands(page);
  await page.evaluate(()=>{
    Object.assign(CAL,{hand:'Right',handSide:1,supHand:'Left',done:1});
    hover('libre');
    hover('arenaCam');
  });
  const launch=await page.evaluate(()=>{
    const can=objs.find(o=>o.kind==='avLata'),xy=toScreen(can.p);
    pose(32,xy);
    pose(16,xy,'fist',null);
    pose(1,xy,'open',null);
    advance(13);
    const safe=held===can&&AVENIDA.state().throws===0;
    pose(6,xy,'fist',null);
    if(held!==can)throw Error('Soltó con una lectura fugaz');
    pose(40,xy,'open',null);
    return {safe,throws:AVENIDA.state().throws,stop:!!stopOn};
  });
  assert.deepEqual(launch,{safe:true,throws:1,stop:false});
  assert.deepEqual(errors,[]);
});

test('La resolución baja con pocos FPS y vuelve a subir sin mover la puntería',async t=>{
  const {page,errors}=await openGame(t);
  await page.evaluate(()=>{$('libre').click();$('m_avenida').click()});
  const result=await page.evaluate(()=>{
    advance(2);
    const before=R.getPixelRatio(),p=new V(2,3,-8),xy=toScreen(p);
    advance(42,20);
    const low=R.getPixelRatio(),same=toScreen(p).every((n,i)=>n===xy[i]);
    advance(900,60);
    return {before,low,same,after:R.getPixelRatio()};
  });
  assert.ok(result.low<result.before,JSON.stringify(result));
  assert.ok(result.same);
  assert.ok(Math.abs(result.after-result.before)<.01,JSON.stringify(result));
  assert.deepEqual(errors,[]);
});

test('Dos palmas cargan una sola onda y el escudo retrocede al impacto',async t=>{
  const {page,errors}=await openGame(t);
  await installHands(page);
  await page.evaluate(()=>{
    Object.assign(CAL,{hand:'Right',handSide:1,supHand:'Left',done:1});
    hover('arenaCam');
  });
  const result=await page.evaluate(()=>{
    const near=[444,310],far=[775,310];
    pose(19,near,'open','open');
    const charging=ONDA.amount>0&&!stopOn;
    pose(6,far,'open','open');
    const early=charging&&PULSO.state().pulses===0&&!ONDA.amount;
    pose(90,near,'open','open');
    const full=ONDA.amount===1&&ONDA.ready&&!stopOn;
    pose(1,far,'open','open');
    advance(4);
    const pending=ONDA.amount===1&&!ONDA.cast;
    const start=PULSO.state().range;
    pose(55,far,'open','open');
    return {early,full,pending,start,end:PULSO.state(),stopped:!!stopOn};
  });
  assert.ok(result.early&&result.full&&result.pending&&!result.stopped,JSON.stringify(result));
  assert.equal(result.end.pulses,1);
  assert.equal(result.end.shield,8);
  assert.ok(result.end.range>result.start+1.5);
  assert.deepEqual(errors,[]);
});

test('El puño derecho atrae y aleja a Nyra y al abrirlo la repele sin crear satélites',async t=>{
  const {page,errors}=await openGame(t);
  await installHands(page);
  await page.evaluate(()=>{
    Object.assign(CAL,{hand:'Right',handSide:1,supHand:'Left',done:1});
    hover('arenaCam');
  });
  const status=await page.evaluate(()=>{
    pose(24,[520,320]);
    const point=PULSO.state().rival;
    pose(12,point);
    pose(8,point,'fist');
    if(held?.kind!=='vinculo')throw Error('Agarre incorrecto '+held?.kind);
    const scale=n=>points=>points.map(p=>({
      x:points[9].x+(p.x-points[9].x)*n,y:points[9].y+(p.y-points[9].y)*n,z:(p.z||0)*n
    }));
    const start=PULSO.state();
    pose(42,point,'fist','relaxed',scale(1.55));
    const close=PULSO.state();
    pose(56,point,'fist','indexUp',scale(.79));
    const far=PULSO.state();
    pose(14,point,'open','relaxed',scale(.79));
    pose(43,point);
    return {start,close,far,end:PULSO.state(),released:!held};
  });
  assert.ok(status.close.range<status.start.range-2);
  assert.ok(status.far.range>status.close.range+3);
  assert.equal(status.far.orbit,0);
  assert.ok(status.released&&status.end.shield===9&&status.end.range>status.far.range);
  assert.deepEqual(errors,[]);
});

test('La carga reúne objetos en Libre, los impulsa y se cancela al pausar',async t=>{
  const {page,errors}=await openGame(t);
  await page.evaluate(()=>{$('libre').click();$('m_avenida').click()});
  const result=await page.evaluate(()=>{
    advance(5);
    const can=objs.find(o=>o.kind==='avLata');
    const start=can.p.clone();
    kb.q=1;advance(92);
    const near=can.p.clone();
    kb.q=0;advance(34);
    const launched=can.p.clone();
    advance(155);
    kb.q=1;advance(72);
    const charging=ONDA.ready;
    pauseGame();
    resumeGame();advance(12);
    return {start,near,launched,charging,cancelled:!ONDA.amount&&!ONDA.cast&&!ONDA.point};
  });
  assert.ok(result.near.z>result.start.z+.4&&result.near.y>result.start.y+.45,JSON.stringify(result));
  assert.ok(result.launched.z<result.start.z-1);
  assert.ok(result.charging&&result.cancelled);
  assert.deepEqual(errors,[]);
});

test('Carga táctil, cancelación y resistencia de Nyra a los agarres prolongados',async t=>{
  const {page,errors}=await openGame(t,{touch:true});
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>{resize();$('m_avenida').click()});
  const result=await page.evaluate(()=>{
    const touch=name=>$('waveButton').dispatchEvent(new PointerEvent(name,{pointerType:'touch',bubbles:true}));
    touch('pointerdown');advance(55);touch('pointercancel');advance(2);
    const safe=!ONDA.amount&&!ONDA.cast;
    touch('pointerdown');advance(80);
    touch('pointerup');touch('pointerleave');advance(58);
    const pulse=PULSO.state().pulses;
    pauseGame();$('againPause').click();
    return {pulse,safe};
  });
  assert.deepEqual(result,{pulse:1,safe:true});
  assert.ok(await page.isVisible('#waveButton'));
  const escaped=await page.evaluate(()=>{
    advance(8);
    [H.x,H.y]=PULSO.state().rival;H.ok=mouseDown=1;advance(4);
    const bound=held?.kind==='vinculo'&&!$('depthPad').hidden;
    advance(182);
    return bound&&!held&&$('depthPad').hidden&&PULSO.state().shield===10;
  });
  assert.ok(escaped);
  assert.deepEqual(errors,[]);
});

test('Perder una mano durante la carga no lanza la onda al recuperarla',async t=>{
  const {page,errors}=await openGame(t);
  await installHands(page);
  await page.evaluate(()=>{
    Object.assign(CAL,{hand:'Right',handSide:1,supHand:'Left',done:1});
    hover('arenaCam');
  });
  const safe=await page.evaluate(()=>{
    for(const hand of ['lead','support']){
      pose(54,[444,310],'open','open');
      if(!ONDA.ready)throw Error('No se cargó la onda antes de perder '+hand);
      pose(4,[444,310],hand==='lead'?null:'open',hand==='support'?null:'open');
      pose(6,[775,310],'open','open');
      if(ONDA.amount||ONDA.point||ONDA.cooldown)return false;
    }
    return PULSO.state().pulses===0;
  });
  assert.ok(safe);
  assert.deepEqual(errors,[]);
});

test('Dos dedos pueden acercar a Nyra y repelerla con el doble de fuerza',async t=>{
  const {page,errors}=await openGame(t,{touch:true});
  await page.setViewportSize({width:390,height:844});
  const [x,y]=await page.evaluate(async()=>{
    resize();$('m_avenida').click();await Promise.resolve();advance(5);
    return PULSO.state().rival;
  });
  const client=await page.context().newCDPSession(page);
  const send=(type,touchPoints)=>client.send('Input.dispatchTouchEvent',{type,touchPoints});
  const primary={id:1,x,y};
  const press=async selector=>{
    const rect=await page.locator(selector).boundingBox();
    assert.ok(rect,selector);
    const secondary={id:2,x:rect.x+rect.width/2,y:rect.y+rect.height/2};
    await send('touchStart',[primary,secondary]);
    return secondary;
  };
  await send('touchStart',[primary]);
  await page.evaluate(()=>advance(5));
  const secondary=await press('#depthPad button[data-step="-1"]');
  await page.evaluate(()=>advance(60));
  await send('touchEnd',[secondary]);
  const close=await page.evaluate(()=>[held?.kind,PULSO.state().range,kb.depth]);
  assert.equal(close[0],'vinculo');
  assert.ok(close[1]<6.3,JSON.stringify(close));
  assert.equal(close[2],0);
  await press('#tb button[data-t="2"]');
  await send('touchEnd',[]);
  const end=await page.evaluate(()=>{advance(50);return PULSO.state()});
  assert.equal(end.shield,8);
  assert.ok(end.range>close[1]+2);
  assert.deepEqual(errors,[]);
});

test('Levitación por mirada con calibración, parpadeo, pausa y recuperación del rostro',async t=>{
  const {page,errors}=await openGame(t);
  await installHands(page);
  await page.evaluate(()=>{
    Object.assign(CAL,{hand:'Right',handSide:1,supHand:'Left',done:1});
    window.faceRequests=0;
    CAMARA.open=({face})=>{
      if(!face)throw Error('Detector incorrecto');
      faceRequests++;
      return {
        started:Promise.resolve(true),threaded:true,
        read(video,ts,done){done({look:video.look})},
        close(){window.detectorClosed=true}
      };
    };
    $('libre').click();
    $('gaze').click();
    hover('arenaCam');
  });
  const result=await page.evaluate(()=>{
    let ts=performance.now()+300;
    const video={readyState:3,currentTime:0};
    const feed=(n,eyes=0,pitch=0,blink=false)=>{
      const categories=['Left','Right'].flatMap(side=>[
        {categoryName:'eyeLookUp'+side,score:Math.max(0,eyes)},
        {categoryName:'eyeLookDown'+side,score:Math.max(0,-eyes)},
        {categoryName:'eyeBlink'+side,score:blink?1:0}
      ]);
      const data=Array(16).fill(0);
      data[9]=pitch;
      video.look=eyes===null?null:CAMARA.gaze({
        faceBlendshapes:[{categories}],facialTransformationMatrixes:[{data}]
      });
      for(let i=0;i<n;i++){
        ts+=110;
        video.currentTime+=.11;
        VUELO.read(video,ts);
      }
    };
    feed(10);
    feed(3,.4);feed(2,.5,0,true);feed(7,.4);feed(1);
    advance(15);
    const safe=VUELO.height===0;
    feed(6,.37);
    advance(22);
    const rising=VUELO.height;
    feed(7,null);
    feed(7,-.5);
    advance(100);
    const top=VUELO.height;
    feed(2);feed(3,-.4);
    pauseGame();
    const center=!$('centerGaze').hidden;
    $('centerGaze').click();
    feed(10,0,.04);
    feed(6,-.38,.04);
    pose(140,[505,320]);
    const landed=VUELO.height;
    feed(2,0,.04);feed(7,.01,.29);advance(42);
    const nod=VUELO.height;
    pauseGame();$('bMenu').click();
    return {safe,rising,top,landed,nod,center,faceRequests,closed:window.detectorClosed,
      reset:cam.position.y,state};
  });
  assert.ok(result.safe&&result.center&&result.rising>0&&result.rising<4,JSON.stringify(result));
  assert.equal(result.top,4);
  assert.equal(result.landed,0);
  assert.ok(result.nod>2&&result.closed&&result.faceRequests===1);
  assert.equal(result.reset,1.6);
  assert.equal(result.state,'menu');
  assert.deepEqual(errors,[]);
});

test('Cambiar de altura esquiva una esfera, la siguiente se dirige a la nueva altura',async t=>{
  const {page,errors}=await openGame(t);
  await page.evaluate(()=>$('m_avenida').click());
  await page.evaluate(()=>advance(155));
  assert.equal(await page.evaluate(()=>PULSO.state().phase),'incoming');
  await page.keyboard.press('l');
  const dodge=await page.evaluate(()=>{
    advance(180);
    const d=PULSO.state();
    const [x,y]=d.rival;
    return {height:cam.position.y,hp:P.hp,rival:PULSO.rivalAt(x,y)?.kind,points:d.points,evades:d.evades};
  });
  assert.deepEqual(dodge,{height:5.6,hp:100,rival:'vinculo',points:100,evades:1});
  const next=await page.evaluate(()=>{
    advance(115);
    const {sphere,aimHeight}=PULSO.state();
    advance(170);
    return {hp:P.hp,aimHeight,sphere,evades:PULSO.state().evades};
  });
  assert.equal(next.hp,75);
  assert.equal(next.aimHeight,5.6);
  assert.equal(next.evades,1);
  assert.ok(next.sphere[0]>0&&next.sphere[0]<1024&&next.sphere[1]>0&&next.sphere[1]<670);
  assert.deepEqual(errors,[]);
});

test('Vuelo opcional con la mano, sin modelo facial, y sin cambiar los otros modos',async t=>{
  const {page,errors}=await openGame(t);
  await installHands(page);
  await page.evaluate(()=>{
    Object.assign(CAL,{hand:'Right',handSide:1,supHand:'Left',done:1});
    window.calls=0;
    CAMARA.open=()=>{calls++;throw Error('No se debe cargar el rostro')};
    $('libre').click();
    hover('arenaCam');
  });
  const airborne=await page.evaluate(()=>{
    pose(5,[480,300]);
    hover('flightButton');
    pose(110,[480,300]);
    const can=objs.find(o=>o.kind==='avLata'),xy=toScreen(can.p);
    pose(28,xy);pose(15,xy,'fist');
    return {height:VUELO.height,calls,held:held===can,xy};
  });
  assert.ok(airborne.height>3.9&&airborne.held&&airborne.calls===0,JSON.stringify(airborne));
  await page.evaluate(()=>{pauseGame();$('bMenu').click();$('tormenta').click()});
  assert.equal(await page.isVisible('#gazeOption'),false);
  await page.evaluate(()=>$('m_avenida').click());
  await page.keyboard.press('l');
  assert.equal(await page.isVisible('#flightButton'),false);
  assert.equal(await page.evaluate(()=>{advance(65);return cam.position.y}),1.6);
  assert.deepEqual(errors,[]);
});

test('Si falta el detector facial, se mantiene la cámara de manos y funciona el botón',async t=>{
  const {page,errors}=await openGame(t,{touch:true});
  await installHands(page);
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>{
    resize();
    Object.assign(CAL,{hand:'Right',handSide:1,supHand:'Left',done:1});
    CAMARA.open=()=>({started:Promise.reject(Error('Sin conexión')),close(){}});
    $('gaze').click();$('arenaCam').click();
  });
  assert.match(await page.textContent('#gazeStatus'),/Sin lectura facial/);
  await page.tap('#flightButton',{force:true});
  const result=await page.evaluate(()=>{
    pose(70,[210,340]);
    return {useCam,height:VUELO.height,active:VUELO.active};
  });
  assert.ok(result.useCam&&result.height>3.6&&!result.active,JSON.stringify(result));
  assert.deepEqual(errors,[]);
});

test('El coche desplaza agua al caer, se agrieta al chocar y se restaura al reiniciar',async t=>{
  const {page,errors}=await openGame(t);
  await page.evaluate(()=>{ $('libre').click();$('m_avenida').click(); });
  const result=await page.evaluate(()=>{
    advance(10);
    const car=objs.find(o=>o.kind==='coche');
    const crack=car.m.getObjectByName('Parabrisas agrietado');
    const shock=S.getObjectByName('Ondas de impacto');
    const intact=!crack.visible&&!shock.visible;
    car.rb.setTranslation({x:0,y:7,z:-9},true);
    car.rb.setLinvel({x:0,y:-8,z:0},true);
    advance(45);
    const impact=shock.visible&&S.getObjectByName('Agua desplazada').visible;
    advance(160);
    const quiet=!shock.visible;
    return {intact,impact,quiet,damage:crack.visible};
  });
  assert.deepEqual(result,{intact:true,impact:true,quiet:true,damage:true});
  await page.evaluate(()=>{pauseGame();$('againPause').click()});
  assert.ok(await page.evaluate(()=>{
    advance(2);
    return !objs.find(o=>o.kind==='coche').m.getObjectByName('Parabrisas agrietado').visible
      &&S.children.filter(m=>m.name==='Contacto con el suelo').length===1;
  }));
  assert.deepEqual(errors,[]);
});

test('Abrir la derecha durante el alto conserva el impulso sin cargar una onda',async t=>{
  const {page,errors}=await openGame(t);
  await installHands(page);
  await page.evaluate(()=>{
    Object.assign(CAL,{hand:'Right',handSide:1,supHand:'Left',done:1});
    hover('libre');hover('arenaCam');
  });
  const result=await page.evaluate(()=>{
    const can=objs.find(o=>o.kind==='avLata'),xy=toScreen(can.p),near=[395,310];
    pose(22,xy,'open',null);
    pose(12,xy,'fist',null);
    if(held!==can)throw Error('Faltó agarrar la lata con la derecha');
    pose(39,near,'fist','indexUp');
    const paused=!!stopOn;
    pose(5,near,'open','indexUp');
    const position=can.p.clone();
    pose(52,near,'open','indexUp');
    const frozen=!!stopOn&&can.rb.isFixed()&&position.equals(can.p);
    const wave=ONDA.amount;
    pose(15,near,'open','relaxed');
    return {paused,frozen,wave,resumed:!stopOn&&can.p.z<position.z-.5,throws:AVENIDA.state().throws};
  });
  assert.deepEqual(result,{paused:true,frozen:true,wave:0,resumed:true,throws:1});
  assert.deepEqual(errors,[]);
});

test('Perder la derecha y recuperarla abierta no lanza el objeto',async t=>{
  const {page,errors}=await openGame(t);
  await installHands(page);
  await page.evaluate(()=>{
    Object.assign(CAL,{hand:'Right',handSide:1,supHand:'Left',done:1});
    hover('libre');hover('arenaCam');
  });
  const result=await page.evaluate(()=>{
    for(const [i,gap] of [3,23].entries()){
      const can=objs.filter(o=>o.kind==='avLata')[i],xy=toScreen(can.p);
      pose(35,xy,'open',null);
      pose(12,xy,'fist',null);
      if(held!==can)throw Error('Faltó el agarre');
      pose(1,xy,'open',null);
      pose(gap,null,null,null);
      pose(15,xy,'open',null);
      if(held)throw Error('El agarre sigue activo');
    }
    return [AVENIDA.state().throws,PULSO.state().total];
  });
  assert.deepEqual(result,[0,0]);
  assert.deepEqual(errors,[]);
});

test('Solo el índice izquierdo hacia arriba detiene el tiempo al alternar con la carga',async t=>{
  const {page,errors}=await openGame(t);
  await installHands(page);
  await page.evaluate(()=>{
    Object.assign(CAL,{hand:'Right',handSide:1,supHand:'Left',done:1});
    hover('libre');hover('arenaCam');
  });
  const result=await page.evaluate(()=>{
    const far=[780,310],near=[444,310];
    for(const left of ['open','relaxed','sideways','middle','fist']){
      pose(28,far,'open',left);
      if(stopOn||ONDA.amount)throw Error('Activación involuntaria con '+left);
    }
    pose(4,far,'open','indexUp');
    advance(25);
    if(stopOn)throw Error('Una lectura antigua completó el gesto');
    pose(30,far,'open','open');
    if(stopOn)throw Error('Dos palmas separadas no deben detener el tiempo');
    pose(52,near,'open','open');
    const ready=ONDA.ready&&!stopOn;
    pose(25,near,'open','indexUp');
    const frozen=!!stopOn&&!ONDA.amount&&!ONDA.cast;
    pose(1,near,'open','open');
    const resumed=!stopOn;
    pose(45,near,'open','open');
    const charging=ONDA.ready&&!stopOn;
    pose(10,far,'open','open');
    const wave=!!ONDA.cast&&!stopOn;
    pose(25,far,'open','indexUp');
    const independent=!!stopOn;
    pose(1,far,'open',null);
    return {ready,frozen,resumed,charging,wave,independent,lost:!stopOn};
  });
  assert.deepEqual(result,{ready:true,frozen:true,resumed:true,charging:true,wave:true,independent:true,lost:true});
  assert.deepEqual(errors,[]);
});

async function startChallenge(page){
  await page.evaluate(async()=>{
    $('reto').click();
    $('m_avenida').click();
    await AVENIDA.ready;
    advance(3);
    if(!PULSO.timed||useCam||state!=='play')throw Error('No arrancó el reto sin cámara');
    window.untilPhase=phase=>{
      for(let i=0;i<480&&state==='play'&&PULSO.state().phase!==phase;i++)advance(1);
      if(PULSO.state().phase!==phase)throw Error('No se llegó a '+phase+': '+JSON.stringify(PULSO.state()));
    };
  });
}

test('Reto · el alto parcial suelta la ráfaga, el completo la deja caer y la pausa conserva el reloj',async t=>{
  const {page,errors}=await openGame(t);
  await startChallenge(page);
  await page.evaluate(()=>{untilPhase('volley');advance(55)});
  await page.keyboard.down('Space');
  const stopped=await page.evaluate(()=>{
    advance(1);
    const before=PULSO.state();
    advance(10);
    const after=PULSO.state();
    return [stopOn,before.bullets.length,JSON.stringify(before.bullets)===JSON.stringify(after.bullets),
      before.remaining===after.remaining,after.stops];
  });
  assert.deepEqual(stopped,[1,5,true,true,0]);
  await page.keyboard.up('Space');
  await page.evaluate(()=>{
    const before=PULSO.state().bullets[2][2];
    advance(10);
    if(stopOn||PULSO.state().bullets[2][2]<=before)throw Error('Las balas debían seguir en vuelo');
  });
  await page.keyboard.down('Space');
  const frozen=await page.evaluate(()=>{
    advance(40);
    const previous=PULSO.state();
    advance(25);
    return [previous.stops,previous.bullets.length,previous.points,JSON.stringify(previous.bullets)===JSON.stringify(PULSO.state().bullets)];
  });
  assert.deepEqual(frozen,[5,5,150,true]);
  await page.keyboard.up('Space');
  const end=await page.evaluate(()=>{
    const y=PULSO.state().bullets[2][1];
    advance(10);
    const falls=PULSO.state().bullets[2][1]<y;
    advance(60);
    const before=PULSO.state();
    pauseGame();advance(120);
    const paused=before.remaining===PULSO.state().remaining;
    resumeGame();advance(5);
    return [falls,paused,before.bullets.length,before.stops,P.hp,PULSO.state().remaining<before.remaining];
  });
  assert.deepEqual(end,[true,true,0,5,100,true]);
  assert.deepEqual(errors,[]);
});

test('Reto · clic, C y lanzamiento conservan la masa, deforman sólo el coche elegido y reinician sin daño',async t=>{
  const {page,errors}=await openGame(t);
  await startChallenge(page);
  const [x,y]=await page.evaluate(()=>{
    window.cars=objs.filter(o=>o.kind==='coche');
    window.car=cars[0];
    window.original=car.rb.mass();
    return toScreen(car.p);
  });
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.evaluate(()=>advance(12));
  await page.keyboard.down('c');
  const result=await page.evaluate(()=>{
    advance(34);
    const hood=car.m.children[0].geometry.attributes.position;
    const partial=hood.array.slice();
    advance(14);
    const progressive=hood.array.some((v,i)=>Math.abs(partial[i]-v)>.001);
    const status=PULSO.state();
    return {progressive,right:held===car,damaged:car.crushed,crack:car.m.getObjectByName('Parabrisas agrietado').visible,
      height:car.m.scale.y,shape:car.rb.collider(0).halfExtents().y,unique:car.m.children[0].geometry!==cars[1].m.children[0].geometry,
      intact:cars[1].m.scale.y===1,weight:Math.abs(car.rb.mass()-original)<.1,crushes:status.crushes};
  });
  assert.ok(result.right&&result.damaged&&result.crack&&result.height<.5&&result.shape<.34&&result.unique&&result.intact&&result.weight&&result.crushes===1,JSON.stringify(result));
  assert.ok(result.progressive);
  await page.keyboard.up('c');
  await page.keyboard.press('2');
  await page.mouse.up();
  const hit=await page.evaluate(()=>{advance(90);return [held===null,AVENIDA.state().throws,PULSO.state().shield]});
  assert.deepEqual(hit,[true,1,6]);
  await page.evaluate(async()=>{pauseGame();$('againPause').click();await AVENIDA.ready;advance(5)});
  assert.equal(await page.evaluate(()=>objs.filter(o=>o.kind==='coche').every(o=>!o.crushed&&o.m.scale.y===1)&&PULSO.state().crushes===0),true);
  assert.deepEqual(errors,[]);
});

test('Reto · la onda corta se anula, el choque parcial empata y la carga completa rebota una sola vez',async t=>{
  const {page,errors}=await openGame(t);
  await startChallenge(page);
  const match=await page.evaluate(()=>{
    kb.q=1;advance(20);kb.q=0;advance(1);
    const abort=!ONDA.cooldown&&!ONDA.amount&&P.st===100;
    P.st=5;kb.q=1;advance(24);
    const low=!ONDA.amount&&!ONDA.cast;
    kb.q=0;P.st=100;
    untilPhase('volley');$('laneLeft').click();untilPhase('incoming');
    kb.q=1;advance(46);kb.q=0;advance(1);
    const cost=P.st,delay=ONDA.cooldown;
    untilPhase('clash');
    const first=PULSO.state();
    const contact=ONDA.point.distanceTo(S.getObjectByName('Esfera de Nyra').position);
    kb.q=1;advance(65);kb.q=0;
    const recovery=!ONDA.amount&&!ONDA.cast&&ONDA.cooldown>0;
    const tie=PULSO.state();
    untilPhase('incoming');
    while(ONDA.cooldown>0)advance(1);
    kb.q=1;advance(87);kb.q=0;advance(1);
    untilPhase('clash');
    const clash=PULSO.state();
    advance(83);
    return {abort,low,cost,delay,first,contact,recovery,tie,clash,final:PULSO.state(),hp:P.hp};
  });
  assert.ok(match.abort&&match.low&&match.recovery,JSON.stringify(match));
  assert.ok(match.cost>=68&&match.cost<69&&match.delay>2);
  assert.equal(match.first.clashes,1);
  assert.ok(match.contact<1,match.contact);
  assert.equal(match.tie.shield,10);
  assert.equal(match.tie.wonClashes,0);
  assert.equal(match.clash.clashPower,1);
  assert.equal(match.final.shield,7);
  assert.equal(match.final.wonClashes,1);
  assert.equal(match.final.pulses,2);
  assert.equal(match.hp,100);
  assert.deepEqual(errors,[]);
});

test('Reto · dedos simulados, cruce, puño previo, pérdida de señal, aplastar y abrir sin cargar por accidente',async t=>{
  const {page,errors}=await openGame(t);
  await installHands(page);
  await page.evaluate(()=>{
    Object.assign(CAL,{hand:'Right',handSide:1,supHand:'Left',done:1});
    $('reto').click();hover('arenaCam');
  });
  const result=await page.evaluate(()=>{
    const barrel=objs.find(o=>o.kind==='barril'),p=toScreen(barrel.p);
    pose(20,p,'open','fist');pose(36,p,'fist','fist');
    const separate=held===barrel&&!barrel.crushed&&!stopOn;
    pose(7,p,'fist','open');pose(15,p,'fist','fist');
    pose(6,p,'fist',null);pose(32,p,'fist','fist');
    const noSignal=held===barrel&&!barrel.crushed;
    pose(15,[110,310],'fist','open');
    const crossed=H.raw.lab==='Right'&&H.offRaw.lab==='Left'&&H.raw.x<H.offRaw.x&&held===barrel;
    pose(7,[444,310],'fist','open');pose(52,[444,310],'fist','fist');
    const crushed=held===barrel&&barrel.crushed&&barrel.m.scale.y<.4&&barrel.rb.collider(0).halfHeight()<.2;
    pose(8,[444,310],'fist','open');pose(48,[444,310],'open','open');
    const release=!held&&!ONDA.amount&&!ONDA.cast&&!stopOn&&AVENIDA.state().throws===1;
    return {separate,noSignal,crossed,crushed,release,count:PULSO.state().crushes};
  });
  assert.deepEqual(result,{separate:true,noSignal:true,crossed:true,crushed:true,release:true,count:1});
  assert.deepEqual(errors,[]);
});

test('Reto · victoria, resumen, revancha limpia y derrota sin cámara',async t=>{
  const {page,errors}=await openGame(t);
  await startChallenge(page);
  const result=await page.evaluate(()=>{
    for(let turn=0;turn<9&&state==='play';turn++){
      for(let i=0;i<120&&PULSO.state().phase==='charge';i++)advance(1,24);
      const phase=PULSO.state().phase;
      if(phase==='volley'){
        kb[' ']=1;advance(15,24);kb[' ']=0;advance(2,24);
      }else if(phase==='incoming'){
        kb.q=1;advance(39,24);kb.q=0;advance(36,24);
      }
    }
    advance(50,24);
    return [state,$('endT').textContent,$('endP').textContent,localStorage.getItem('mente.reto.record.v1')];
  });
  assert.equal(result[0],'end',JSON.stringify(result));
  assert.equal(result[1],'Escudo roto');
  assert.match(result[2],/Balas detenidas 10/);
  assert.match(result[2],/Choques ganados 4 de 4/);
  assert.ok(Number(result[3])>0);
  const replay=await page.evaluate(async()=>{
    $('again').click();await AVENIDA.ready;advance(2);
    const d=PULSO.state();
    advance(660,24);
    return [d.points,d.shield,d.clashes,d.stops,state,$('endT').textContent];
  });
  assert.deepEqual(replay,[0,10,0,0,'end','Nyra ganó el duelo']);
  assert.deepEqual(errors,[]);
});

async function startCity(page){
  await page.evaluate(async()=>{
    $('ciudad').click();$('m_avenida').click();
    await AVENIDA.ready;advance(3);
    if(!PULSO.city||state!=='play')throw Error(AVENIDA.state().error||'Ciudad no arrancó');
    window.walk=(key,n,hz=30)=>{kb[key]=1;advance(n,hz);kb[key]=0;advance(1)};
  });
}

test('Ciudad · el taxi frena ante un obstáculo, vuelve a arrancar y gira en el cruce',async t=>{
  const {page,errors}=await openGame(t);
  await startCity(page);
  const result=await page.evaluate(()=>{
    const taxi=objs.find(o=>o.kind==='taxi');
    for(const o of objs.filter(o=>o.rescue&&o.name.includes('Cine'))){
      grip(o);walk('c',26);release();
    }
    const barrel=objs.find(o=>o.kind==='barril');
    barrel.rb.setTranslation({x:0,y:.46,z:-5},true);
    advance(140,30);
    const stopped=taxi.p.clone();
    advance(20,30);
    const waiting=taxi.p.distanceTo(stopped)<.02&&stopped.z> -14&&stopped.z< -7;
    barrel.rb.setTranslation({x:-5,y:.46,z:-5},true);
    advance(180,30);
    const east=new V(0,0,1).applyQuaternion(taxi.m.quaternion).x;
    return {waiting,stopped,east,x:taxi.p.x,z:taxi.p.z};
  });
  assert.ok(result.waiting&&result.east>.98&&result.x>10&&Math.abs(result.z)<.1,JSON.stringify(result));
  assert.deepEqual(errors,[]);
});

test('Ciudad · el frente de presión espera durante el alto, empuja una vez y respeta los edificios',async t=>{
  const {page,errors}=await openGame(t);
  await startCity(page);
  const result=await page.evaluate(()=>{
    const box=objs.find(o=>o.kind==='cajon'&&o.p.distanceTo(cam.position)<8);
    const start=box.p.clone();
    const front=ENERGIA.uniforms.frontWave.value;
    ENERGIA.detonate(start.clone().add(new V(-3,0,0)),1);
    kb[' ']=1;advance(14);
    const frozen=front.w===0&&box.p.distanceTo(start)<.01;
    kb[' ']=0;advance(45);
    const moved=box.p.x-start.x;
    advance(40);
    const expired=front.w<0;
    // Aislar el impulso de las colisiones posteriores de Rapier.
    let hits=0;
    const probe={_av:{},p:new V(7,.4,-11),mass:4,r:.3,
      rb:{linvel:()=>new V(),setLinvel:()=>hits++}};
    ENERGIA.detonate(new V(11,.4,-7),1);
    let sprays=0;
    ENERGIA.step(.48,{hit(){sprays++}});ENERGIA.affect(probe);
    const blocked=hits===0;
    probe.p.set(6,.4,-7);
    ENERGIA.affect(probe);ENERGIA.affect(probe);
    pauseGame();$('bMenu').click();
    return {frozen,moved,expired,blocked,hits,sprays,reset:front.w<0};
  });
  assert.ok(result.frozen&&result.moved>.6&&result.expired&&result.blocked&&result.hits===1&&result.sprays>0&&result.reset,JSON.stringify(result));
  assert.deepEqual(errors,[]);
});

test('Reto · WebGL dibuja la carga y las 36 chispas en dos lotes, y el alto congela el choque',async t=>{
  const {page,errors}=await openGame(t);
  await startChallenge(page);
  const result=await page.evaluate(()=>{
    untilPhase('volley');$('laneLeft').click();untilPhase('incoming');
    kb.q=1;advance(87);
    const bands=S.getObjectByName('Corrientes de energía');
    const charge=bands.visible&&ENERGIA.uniforms.pulse.value.w===1;
    R.setPixelRatio(1);R.setSize(256,168,false);R.shadowMap.enabled=false;
    renderWebGL(S,cam);
    kb.q=0;advance(1);untilPhase('clash');
    kb[' ']=1;advance(1);
    const clock=bands.material.uniforms.clock.value;
    const spark=fx.find(f=>f.type==='p'&&f.m.count===12);
    const age=spark.t;
    advance(20);
    const frozen=ONDA.clashing&&clock===bands.material.uniforms.clock.value&&spark.t===age;
    kb[' ']=0;untilPhase('return');
    const batch=fx.filter(f=>f.type==='p');
    // El impacto posterior contra el escudo reutiliza uno de estos lotes.
    const counts=batch.map(f=>f.m.count);
    renderWebGL(S,cam);
    const calls=R.info.render.calls;
    for(const f of batch)f.m.visible=false;
    renderWebGL(S,cam);
    const draws=calls-R.info.render.calls;
    const shock=ENERGIA.uniforms.frontWave.value.w>=0;
    for(const f of batch)f.m.visible=true;
    advance(95);
    const cleared=batch.every(f=>!f.m.parent)&&!bands.visible;
    return {charge,frozen,shock,draws,counts,cleared,gl:R.getContext().getError()};
  });
  assert.deepEqual(result,{charge:true,frozen:true,shock:true,draws:2,counts:[12,24],cleared:true,gl:0});
  assert.deepEqual(errors,[]);
});

async function cityHands(page){
  await installHands(page);
  await page.evaluate(async()=>{
    Object.assign(CAL,{hand:'Right',handSide:1,supHand:'Left',done:1});
    $('ciudad').click();hover('arenaCam');
    await AVENIDA.ready;
  });
}

test('Elementos · índice derecho, conducción entre metales, cruce y prioridad del alto',async t=>{
  const {page,errors}=await openGame(t);
  await cityHands(page);
  const result=await page.evaluate(()=>{
    const cargo=objs.filter(o=>o.rescue&&o.name.includes('Cine'));
    const point=toScreen(cargo[0].p);
    pose(20,point,'open',null);
    pose(1,point,'indexUp',null);advance(23);
    const stale=!ELEMENTOS.firing&&!held;
    pose(36,point,'indexUp',null);
    const on=ELEMENTOS.firing&&!held&&!stopOn&&!H.pinch;
    const chain=cargo.length===2&&cargo.every(o=>o.rb.linvel().y>.1);
    pose(2,[230,310],'indexUp','open',undefined,[800,300]);
    const crossed=!ELEMENTOS.firing&&!held;
    pose(95,point,'indexUp',null);
    const again=ELEMENTOS.firing;
    pose(22,point,'indexUp','indexUp');
    const frozen=!!stopOn&&!ELEMENTOS.firing&&!held;
    pose(12,point,null,null);
    return {stale,on,chain,crossed,again,frozen,lost:!ELEMENTOS.aiming&&!ONDA.busy};
  });
  assert.deepEqual(result,{stale:true,on:true,chain:true,crossed:true,again:true,frozen:true,lost:true});
  assert.deepEqual(errors,[]);
});

test('Elementos · los meteoritos requieren dos puños y descenso rápido, se congelan y se limpian',async t=>{
  const {page,errors}=await openGame(t);
  await cityHands(page);
  const result=await page.evaluate(()=>{
    const fists=(n,y)=>pose(n,[740,y],'fist','fist',undefined,[300,y]);
    const rest=()=>pose(10,[740,340],'open','open',undefined,[300,340]);
    fists(28,130);
    const armed=ELEMENTOS.raised===1&&!held;
    pose(2,[740,130],'fist',null);fists(6,425);
    const lost=!ELEMENTOS.falling&&!ELEMENTOS.raised;
    rest();fists(28,130);
    for(let i=0;i<54;i++)fists(1,130+i*5);
    const slow=!ELEMENTOS.falling&&!ELEMENTOS.cooldown;
    rest();fists(28,130);fists(3,425);
    const cast=ELEMENTOS.falling===5&&P.st>=44.9&&P.st<46&&ELEMENTOS.cooldown>8;
    pose(22,[740,350],'open','indexUp');
    const rock=S.getObjectByName('Meteorito 1');
    const y=rock?.position.y,cool=ELEMENTOS.cooldown;
    pose(34,[740,350],'open','indexUp');
    const frozen=!!stopOn&&!!rock?.visible&&y===rock.position.y&&cool===ELEMENTOS.cooldown;
    rest();advance(160);
    const hit=!stopOn&&!ELEMENTOS.falling&&!rock?.visible&&ELEMENTOS.cooldown>0&&!ONDA.busy;
    $('pauseButton').click();$('bMenu').click();
    return {armed,lost,slow,cast,frozen,hit,reset:!ELEMENTOS.cooldown&&!ELEMENTOS.firing};
  });
  assert.deepEqual(result,{armed:true,lost:true,slow:true,cast:true,frozen:true,hit:true,reset:true});
  assert.deepEqual(errors,[]);
});

test('Elementos · con un objeto en la mano se puede aplastar y lanzar sin invocar otro poder',async t=>{
  const {page,errors}=await openGame(t);
  await cityHands(page);
  const result=await page.evaluate(()=>{
    const o=objs.find(o=>o.rescue&&o.p.x>0),pt=toScreen(o.p);
    pose(18,pt,'open','open');pose(10,pt,'fist','open');
    pose(26,pt,'indexUp','fist');
    const safe=held===o&&!o.crushed&&!ELEMENTOS.firing;
    pose(10,pt,'fist','open');
    pose(43,[740,135],'fist','fist',undefined,[280,135]);
    const crush=held===o&&o.crushed&&!ELEMENTOS.raised;
    pose(6,[740,420],'fist','fist',undefined,[280,420]);
    pose(30,[444,310],'open','open');
    const release=!held&&!ONDA.busy&&!ELEMENTOS.cooldown&&AVENIDA.state().throws===1;
    pose(10,[800,310],'open','open');
    pose(75,[444,310],'open','open');
    const ready=ONDA.ready;
    pose(4,[800,310],'open','open');
    return {safe,crush,release,ready,wave:!!ONDA.cast&&!ELEMENTOS.firing&&!ELEMENTOS.falling};
  });
  assert.deepEqual(result,{safe:true,crush:true,release:true,ready:true,wave:true});
  assert.deepEqual(errors,[]);
});

test('Elementos · Libre respeta la onda y el alto, agota el rayo y permite una segunda lluvia',async t=>{
  const {page,errors}=await openGame(t);
  const result=await page.evaluate(async()=>{
    $('libre').click();$('m_avenida').click();await AVENIDA.ready;advance(3);
    kb.q=kb.r=1;tapKey('m');advance(20);
    const wave=!!ONDA.amount&&!ELEMENTOS.firing&&!ELEMENTOS.falling;
    kb.q=kb.r=0;advance(2);
    kb.f=1;tapKey('m');advance(4);
    const blocked=!!stopOn&&!ELEMENTOS.falling;
    kb.f=0;advance(15);kb.r=1;advance(134);
    const limit=!ELEMENTOS.firing&&ELEMENTOS.recovery>1;
    kb.r=0;tapKey('m');advance(2);
    const first=ELEMENTOS.falling===5;
    advance(290,30);tapKey('m');advance(2);
    const next=ELEMENTOS.falling===5&&ELEMENTOS.cooldown>8&&P.st===100;
    const groups=S.children.filter(o=>o.name==='Rayo y meteoritos').length;
    return {wave,blocked,limit,first,next,groups};
  });
  assert.deepEqual(result,{wave:true,blocked:true,limit:true,first:true,next:true,groups:1});
  assert.deepEqual(errors,[]);
});

test('Elementos · R y M en Reto sin cámara, energía, escudo, recarga y renderizado WebGL',async t=>{
  const {page,errors}=await openGame(t);
  await startChallenge(page);
  await page.evaluate(()=>{P.st=5});
  await page.keyboard.press('m');
  assert.equal(await page.evaluate(()=>{advance(1);return ELEMENTOS.falling}),0);
  await page.evaluate(()=>{P.st=100;H.ok=0});
  await page.keyboard.down('r');
  const ray=await page.evaluate(()=>{
    advance(23);
    R.setSize(256,168,false);R.shadowMap.enabled=false;
    renderWebGL(S,cam);
    return [ELEMENTOS.firing,PULSO.state().shield,P.st<90,R.getContext().getError()];
  });
  assert.deepEqual(ray,[true,9,true,0]);
  await page.keyboard.up('r');
  await page.evaluate(()=>advance(2));
  await page.keyboard.press('m');
  const rain=await page.evaluate(()=>{
    advance(35);
    renderWebGL(S,cam);
    const y=S.getObjectByName('Meteorito 1').position.y;
    const visible=S.getObjectByName('Zona de caída 5').visible;
    P.st=100;tapKey('m');advance(1);
    return [!ELEMENTOS.firing,ELEMENTOS.recovery>0,ELEMENTOS.falling,y>0,visible,P.st,R.getContext().getError()];
  });
  assert.deepEqual(rain,[true,true,5,true,true,100,0]);
  assert.deepEqual(await page.evaluate(()=>{advance(128);return [PULSO.state().shield,ELEMENTOS.falling]}),[6,0]);
  assert.deepEqual(errors,[]);
});

test('Elementos · los botones táctiles se alternan con Lanzar al sujetar un objeto',async t=>{
  const {page,errors}=await openGame(t,{touch:true});
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>resize());
  await startCity(page);
  const client=await page.context().newCDPSession(page);
  async function press(id){
    const r=await page.locator(id).boundingBox();
    assert.ok(r&&r.x>=0&&r.x+r.width<=390&&r.y+r.height<=844&&r.height>=42,id);
    await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+r.width/2,y:r.y+r.height/2,id:1}]});
  }
  const end=()=>client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await press('#rayButton');
  assert.equal(await page.evaluate(()=>{advance(8);return ELEMENTOS.firing}),true);
  await end();
  assert.equal(await page.evaluate(()=>{advance(2);return ELEMENTOS.firing}),false);
  await press('#meteorButton');await end();
  assert.equal(await page.evaluate(()=>{advance(2);return ELEMENTOS.falling}),5);
  await page.evaluate(()=>grip(objs.find(o=>o.rescue)));
  assert.ok(await page.isVisible('#launchButton'));
  assert.ok(await page.isHidden('#rayButton')&&await page.isHidden('#meteorButton'));
  assert.deepEqual(errors,[]);
});

test('Ciudad · caminar, girar y levitar en otra calle, límites y regreso al duelo original',async t=>{
  const {page,errors}=await openGame(t);
  await startCity(page);
  const result=await page.evaluate(()=>{
    const here=cam.position.clone();
    walk('d',90);
    const right=cam.position.x;
    walk('w',100);
    const wall=cam.position.z;
    walk('d',98);
    walk('w',125);
    const street=cam.position.clone();
    walk('arrowleft',29);
    $('flightButton').click();advance(55,30);
    const before=cam.position.clone();
    walk('w',25);
    const travel=before.x-cam.position.x;
    const altitude=cam.position.y;
    const yaw=cam.rotation.y;
    const visible=MANZANAS.clearLine(new V(0,0,0),new V(0,0,-80));
    const hidden=!MANZANAS.clearLine(new V(0,0,0),new V(40,0,-40));
    pauseGame();$('bMenu').click();
    const reset=cam.position.z===0&&cam.position.x===0&&!cam.rotation.y&&$('cityPad').hidden;
    return {here,right,wall,street,altitude,travel,yaw,visible,hidden,reset};
  });
  assert.ok(result.right>18&&result.wall>-8&&result.wall< -6,JSON.stringify(result));
  assert.ok(result.street.x>38&&result.street.z< -32&&result.altitude>5.4&&result.yaw>1.5&&result.travel>5,JSON.stringify(result));
  assert.ok(result.visible&&result.hidden&&result.reset);
  await page.evaluate(async()=>{$('duelo').click();$('m_avenida').click();await AVENIDA.ready;advance(5)});
  assert.ok(await page.evaluate(()=>!PULSO.city&&PULSO.duel&&streetG.visible&&objs.every(o=>!o.rescue)));
  assert.deepEqual(errors,[]);
});

test('Ciudad · V izquierda para conducir con carga en la derecha, alto, aplastar, órbita y un lanzamiento',async t=>{
  const {page,errors}=await openGame(t);
  await installHands(page);
  await page.evaluate(()=>{
    Object.assign(CAL,{hand:'Right',handSide:1,supHand:'Left',done:1});
    $('ciudad').click();hover('arenaCam');
  });
  const result=await page.evaluate(()=>{
    const cargo=objs.find(o=>o.rescue&&o.p.x>0);
    const point=toScreen(cargo.p);
    pose(16,point,'open','open');
    pose(12,point,'fist','open');
    const caught=held===cargo;
    const z=cam.position.z;
    pose(21,point,'fist','relaxed');
    pose(30,point,'fist','relaxed',undefined,[230,123]);
    const moving=cam.position.z<z-2&&held===cargo&&URBE.steering;
    pose(35,point,'fist','fist');
    const safe=!cargo.crushed&&!ONDA.amount&&!stopOn&&!URBE.steering;
    pose(22,point,'fist','indexUp');
    const frozen=!!stopOn&&held===cargo&&!cargo.crushed;
    pose(8,point,'fist','open');
    pose(46,point,'fist','fist');
    const pressed=cargo.crushed&&!stopOn&&PULSO.state().crushes===1&&PULSO.state().orbit>0;
    pose(8,point,'fist','open');pose(33,[444,310],'open','open');
    return {caught,moving,safe,frozen,pressed,released:!held&&!ONDA.amount&&!ONDA.cast,throws:AVENIDA.state().throws};
  });
  assert.deepEqual(result,{caught:true,moving:true,safe:true,frozen:true,pressed:true,released:true,throws:1});
  assert.deepEqual(errors,[]);
});

test('Ciudad · una V incompleta, pérdida de manos y cruce de palmas cancelan sin acciones fantasma',async t=>{
  const {page,errors}=await openGame(t);
  await installHands(page);
  await page.evaluate(()=>{
    Object.assign(CAL,{hand:'Right',handSide:1,supHand:'Left',done:1});
    $('ciudad').click();hover('arenaCam');
  });
  const result=await page.evaluate(()=>{
    const near=[444,310],far=[780,310];
    pose(5,near,'open','relaxed');advance(21);
    const short=!URBE.steering;
    pose(24,far,'open','relaxed');pose(20,far,'open','relaxed',undefined,[390,140]);
    const changed=cam.rotation.y<-.25;
    pose(2,far,'open',null);
    const end=cam.position.clone(),yaw=cam.rotation.y;
    pose(16,far,'open',null);
    const still=end.equals(cam.position)&&yaw===cam.rotation.y&&!URBE.steering;
    pose(70,near,'open','open');
    const charging=ONDA.ready;
    pose(12,[50,310],'open','open',undefined,[800,310]);
    const crossed=!ONDA.cast&&!ONDA.amount&&!ONDA.cooldown;
    pose(60,near,'open','open');pose(5,near,null,'open');
    pose(5,far,'open','open');
    return {short,changed,still,charging,crossed,lost:!ONDA.cast&&!ONDA.amount&&!stopOn&&!held};
  });
  assert.ok(Object.values(result).every(Boolean),JSON.stringify(result));
  assert.deepEqual(errors,[]);
});

test('Ciudad · rescatar, detener la ráfaga en la plaza y ganar un choque tras desplazarse',async t=>{
  const {page,errors}=await openGame(t);
  await startCity(page);
  const result=await page.evaluate(()=>{
    const cargo=objs.filter(o=>o.rescue&&o.p.z>-20);
    for(const o of cargo){grip(o);walk('c',25);release()}
    const taxi=objs.find(o=>o.kind==='taxi');
    const start=taxi.p.z;
    advance(45,30);
    const saved=PULSO.state().saved===1&&taxi.p.z>start;
    kb[' ']=1;advance(5);
    const parked=taxi.p.clone();advance(14);
    const frozen=taxi.p.equals(parked);
    kb[' ']=0;advance(30);
    $('flightButton').click();advance(68,30);
    walk('w',108);
    const z=cam.position.z;
    const until=(phase)=>{
      for(let i=0;i<180&&PULSO.state().phase!==phase;i++)advance(1,30);
      if(PULSO.state().phase!==phase)throw Error('Falta '+phase+' en z='+z+' '+JSON.stringify(PULSO.state()));
    };
    until('volley');walk(' ',25);
    const bullets=PULSO.state().stops;
    until('incoming');walk('q',42);
    until('clash');advance(44,30);
    return {saved,frozen,bullets,z,won:PULSO.state().wonClashes,shield:PULSO.state().shield};
  });
  assert.ok(result.saved&&result.frozen&&result.bullets===5&&result.won===1&&result.shield===6,JSON.stringify(result));
  assert.deepEqual(errors,[]);
});

test('Ciudad · la inclinación y el avance simulados permiten cargar con dos palmas y paran al perder el rostro',async t=>{
  const {page,errors}=await openGame(t);
  await installHands(page);
  await page.evaluate(()=>{
    Object.assign(CAL,{hand:'Right',handSide:1,supHand:'Left',done:1});
    CAMARA.open=()=>({started:Promise.resolve(true),threaded:true,
      read(video,ts,done){done({look:video.look})},close(){}});
    $('ciudad').click();$('gaze').click();hover('arenaCam');
  });
  const outcome=await page.evaluate(()=>{
    const video={readyState:3,currentTime:0};
    let ts=performance.now()+300;
    function feed(n,span,tilt){
      for(let i=0;i<n;i++){
        ts+=110;video.currentTime+=.11;
        video.look=span?{eyes:0,pitch:0,span,roll:tilt}:null;
        VUELO.read(video,ts);
        pose(6,[444,310],'open','open');
      }
    }
    feed(9,.2,0);
    const start=cam.position.clone();
    feed(6,.25,.22);
    const moved=cam.position.distanceTo(start)>2&&cam.rotation.y<-.25;
    const ready=ONDA.ready&&ONDA.amount===1&&!held&&!stopOn;
    feed(1,null,0);
    const p=cam.position.clone(),heading=cam.rotation.y;
    feed(4,.25,.22);
    const stopped=cam.position.equals(p)&&heading===cam.rotation.y;
    pose(6,[780,310],'open','open');
    return [moved,ready,stopped,!!ONDA.cast,VUELO.height];
  });
  assert.deepEqual(outcome,[true,true,true,true,0]);
  assert.deepEqual(errors,[]);
});

test('Ciudad · recorrer una calle transversal, lanzar la onda hacia el este y soltar el botón de giro',async t=>{
  const {page,errors}=await openGame(t,{touch:true});
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>resize());
  await startCity(page);
  const button=page.locator('#cityPad [data-move="arrowright"]');
  const r=await button.boundingBox();
  assert.ok(r&&r.width>=42&&r.height>=42);
  const client=await page.context().newCDPSession(page);
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+r.width/2,y:r.y+r.height/2,id:1}]});
  await page.evaluate(()=>advance(57));
  await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  const result=await page.evaluate(()=>{
    const yaw=cam.rotation.y;
    advance(10);
    const stopped=cam.rotation.y===yaw;
    walk('q',42);advance(10,30);
    return {yaw,stopped,wave:ONDA.point?.toArray(),hp:P.hp};
  });
  assert.ok(result.yaw< -1.5&&result.stopped&&result.wave[0]>8&&Math.abs(result.wave[2]-2)<1&&result.hp===100,JSON.stringify(result));
  assert.deepEqual(errors,[]);
});

test('Ciudad · una partida continua con dos rescates, plaza liberada y exploración después del combate',async t=>{
  const {page,errors}=await openGame(t);
  await startCity(page);
  const result=await page.evaluate(()=>{
    const freeTaxi=zone=>{
      for(const o of objs.filter(o=>o.rescue&&o.name.includes(zone))){
        grip(o);walk('c',26);release();
      }
      advance(20,30);
    };
    freeTaxi('Cine');
    $('flightButton').click();advance(60,30);walk('w',108);
    for(let turn=0;turn<7&&!PULSO.state().cleared;turn++){
      for(let i=0;i<120&&PULSO.state().phase==='charge';i++)advance(1,30);
      if(PULSO.state().phase==='volley')walk(' ',25);
      else if(PULSO.state().phase==='incoming'){walk('q',44);advance(48,30)}
    }
    const plaza=PULSO.state();
    if(!plaza.cleared)throw Error('Combate incompleto '+JSON.stringify(plaza));
    walk('w',166);
    walk('arrowright',57,60);
    $('flightButton').click();advance(70,30);
    freeTaxi('Taller');
    const before=cam.position.clone();
    walk('s',12);
    return {playing:state==='play',saved:PULSO.state().saved,finished:PULSO.state().finished,
      shield:plaza.shield,free:!S.getObjectByName('Nyra')&&cam.position.distanceTo(before)>1,
      lives:P.hp};
  });
  assert.deepEqual(result,{playing:true,saved:2,finished:true,shield:0,free:true,lives:100});
  assert.deepEqual(errors,[]);
});

async function bridgeGame(page){
  await page.evaluate(async()=>{
    $('puente').click();$('m_avenida').click();await AVENIDA.ready;
    advance(5);
    if(!PULSO.bridge||state!=='play')throw Error(AVENIDA.state().error||'Puente no inició');
    window.parts=objs.filter(o=>o.pieza);
    window.socket=i=>toScreen(new V().fromArray(PUENTE.state().slots[i].position));
    window.fit=(i,d)=>{
      grip(parts[i]);
      [H.x,H.y]=socket(d);advance(16,30);
      release();advance(30,30);
    };
  });
}

test('Puente · una sección sin apoyo cae y se puede construir hasta superar la prueba de carga',async t=>{
  const {page,errors}=await openGame(t);
  await bridgeGame(page);
  const result=await page.evaluate(()=>{
    fit(2,2);
    const dropped=parts[2].pieza.phase==='falling'&&parts[2].p.y<2&&PUENTE.state().falls===1;
    advance(68,30);
    const repaired=parts[2].pieza.phase==='stock'&&parts[2].p.distanceTo(parts[2].pieza.home)<.03;
    fit(0,1);fit(1,0);fit(4,2);fit(2,3);fit(3,4);
    const all=PUENTE.state().stable===5&&parts.every(o=>o.rb.isDynamic()&&!o.rb.collider(0).isSensor());
    advance(60,30);
    const crossing=PUENTE.state().crossing;
    $('pauseButton').click();advance(30);
    const paused=PUENTE.state().crossing===crossing&&crossing>0;
    $('resume').click();advance(180,30);
    return {dropped,repaired,all,paused,state,done:$('endT').textContent,stats:$('endP').textContent,bodies:AVENIDA.state().rapierBodyCount};
  });
  assert.ok(result.dropped&&result.repaired&&result.all&&result.paused,JSON.stringify(result));
  assert.equal(result.state,'end');
  assert.equal(result.bodies,0);
  assert.match(result.done,/Puente en servicio/);
  assert.match(result.stats,/Caídas 1/);
  await page.evaluate(()=>{$('again').click()});
  const fresh=await page.evaluate(()=>{
    advance(5);
    const report=PUENTE.state();
    const n=S.children.filter(m=>m.name==='Obra del paso elevado').length;
    $('pauseButton').click();$('bMenu').click();
    return [n,report.falls,report.stable,!!S.getObjectByName('Obra del paso elevado'),cam.fov,cam.position.y];
  });
  assert.deepEqual(fresh,[1,0,0,false,68,1.6]);
  assert.deepEqual(errors,[]);
});

test('Puente · quitar un pilar derriba sólo sus dos tramos y conserva el otro extremo',async t=>{
  const {page,errors}=await openGame(t);
  await bridgeGame(page);
  const result=await page.evaluate(()=>{
    for(let i=0;i<5;i++)fit(i,i);
    advance(37,30);
    const before=PUENTE.state();
    grip(parts[0]);H.x=181;H.y=155;advance(17,30);
    release();advance(108,30);
    const damaged=PUENTE.state();
    fit(0,0);fit(2,2);fit(3,3);advance(186,30);
    return {before:before.stable,began:before.crossing>0,phases:damaged.slots.map(s=>s.phase),
      end:state,checks:$('endP').textContent};
  });
  assert.equal(result.before,5);
  assert.ok(result.began);
  assert.deepEqual(result.phases,['empty','placed','empty','empty','placed']);
  assert.equal(result.end,'end');
  assert.match(result.checks,/Pruebas de carga 2/);
  assert.deepEqual(errors,[]);
});

test('Puente · cinco piezas sólo con la derecha, sin lanzar ni activar poderes de combate',async t=>{
  const {page,errors}=await openGame(t);
  await installHands(page);
  await page.evaluate(async()=>{
    Object.assign(CAL,{hand:'Right',handSide:1,supHand:'Left',done:1});
    $('puente').click();hover('arenaCam');await AVENIDA.ready;
  });
  const result=await page.evaluate(()=>{
    for(let i=0;i<5;i++){
      const piece=objs[i],from=toScreen(piece.p);
      const to=toScreen(new V().fromArray(PUENTE.state().slots[i].position));
      pose(23,from,'open',null);pose(11,from,'fist',null);
      if(held!==piece)throw Error('Falló el agarre de '+i);
      pose(36,to,'fist',null);pose(55,to,'open',null);
      if(held||PUENTE.state().stable!==i+1)throw Error('Pieza '+i+' '+JSON.stringify(PUENTE.state()));
    }
    const clean=!ONDA.busy&&!stopOn&&!ELEMENTOS.firing&&!ELEMENTOS.falling&&AVENIDA.state().throws===0;
    pose(375,[790,470],'open',null);
    return [clean,state,$('endT').textContent];
  });
  assert.deepEqual(result,[true,'end','¡Puente en servicio!']);
  assert.deepEqual(errors,[]);
});

test('Puente · en vertical se arrastra con un dedo, sin controles de combate ni de profundidad',async t=>{
  const {page,errors}=await openGame(t,{touch:true});
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>resize());await bridgeGame(page);
  const client=await page.context().newCDPSession(page);
  const [from,to]=await page.evaluate(()=>[toScreen(parts[1].p),socket(1)]);
  const event=(type,p)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:p?[{x:p[0],y:p[1],id:1}]:[]});
  await event('touchStart',from);
  assert.ok(await page.evaluate(()=>{advance(5);return held===parts[1]}));
  assert.ok(await page.isHidden('#tb')&&await page.isHidden('#depthPad'));
  await event('touchMove',to);await page.evaluate(()=>advance(34));
  await event('touchEnd');
  assert.equal(await page.evaluate(()=>{advance(65);return PUENTE.state().stable}),1);
  assert.deepEqual(errors,[]);
});

test('Taller · objetos de obra y pelota en Libre y Ciudad, estela al mover y recogida al soltar',async t=>{
  const {page,errors}=await openGame(t);
  for(const id of ['libre','ciudad']){
    await page.evaluate(id=>{$(id).click();$('m_avenida').click()},id);
    const result=await page.evaluate(()=>{
      advance(10);
      const added=objs.filter(o=>o.util);
      const o=added.find(o=>o.kind==='carrete');
      grip(o);H.x=innerWidth*.59;H.y=innerHeight*.29;advance(10);
      const trail=S.getObjectByName('Estela de telequinesis');
      const motion=trail.visible&&o.p.y>o.hh&&MOVIMIENTO.wrist.length()>.02;
      release();advance(32);
      const fade=!trail.visible;
      $('pauseButton').click();$('bMenu').click();
      return {count:added.length,kinds:new Set(added.map(o=>o.kind)).size,motion,fade};
    });
    assert.deepEqual(result,{count:id==='ciudad'?22:11,kinds:6,motion:true,fade:true});
  }
  assert.deepEqual(errors,[]);
});
