# Carrusel de cartas 3D — normas para trabajar en este repo

Lee antes `README.md` (cómo funciona y de dónde salen precios e imágenes) y `ROADMAP.md` (qué falta y en qué orden).

- **Idioma:** todo en español (textos de la web, comentarios, commits).
- **Nunca escribir en el disco C.** Temporales en `.cache/`, capturas de comprobación en `pruebas/resultados/` (las dos fuera de git).
  Al lanzar herramientas, apunta `TEMP`/`TMP` y `npm_config_cache` a `.cache/`. Node está en
  `C:/Users/XiangDI/AppData/Roaming/fnm/aliases/default/node.exe` (se puede ejecutar, pero sin que guarde nada en C).
- **Nada de código largo por la línea de comandos** (Windows Defender lo bloquea como «ClickFix»): el código va en un archivo y se pasa su ruta.
- **Probar en local antes de subir:** `node herramientas/local.mjs` → http://localhost:8092 (el 8080 es del usuario y el 8091 de PocketRoulette).
  Si no hay `datos/` en local, sirve los de la rama `datos`.
  Revisa siempre escritorio (1440 × 900), móvil vertical (390 × 844) y móvil horizontal (844 × 390), y el modo OBS (`?obs=1`).
- **Push al terminar cada cambio**, en `main` (GitHub Pages publica `main` en https://xiangdizhang.github.io/carrusel-cartas-3d/).
  La rama `datos` la escribe solo la tarea diaria (`.github/workflows/datos.yml`): no se toca a mano.
- **Si cambias algo que describen `README.md` o `ROADMAP.md`, actualízalos en el mismo commit** (y marca en el roadmap lo hecho).
- Este repo es público: nada de claves ni tokens aquí. El remoto `miniature-rotary-phone` es solo de PocketRoulette.
- Fuentes ya probadas y descartadas (no volver a probarlas sin motivo): ver «De dónde salen precios e imágenes» en el README.
