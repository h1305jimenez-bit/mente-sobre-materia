# Mente sobre materia

**La avenida** es un juego de telequinesis en primera persona. Elige una partida y usa las dos manos frente a la cámara para mover objetos, detener el tiempo y lanzar.

## Formas de jugar

- **Duelo** empieza con un enfrentamiento contra Nyra. Tienes cuatro vidas. Rompe los diez puntos de su escudo antes de perderlas. Cuando el escudo llega a la mitad, las esferas se mueven más rápido.
- **Misión** conserva las cinco etapas de La avenida. La primera te enseña a levantar tres objetos distintos y lanzar uno.
- **Libre** te deja experimentar con coches, árboles y la fachada sin rivales ni límite de tiempo. Abre la pausa y pulsa **Restablecer calle** para recuperar los objetos.

En Duelo y Libre, mantén sujeto un objeto durante un segundo. Hasta cuatro objetos pequeños cercanos empezarán a girar a su alrededor. Abre la mano para dejarlos caer o lánzalos todos juntos.

### Cómo vencer a Nyra

Mira la mano de Nyra. Cuando recoge el brazo, carga una esfera azul. Cuando lo extiende, la lanza. Atrápala antes de que se vacíe el anillo que la rodea. Si necesitas tiempo, abre la otra palma y sigue moviendo la mano de juego. También puedes interponer un objeto para bloquear la esfera o lanzar un objeto de la calle. En este modo el escudo atrae tus lanzamientos.

| Jugada | Puntos de escudo que quita | Puntuación base |
| --- | --- | --- |
| Bloquear con un objeto | 0 | 75 |
| Lanzar un objeto ligero | 1 | 100 |
| Lanzar un objeto pesado | 2 | 100 |
| Devolver una esfera | 2 | 150 |
| Atrapar la esfera en movimiento con el anillo naranja y devolverla | 2 | 250 |

Lanzar con objetos en órbita quita un punto adicional de escudo. Encadena aciertos y bloqueos para multiplicar la puntuación hasta por cuatro. Si te alcanza una esfera, la racha vuelve a cero. El récord se guarda en tu navegador cuando el almacenamiento local está disponible.

## Jugar

Sirve la carpeta del juego con Python 3 y abre [La avenida](http://localhost:3000/) en un navegador con WebGL.

```sh
python3 -m http.server 3000 --bind 127.0.0.1
```

Selecciona **Jugar con cámara** y acepta el permiso del navegador. Para ver las manos necesitas HTTPS o localhost y conexión para descargar MediaPipe y su modelo de detección. La avenida solicita vídeo sin audio y procesa los fotogramas en el dispositivo. La calibración y la elección de cámara se guardan en el navegador si permite el almacenamiento local.

1. Con luz de frente, muestra las dos manos abiertas hasta que avance la barra.
2. Cierra solo la mano con la que quieres mover objetos. Mantén las dos manos quietas.
3. Recorre con esa mano el espacio en que puedas moverte cómodamente. La partida empezará al terminar.

## Gestos

| Acción | Cómo hacerla |
| --- | --- |
| Mover y soltar | Apunta con la mano de juego abierta. Ciérrala cuando veas el nombre del objeto y muévela. Acércala a la cámara para atraerlo. Ábrela para soltarlo. |
| Detener el tiempo | Muestra la palma de la otra mano hasta 3,5 segundos. Aún puedes mover el objeto sujeto. Relaja la mano para reanudar el tiempo. |
| Lanzar | Mantén el agarre con la mano de juego. Abre la otra mano y ciérrala en un puño. |

Para ajustar la distancia, acerca o aleja la mano de juego sin abrirla. El juego usa el tamaño de la palma en tres dimensiones para distinguir ese movimiento de un giro de muñeca. Prueba a levantar una lata y después un coche en **Libre**. El coche tarda más en seguirte, se inclina al acelerar y se estabiliza cuando mantienes quieta la mano.

En los menús y para pausar, apunta con la mano de juego a un botón durante un segundo. La cámara se mantiene activa al volver al inicio para navegar con gestos. Puedes apagarla ahí mismo. Si la mano de juego sale de cuadro durante 1,6 segundos, la partida se pausa. Al volver, abre la mano antes de recoger algo.

En la misión, para cruzar un árbol, llévalo al centro de la calle y suéltalo cuando se incline. Para desprender la fachada, agarra un panel de la derecha y cierra también el otro puño.

**Pausa** permite recalibrar, ocultar el vídeo, reiniciar o volver al inicio. **Ajustes y controles** incluye la prueba de puntería, el modo ligero y la selección de cámara si hay varias disponibles.

## Sin cámara

| Acción | Ratón y teclado | Pantalla táctil |
| --- | --- | --- |
| Mover | Mantén el clic y arrastra. Ajusta la distancia con la rueda. | Mantén pulsado y arrastra. |
| Soltar | Suelta el clic. | Levanta el dedo. |
| Lanzar | Con el objeto sujeto, pulsa **2** o haz clic derecho. | Toca **Lanzar** con el otro dedo. |
| Detener el tiempo | Mantén **Espacio**. | Mantén **Alto**. |
| Mover la fachada | Sujeta un panel y mantén **F**. | Sujeta un panel y mantén **Alto**. |

La [ciudad y la escuela](http://localhost:3000/ciudad.html) conservan su versión clásica, con controles y opciones de voz propios. Los enlaces anteriores a `duelo.html` y `poderes.html` llevan a La avenida.

## Pruebas

Con Node.js 20 o posterior, ejecuta las pruebas de manos y voz de la versión clásica.

```sh
node --test tests/*.test.cjs
```

Para las pruebas de La avenida instala Playwright. Si ya tienes Chromium, puedes indicar su ruta en `CHROMIUM_PATH` y omitir la descarga del navegador.

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node --test tests/browser/avenida.cjs
```

Las pruebas usan la proyección 3D y la física de Rapier, y avanzan el reloj sin dibujar cada fotograma. Cubren la victoria y la derrota en Duelo, las órbitas en Libre, la misión completa con y sin gestos, la pausa por pérdida de seguimiento, el reinicio, el permiso denegado y la cancelación de la cámara. También comprueban la profundidad al girar la muñeca, la inclinación y sombra del coche, y la pausa de Nyra a mitad de una carga. Inyectan las coordenadas de 21 puntos por mano en el controlador. Para evaluar el reconocimiento con luz y movimiento reales hace falta probar con una cámara física.

## Archivos y licencias

- `index.html` inicia La avenida y gestiona MediaPipe y la calibración.
- `enfoque.js` y `enfoque.css` gestionan los gestos, la navegación, las pistas y la ambientación.
- `pulso.js` controla la rival, el escudo, las esferas, la puntuación y los objetos en órbita.
- `avenida.js` controla la misión y la simulación. `rainy-avenue.js` y `environment-art.js` comparten recursos entre ambas versiones.
- [Three.js r128](https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js) se sirve desde `vendor/` con [licencia MIT](vendor/THREE-LICENSE.txt). Rapier se distribuye con [licencia Apache 2.0](vendor/RAPIER-LICENSE.txt).
- [Créditos de materiales y texturas](assets/CREDITS.md).
