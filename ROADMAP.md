# Roadmap — Carrusel de cartas 3D

Revisión del 19-dic-2026. Se marca `[x]` lo hecho, con su fecha, en el mismo commit del cambio.

## Estado al revisarlo

- La web (GitHub Pages, rama `main`) carga sin errores; la tarea diaria `datos.yml` lleva días sin fallar y los precios son del día.
- Estructura sana y pequeña: `index.html`, `css/`, `js/consulta.js` (datos), `js/app.js` (carrusel), `assets/reversos/`,
  `herramientas/actualizar-datos.ps1` + `.github/workflows/datos.yml` → rama `datos`. **No hace falta reestructurar el repo**;
  solo faltaban las normas (`CLAUDE.md`), un servidor local y este roadmap.
- GitHub retrasa las tareas programadas: la de las 08:45 UTC suele correr hacia las 15:00. No es grave (los precios de TCGCSV cambian una vez al día).

## Fase 0 — Orden y fallos rápidos

- [x] (19-dic) `CLAUDE.md` con las normas del repo y este `ROADMAP.md`.
- [x] (19-dic) `herramientas/local.mjs`: web en local en el puerto 8092; sin `datos/` en local, sirve los de la rama `datos`.
- [x] (19-dic) Móvil: el fondo se cortaba al bajar (se repetía a la altura de la pantalla) y el panel de cartas medía 280 px de ancho en vez de toda la pantalla.
- [x] (19-dic) Escritorio 1440 × 900: el título quedaba por encima de la pantalla sin poder verse (la columna se centraba en una caja más baja que su contenido).
- [x] (19-dic) Pokémon: en la expansión más nueva el anverso enseñaba un reverso. pokemontcg.io contesta 404 con una imagen de relleno
  (640 × 892) que el navegador pinta sin avisar del error; ahora se detecta y se pasa a la imagen de TCGplayer (también en OBS).
- [x] (19-dic) Icono de pestaña (daba un 404 en `favicon.ico`).

## Fase 1 — Lo que se ve mal hoy

1. **Imágenes con la marca «SAMPLE» en One Piece.** TCGplayer las da con marca de agua en las expansiones recientes
   (comprobado en OP16, OP17 y OP18; OP01 sale limpia), que son las que se abren al entrar.
   Propuesta: imagen de Limitless (`limitlesstcg.nyc3.cdn.digitaloceanspaces.com/one-piece/OP17/OP17-118_EN.webp`, y `_p1_EN`, `_p2_EN`…
   para las versiones alternativas; comprobado que existen) y TCGplayer como respaldo si falla.
   Lo difícil: saber qué `_pN` es cada versión de TCGplayer («Manga», «Super Alternate Art», «SP»…) **sin mezclar versiones**.
   Hay que sacar ese emparejamiento de una fuente que lo diga (lista de Limitless por carta) o, si no es seguro, dejar TCGplayer.
   **19-dic: descartado.** Bandai pone «SAMPLE» a todas sus imágenes (también OP05, OP15…) y TCGplayer, Limitless y optcgapi las
   copian; solo salen limpios algunos mazos de inicio. No hay fuente limpia: se queda TCGplayer. Ver «Nitidez» en el README.
5. [x] (19-dic) **Imágenes más nítidas:** fuera el filtro SVG «de enfoque» del anverso, que con la carta en 3D se pintaba a baja resolución.
   No hay fuentes con más resolución real (One Piece 600 × 838, Pokémon ~735 × 1024; ver README).
   Se probó un brillo automático según la rareza («Como la real») y se quitó: no es el foil propio de cada carta.
6. [x] (19-dic) **Luz sobre el foil:** el brillo se concentra donde da la luz y la sigue al inclinar la carta (ver README).
   Se probó un foil «propio de la carta» sacado de su imagen y una purpurina de puntos, y se quitaron.
7. [x] (19-dic) **El dorso no se veía** en algunos equipos al girar: la cara de espaldas ahora se oculta a mano.
   Y el dorso de cada vuelta es el de la carta que llega (los líderes llegan con su dorso rojo).
8. [x] (19-dic) **Ideas de reactbits.dev** (revisadas también styles.refero.design, scrolltide.co, landingfolio.com,
   navbar.gallery y cta.gallery: no aportan a esta web): precio con las cifras rodando (la purpurina de puntos se probó y se quitó).
   Pendiente de probar: capas a distinta profundidad dentro de la carta («Tilted Card»).
9. [x] (19-dic) **Top 15 por defecto** (antes 10).
10. [x] (19-dic) **Brillo «Original» rehecho y por defecto:** capas de bandas de arcoíris, barrido especular, anillo de colores
    que gira con la luz y brillo que sube al inclinar (ver README). Idea: pasar las mismas capas a los otros brillos.
2. [x] (19-dic) **Rediseño: todo cabe sin desplazar la página.** Escritorio en tres columnas (efectos y OBS | carta | cartas);
   tablet, portátil bajo y móvil en horizontal con la carta y un panel con pestañas; móvil en vertical con la carta arriba y las pestañas
   abajo (la de Cartas, con juego y expansión, la primera). La carta crece en proporción al hueco. Ver «Maqueta» en el README.
3. [x] (19-dic) **Revisión de errores:**
   - Quitar una carta anterior a la que se ve cambiaba la carta vista; quitarla a media vuelta usaba un índice que ya no existía.
   - Cada vuelta rehacía todas las miniaturas (parpadeo, se perdía el foco del teclado); ahora solo cambia la activa y se desplaza a la vista.
   - Las miniaturas no se podían usar con el teclado (ahora Tab + Intro), y las pestañas se cambian con las flechas.
   - Los deslizadores de intensidad y relieve quedaban de unos 20 px de ancho en paneles estrechos.
   - Mientras cargaba decía «Esta expansión no tiene cartas con precio».
   - «Personalizado» añadía una línea que agrandaba el panel; el estado largo o un error lo agrandaban también.
   - OBS sin red se quedaba con el error hasta 6 horas: ahora reintenta al minuto. Un `brillo=` que no existe dejaba la carta sin brillo.
   - Una imagen sin respaldo que fallaba salía rota: ahora sale el aviso con el nombre de la carta.
   - El generador apuntaba imágenes de pokemontcg.io que aún no existen (ME06: 46 de 50 daban 404): en las expansiones de menos de
     6 meses comprueba cada una antes de usarla.
   - Con «reducir movimiento» en el sistema, la carta flota mucho menos (salvo en OBS).

4. [x] (19-dic) **Cardmarket en One Piece** (antes solo TCGplayer): con la guía de precios diaria que Cardmarket publica en abierto,
   emparejada por versión en el generador (ver README). Se miró Tampermonkey (userscripts) y se descartó: solo sirve en un navegador,
   no en OBS, y leer la web de Cardmarket con scripts va contra sus condiciones.
   - Pendiente de vigilar: el emparejado por orden de precio podría cruzar dos versiones de precio parecido (el control ×4 evita
     los cruces grandes). Si se ve un precio raro, mirar el detalle de fuentes en la miniatura.
   - Idea: usar la misma guía (juego 6) para Pokémon en vez de TCGdex en vivo (menos peticiones y más cartas con Cardmarket).
   - Arreglado de paso: `actualizar-datos.ps1 -salida <ruta relativa>` escribía en otra carpeta (la del proceso).
   - Arreglado (19-dic): en GitHub, OP01 salía con los precios de la edición japonesa (empate de códigos con la inglesa, que
     PowerShell 7 deshacía distinto que el 5.1 local). Ahora también se quitan las expansiones «Non-English».

## Fase 2 — Mejoras de uso

- Recordar los ajustes (juego, expansión, moneda, número de cartas, brillo y relieve) entre visitas (`localStorage`).
- Los reversos propios se pierden al recargar: guardarlos en el navegador (IndexedDB), avisando de que no viajan al enlace de OBS.
- Tendencia del precio (▲▼ respecto a hace 7 días): la tarea diaria guardaría un histórico pequeño por carta en la rama `datos`.
- OBS: opciones de duración de cada carta y de la vuelta en el enlace (`ms=`, `vuelta=`), y posición del precio.

## Fase 3 — Solidez

- La tarea diaria no debe publicar datos vacíos o a medias: comprobar antes del push que hay expansiones y cartas en los dos juegos
  (si no, se queda la rama `datos` de ayer).
- GitHub desactiva las tareas programadas de un repo público tras 60 días sin actividad: vigilar que siga corriendo
  (si se para, avisa por correo y basta con reactivarla en Actions).
- Prueba automática de humo con Playwright: carga, cambio de juego y de expansión, enlace de OBS y modo `?obs=1`, sin errores de consola.

## Ideas para decidir (no empezar sin el visto bueno)

- Más juegos que TCGCSV ya tiene (Lorcana, Magic, Dragon Ball Fusion World…): es añadir su categoría al generador y su reverso.
- Dominio propio o pasar a Cloudflare Pages como PocketRoulette (hoy no hace falta: GitHub Pages va bien para una web estática).

## Herramientas de PocketRoulette que sirven aquí

La carpeta `Proyectos\.claude` se carga para todo lo que hay bajo `Proyectos`, así que ya están disponibles:

| Herramienta | ¿Sirve? | Para qué |
|---|---|---|
| Playwright MCP (`Proyectos\.mcp.json`) | Sí | Capturas en escritorio y móvil y pruebas de humo (guardar en `pruebas/resultados/`). |
| Guardia ClickFix (hook de `Proyectos\.claude\settings.json`) | Sí, ya activo | Frena el código largo por la línea de comandos. |
| Skills `systematic-debugging`, `verification-before-completion`, `karpathy-guidelines`, `receiving-code-review` | Sí | Depurar, comprobar antes de dar algo por hecho, cambios pequeños. |
| Plugins `design:design-critique`, `design:accessibility-review` | Sí | Revisión del diseño y contraste en las fases 1 y 2. |
| Plugins `engineering:code-review`, `/simplify`, `engineering:testing-strategy` | Sí | Revisar `app.js` (600 líneas) y planear la prueba de humo. |
| Agentes `revisor-visual` y `qa-bugs` | Solo como modelo | Sus instrucciones son de PocketRoulette (puerto 8091, regiones, combates); habría que copiarlos y adaptarlos. |
| `/aplicar`, `/publicar`, `/revision-diaria`, `lanzamiento`, `desarrollador-*`, `analista-feedback`, `revisor-seguridad` | No | Atados a PocketRoulette (parches B-XXX, Cloudflare, Supabase, Twitch). |
| `herramientas\secreto.ps1` | Hoy no | El carrusel no usa claves; solo si un día hace falta un token. |
