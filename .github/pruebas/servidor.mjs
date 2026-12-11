// Servidor estático mínimo para las pruebas: sirve una carpeta por HTTP, igual que Live Server.
// Lo necesitamos porque fetch() y localStorage no funcionan bien abriendo el archivo con file://.
// Uso: node servidor.mjs <carpeta> <puerto>
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.md': 'text/markdown; charset=utf-8',
};

const raiz = resolve(process.argv[2] ?? '.');
const puerto = Number(process.argv[3] ?? 4173);

createServer(async (pedido, respuesta) => {
  // Quitamos la consulta (?x=1) y evitamos salirnos de la carpeta con «..».
  const ruta = decodeURIComponent(new URL(pedido.url, 'http://x').pathname);
  let archivo = normalize(join(raiz, ruta));
  if (!archivo.startsWith(raiz)) {
    respuesta.writeHead(403).end();
    return;
  }
  try {
    if ((await stat(archivo)).isDirectory()) archivo = join(archivo, 'index.html');
    const contenido = await readFile(archivo);
    respuesta.writeHead(200, { 'Content-Type': TIPOS[extname(archivo).toLowerCase()] ?? 'application/octet-stream' });
    respuesta.end(contenido);
  } catch {
    respuesta.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('No encontrado');
  }
}).listen(puerto, () => console.log(`Sirviendo ${raiz} en http://localhost:${puerto}`));
