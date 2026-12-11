// Pruebas del Proyecto final, opción A: PokéBattle. Una o más por criterio de la rúbrica.
// La PokéAPI se simula con page.route (datos fijos, demoras, 404 y falta de conexión), así las pruebas
// son reproducibles y no gastan la API. Una prueba aparte usa la PokéAPI real (se omite con SIN_RED=1).
import { test, expect } from '@playwright/test';
import { ANCHOS, leer, sinComentarios, sinScrollHorizontal, vigilarErrores } from './comunes.mjs';

// ─── PokéAPI simulada ───

const MOVIMIENTOS = {
  growl: [null, 'normal', 40, 'Gruñido'],
  'tail-whip': [null, 'normal', 30, 'Látigo'],
  splash: [null, 'normal', 40, 'Salpicadura'],
  'thunder-shock': [40, 'electric', 30, 'Impactrueno'],
  'quick-attack': [40, 'normal', 30, 'Ataque Rápido'],
  thunderbolt: [90, 'electric', 15, 'Rayo'],
  'iron-tail': [100, 'steel', 15, 'Cola Férrea'],
  tackle: [40, 'normal', 35, 'Placaje'],
  scratch: [40, 'normal', 35, 'Arañazo'],
  'vine-whip': [45, 'grass', 25, 'Látigo Cepa'],
  'razor-leaf': [55, 'grass', 25, 'Hoja Afilada'],
  'take-down': [90, 'normal', 20, 'Derribo'],
  ember: [40, 'fire', 25, 'Ascuas'],
  flamethrower: [90, 'fire', 15, 'Lanzallamas'],
  'water-gun': [40, 'water', 25, 'Pistola Agua'],
  bite: [60, 'dark', 25, 'Mordisco'],
};

// número: [nombre, tipos, [hp, ataque, defensa, velocidad], movimientos]
const POKEDEX = {
  1: ['bulbasaur', ['grass', 'poison'], [45, 49, 49, 45], ['growl', 'tackle', 'vine-whip', 'razor-leaf', 'take-down']],
  4: ['charmander', ['fire'], [39, 52, 43, 65], ['growl', 'scratch', 'ember', 'flamethrower']],
  7: ['squirtle', ['water'], [44, 48, 65, 43], ['tail-whip', 'tackle', 'water-gun', 'bite']],
  25: ['pikachu', ['electric'], [35, 55, 40, 90], ['growl', 'thunder-shock', 'quick-attack', 'tail-whip', 'thunderbolt', 'iron-tail']],
  129: ['magikarp', ['water'], [20, 10, 55, 80], ['splash', 'tackle']],
};

/** El resto de los primeros 151 existen con datos genéricos (rival-10, rival-11…). */
function ficha(numero) {
  return POKEDEX[numero] ?? [`rival-${numero}`, ['normal'], [30, 30, 40, 20], ['tackle', 'scratch', 'growl', 'bite', 'take-down']];
}

function respuestaPokemon(numero) {
  const [nombre, tipos, [hp, ataque, defensa, velocidad], movimientos] = ficha(numero);
  return {
    id: numero,
    name: nombre,
    sprites: { front_default: `https://img.test/${numero}.png`, back_default: `https://img.test/${numero}-espalda.png` },
    types: tipos.map((tipo, i) => ({ slot: i + 1, type: { name: tipo } })),
    stats: [['hp', hp], ['attack', ataque], ['defense', defensa], ['special-attack', 50], ['speed', velocidad]].map(([n, v]) => ({ base_stat: v, stat: { name: n } })),
    moves: movimientos.map((m) => ({ move: { name: m, url: `https://pokeapi.co/api/v2/move/${m}/` } })),
  };
}

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');

/**
 * Simula la PokéAPI. Devuelve la lista de rutas pedidas (para comprobar la caché).
 * @param {import('@playwright/test').Page} page
 * @param {{modo?: 'ok'|'offline'|'500', demora?: number}} opciones
 */
async function simularApi(page, { modo = 'ok', demora = 0 } = {}) {
  const pedidas = [];
  await page.route('https://img.test/**', (ruta) => ruta.fulfill({ contentType: 'image/png', body: PNG }));
  await page.route('https://pokeapi.co/api/v2/**', async (ruta) => {
    const url = new URL(ruta.request().url());
    const camino = url.pathname.replace('/api/v2/', '').replace(/\/$/, '');
    pedidas.push(camino + url.search);
    if (modo === 'offline') {
      return ruta.abort('internetdisconnected');
    }
    if (modo === '500') {
      return ruta.fulfill({ status: 500, body: 'error' });
    }
    if (demora && camino.startsWith('pokemon/')) {
      await new Promise((r) => setTimeout(r, demora));
    }
    const json = (cuerpo) => ruta.fulfill({ contentType: 'application/json', body: JSON.stringify(cuerpo) });
    if (camino === 'pokemon') {
      const results = Array.from({ length: 151 }, (_, i) => ({ name: ficha(i + 1)[0], url: `https://pokeapi.co/api/v2/pokemon/${i + 1}/` }));
      return json({ count: results.length, results });
    }
    const [recurso, clave] = camino.split('/');
    if (recurso === 'pokemon') {
      const numero = /^\d+$/.test(clave) ? Number(clave) : Number(Object.keys(POKEDEX).find((n) => POKEDEX[n][0] === clave) ?? (clave.startsWith('rival-') ? clave.slice(6) : NaN));
      return numero >= 1 && numero <= 151 ? json(respuestaPokemon(numero)) : ruta.fulfill({ status: 404, body: 'Not Found' });
    }
    if (recurso === 'move' && MOVIMIENTOS[clave]) {
      const [power, tipo, pp, es] = MOVIMIENTOS[clave];
      return json({ name: clave, power, pp, accuracy: 100, type: { name: tipo }, names: [{ language: { name: 'en' }, name: clave }, { language: { name: 'es' }, name: es }] });
    }
    return ruta.fulfill({ status: 404, body: 'Not Found' });
  });
  return pedidas;
}

// ─── Ayudas para usar la app ───

async function crearPerfil(page, nombre) {
  await page.getByLabel('Nombre del entrenador nuevo').fill(nombre);
  await page.getByRole('button', { name: 'Crear entrenador' }).click();
}

const tarjetaPerfil = (page, nombre) => page.locator('.perfil').filter({ has: page.getByRole('heading', { name: nombre, exact: true }) });
const tarjetaEquipo = (page, nombre) => page.locator('.equipo').filter({ has: page.getByRole('heading', { name: nombre, exact: true }) });

async function elegirPerfil(page, nombre) {
  await tarjetaPerfil(page, nombre).getByRole('button', { name: /Elegir|Ver sus equipos/ }).click();
  await expect(page).toHaveURL(/#\/equipos$/);
}

async function crearEquipo(page, nombre) {
  await page.getByLabel('Nombre del equipo nuevo').fill(nombre);
  await page.getByRole('button', { name: 'Crear equipo' }).click();
}

async function buscar(page, texto) {
  await page.getByLabel('Nombre o número').fill(texto);
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
}

async function agregarA(page, equipo) {
  const valor = await page.locator('#equipo-destino option').filter({ hasText: new RegExp(`^${equipo} \\(`) }).getAttribute('value');
  await page.getByLabel('Agregar a un equipo').selectOption(valor);
  await page.getByRole('button', { name: 'Agregar al equipo' }).click();
}

/** Perfil «Keo» con el equipo «Rayos» que lleva los Pokémon indicados. Termina en la vista Buscar. */
async function prepararEquipo(page, pokemon, equipo = 'Rayos') {
  await page.goto('index.html');
  await crearPerfil(page, 'Keo');
  await elegirPerfil(page, 'Keo');
  await crearEquipo(page, equipo);
  await page.getByRole('link', { name: 'Buscar', exact: true }).click();
  for (const nombre of pokemon) {
    await buscar(page, nombre);
    await expect(page.locator('#ficha')).toBeVisible();
    await agregarA(page, equipo);
    await expect(page.locator('#exito-agregar')).toBeVisible();
  }
}

/**
 * Juega el duelo hasta que termine: usa el movimiento preferido mientras tenga PP y, si no, el primero disponible.
 * @param {import('@playwright/test').Page} page
 * @param {number} [preferido] Índice del movimiento preferido.
 */
async function jugarHastaElFinal(page, preferido = 0) {
  for (let turno = 0; turno < 200 && (await page.locator('#resultado-duelo').isHidden()); turno += 1) {
    const elegido = page.locator(`#botones-movimiento [data-indice="${preferido}"]:not(:disabled)`);
    await ((await elegido.count()) ? elegido : page.locator('#botones-movimiento button:not(:disabled)').first()).click();
  }
  await expect(page.locator('#resultado-duelo')).toBeVisible();
}

const leerStorage = (page, clave) => page.evaluate((c) => JSON.parse(localStorage.getItem(c)), clave);

let errores;
test.beforeEach(({ page }) => {
  errores = vigilarErrores(page);
});
test.afterEach(() => {
  expect(errores.filter((e) => !e.includes('Failed to load resource')), 'sin errores en la consola').toEqual([]);
});

// ─── README y entregables (5 pts) ───

test('README: opción escogida al inicio, enlaces, cómo correrlo, endpoints, extras y declaración de IA', async () => {
  const readme = await leer('README.md');
  expect(readme.split('\n').slice(0, 8).join('\n')).toMatch(/Enunciado escogido: Opción A/);
  expect(readme).toContain('https://github.com/kenvper/pokebattle');
  expect(readme).toContain('https://kenvper.github.io/pokebattle/');
  expect(readme).toMatch(/## Cómo correr/);
  expect(readme).toMatch(/\/pokemon\/\{nombre o número\}/);
  expect(readme).toMatch(/\/move\/\{nombre o número\}/);
  expect(readme).toMatch(/## Extras/);
  expect(readme).toMatch(/## Declaración de uso de IA/);
});

test('estructura: un solo index.html, css/, js/, img/ y scripts externos con defer', async () => {
  const html = await leer('index.html');
  const scripts = [...html.matchAll(/<script src="([^"]+)" defer><\/script>/g)].map((m) => m[1]);
  expect(scripts).toEqual(['js/storage.js', 'js/api.js', 'js/batalla.js', 'js/ui.js', 'js/app.js']);
  expect(html).not.toMatch(/\son[a-z]+="|<script>|<style|style="/i);
  expect(html).toMatch(/<link rel="stylesheet" href="css\/estilos\.css">/);
  expect(html.match(/<link rel="stylesheet"/g)).toHaveLength(1);
  for (const archivo of ['img/emblema.svg', 'img/sin-imagen.svg']) {
    expect((await leer(archivo)).length, archivo).toBeGreaterThan(0);
  }
});

test('JavaScript puro y ordenado: localStorage solo en storage.js, fetch solo en api.js, batalla.js sin DOM', async () => {
  const js = {};
  for (const nombre of ['storage', 'api', 'batalla', 'ui', 'app']) {
    js[nombre] = sinComentarios(await leer(`js/${nombre}.js`));
  }
  for (const [nombre, codigo] of Object.entries(js)) {
    expect(/localStorage/.test(codigo), `localStorage en ${nombre}.js`).toBe(nombre === 'storage');
    expect(/\bfetch\(/.test(codigo), `fetch en ${nombre}.js`).toBe(nombre === 'api');
    expect(codigo, `${nombre}.js sin innerHTML ni librerías`).not.toMatch(/innerHTML|jQuery|\$\(|import |require\(/);
  }
  expect(js.batalla).not.toMatch(/document|window/);
  expect(js.app).toMatch(/addEventListener/);
});

// ─── HTML semántico (15 pts) ───

test('HTML semántico: header, nav, main, 4 section, article, footer, un h1 y labels en todos los campos', async ({ page }) => {
  await simularApi(page);
  await page.goto('index.html');
  for (const etiqueta of ['header', 'nav', 'main', 'footer']) {
    await expect(page.locator(etiqueta)).toHaveCount(1);
  }
  await expect(page.locator('main > section.vista')).toHaveCount(4);
  await expect(page.locator('article')).not.toHaveCount(0);
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.locator('main > section.vista > .vista__encabezado > h2')).toHaveCount(4);
  const sinLabel = await page.evaluate(() => [...document.querySelectorAll('input, select')].filter((c) => !c.labels || c.labels.length === 0).map((c) => c.id));
  expect(sinLabel).toEqual([]);
  expect(await leer('index.html')).toMatch(/<html lang="es">/);
});

// ─── Vistas, navegación, rutas protegidas y CRUD (25 pts) ───

test('SPA: un solo index.html y JavaScript muestra una vista a la vez según el hash (también con Atrás)', async ({ page }) => {
  await simularApi(page);
  await page.goto('index.html');
  await expect(page).toHaveURL(/#\/perfiles$/);
  await expect(page.locator('.vista:visible')).toHaveCount(1);
  await expect(page.locator('#vista-perfiles')).toBeVisible();
  await page.getByRole('link', { name: 'Buscar', exact: true }).click();
  await expect(page).toHaveURL(/#\/buscar$/);
  await expect(page.locator('.vista:visible')).toHaveCount(1);
  await expect(page.locator('#vista-buscar')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Buscar', exact: true })).toHaveAttribute('aria-current', 'page');
  await page.goBack();
  await expect(page.locator('#vista-perfiles')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Entrenadores' })).toHaveAttribute('aria-current', 'page');
});

test('rutas protegidas: sin perfil activo, Equipos y Duelo redirigen a Entrenadores con un mensaje', async ({ page }) => {
  await simularApi(page);
  await page.goto('index.html#/equipos');
  await expect(page).toHaveURL(/#\/perfiles$/);
  await expect(page.locator('#vista-perfiles')).toBeVisible();
  await expect(page.locator('#aviso-ruta')).toHaveText('Para ver equipos primero elegí o creá un entrenador.');
  await page.getByRole('link', { name: 'Duelo' }).click();
  await expect(page).toHaveURL(/#\/perfiles$/);
  await expect(page.locator('#aviso-ruta')).toHaveText('Para entrar a un duelo primero elegí o creá un entrenador.');
  await expect(page.locator('#vista-duelo')).toBeHidden();
});

test('perfil: validación nativa y en JS con el error junto al campo (vacío, 3 a 20 caracteres, sin repetir)', async ({ page }) => {
  await simularApi(page);
  await page.goto('index.html');
  const campo = page.getByLabel('Nombre del entrenador nuevo');
  await expect(campo).toHaveAttribute('required', '');
  await expect(campo).toHaveAttribute('minlength', '3');
  await expect(campo).toHaveAttribute('maxlength', '20');
  const error = page.locator('#error-nombre-perfil');

  await page.getByRole('button', { name: 'Crear entrenador' }).click();
  await expect(error).toHaveText('Escribí un nombre para el entrenador.');
  await expect(campo).toHaveAttribute('aria-invalid', 'true');
  await expect(campo).toBeFocused();

  await crearPerfil(page, 'Al');
  await expect(error).toHaveText('El nombre debe tener entre 3 y 20 caracteres; tiene 2.');
  await campo.fill('Ale');
  await expect(error).toBeHidden(); // se corrige mientras escribe
  await page.getByRole('button', { name: 'Crear entrenador' }).click();
  await expect(tarjetaPerfil(page, 'Ale')).toBeVisible();

  await crearPerfil(page, '  ALE ');
  await expect(error).toHaveText('Ya existe un entrenador llamado Ale. Elegí otro nombre.');
  await expect(page.locator('.perfil')).toHaveCount(1);
});

test('perfiles: crear, renombrar (validado), eliminar con confirmación y elegir el perfil activo; todo persiste', async ({ page }) => {
  await simularApi(page);
  await page.goto('index.html');
  await expect(page.locator('#perfiles-vacio')).toBeVisible();
  await crearPerfil(page, 'Keo');
  await crearPerfil(page, 'Tere');
  await expect(page.locator('.perfil')).toHaveCount(2);
  await expect(tarjetaPerfil(page, 'Keo')).toContainText('0 victorias y 0 derrotas');

  await tarjetaPerfil(page, 'Tere').getByRole('button', { name: 'Renombrar' }).click();
  const renombrar = page.getByLabel('Nuevo nombre para Tere');
  await expect(renombrar).toBeFocused();
  await renombrar.fill('keo');
  await page.getByRole('button', { name: 'Guardar nombre' }).click();
  await expect(page.locator('.perfil .mensaje-error')).toHaveText('Ya existe un entrenador llamado Keo. Elegí otro nombre.');
  await renombrar.fill('Doña Tere');
  await page.getByRole('button', { name: 'Guardar nombre' }).click();
  await expect(tarjetaPerfil(page, 'Doña Tere')).toBeVisible();

  await tarjetaPerfil(page, 'Doña Tere').getByRole('button', { name: 'Eliminar' }).click();
  await expect(page.locator('.confirmacion')).toContainText('¿Eliminar a Doña Tere');
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.locator('.perfil')).toHaveCount(2);
  await tarjetaPerfil(page, 'Doña Tere').getByRole('button', { name: 'Eliminar' }).click();
  await page.getByRole('button', { name: 'Sí, eliminar' }).click();
  await expect(page.locator('.perfil')).toHaveCount(1);

  await elegirPerfil(page, 'Keo');
  await expect(page.locator('#perfil-activo')).toHaveText('Entrenador: Keo');
  await page.reload();
  await expect(page.locator('#vista-equipos')).toBeVisible(); // el perfil activo se restauró
  await expect(page.locator('#titulo-equipos')).toHaveText('Equipos de Keo');
  expect((await leerStorage(page, 'pokebattle:perfiles')).map((p) => p.nombre)).toEqual(['Keo']);
});

test('equipos: crear, renombrar y eliminar; el nombre no se repite dentro del perfil pero sí en otro perfil', async ({ page }) => {
  await simularApi(page);
  await page.goto('index.html');
  await crearPerfil(page, 'Keo');
  await crearPerfil(page, 'Tere');
  await elegirPerfil(page, 'Keo');
  await expect(page.locator('#equipos-vacio')).toBeVisible();

  const error = page.locator('#error-nombre-equipo');
  await page.getByRole('button', { name: 'Crear equipo' }).click();
  await expect(error).toHaveText('Escribí un nombre para el equipo.');
  await crearEquipo(page, 'Rayos');
  await crearEquipo(page, 'rayos');
  await expect(error).toHaveText('Keo ya tiene un equipo llamado Rayos. Elegí otro nombre.');
  await crearEquipo(page, 'Fuego');
  await expect(page.locator('.equipo')).toHaveCount(2);

  await tarjetaEquipo(page, 'Fuego').getByRole('button', { name: 'Renombrar' }).click();
  await page.getByLabel('Nuevo nombre para Fuego').fill('Brasas');
  await page.getByRole('button', { name: 'Guardar nombre' }).click();
  await expect(tarjetaEquipo(page, 'Brasas')).toBeVisible();
  await tarjetaEquipo(page, 'Brasas').getByRole('button', { name: 'Eliminar' }).click();
  await page.getByRole('button', { name: 'Sí, eliminar' }).click();
  await expect(page.locator('.equipo')).toHaveCount(1);

  await page.getByRole('link', { name: 'Entrenadores' }).click();
  await elegirPerfil(page, 'Tere');
  await crearEquipo(page, 'Rayos'); // otro perfil: se permite
  await expect(tarjetaEquipo(page, 'Rayos')).toBeVisible();
  await page.reload();
  await expect(tarjetaEquipo(page, 'Rayos')).toBeVisible();
  const perfiles = await leerStorage(page, 'pokebattle:perfiles');
  expect(perfiles.map((p) => p.equipos.map((e) => e.nombre))).toEqual([['Rayos'], ['Rayos']]);
});

test('equipos: se ven sus Pokémon en orden y se puede quitar uno', async ({ page }) => {
  await simularApi(page);
  await prepararEquipo(page, ['pikachu', 'bulbasaur', 'squirtle']);
  await page.getByRole('link', { name: 'Equipos' }).click();
  const equipo = tarjetaEquipo(page, 'Rayos');
  await expect(equipo.locator('.equipo__cupo')).toHaveText('3 de 6');
  await expect(equipo.locator('.mini__nombre')).toHaveText(['Pikachu', 'Bulbasaur', 'Squirtle']);
  await equipo.getByRole('button', { name: 'Quitar a Bulbasaur de Rayos' }).click();
  await expect(equipo.locator('.mini__nombre')).toHaveText(['Pikachu', 'Squirtle']);
  await page.reload();
  await expect(tarjetaEquipo(page, 'Rayos').locator('.equipo__cupo')).toHaveText('2 de 6');
});

// ─── Buscador, ficha, fetch con errores y caché ───

test('buscador: no se busca vacío, y un Pokémon que no existe da un mensaje claro sin error en la consola', async ({ page }) => {
  const pedidas = await simularApi(page);
  await page.goto('index.html#/buscar');
  const campo = page.getByLabel('Nombre o número');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect(page.locator('#error-busqueda')).toHaveText('Escribí un nombre o un número para buscar.');
  await expect(campo).toHaveAttribute('aria-invalid', 'true');

  await buscar(page, 'Missingno');
  await expect(page.locator('#error-busqueda')).toHaveText('No encontramos «missingno». Revisá cómo se escribe en inglés (por ejemplo, mr-mime) o probá con su número.');
  await expect(page.locator('#ficha')).toBeHidden();
  expect(pedidas).not.toContain('pokemon/missingno'); // el índice lo descartó sin una petición que falle
  await buscar(page, '9999');
  await expect(page.locator('#error-busqueda')).toContainText('No encontramos «9999»');
});

test('ficha: sprite, nombre, tipos, HP/ataque/defensa/velocidad y 4 movimientos con daño (salta los de estado)', async ({ page }) => {
  await simularApi(page);
  await page.goto('index.html#/buscar');
  await buscar(page, '  PIKACHU ');
  await expect(page.locator('#ficha')).toBeVisible();
  await expect(page.locator('#ficha-sprite')).toHaveAttribute('src', 'https://img.test/25.png');
  await expect(page.locator('#ficha-sprite')).toHaveAttribute('alt', 'Pikachu, vista de frente');
  await expect(page.locator('#ficha-numero')).toHaveText('N.º 025');
  await expect(page.locator('#ficha-nombre')).toHaveText('Pikachu');
  await expect(page.locator('#ficha-tipos li')).toHaveText(['Eléctrico']);
  await expect(page.locator('.stats__nombre')).toHaveText(['HP', 'Ataque', 'Defensa', 'Velocidad']);
  await expect(page.locator('.stats__numero')).toHaveText(['35', '55', '40', '90']);
  // growl y tail-whip tienen power null: se saltan.
  await expect(page.locator('.movimiento-ficha__nombre')).toHaveText(['Impactrueno', 'Ataque Rápido', 'Rayo', 'Cola Férrea']);
  await expect(page.locator('.movimiento-ficha__detalle').first()).toHaveText('Eléctrico, poder 40, 30 PP');
});

test('movimientos: si tiene menos de 4 con daño, se completa con Placaje de poder 40', async ({ page }) => {
  await simularApi(page);
  await page.goto('index.html#/buscar');
  await buscar(page, '129');
  await expect(page.locator('#ficha-nombre')).toHaveText('Magikarp');
  await expect(page.locator('.movimiento-ficha__nombre')).toHaveText(['Placaje', 'Placaje', 'Placaje', 'Placaje']);
  await expect(page.locator('.movimiento-ficha__detalle')).toHaveText(Array(4).fill('Normal, poder 40, 35 PP'));
});

test('carga: indicador visible y botón deshabilitado mientras se consulta la API', async ({ page }) => {
  await simularApi(page, { demora: 700 });
  await page.goto('index.html#/buscar');
  await buscar(page, 'charmander');
  await expect(page.locator('#estado-busqueda.estado--cargando')).toContainText('Buscando «charmander»');
  await expect(page.getByRole('button', { name: 'Buscar', exact: true })).toBeDisabled();
  await expect(page.locator('#ficha-nombre')).toHaveText('Charmander');
  await expect(page.locator('#estado-busqueda')).toBeEmpty();
  await expect(page.getByRole('button', { name: 'Buscar', exact: true })).toBeEnabled();
});

test('errores de red: sin conexión o con la API caída, la persona ve un mensaje (nada falla en silencio)', async ({ page }) => {
  await simularApi(page, { modo: 'offline' });
  await page.goto('index.html#/buscar');
  await buscar(page, 'pikachu');
  await expect(page.locator('#estado-busqueda.estado--error')).toHaveText('No hay conexión con la PokéAPI. Revisá tu internet y volvé a intentar.');
  await expect(page.getByRole('button', { name: 'Buscar', exact: true })).toBeEnabled();

  await page.unrouteAll();
  errores.length = 0;
  await simularApi(page, { modo: '500' });
  await buscar(page, 'pikachu');
  await expect(page.locator('#estado-busqueda.estado--error')).toHaveText('La PokéAPI no respondió bien. Probá de nuevo en un momento.');
  errores.length = 0; // el console.warn del detalle técnico no es un error
});

test('caché obligatoria: un Pokémon ya consultado (con sus 4 movimientos) no vuelve a pedirse, ni al recargar', async ({ page }) => {
  const pedidas = await simularApi(page);
  await page.goto('index.html#/buscar');
  await buscar(page, 'pikachu');
  await expect(page.locator('#ficha-nombre')).toHaveText('Pikachu');
  const primeraVez = pedidas.length;
  expect(pedidas.filter((p) => p.startsWith('move/'))).toHaveLength(6); // recorrió hasta tener 4 con daño

  await buscar(page, 'bulbasaur');
  await expect(page.locator('#ficha-nombre')).toHaveText('Bulbasaur');
  await buscar(page, '25');
  await expect(page.locator('#ficha-nombre')).toHaveText('Pikachu');
  await page.reload();
  const antes = pedidas.length;
  await buscar(page, 'Pikachu');
  await expect(page.locator('#ficha-nombre')).toHaveText('Pikachu');
  expect(pedidas.length, 'ninguna petición nueva').toBe(antes);
  expect(pedidas.filter((p) => p === 'pokemon/25')).toHaveLength(1);
  expect(primeraVez).toBeGreaterThan(0);

  const cache = await leerStorage(page, 'pokebattle:cache-pokemon');
  expect(cache['25'].nombre).toBe('pikachu');
  expect(cache['25'].movimientos.map((m) => m.poder)).toEqual([40, 40, 90, 100]);
});

test('agregar al equipo: necesita perfil, máximo 6 por equipo y sin repetir el mismo Pokémon', async ({ page }) => {
  await simularApi(page);
  await page.goto('index.html#/buscar');
  await buscar(page, 'pikachu');
  await page.getByRole('button', { name: 'Agregar al equipo' }).click();
  await expect(page.locator('#error-equipo-destino')).toHaveText('Primero elegí o creá un entrenador en la sección Entrenadores.');

  await prepararEquipo(page, ['pikachu']);
  await agregarA(page, 'Rayos');
  await expect(page.locator('#error-equipo-destino')).toHaveText('Pikachu ya está en Rayos. Un equipo no puede repetir Pokémon.');
  for (const nombre of ['rival-10', 'rival-11', 'rival-12', 'rival-13', 'rival-14']) {
    await buscar(page, nombre);
    await expect(page.locator('#ficha')).toBeVisible();
    await agregarA(page, 'Rayos');
  }
  await expect(page.locator('#exito-agregar')).toHaveText('Rival 14 quedó en Rayos (6 de 6).');
  await buscar(page, 'squirtle');
  await expect(page.locator('#ficha')).toBeVisible();
  await agregarA(page, 'Rayos');
  await expect(page.locator('#error-equipo-destino')).toHaveText('Rayos ya tiene 6 Pokémon. Quitá uno o elegí otro equipo.');
  expect((await leerStorage(page, 'pokebattle:perfiles'))[0].equipos[0].pokemon).toHaveLength(6);
});

// ─── Lógica de batalla (funciones puras de batalla.js) ───

test('fórmula de daño de la consigna, con mínimo 1', async ({ page }) => {
  await simularApi(page);
  await page.goto('index.html');
  const resultados = await page.evaluate(() => [
    calcularDano(40, 55, 40), // floor(40*55/40*0.5) = floor(27.5)
    calcularDano(90, 55, 49), // floor(50.51)
    calcularDano(10, 5, 200), // floor(0.125) = 0 → 1
    calcularDano(100, 134, 65),
  ]);
  expect(resultados).toEqual([27, 50, 1, 103]);
  expect(sinComentarios(await leer('js/batalla.js'))).toMatch(/Math\.floor\(\(poderDelMovimiento \* ataqueDelAtacante\) \/ defensaDelDefensor \* 0\.5\)[\s\S]*Math\.max\(1, danoCalculado\)/);
});

test('orden del turno: ataca primero el más rápido; si empatan, el jugador; un K.O. impide el contraataque', async ({ page }) => {
  await simularApi(page);
  await page.goto('index.html');
  const r = await page.evaluate(() => {
    const crear = (nombre, [hp, ataque, defensa, velocidad], poder = 40) => ({
      id: 1, nombre, tipos: ['normal'], stats: { hp, ataque, defensa, velocidad },
      movimientos: Array(4).fill({ nombre: 'golpe', etiqueta: 'Golpe', poder, tipo: 'normal', pp: 10 }),
    });
    const sinCritico = () => 0.99;
    const empate = quienAtacaPrimero(crearLuchador(crear('a', [50, 50, 50, 70])), crearLuchador(crear('b', [50, 50, 50, 70])));
    const lenta = quienAtacaPrimero(crearLuchador(crear('a', [50, 50, 50, 30])), crearLuchador(crear('b', [50, 50, 50, 70])));

    // La IA es más rápida y deja al jugador en 0: el jugador no ataca ese turno.
    const duelo = crearDuelo([crear('lento', [5, 50, 50, 10])], [crear('rapido', [80, 50, 50, 90])]);
    const registros = jugarTurno(duelo, 0, sinCritico);
    return {
      empate, lenta,
      ataques: registros.filter((x) => x.tipo === 'ataque').map((x) => `${x.bando}:${x.atacante}`),
      hpIA: duelo.ia.equipo[0].hp, ganador: duelo.ganador,
      tipos: registros.map((x) => x.tipo),
    };
  });
  expect(r.empate).toBe('jugador');
  expect(r.lenta).toBe('ia');
  expect(r.ataques).toEqual(['ia:rapido']);
  expect(r.hpIA).toBe(80);
  expect(r.ganador).toBe('ia');
  expect(r.tipos).toEqual(['turno', 'ataque', 'debilitado', 'fin']);
});

test('cambios de Pokémon: al llegar a 0 HP entra el siguiente en orden; termina cuando un bando no tiene a nadie', async ({ page }) => {
  await simularApi(page);
  await page.goto('index.html');
  const r = await page.evaluate(() => {
    const crear = (nombre, [hp, ataque, defensa, velocidad]) => ({
      id: 1, nombre, tipos: ['normal'], stats: { hp, ataque, defensa, velocidad },
      movimientos: Array(4).fill({ nombre: 'golpe', etiqueta: 'Golpe', poder: 100, tipo: 'normal', pp: 10 }),
    });
    const duelo = crearDuelo(
      [crear('fuerte', [200, 100, 100, 99])],
      [crear('uno', [10, 10, 10, 1]), crear('dos', [10, 10, 10, 1]), crear('tres', [10, 10, 10, 1])],
    );
    const turnos = [];
    while (!duelo.ganador && duelo.turno < 10) {
      turnos.push(jugarTurno(duelo, 0, () => 0.99).filter((x) => x.tipo !== 'turno').map((x) => `${x.tipo}:${x.pokemon ?? x.atacante ?? x.ganador}`));
    }
    return { turnos, ganador: duelo.ganador, activo: duelo.ia.activo, hp: duelo.ia.equipo.map((l) => l.hp) };
  });
  expect(r.turnos).toEqual([
    ['ataque:fuerte', 'debilitado:uno', 'entra:dos'],
    ['ataque:fuerte', 'debilitado:dos', 'entra:tres'],
    ['ataque:fuerte', 'debilitado:tres', 'fin:jugador'],
  ]);
  expect(r.ganador).toBe('jugador');
  expect(r.hp).toEqual([0, 0, 0]);
});

test('IA: elige al azar uno de sus 4 movimientos, y su equipo son 3 Pokémon distintos de una lista fija', async ({ page }) => {
  await simularApi(page);
  await page.goto('index.html');
  const r = await page.evaluate(() => {
    const luchador = crearLuchador({ id: 1, nombre: 'x', tipos: ['normal'], stats: { hp: 1, ataque: 1, defensa: 1, velocidad: 1 },
      movimientos: ['a', 'b', 'c', 'd'].map((n) => ({ nombre: n, etiqueta: n, poder: 40, tipo: 'normal', pp: 5 })) });
    const elegidos = [0, 0.3, 0.6, 0.99].map((valor) => elegirMovimientoIA(luchador, () => valor));
    const equipos = Array.from({ length: 50 }, () => elegirAlAzar(POKEMON_DE_LA_IA, TAMANO_EQUIPO_IA));
    return { elegidos, equipos, lista: POKEMON_DE_LA_IA };
  });
  expect(r.elegidos).toEqual([0, 1, 2, 3]);
  for (const equipo of r.equipos) {
    expect(equipo).toHaveLength(3);
    expect(new Set(equipo).size).toBe(3);
    for (const numero of equipo) {
      expect(r.lista).toContain(numero);
    }
  }
});

test('extras: ventaja por tipos, golpe crítico (15 %) y PP limitados con Forcejeo al agotarse', async ({ page }) => {
  await simularApi(page);
  await page.goto('index.html');
  const r = await page.evaluate(() => {
    const crear = (nombre, tipos, pp = 10) => ({
      id: 1, nombre, tipos, stats: { hp: 500, ataque: 50, defensa: 50, velocidad: 50 },
      movimientos: [{ nombre: 'llama', etiqueta: 'Llama', poder: 40, tipo: 'fire', pp }, ...Array(3).fill({ nombre: 'g', etiqueta: 'G', poder: 40, tipo: 'normal', pp: 0 })],
    });
    const tipos = [multiplicadorPorTipo('fire', ['grass']), multiplicadorPorTipo('fire', ['water']), multiplicadorPorTipo('electric', ['water', 'flying']), multiplicadorPorTipo('normal', ['ghost'])];
    const base = calcularDano(40, 50, 50); // 20
    const normal = calcularDanoFinal({ poder: 40, tipo: 'fire' }, crearLuchador(crear('a', ['fire'])), crearLuchador(crear('b', ['grass'])), false).dano;
    const critico = calcularDanoFinal({ poder: 40, tipo: 'fire' }, crearLuchador(crear('a', ['fire'])), crearLuchador(crear('b', ['grass'])), true).dano;

    const duelo = crearDuelo([crear('j', ['normal'], 1)], [crear('ia', ['normal'], 1)]);
    jugarTurno(duelo, 0, () => 0.99);
    const disponibles = movimientosDisponibles(duelo.jugador.equipo[0]);
    const iaSinPp = elegirMovimientoIA(duelo.ia.equipo[0], () => 0.5);
    const conForcejeo = jugarTurno(duelo, -1, () => 0.99).filter((x) => x.tipo === 'ataque').map((x) => x.movimiento);
    return { tipos, base, normal, critico, ppJugador: duelo.jugador.equipo[0].pp[0], disponibles, iaSinPp, conForcejeo, umbral: PROBABILIDAD_CRITICO };
  });
  expect(r.tipos).toEqual([2, 0.5, 4, 0.5]);
  expect(r.base).toBe(20);
  expect(r.normal).toBe(40);
  expect(r.critico).toBe(80);
  expect(r.umbral).toBe(0.15);
  expect(r.ppJugador).toBe(0);
  expect(r.disponibles).toEqual([]);
  expect(r.iaSinPp).toBe(-1);
  expect(r.conForcejeo).toEqual(['Forcejeo', 'Forcejeo']);
});

// ─── Duelo completo en la interfaz ───

test('duelo: no se puede empezar sin elegir equipo ni con un equipo vacío', async ({ page }) => {
  await simularApi(page);
  await page.goto('index.html');
  await crearPerfil(page, 'Keo');
  await elegirPerfil(page, 'Keo');
  await page.getByRole('link', { name: 'Duelo' }).click();
  await page.getByRole('button', { name: 'Empezar duelo' }).click();
  await expect(page.locator('#error-equipo-duelo')).toHaveText('Keo no tiene equipos. Creá uno en la sección Equipos y agregale Pokémon.');

  await page.getByRole('link', { name: 'Equipos' }).click();
  await crearEquipo(page, 'Vacío');
  await tarjetaEquipo(page, 'Vacío').getByRole('button', { name: 'Usar en un duelo' }).click();
  await expect(page).toHaveURL(/#\/duelo$/);
  await expect(page.getByLabel('Equipo para el duelo')).toHaveValue(/equipo-/);
  await page.getByRole('button', { name: 'Empezar duelo' }).click();
  await expect(page.locator('#error-equipo-duelo')).toHaveText('Vacío está vacío. Agregale al menos un Pokémon antes del duelo.');
  await expect(page.locator('#arena')).toBeHidden();
});

test('duelo: turno a turno con log (quién, movimiento, daño, HP con barra); al ganar sube el récord y persiste', async ({ page }) => {
  await simularApi(page);
  await prepararEquipo(page, ['pikachu']);
  // Fijamos el equipo de la IA (3 rivales genéricos) para que el duelo sea reproducible.
  await page.evaluate(() => {
    window.elegirAlAzar = () => [10, 11, 12];
  });
  await page.getByRole('link', { name: 'Duelo' }).click();
  await page.getByLabel('Equipo para el duelo').selectOption({ label: 'Rayos (1 de 6)' });
  await page.getByRole('button', { name: 'Empezar duelo' }).click();

  await expect(page.locator('#arena')).toBeVisible();
  await expect(page.locator('#nombre-jugador')).toHaveText('Pikachu');
  await expect(page.locator('#reserva-ia li')).toHaveCount(3);
  await expect(page.locator('#botones-movimiento button')).toHaveCount(4);
  await expect(page.locator('#botones-movimiento button').nth(2)).toContainText('RayoEléctrico, poder 90PP 15 / 15');
  await expect(page.locator('#hp-jugador')).toHaveAttribute('max', '35');

  await page.locator('#botones-movimiento button').nth(2).click();
  const ataque = page.locator('#registro-duelo .registro__item--ataque').first();
  await expect(ataque).toContainText(/^Tu Pikachu usó Rayo e hizo \d+ de daño\./);
  await expect(ataque).toContainText(/Rival 10 rival queda con 0 \/ 30 HP\./);
  await expect(ataque.locator('meter')).toHaveCount(1);
  await expect(page.locator('#botones-movimiento button').nth(2)).toContainText('PP 14 / 15');

  await jugarHastaElFinal(page, 2);
  await expect(page.locator('#resultado-titulo')).toHaveText('Ganaste el duelo');
  await expect(page.locator('#resultado-detalle')).toContainText('Récord de Keo: 1 victoria y 0 derrotas.');
  await expect(page.locator('#registro-duelo li').last()).toHaveText('Ganaste el duelo.');
  await expect(page.locator('#botones-movimiento button:not(:disabled)')).toHaveCount(0);

  await page.reload();
  await page.getByRole('link', { name: 'Entrenadores' }).click();
  await expect(tarjetaPerfil(page, 'Keo')).toContainText('1 victoria y 0 derrotas');
  expect((await leerStorage(page, 'pokebattle:perfiles'))[0].victorias).toBe(1);
});

test('duelo: al perder sube la derrota; «Jugar otro duelo» vuelve a elegir equipo', async ({ page }) => {
  await simularApi(page);
  await prepararEquipo(page, ['magikarp'], 'Peces');
  await page.getByRole('link', { name: 'Duelo' }).click();
  await page.getByLabel('Equipo para el duelo').selectOption({ label: 'Peces (1 de 6)' });
  await page.getByRole('button', { name: 'Empezar duelo' }).click();
  await jugarHastaElFinal(page);
  await expect(page.locator('#resultado-titulo')).toHaveText('La IA ganó el duelo');
  await expect(page.locator('#resultado-detalle')).toContainText('Récord de Keo: 0 victorias y 1 derrota.');
  await expect(page.locator('#luchador-jugador')).toHaveClass(/luchador--debilitado/);
  await page.getByRole('button', { name: 'Jugar otro duelo' }).click();
  await expect(page.locator('#form-duelo')).toBeVisible();
  await expect(page.locator('#arena')).toBeHidden();
  expect((await leerStorage(page, 'pokebattle:perfiles'))[0].derrotas).toBe(1);
});

// ─── localStorage ───

test('localStorage: perfiles, equipos, récord, caché y perfil activo se restauran; datos dañados no rompen la app', async ({ page }) => {
  await simularApi(page);
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('sembrado')) {
      sessionStorage.setItem('sembrado', '1');
      localStorage.setItem('pokebattle:perfiles', '{esto no es json');
      localStorage.setItem('pokebattle:cache-pokemon', '[1,2]');
    }
  });
  await page.goto('index.html');
  await expect(page.locator('#perfiles-vacio')).toBeVisible();
  const claves = await page.evaluate(() => [CLAVE_PERFILES, CLAVE_PERFIL_ACTIVO, CLAVE_CACHE_POKEMON]);
  expect(claves).toEqual(['pokebattle:perfiles', 'pokebattle:perfil-activo', 'pokebattle:cache-pokemon']);
  expect(sinComentarios(await leer('js/storage.js'))).toMatch(/try \{[\s\S]*JSON\.parse[\s\S]*\} catch/);
});

// ─── CSS (20 pts) ───

test('CSS propio: custom properties en :root, Flexbox y Grid, 3 breakpoints reales y nada de frameworks', async () => {
  const css = sinComentarios(await leer('css/estilos.css'));
  const raiz = css.match(/:root\s*\{([^}]*)\}/)[1];
  expect((raiz.match(/--[\w-]+:/g) ?? []).length).toBeGreaterThanOrEqual(10);
  expect(css).toMatch(/display: flex/);
  expect(css).toMatch(/display: grid/);
  const breakpoints = [...css.matchAll(/@media \(min-width: (\d+)px\)/g)].map((m) => Number(m[1]));
  expect(breakpoints).toEqual([600, 900, 1200]);
  expect(css).not.toMatch(/bootstrap|tailwind|@import/i);
  expect(css.match(/var\(--/g).length).toBeGreaterThan(80);
});

for (const ancho of ANCHOS) {
  test(`responsive a ${ancho}px: sin scroll horizontal en las 4 vistas y el duelo se puede jugar`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 900 });
    await simularApi(page);
    await prepararEquipo(page, ['pikachu', 'bulbasaur']);
    for (const ruta of ['perfiles', 'equipos', 'buscar']) {
      await page.goto(`index.html#/${ruta}`);
      await expect(page.locator(`#vista-${ruta}`)).toBeVisible();
      await sinScrollHorizontal(page);
    }
    await page.getByRole('link', { name: 'Duelo' }).click();
    await page.getByLabel('Equipo para el duelo').selectOption({ index: 1 });
    await page.getByRole('button', { name: 'Empezar duelo' }).click();
    await expect(page.locator('#arena')).toBeVisible();
    await sinScrollHorizontal(page);
    const boton = page.locator('#botones-movimiento button').first();
    await expect(boton).toBeInViewport({ ratio: 0.1 });
    const caja = await boton.boundingBox();
    expect(caja.height).toBeGreaterThanOrEqual(44);
    await boton.click();
    await expect(page.locator('#registro-duelo .registro__item--ataque')).not.toHaveCount(0);
  });
}

// ─── PokéAPI real ───

test('PokéAPI real: busca a Pikachu y arma sus 4 movimientos con daño', async ({ page }) => {
  test.skip(Boolean(process.env.SIN_RED), 'SIN_RED=1: sin acceso a internet');
  test.setTimeout(60_000);
  await page.goto('index.html#/buscar');
  await buscar(page, 'pikachu');
  await expect(page.locator('#ficha-nombre')).toHaveText('Pikachu', { timeout: 45_000 });
  await expect(page.locator('#ficha-sprite')).toHaveAttribute('src', /^https:\/\/raw\.githubusercontent\.com\//);
  await expect(page.locator('.movimiento-ficha')).toHaveCount(4);
  const poderes = await page.locator('.movimiento-ficha__detalle').allTextContents();
  for (const texto of poderes) {
    expect(texto).toMatch(/poder \d+/);
  }
});
