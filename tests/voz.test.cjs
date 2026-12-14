const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function mic() {
  const commands = [], messages = [], sessions = [];
  const window = {SpeechRecognition: class {
    constructor() { sessions.push(this); }
    start() { this.onstart(); }
    abort() {}
  }};
  vm.runInNewContext(readFileSync(path.join(__dirname, '../voice-control.js'), 'utf8'), {window});
  const voice = window.createGameVoice({
    onStatus: (active, text) => messages.push([active, text]),
    onCommand: power => commands.push(power),
    onUnknown: () => {}
  });
  voice.toggle();
  return {voice, commands, messages, sessions};
}

function result(text, isFinal = true) {
  return Object.assign([{transcript:text}], {isFinal});
}

test('solo una orden completa y definitiva activa el poder, una vez por resultado', () => {
  const {sessions, commands} = mic();
  const rec = sessions[0];
  const results = [result('no digas lanza'), result('¡Lánzalo!', false)];
  rec.onresult({resultIndex:0, results});
  assert.deepEqual(commands, []);
  results[1].isFinal = true;
  rec.onresult({resultIndex:1, results});
  rec.onresult({resultIndex:0, results});
  assert.deepEqual(commands, ['throw']);
});

test('detener y reactivar invalida los eventos de la sesión antigua', () => {
  const {voice, sessions, commands, messages} = mic();
  const old = sessions[0];
  voice.stop();
  voice.toggle();
  old.onend();
  old.onresult({resultIndex:0, results:[result('espada')]});
  assert.equal(messages.at(-1)[0], true);
  sessions[1].onresult({resultIndex:0, results:[result('disco'), result('mano libre')]});
  assert.deepEqual(commands, ['disc','freeHand']);
});

test('un permiso denegado permite reintentar y conserva el motivo en pantalla', () => {
  const {voice, sessions, messages} = mic();
  sessions[0].onerror({error:'not-allowed'});
  sessions[0].onend();
  assert.equal(messages.at(-1)[0], false);
  assert.match(messages.at(-1)[1], /Permite el micrófono/);
  voice.toggle();
  assert.equal(sessions.length, 2);
});
