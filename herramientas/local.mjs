// Abre la web en local para probar los cambios antes de hacer push: http://localhost:8092
// (el 8080 es del usuario y el 8091 es de PocketRoulette: no se usan).
// Uso: node herramientas/local.mjs [puerto]
// En localhost la página lee datos/ (ver js/consulta.js). Si no se han generado en local con
// herramientas/actualizar-datos.ps1 -salida datos, se sirven los de la rama «datos» de GitHub (los mismos que usa la web).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const puerto = +process.argv[2] || 8092;
const RAMA_DATOS = 'https://raw.githubusercontent.com/XiangDiZhang/carrusel-cartas-3d/datos/';
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };

function enviar(r, codigo, cuerpo, tipo){
  r.writeHead(codigo, { 'Content-Type': tipo || 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
  r.end(cuerpo);
}

http.createServer(async (q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(raiz, p);
  if (!f.startsWith(raiz) || /[\\/]\.(git|cache)/.test(f)) return enviar(r, 403, 'No');
  const tipo = TIPOS[path.extname(f).toLowerCase()] || 'application/octet-stream';
  fs.readFile(f, async (e, d) => {
    if (!e) return enviar(r, 200, d, tipo);
    // datos que no están en local: los de la rama «datos»
    if (p.startsWith('/datos/')) {
      try {
        const res = await fetch(RAMA_DATOS + p.slice('/datos/'.length));
        return enviar(r, res.status, Buffer.from(await res.arrayBuffer()), tipo);
      } catch (err) { return enviar(r, 502, 'No se pudo leer la rama datos: ' + err.message); }
    }
    enviar(r, 404, 'No está');
  });
}).listen(puerto, '127.0.0.1', () => console.log(`Carrusel en local: http://localhost:${puerto}`));
