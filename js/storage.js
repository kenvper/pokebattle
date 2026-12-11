// PokéBattle · storage.js
// Único archivo que toca localStorage. Guardamos cinco cosas, cada una con su clave:
//   - los perfiles (con su récord y sus equipos);
//   - el id del perfil activo;
//   - la caché de Pokémon consultados (cada uno con sus 4 movimientos);
//   - la caché de movimientos (para no volver a pedir /move/ que ya conocemos);
//   - el índice de nombres de la PokéAPI (para avisar «no existe» sin hacer una petición que falle).

const CLAVE_PERFILES = 'pokebattle:perfiles';
const CLAVE_PERFIL_ACTIVO = 'pokebattle:perfil-activo';
const CLAVE_CACHE_POKEMON = 'pokebattle:cache-pokemon';
const CLAVE_CACHE_MOVIMIENTOS = 'pokebattle:cache-movimientos';
const CLAVE_INDICE = 'pokebattle:indice-pokemon';

/**
 * Lee un valor JSON de localStorage. Si no existe, está dañado o no tiene el tipo esperado,
 * devuelve el valor por defecto en lugar de romper la app.
 * @param {string} clave Clave de localStorage.
 * @param {*} porDefecto Valor que devolvemos si no hay nada útil guardado.
 * @returns {*} El valor guardado o el valor por defecto.
 */
function leerJson(clave, porDefecto) {
  try {
    const texto = localStorage.getItem(clave);
    if (texto === null) {
      return porDefecto;
    }
    const valor = JSON.parse(texto);
    const esObjeto = (dato) => typeof dato === 'object' && dato !== null && !Array.isArray(dato);
    let mismoTipo = typeof valor === typeof porDefecto;
    if (Array.isArray(porDefecto)) {
      mismoTipo = Array.isArray(valor);
    } else if (esObjeto(porDefecto)) {
      mismoTipo = esObjeto(valor);
    }
    return mismoTipo ? valor : porDefecto;
  } catch {
    return porDefecto;
  }
}

/**
 * Guarda un valor como JSON. Si el navegador no deja guardar (modo privado o espacio lleno),
 * lo avisamos en la consola y la app sigue funcionando en memoria.
 * @param {string} clave Clave de localStorage.
 * @param {*} valor Valor serializable.
 * @returns {boolean} true si se guardó.
 */
function guardarJson(clave, valor) {
  try {
    localStorage.setItem(clave, JSON.stringify(valor));
    return true;
  } catch (error) {
    console.warn(`No pudimos guardar «${clave}»:`, error.message);
    return false;
  }
}

/** @returns {Array<object>} Los perfiles guardados (o un array vacío). */
function cargarPerfiles() {
  return leerJson(CLAVE_PERFILES, []);
}

/** @param {Array<object>} perfiles Todos los perfiles, con sus equipos y su récord. */
function guardarPerfiles(perfiles) {
  guardarJson(CLAVE_PERFILES, perfiles);
}

/** @returns {string|null} El id del perfil activo, o null si no hay ninguno. */
function cargarPerfilActivo() {
  const id = leerJson(CLAVE_PERFIL_ACTIVO, '');
  return id === '' ? null : id;
}

/** @param {string|null} id El id del perfil activo; null para cerrar la sesión del perfil. */
function guardarPerfilActivo(id) {
  guardarJson(CLAVE_PERFIL_ACTIVO, id ?? '');
}

/** @returns {Object<string, object>} Pokémon ya consultados, por número. */
function cargarCachePokemon() {
  return leerJson(CLAVE_CACHE_POKEMON, {});
}

/** @param {Object<string, object>} cache Pokémon ya consultados, por número. */
function guardarCachePokemon(cache) {
  guardarJson(CLAVE_CACHE_POKEMON, cache);
}

/** @returns {Object<string, object>} Movimientos ya consultados, por nombre en inglés. */
function cargarCacheMovimientos() {
  return leerJson(CLAVE_CACHE_MOVIMIENTOS, {});
}

/** @param {Object<string, object>} cache Movimientos ya consultados, por nombre en inglés. */
function guardarCacheMovimientos(cache) {
  guardarJson(CLAVE_CACHE_MOVIMIENTOS, cache);
}

/** @returns {Object<string, number>} Índice nombre → número de todos los Pokémon de la PokéAPI. */
function cargarIndicePokemon() {
  return leerJson(CLAVE_INDICE, {});
}

/** @param {Object<string, number>} indice Índice nombre → número. */
function guardarIndicePokemon(indice) {
  guardarJson(CLAVE_INDICE, indice);
}
