# Carrusel de cartas 3D

Proyecto sacado del artefacto «Carrusel de cartas 3D» (https://claude.ai/artifact/8TcVyHrdGTttnacM5976TD).
En línea: https://xiangdizhang.github.io/carrusel-cartas-3d/

## Estructura

- `index.html`: la página.
- `css/estilos.css`: todos los estilos, con la maqueta de cada tamaño de pantalla (ver «Maqueta»).
- `js/consulta.js`: las consultas (expansiones, cartas, precios y cambio $ → €).
- `js/app.js`: el carrusel (animación, miniaturas, pestañas, selector, enlace para OBS).
- `assets/reversos/`: reversos por defecto (One Piece normal y líder, Pokémon).
- `herramientas/actualizar-datos.ps1`: descarga de TCGCSV los datos de TCGplayer.
- `herramientas/local.mjs`: la web en local (http://localhost:8092) para probar antes de subir.
- `CLAUDE.md`: normas para trabajar en el repo. `ROADMAP.md`: qué falta y en qué orden.
- `.github/workflows/datos.yml`: tarea diaria que ejecuta lo anterior y lo publica en la rama `datos`.

## Maqueta

La página ocupa siempre la pantalla y nunca se desplaza; la carta crece en proporción al hueco que tiene, y lo que no cabe se encoge.
Solo la lista de miniaturas tiene desplazamiento propio, y también se arrastra con el ratón.

| Pantalla | Disposición |
|---|---|
| Escritorio (≥ 1100 × 620) | Efecto foil y OBS a la izquierda · carta en el centro · cartas a la derecha |
| Tablet, portátil bajo, móvil en horizontal | Carta a la izquierda · panel con pestañas (Cartas, Efecto foil, OBS) a la derecha |
| Móvil en vertical | Carta arriba · panel con pestañas abajo |

- Las miniaturas toman tantas columnas como hagan falta para caber todas a la vista; si no caben ni pequeñas, se desplazan.
  En el móvil (poco alto) van en una tira horizontal que ocupa todo el alto libre.
- Las cajas tienen tamaño fijo: el texto de estado reserva dos líneas (el texto completo sale al pasar el ratón) y el aviso del enlace de OBS, tres.
- Hay que revisar siempre en 1440 × 900, 1366 × 768, 1024 × 768, 390 × 844, 844 × 390 y el modo OBS.

## De dónde salen precios e imágenes

| | One Piece | Pokémon |
|---|---|---|
| TCGplayer (precio de mercado) | sí | sí |
| Cardmarket (tendencia) | sí, guía de precios diaria de Cardmarket (ficheros públicos) | sí, vía TCGdex |
| Imagen | TCGplayer, la de cada versión (600 × 838) | pokemontcg.io (733 × 1024) si se comprueba que es la misma carta y ya tiene la imagen (si no, da una de relleno de 640 × 892 que se descarta); si no, TCGplayer |

- **TCGplayer** llega a través de TCGCSV, que lo copia una vez al día (hacia las 20:00 UTC). El navegador no puede consultar TCGCSV (no envía CORS), así que la tarea de GitHub lo descarga cada día y deja un fichero pequeño por expansión (las 50 cartas más caras) en la rama `datos`. Cada versión de una carta (alternativa, manga, SP…) es un producto distinto con su imagen y su precio.
- **Cardmarket en Pokémon** se consulta en vivo a TCGdex, solo para las cartas que se muestran. Solo se usa si TCGdex indica el mismo producto de TCGplayer (así no se mezclan versiones).
- **Cardmarket en One Piece** sale de los ficheros que Cardmarket publica cada día en abierto, sin clave
  (`downloads.s3.cardmarket.com/productCatalog/`: `priceGuide/price_guide_18.json`, `productList/products_singles_18.json`
  y `productList/products_nonsingles_18.json`; 18 = One Piece). La tarea diaria los descarga y pone a cada carta su tendencia (`m`, en €).
  El catálogo no dice qué versión es cada producto (normal, Alternate Art, Manga, SP…), así que `actualizar-datos.ps1` las empareja:
  - fuera las ediciones «Asia Region Legal» y japonesa («Non-English»): en Cardmarket son otra expansión, de otro mercado, a veces
    con los mismos códigos (Romance Dawn inglesa y japonesa empataban y OP01 salía con precios japoneses). Se quitan las expansiones
    cuyos productos sellados son todos de esas ediciones; las de promos, que mezclan idiomas, se quedan;
  - la expansión de Cardmarket del grupo es la que más se le parece en códigos de carta (comunes entre todos los de las dos),
    para que las cartas de evento («Release Event Cards») vayan con su expansión de promos y no con la principal;
  - si un código tiene tantas versiones con precio en las dos webs, se emparejan por orden de precio (se admite hasta ×6 de diferencia);
  - si no, la de precio más parecido (a menos de ×2,5 y claramente la más cercana), y si se llevan más de ×4, no se usa.

  Comprobado el 19-dic-2026 en las 50 cartas que se muestran: OP17 (con sus cartas de evento) 49, OP01 50, OP18 50 y promos 25.
- **Tampermonkey (userscripts) no hace falta.** Un script así solo funciona en el navegador de quien lo tiene instalado
  (OBS no ejecuta extensiones), y leer la web de Cardmarket con scripts va contra sus condiciones de uso (además, su web
  rechaza las peticiones automáticas). Los ficheros públicos dan lo mismo sin esos problemas.
- El **precio que se muestra** es la media de las fuentes que tengan la carta (Cardmarket pasado de € a $ con el cambio del día). El detalle de cada fuente sale al pasar el ratón por la miniatura.
- Descartadas: optcgapi (copia los precios de TCGplayer con retraso y sin imágenes de las expansiones nuevas), pokemontcg.io (precios atrasados y falla mucho), la web oficial de One Piece y Limitless (no tienen precios; la oficial no deja usar sus imágenes desde otras webs).

## Al cargar la página

Se consultan la lista de expansiones del juego, el fichero de la expansión elegida (en One Piece ya lleva Cardmarket), Cardmarket de las cartas mostradas en Pokémon y el cambio del día (con `cache: 'no-store'`). Las miniaturas son imágenes pequeñas; la grande solo se descarga para la carta que se ve y la siguiente.

## Probarlo en local

`node herramientas/local.mjs` y abre http://localhost:8092. En local la página lee `datos/`; si no existe, el servidor sirve los de la rama `datos`.
Para probar cambios del generador, crea `datos/` con `herramientas\actualizar-datos.ps1 -salida datos` (con `-soloGrupos 24820,23651` o `-maxExpansiones 5` para ir rápido).

## Enlace para OBS

El botón «Copiar enlace» (panel «Enlace para OBS») crea y copia un enlace a esta misma página con la configuración actual, por ejemplo:

`https://xiangdizhang.github.io/carrusel-cartas-3d/?obs=1&juego=pkm&exp=24722&n=5&brillo=oro&int=35&moneda=USD`

- `obs=1`: solo la carta y su precio, con fondo transparente.
- `juego` (`op` o `pkm`), `exp` (código de la expansión), `n` (1 a 50 cartas), `brillo`, `relieve` (0 a 100; 0 = sin relieve), `int` (0 a 300) y `moneda` (`EUR` o `USD`).

## Nitidez de las imágenes

Comprobado el 19-dic-2026: no hay fuente gratuita con más resolución real.
- **One Piece:** 600 × 838 como mucho en todas (TCGplayer, web oficial de Bandai en inglés, japonés y Asia, Limitless; optcgapi usa
  las de la oficial). `product-images.tcgplayer.com/fit-in/2000x2000/<id>.jpg` da 1432 × 2000, pero es la misma imagen agrandada en
  su servidor (detalle idéntico). Bandai pone la marca «SAMPLE» a todas sus imágenes (también OP05, OP15…) y todas las fuentes la copian.
- **Pokémon:** unos 735 × 1024 como mucho (pokemontcg.io, scrydex y Limitless, `tpci/SSP/SSP_238_R_EN.png`). Ya se usa pokemontcg.io.

Para que no se vean más blandas de lo que son, la imagen no lleva filtros: un filtro SVG sobre la carta girada en 3D se pintaba a
baja resolución (antes había uno «de enfoque» que la emborronaba).

Se probó y se quitó un brillo automático según la rareza («Como la real»): elegía uno de los brillos genéricos, no el foil de
cada carta, que nadie publica.

## Luz sobre el foil

El brillo elegido no cubre la carta por igual: es fuerte donde da la luz y se apaga poco a poco hacia fuera (máscara radial
en `#holo` centrada en `--gx`/`--gy`, el mismo punto del reflejo, que recorre la carta al inclinarla). Así se ve como una
lámina que recoge la luz al girarla. Como solo brilla en esa zona, ahí va más fuerte que el brillo plano de antes (×2,2).

El brillo por defecto es **Original**, hecho en capas con las técnicas de los holos en CSS más logrados (pokemon-cards-css de
Simon Goellner; aquí escritas desde cero):
1. bandas de arcoíris en diagonal que se desplazan con la inclinación, con líneas finas de lámina encima;
2. brillo y contraste que suben cuanto más se inclina la carta (`--hi`): el foil «se enciende» al girarlo;
3. un barrido especular (franja de luz) que cruza en sentido contrario a las bandas (`#holo::before`, overlay);
4. un anillo de colores que gira con el ángulo de la luz respecto al centro (`--ang`, `#holo::after`, soft-light);
5. el reflejo blanco donde da la luz (`.glare`).

Se probaron y se quitaron (19-dic-2026): un foil «propio de la carta» sacado de su imagen (zonas claras) y una purpurina de
puntos encima; teñían casi toda la carta y los puntos no gustaron.

## Dorso

La cara que queda de espaldas se oculta a mano mientras la carta gira (`data-cara` en `.card`): con solo `backface-visibility`,
algunas gráficas pintaban el anverso por encima del dorso, y otras ocultaban también el dorso que mira al frente, así que
mientras gira no se usa `backface-visibility` (solo `visibility`). Los enlaces a `css/` y `js/` llevan `?v=fecha` para que
el navegador no use una copia vieja: cámbialo al subir cambios de CSS o JS. El dorso que se ve en cada vuelta es el de la carta que llega
(un líder llega con su dorso rojo); antes era el de la que se iba y el rojo del líder salía al irse.

## Precio

Al cambiar de carta, las cifras del precio ruedan hasta las nuevas como un cuentakilómetros (cada cifra es una columna 0-9;
si el precio tiene la misma forma que el anterior, cada cifra rueda desde la suya). Con «reducir movimiento», sin animación.
Idea tomada del «Counter» de reactbits.dev.

## Relieve

Simula el relieve de los foils texturizados. Con relieve, el brillo elegido baja en lo plano y sus colores tiñen los destellos de las aristas (una sola luz, la del reflejo, para brillo y relieve).

Cómo: la luminosidad de la imagen hace de mapa de alturas (claro = sube) y dos filtros de luz SVG (difusa para el volumen, especular para los destellos de las aristas) se iluminan con una luz que gira con la inclinación de la carta. Es una simulación a partir del dibujo: nadie publica la textura real de cada carta.

En OBS: Fuente → Navegador → pegar el enlace en «URL». Los datos se consultan cada vez que OBS carga la fuente, y la página se recarga sola cada 6 horas. Si la expansión del enlace deja de existir, se abre la más reciente. Los reversos cambiados a mano no viajan en el enlace.
