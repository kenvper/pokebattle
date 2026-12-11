// Ayudas compartidas por las pruebas de Playwright de todas las prácticas.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect } from '@playwright/test';

/** Lee el texto de un archivo de la entrega que se está probando (entrega/ o el ZIP descomprimido). */
export function leer(rutaRelativa) {
  return readFile(join(process.env.SITIO, rutaRelativa), 'utf8');
}

/** Anchos de prueba: los mismos de la P6 (sin scroll horizontal en ninguno). */
export const ANCHOS = [400, 700, 1000, 1440];

/** Falla si la página tiene desplazamiento horizontal al ancho actual. */
export async function sinScrollHorizontal(page) {
  const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(sobra, 'la página no debe tener scroll horizontal').toBeLessThanOrEqual(0);
}

/** Junta los errores de la consola y de la página para comprobar al final que no hubo ninguno. */
export function vigilarErrores(page) {
  const errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errores.push(m.text());
  });
  return errores;
}

/** Quita los comentarios de un CSS o JS para buscar propiedades sin confundirnos con texto de los comentarios. */
export function sinComentarios(codigo) {
  return codigo.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:"'])\/\/.*$/gm, '$1');
}
