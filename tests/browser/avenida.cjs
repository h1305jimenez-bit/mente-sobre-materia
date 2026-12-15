// Ejecutar con Node y Playwright. Ver README.md.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');

test('La avenida se puede completar, salir y volver a jugar sin sensores', async t => {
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
  await page.goto('http://localhost/duelo.html', {timeout:90000});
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
    $('m_avenida').click();
  });
  const status = () => page.evaluate(() => AVENIDA.state());
  const initial = await status();
  assert.equal(initial.stage, 1);
  assert.ok(initial.dynamicBodyCount > 0);
  assert.ok(await page.isVisible('#bMenu'));
  assert.ok(await page.isVisible('#arenaPowers'));
  assert.equal(await page.evaluate(() => !!(useCam || voiceOn)), false);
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
    for (const officer of objs.filter(o => o.cop)) officer.cop.unarmed = true;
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
    grip(tree); release();
    // Fijar la postura inicial para no depender del rebote aleatorio del tronco.
    tree.rb.setTranslation({x:0,y:2,z:-25},true);
    tree.rb.setRotation({x:0,y:0,z:Math.SQRT1_2,w:Math.SQRT1_2},true);
    advance(3);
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
  await page.evaluate(() => $('bMenu').click());
  assert.equal((await status()).active, false);
  assert.ok(await page.isVisible('#menu'));
  assert.deepEqual(errors, []);
});
