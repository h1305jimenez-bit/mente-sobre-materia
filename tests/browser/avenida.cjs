// Ejecutar con Node y Playwright. Ver README.md.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');

async function openGame(t) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--enable-unsafe-swiftshader']
  });
  t.after(() => browser.close());
  const page = await browser.newPage({viewport:{width:1024,height:670}});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

  // Entregar solo los archivos del juego, incluso al cargar el módulo de Rapier.
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(__dirname, '..', '..', url.pathname);
    return route.fulfill({path:file, ...(file.endsWith('.mjs') ? {contentType:'text/javascript'} : {})});
  });
  await page.addInitScript(() => { window.requestAnimationFrame = () => {}; });
  await page.goto('http://localhost/index.html', {timeout:90000});
  await page.evaluate(async () => {
    await AVENIDA.ready;
    // Avanzar el reloj explícitamente, conservando la proyección 3D y la física real.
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
  await page.evaluate(() => $('m_avenida').click());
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

test('Dos manos permiten calibrar, jugar, pausar, reiniciar y salir sin pulsar teclas', async t => {
  const {page, errors} = await openGame(t);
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
        const bent=pose==='fist'||(pose==='relaxed'&&i>=13);
        points[i+3]={x:x+dx,y:y+(bent?.012:-.10)};
      }
      return points;
    };
    window.pose = (count,point,lead='open',other='relaxed') => {
      for(let i=0;i<count;i++){
        const hands=[];
        if(lead)hands.push(['Right',hand(point,lead)]);
        if(other)hands.push(['Left',hand([230,310],other)]);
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
    pose(30,[600,260],'fist','open');
    const other=objs.find(o=>o.kind==='avBotella');
    const fixed=other.p.clone(),start=held.p.clone();
    pose(36,[380,160],'fist','open');
    return !!stopOn && other.rb.isFixed() && fixed.equals(other.p) && held.p.distanceTo(start)>.5;
  }),true);
  assert.equal(await page.evaluate(() => {
    pose(35,[380,160],'fist','fist');
    return !held && !stopOn && AVENIDA.state().throws===1;
  }),true,'Un puño sostenido solo lanza una vez');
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
    pose(10,point);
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
    const letGo=p=>pose(10,p);
    const send=p=>pose(18,p,'fist','fist');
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
    pose(28,[440,300],'open','open');
    const z=car.p.z;
    pose(65,[440,300],'open','open');
    if(!stopOn||car.p.z!==z)throw Error('La patrulla avanzó durante el alto');
    pose(150,[440,300],'open','open');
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
