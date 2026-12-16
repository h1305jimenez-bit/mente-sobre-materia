# Materiales de Mente sobre materia

## Energía y desgaste

- `energia.js` adapta [CurlNoise::Get](https://github.com/effekseer/Effekseer/blob/b5700082b49bc5f919610880dafddc90211a9a4e/Dev/Cpp/Effekseer/Effekseer/Noise/Effekseer.CurlNoise.cpp) y [RandomDirection](https://github.com/effekseer/Effekseer/blob/b5700082b49bc5f919610880dafddc90211a9a4e/Dev/Cpp/EffekseerRendererDX11/EffekseerRendererDX11/Shader/gpu_particles_utils.fx) de Effekseer a JavaScript y Three.js. Los filamentos usan un campo periódico y las chispas comparten geometría. [Licencia MIT de Effekseer](../vendor/EFFEKSEER-LICENSE.txt).
- `tools/desgaste.cjs` adapta los nodos [Voronoi](https://github.com/RodZill4/material-maker/blob/8ab66fa760e241a125cfcacf54a204778d349f51/addons/material_maker/nodes/voronoi.mmg) y [Scratches](https://github.com/RodZill4/material-maker/blob/8ab66fa760e241a125cfcacf54a204778d349f51/addons/material_maker/nodes/scratches.mmg) de Material Maker para generar `desgaste.png` con WebGL. El cálculo de Voronoi se basa en el trabajo de Inigo Quilez. [Licencia MIT y atribuciones](../vendor/MATERIAL-MAKER-LICENSE.txt).

## Modelos y texturas

`nyra.glb` y `guante.glb` se generaron en Blender con [el generador de este proyecto](../tools/actors.py). La malla base, las formas corporales, el esqueleto Game Engine y sus pesos proceden de los [datos de MPFB de MakeHuman Community](https://github.com/makehumancommunity/mpfb2/tree/232321450cb8f1090efb30dd70465c6749dc94d6/src/mpfb/data), publicados bajo [CC0](https://static.makehumancommunity.org/about/license.html). El vestuario, los accesorios y la animación de reposo se crearon para La avenida.

La portada de la avenida, la mano de telequinesis y las tres fachadas son imágenes originales generadas con ImageGen para este juego.

Los siguientes materiales proceden de Poly Haven y se distribuyen bajo [CC0](https://polyhaven.com/license). Los mapas se redujeron y comprimieron en WebP para el navegador.

- [Asphalt 04](https://polyhaven.com/a/asphalt_04), fotografía de Sergej Majboroda y procesamiento de Jenelle van Heerden.
- [Terrazzo Tiles](https://polyhaven.com/a/terrazzo_tiles), de Amal Kumar.
- [Oak Veneer 01](https://polyhaven.com/a/oak_veneer_01), de Jenelle van Heerden.

El panorama, el pavimento, el yeso, el suelo y la corteza usan materiales de [Poly Haven](https://polyhaven.com/license). El ramaje se compuso con hojas de Tree Small 02. La textura de ventanas se obtuvo de las fachadas del juego.

- [Evening Road 01](https://polyhaven.com/a/evening_road_01)
- [Concrete Pavement 02](https://polyhaven.com/a/concrete_pavement_02)
- [White Plaster 02](https://polyhaven.com/a/white_plaster_02)
- [Grass Ground](https://polyhaven.com/a/grass_ground)
- [Bark Platanus](https://polyhaven.com/a/bark_platanus)
- [Tree Small 02](https://polyhaven.com/a/tree_small_02)

El tejido se obtuvo de [Denim Fabric](https://polyhaven.com/a/denim_fabric). Para las cabezas se utilizó ImageGen integrado con la indicación «cuatro rostros ficticios frontales, luz difusa, expresión neutra, sin texto». Las cuatro caras se ajustaron a la geometría y se guardaron en `assets/rostros.webp`.
