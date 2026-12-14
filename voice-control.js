/* Spanish speech input. Only a final, complete command may cast a power. */
window.createGameVoice = function ({onStatus, onCommand, onUnknown}) {
  const commands = {
    blade: ['espada','activa la espada'], disc: ['disco','activa el disco'], freeHand: ['mano libre','guardar arma'], strike: ['activar','ataca'],
    throw: ['lanza', 'lanza el disco', 'lánzalo', 'arroja', 'avienta'],
    pull: ['atrae', 'atráelo', 'jala'], push: ['empuja', 'empújalo'],
    stop: ['alto', 'detén', 'detente'], levitate: ['levita', 'levita todo', 'levanta', 'eleva'],
    fly: ['vuela', 'volar'], land: ['aterriza'], slow: ['tiempo lento', 'cámara lenta', 'detén el tiempo', 'concentración'],
    normal: ['tiempo normal','reanuda el tiempo'], crush: ['aplasta', 'aplástalo'], drop: ['suelta', 'suéltalo'],
    vision: ['visión', 'visión mental'], forget: ['olvida'], confuse: ['confunde'], control: ['controla']
  };
  const normalize = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[¡!¿?.,]/g, ' ').trim().replace(/\s+/g, ' ');
  const lookup = new Map();
  for (const [power, aliases] of Object.entries(commands)) {
    for (const alias of aliases) lookup.set(normalize(alias), power);
  }
  const errors = {
    'not-allowed': 'Permite el micrófono en tu navegador y vuelve a activarlo.',
    'service-not-allowed': 'El navegador bloqueó el servicio de voz.',
    'audio-capture': 'No se encontró un micrófono.',
    'network': 'Se perdió la conexión con el reconocimiento de voz.',
    'language-not-supported': 'Este navegador no reconoce voz en español.'
  };
  let current = null;
  function stop(message = 'Micrófono apagado.') {
    const previous = current;
    current = null;
    if (previous) {
      try { previous.abort(); } catch { /* The browser may have already ended this session. */ }
    }
    onStatus(false, message);
  }
  function start() {
    if (current) return;
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      onStatus(false, 'Tu navegador no reconoce la voz. Puedes usar los atajos de teclado.');
      return;
    }
    try {
      const rec = new Recognition();
      current = rec;
      let nextResult = 0;
      rec.lang = 'es-MX';
      rec.continuous = true;
      rec.interimResults = false;
      rec.onstart = () => {
        if (current === rec) onStatus(true, 'Escuchando. Di «levita» o «lanza».');
      };
      rec.onresult = event => {
        if (current !== rec) return;
        for (let i = Math.max(nextResult, event.resultIndex); i < event.results.length; i++) {
          const result = event.results[i];
          if (!result.isFinal) break;
          nextResult = i + 1;
          const text = normalize(result[0].transcript);
          const power = lookup.get(text);
          if (power) onCommand(power, text);
          else onUnknown();
        }
      };
      rec.onerror = event => {
        if (current !== rec) return;
        stop(errors[event.error] || 'Terminó la escucha. Vuelve a activar la voz.');
      };
      rec.onend = () => {
        if (current === rec) { current = null; onStatus(false, 'Terminó la escucha. Pulsa I para volver a hablar.'); }
      };
      onStatus(true, 'Activando micrófono…');
      rec.start();
    } catch {
      stop('No se pudo iniciar el micrófono. Vuelve a intentarlo.');
    }
  }
  return {toggle: () => current ? stop() : start(), stop};
};
