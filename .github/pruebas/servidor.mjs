// Servidor estático mínimo para las pruebas: sirve una carpeta por HTTP, igual que Live Server.
// Lo necesitamos porque fetch() y localStorage no funcionan bien abriendo el archivo con file://.
// Uso: node servidor.mjs <carpeta> <puerto>   (escucha solo en localhost)
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, isAbsolute, join, relative, resolve } from 'node:path';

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
  // Quitamos la consulta (?x=1). Una ruta mal codificada (%E0%A4%A) responde 400 en vez de tumbar el servidor.
  let ruta;
  try {
    ruta = decodeURIComponent(new URL(pedido.url, 'http://x').pathname);
  } catch {
    respuesta.writeHead(400).end();
    return;
  }
  // Nunca servimos nada fuera de la carpeta: ni con «..» ni con una carpeta hermana de nombre parecido.
  let archivo = resolve(join(raiz, ruta));
  const dentro = relative(raiz, archivo);
  if (dentro.startsWith('..') || isAbsolute(dentro)) {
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
}).listen(puerto, 'localhost', () => console.log(`Sirviendo ${raiz} en http://localhost:${puerto}`));
