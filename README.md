# Mente sobre materia

Juego de telequinesis en primera persona. Abre la portada en `index.html` para jugar en la ciudad o en la escuela. El enlace **Jugar La avenida** lleva a la misión con lluvia y física Rapier.

## Jugar en tu equipo

Desde la carpeta del juego, inicia un servidor local con Python 3.

```sh
python3 -m http.server 3000 --bind 127.0.0.1
```

Abre [la portada](http://localhost:3000/) o [La avenida](http://localhost:3000/duelo.html). La física se carga como módulo de JavaScript y necesita que sirvas los archivos por HTTP o HTTPS.

## Controles de La avenida

| Acción | Ratón y teclado | Pantalla táctil | Cámara |
| --- | --- | --- | --- |
| Mover un objeto | Mantén el clic y arrastra | Mantén pulsado y arrastra | Cierra la mano sobre el objeto y muévela |
| Soltar | Suelta el clic | Levanta el dedo | Abre la mano |
| Lanzar | Pulsa **2** mientras sostienes el objeto | Toca **Lanzar** con el otro dedo | Mueve rápido la mano cerrada |
| Detener el tiempo | Mantén **Espacio** | Mantén **Alto** | Abre la otra palma |
| Mover la fachada | Sujeta un panel y mantén **F** | Sujeta un panel y mantén **Alto** | Sujeta un panel y cierra el otro puño |

Para superar la primera etapa, agarra tres objetos distintos y lanza al menos uno. **Poderes** abre el resto de acciones. **Menú** termina el intento actual.

La cámara y el micrófono son opcionales. Para los gestos, usa un navegador con acceso a la cámara en HTTPS o localhost y conexión para descargar MediaPipe y el modelo de manos. El reconocimiento de voz depende del navegador y puede requerir conexión. En la portada, cada modo tiene sus propias indicaciones de control.

## Pruebas

Con Node.js 20 o posterior, ejecuta las pruebas de manos y voz.

```sh
node --test tests/*.test.cjs
```

Para probar La avenida con Chromium, instala Playwright en el entorno de desarrollo. Si ya tienes Chromium, puedes indicar su ruta en `CHROMIUM_PATH` y omitir la descarga del navegador.

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node --test tests/browser/avenida.cjs
```

La prueba usa la física real de Rapier y avanza la simulación sin renderizar cada fotograma. Fija el estado de los agentes y la postura del árbol para comprobar las transiciones de etapa, el final y el reinicio de forma reproducible.

## Archivos y licencias

- `duelo.html` y `poderes.html` ofrecen la misma misión en las dos direcciones existentes. Mantén ambos archivos sincronizados.
- `avenida.js` controla la misión y los cuerpos físicos. `cinematic.css` contiene los estilos de la misión.
- [Three.js r128](https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js) se sirve desde `vendor/` con [licencia MIT](vendor/THREE-LICENSE.txt). Rapier se distribuye con [licencia Apache 2.0](vendor/RAPIER-LICENSE.txt).
- [Créditos de materiales y texturas](assets/CREDITS.md).
