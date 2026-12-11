// PokéBattle · api.js
// Único archivo que usa fetch. Habla con la PokéAPI y aplica la caché obligatoria:
// si un Pokémon (con sus 4 movimientos) ya está guardado, lo usamos y no hacemos otra petición.
/* global cargarCachePokemon, guardarCachePokemon, cargarCacheMovimientos, guardarCacheMovimientos,
   cargarIndicePokemon, guardarIndicePokemon */

const URL_POKEAPI = 'https://pokeapi.co/api/v2';

/** Movimiento con el que completamos a los Pokémon que tienen menos de 4 movimientos con daño. */
const PLACAJE = Object.freeze({ nombre: 'placaje', etiqueta: 'Placaje', poder: 40, tipo: 'normal', pp: 35 });

/** Cuántos movimientos con daño necesita cada Pokémon para la batalla. */
const MOVIMIENTOS_POR_POKEMON = 4;

/**
 * Error con un tipo que la interfaz entiende: 'no-encontrado', 'sin-conexion' o 'servidor'.
 * Así la interfaz puede mostrar un mensaje claro según lo que pasó.
 */
class ErrorPokeApi extends Error {
  /**
   * @param {string} tipo 'no-encontrado' | 'sin-conexion' | 'servidor'.
   * @param {string} mensaje Detalle técnico (para la consola).
   */
  constructor(tipo, mensaje) {
    super(mensaje);
    this.name = 'ErrorPokeApi';
    this.tipo = tipo;
  }
}

/**
 * Pide una URL y devuelve el JSON. Revisa respuesta.ok y distingue
 * «no existe» (404), «el servidor falló» (otro código) y «no hubo respuesta» (sin internet).
 * @param {string} url Dirección completa.
 * @returns {Promise<object>} El cuerpo de la respuesta ya convertido.
 */
async function pedirJson(url) {
  let respuesta;
  try {
    respuesta = await fetch(url);
  } catch (errorDeRed) {
    throw new ErrorPokeApi('sin-conexion', `No hubo respuesta de la PokéAPI: ${errorDeRed.message}`);
  }
  if (respuesta.status === 404) {
    throw new ErrorPokeApi('no-encontrado', `La PokéAPI respondió 404 para ${url}`);
  }
  if (!respuesta.ok) {
    throw new ErrorPokeApi('servidor', `La PokéAPI respondió ${respuesta.status}`);
  }
  return respuesta.json();
}

/**
 * Convierte lo que escribió la persona en lo que entiende la PokéAPI:
 * minúsculas, sin espacios en los extremos, espacios internos como guiones y números sin ceros a la izquierda.
 * @param {string} texto Lo escrito en el buscador, por ejemplo «  Mr Mime » o «025».
 * @returns {string} Por ejemplo «mr-mime» o «25».
 */
function normalizarBusqueda(texto) {
  const limpio = texto.toLowerCase().trim().replace(/\s+/g, '-');
  return /^\d+$/.test(limpio) ? String(Number(limpio)) : limpio;
}

/**
 * Saca el número de un Pokémon de su URL de la PokéAPI.
 * @param {string} url Por ejemplo «https://pokeapi.co/api/v2/pokemon/25/».
 * @returns {number} Por ejemplo 25.
 */
function numeroDesdeUrl(url) {
  return Number(url.split('/').filter(Boolean).pop());
}

/**
 * Devuelve el índice nombre → número de todos los Pokémon. Lo pedimos una sola vez y queda en caché.
 * Con él avisamos «no existe» sin hacer una petición que termine en 404.
 * @returns {Promise<Object<string, number>>} El índice (vacío si no se pudo obtener).
 */
async function obtenerIndicePokemon() {
  const guardado = cargarIndicePokemon();
  if (Object.keys(guardado).length > 0) {
    return guardado;
  }
  const datos = await pedirJson(`${URL_POKEAPI}/pokemon?limit=2000`);
  const indice = {};
  for (const resultado of datos.results ?? []) {
    indice[resultado.name] = numeroDesdeUrl(resultado.url);
  }
  guardarIndicePokemon(indice);
  return indice;
}

/**
 * Busca un Pokémon en el índice por nombre o por número.
 * @param {Object<string, number>} indice Índice nombre → número.
 * @param {string} consulta Búsqueda ya normalizada.
 * @returns {number|null} El número del Pokémon, o null si no existe.
 */
function buscarEnIndice(indice, consulta) {
  if (/^\d+$/.test(consulta)) {
    const numero = Number(consulta);
    return Object.values(indice).includes(numero) ? numero : null;
  }
  return indice[consulta] ?? null;
}

/**
 * Busca en la caché un Pokémon por número o por nombre.
 * @param {Object<string, object>} cache Caché de Pokémon.
 * @param {string} consulta Búsqueda normalizada.
 * @returns {object|null} El Pokémon guardado, o null.
 */
function buscarEnCache(cache, consulta) {
  if (cache[consulta]) {
    return cache[consulta];
  }
  return Object.values(cache).find((pokemon) => pokemon.nombre === consulta) ?? null;
}

/**
 * Consulta /move/{nombre} y se queda con lo que usamos en la batalla. También usa su propia caché.
 * @param {{name: string, url: string}} referencia Entrada de la lista moves del Pokémon.
 * @returns {Promise<object>} {nombre, etiqueta, poder (null si no hace daño), tipo, pp}.
 */
async function obtenerMovimiento(referencia) {
  const cache = cargarCacheMovimientos();
  if (cache[referencia.name]) {
    return cache[referencia.name];
  }
  const datos = await pedirJson(referencia.url);
  const enEspanol = (datos.names ?? []).find((nombre) => nombre.language?.name === 'es');
  const movimiento = {
    nombre: datos.name,
    etiqueta: enEspanol ? enEspanol.name : datos.name.replace(/-/g, ' '),
    poder: datos.power,
    tipo: datos.type?.name ?? 'normal',
    pp: datos.pp ?? 10,
  };
  cache[referencia.name] = movimiento;
  guardarCacheMovimientos(cache);
  return movimiento;
}

/**
 * Recorre la lista moves en orden y consulta cada movimiento hasta tener 4 con poder (power distinto de null).
 * Si no alcanzan, completa con Placaje (poder 40).
 * @param {Array<{move: {name: string, url: string}}>} lista La lista moves de /pokemon/{id}.
 * @param {function(number): void} [alAvanzar] Avisa cuántos movimientos con daño llevamos (para el indicador de carga).
 * @returns {Promise<Array<object>>} Exactamente 4 movimientos.
 */
async function elegirMovimientos(lista, alAvanzar = () => {}) {
  const elegidos = [];
  for (const entrada of lista) {
    if (elegidos.length === MOVIMIENTOS_POR_POKEMON) {
      break;
    }
    const movimiento = await obtenerMovimiento(entrada.move);
    if (movimiento.poder !== null) {
      elegidos.push(movimiento);
      alAvanzar(elegidos.length);
    }
  }
  while (elegidos.length < MOVIMIENTOS_POR_POKEMON) {
    elegidos.push({ ...PLACAJE });
  }
  return elegidos;
}

/**
 * Se queda solo con lo que la app usa de la respuesta de /pokemon/{id}.
 * @param {object} datos Respuesta de la PokéAPI.
 * @param {Array<object>} movimientos Los 4 movimientos ya elegidos.
 * @returns {object} El Pokémon listo para guardar en la caché.
 */
function resumirPokemon(datos, movimientos) {
  const stat = (nombre) => datos.stats.find((s) => s.stat.name === nombre)?.base_stat ?? 1;
  return {
    id: datos.id,
    nombre: datos.name,
    sprite: datos.sprites?.front_default ?? null,
    spriteEspalda: datos.sprites?.back_default ?? null,
    tipos: datos.types.map((t) => t.type.name),
    stats: { hp: stat('hp'), ataque: stat('attack'), defensa: stat('defense'), velocidad: stat('speed') },
    movimientos,
  };
}

/**
 * Devuelve un Pokémon con sus 4 movimientos de batalla. Primero mira la caché; si no está,
 * valida el nombre con el índice, consulta la PokéAPI y lo guarda en la caché.
 * @param {string|number} nombreONumero Lo que escribió la persona, o un número.
 * @param {function(string): void} [alAvanzar] Mensajes para el indicador de carga.
 * @returns {Promise<object>} El Pokémon resumido.
 * @throws {ErrorPokeApi} 'no-encontrado', 'sin-conexion' o 'servidor'.
 */
async function obtenerPokemon(nombreONumero, alAvanzar = () => {}) {
  const consulta = normalizarBusqueda(String(nombreONumero));
  const enCache = buscarEnCache(cargarCachePokemon(), consulta);
  if (enCache) {
    return enCache;
  }

  alAvanzar('Revisando que exista…');
  let numero = consulta;
  try {
    const indice = await obtenerIndicePokemon();
    const encontrado = buscarEnIndice(indice, consulta);
    if (encontrado === null) {
      throw new ErrorPokeApi('no-encontrado', `«${consulta}» no está en el índice de la PokéAPI`);
    }
    numero = String(encontrado);
  } catch (error) {
    // Si el índice no se pudo descargar, seguimos con la consulta directa: la PokéAPI dirá si existe.
    if (error.tipo === 'no-encontrado') {
      throw error;
    }
  }

  alAvanzar('Descargando sus datos…');
  const datos = await pedirJson(`${URL_POKEAPI}/pokemon/${numero}`);
  const movimientos = await elegirMovimientos(datos.moves ?? [], (cuantos) => {
    alAvanzar(`Eligiendo movimientos con daño (${cuantos} de ${MOVIMIENTOS_POR_POKEMON})…`);
  });
  const pokemon = resumirPokemon(datos, movimientos);

  const cache = cargarCachePokemon();
  cache[pokemon.id] = pokemon;
  guardarCachePokemon(cache);
  return pokemon;
}
