// PokéBattle · app.js
// Estado de la app, navegación SPA por hash con rutas protegidas, validación de formularios,
// eventos (con delegación en las listas) y el control del duelo. Se carga de último.
/* global cargarPerfiles, guardarPerfiles, cargarPerfilActivo, guardarPerfilActivo,
   obtenerPokemon, normalizarBusqueda,
   crearDuelo, jugarTurno, luchadorActivo, elegirAlAzar,
   MAXIMO_POR_EQUIPO, nombreLegible, mostrarErrorCampo, limpiarErrorCampo, mostrarEstado, mostrarAvisoRuta,
   mostrarVista, pintarPerfilActivo, pintarPerfiles, pintarEquipos, llenarSelectEquipos, pintarFicha,
   mostrarExitoAgregar, pintarLuchador, pintarBotonesMovimiento, agregarAlRegistro, limpiarArena, mostrarResultado */

// ─── Datos fijos ───

const RUTAS = ['perfiles', 'equipos', 'buscar', 'duelo'];

/** Rutas que necesitan un perfil activo, con el mensaje que mostramos al redirigir. */
const RUTAS_PROTEGIDAS = {
  equipos: 'Para ver equipos primero elegí o creá un entrenador.',
  duelo: 'Para entrar a un duelo primero elegí o creá un entrenador.',
};

/** Lista fija de la que sale el equipo de la IA (Pokémon de la primera generación). */
const POKEMON_DE_LA_IA = [1, 4, 7, 12, 25, 26, 31, 34, 38, 59, 62, 65, 68, 76, 94, 103, 106, 107, 115, 121, 130, 131, 134, 135, 136, 142, 143, 149];
const TAMANO_EQUIPO_IA = 3;

// ─── Estado ───

let perfiles = normalizarPerfiles(cargarPerfiles());
let idPerfilActivo = perfiles.some((perfil) => perfil.id === cargarPerfilActivo()) ? cargarPerfilActivo() : null;
/** Qué tarjeta está renombrando o pidiendo confirmación para eliminar. */
let edicionPerfil = { id: null, modo: 'normal' };
let edicionEquipo = { id: null, modo: 'normal' };
/** El Pokémon que muestra la ficha del buscador. */
let pokemonEnFicha = null;
/** Cada búsqueda nueva invalida las respuestas de las anteriores que lleguen tarde. */
let numeroDeBusqueda = 0;
let duelo = null;
let equipoPreferidoParaDuelo = null;

// ─── Utilidades del estado ───

/**
 * Asegura que los perfiles leídos tengan la forma que esperamos (por si el localStorage viene de otra versión).
 * @param {Array<object>} lista Perfiles leídos.
 * @returns {Array<object>} Perfiles completos.
 */
function normalizarPerfiles(lista) {
  return lista
    .filter((perfil) => perfil && typeof perfil.id === 'string' && typeof perfil.nombre === 'string')
    .map((perfil) => ({
      id: perfil.id,
      nombre: perfil.nombre,
      victorias: Number(perfil.victorias) || 0,
      derrotas: Number(perfil.derrotas) || 0,
      equipos: (Array.isArray(perfil.equipos) ? perfil.equipos : [])
        .filter((equipo) => equipo && typeof equipo.id === 'string')
        .map((equipo) => ({ id: equipo.id, nombre: String(equipo.nombre), pokemon: Array.isArray(equipo.pokemon) ? equipo.pokemon : [] })),
    }));
}

/**
 * @param {string} prefijo 'perfil' o 'equipo'.
 * @returns {string} Un id único, por ejemplo «perfil-lx3k9a-4f2c1».
 */
function generarId(prefijo) {
  return `${prefijo}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/** @returns {object|null} El perfil activo, o null. */
function perfilActivo() {
  return perfiles.find((perfil) => perfil.id === idPerfilActivo) ?? null;
}

/**
 * @param {string} id id del equipo.
 * @returns {object|null} El equipo del perfil activo con ese id.
 */
function buscarEquipo(id) {
  return perfilActivo()?.equipos.find((equipo) => equipo.id === id) ?? null;
}

/**
 * Compara nombres sin importar mayúsculas, tildes ni espacios de los extremos.
 * @param {string} a Un nombre.
 * @param {string} b Otro nombre.
 * @returns {boolean} true si se consideran el mismo nombre.
 */
function mismoNombre(a, b) {
  return a.trim().localeCompare(b.trim(), 'es', { sensitivity: 'base' }) === 0;
}

/** Guarda perfiles y perfil activo. */
function guardarTodo() {
  guardarPerfiles(perfiles);
  guardarPerfilActivo(idPerfilActivo);
}

// ─── Validaciones (devuelven el mensaje de error, o '' si todo está bien) ───

/**
 * Nombre de perfil: obligatorio, de 3 a 20 caracteres y sin repetir el de otro perfil.
 * @param {string} texto Lo escrito.
 * @param {string|null} idPropio Al renombrar, el id del perfil (puede quedarse con su mismo nombre).
 * @returns {string} Mensaje de error o ''.
 */
function validarNombrePerfil(texto, idPropio) {
  const nombre = texto.trim();
  if (nombre === '') {
    return 'Escribí un nombre para el entrenador.';
  }
  if (nombre.length < 3 || nombre.length > 20) {
    return `El nombre debe tener entre 3 y 20 caracteres; tiene ${nombre.length}.`;
  }
  const repetido = perfiles.find((perfil) => perfil.id !== idPropio && mismoNombre(perfil.nombre, nombre));
  if (repetido) {
    return `Ya existe un entrenador llamado ${repetido.nombre}. Elegí otro nombre.`;
  }
  return '';
}

/**
 * Nombre de equipo: obligatorio y sin repetir dentro del mismo perfil.
 * @param {string} texto Lo escrito.
 * @param {string|null} idPropio Al renombrar, el id del equipo.
 * @returns {string} Mensaje de error o ''.
 */
function validarNombreEquipo(texto, idPropio) {
  const nombre = texto.trim();
  const perfil = perfilActivo();
  if (nombre === '') {
    return 'Escribí un nombre para el equipo.';
  }
  if (nombre.length > 30) {
    return `El nombre puede tener hasta 30 caracteres; tiene ${nombre.length}.`;
  }
  const repetido = perfil?.equipos.find((equipo) => equipo.id !== idPropio && mismoNombre(equipo.nombre, nombre));
  if (repetido) {
    return `${perfil.nombre} ya tiene un equipo llamado ${repetido.nombre}. Elegí otro nombre.`;
  }
  return '';
}

/**
 * Buscador: no se puede buscar vacío.
 * @param {string} texto Lo escrito.
 * @returns {string} Mensaje de error o ''.
 */
function validarBusqueda(texto) {
  return texto.trim() === '' ? 'Escribí un nombre o un número para buscar.' : '';
}

/**
 * Agregar al equipo: tiene que haber perfil y equipo, máximo 6 y sin repetir el mismo Pokémon.
 * @param {string} idEquipo Equipo elegido en el select.
 * @param {object|null} pokemon Pokémon de la ficha.
 * @returns {string} Mensaje de error o ''.
 */
function validarAgregar(idEquipo, pokemon) {
  const perfil = perfilActivo();
  if (!perfil) {
    return 'Primero elegí o creá un entrenador en la sección Entrenadores.';
  }
  if (perfil.equipos.length === 0) {
    return `${perfil.nombre} no tiene equipos. Creá uno en la sección Equipos.`;
  }
  const equipo = buscarEquipo(idEquipo);
  if (!equipo) {
    return 'Elegí a qué equipo lo querés agregar.';
  }
  if (equipo.pokemon.length >= MAXIMO_POR_EQUIPO) {
    return `${equipo.nombre} ya tiene ${MAXIMO_POR_EQUIPO} Pokémon. Quitá uno o elegí otro equipo.`;
  }
  if (pokemon && equipo.pokemon.some((miembro) => miembro.id === pokemon.id)) {
    return `${nombreLegible(pokemon.nombre)} ya está en ${equipo.nombre}. Un equipo no puede repetir Pokémon.`;
  }
  return '';
}

/**
 * Duelo: hay que elegir un equipo y no puede estar vacío.
 * @param {string} idEquipo Equipo elegido.
 * @returns {string} Mensaje de error o ''.
 */
function validarEquipoDuelo(idEquipo) {
  const perfil = perfilActivo();
  if (perfil && perfil.equipos.length === 0) {
    return `${perfil.nombre} no tiene equipos. Creá uno en la sección Equipos y agregale Pokémon.`;
  }
  const equipo = buscarEquipo(idEquipo);
  if (!equipo) {
    return 'Elegí con qué equipo vas a pelear.';
  }
  if (equipo.pokemon.length === 0) {
    return `${equipo.nombre} está vacío. Agregale al menos un Pokémon antes del duelo.`;
  }
  return '';
}

/**
 * Encuentra la validación de un campo. La usamos en el evento invalid (validación nativa),
 * mientras se escribe y al enviar.
 * @param {HTMLElement} campo Campo del formulario.
 * @returns {(function(): string)|null} Función que devuelve el mensaje de error, o null si el campo no tiene.
 */
function validacionDe(campo) {
  if (campo.id === 'nombre-perfil') {
    return () => validarNombrePerfil(campo.value, null);
  }
  if (campo.id === 'nombre-equipo') {
    return () => validarNombreEquipo(campo.value, null);
  }
  if (campo.id === 'busqueda') {
    return () => validarBusqueda(campo.value);
  }
  if (campo.id === 'equipo-destino') {
    return () => validarAgregar(campo.value, pokemonEnFicha);
  }
  if (campo.id === 'equipo-duelo') {
    return () => validarEquipoDuelo(campo.value);
  }
  if (campo.id.startsWith('renombrar-')) {
    const tarjetaPerfil = campo.closest('.perfil');
    if (tarjetaPerfil) {
      return () => validarNombrePerfil(campo.value, tarjetaPerfil.dataset.id);
    }
    const tarjetaEquipo = campo.closest('.equipo');
    return () => validarNombreEquipo(campo.value, tarjetaEquipo.dataset.id);
  }
  return null;
}

/**
 * Valida un campo y muestra o quita su error junto a él.
 * @param {HTMLElement} campo Campo del formulario.
 * @returns {boolean} true si el campo es válido.
 */
function revisarCampo(campo) {
  const validar = validacionDe(campo);
  const mensaje = validar ? validar() : '';
  if (mensaje) {
    mostrarErrorCampo(campo, mensaje);
    return false;
  }
  limpiarErrorCampo(campo);
  return true;
}

/**
 * Valida al enviar; si hay error, lo muestra y pone el foco en el campo.
 * @param {HTMLElement} campo Campo del formulario.
 * @returns {boolean} true si se puede seguir.
 */
function revisarAlEnviar(campo) {
  const valido = revisarCampo(campo);
  if (!valido) {
    campo.focus();
  }
  return valido;
}

// ─── Navegación SPA (rutas por hash) ───

/** @returns {string} La ruta del hash actual, o 'perfiles' si no es una ruta conocida. */
function leerRuta() {
  const ruta = location.hash.replace(/^#\/?/, '');
  return RUTAS.includes(ruta) ? ruta : 'perfiles';
}

/**
 * Cambia de vista. Las rutas protegidas sin perfil activo redirigen a Entrenadores con un aviso.
 * @param {boolean} esPrimeraCarga En la primera carga no movemos el foco.
 */
function alCambiarRuta(esPrimeraCarga) {
  let ruta = leerRuta();
  if (RUTAS_PROTEGIDAS[ruta] && !perfilActivo()) {
    mostrarAvisoRuta(RUTAS_PROTEGIDAS[ruta]);
    history.replaceState(null, '', '#/perfiles');
    ruta = 'perfiles';
  } else {
    mostrarAvisoRuta('');
  }
  if (ruta !== 'duelo' && duelo && !duelo.ganador) {
    // Salir a mitad del duelo lo abandona: no cuenta para el récord.
    duelo = null;
  }
  pintarRuta(ruta);
  mostrarVista(ruta, !esPrimeraCarga);
}

/**
 * Pinta el contenido de la vista de una ruta.
 * @param {string} ruta Ruta válida.
 */
function pintarRuta(ruta) {
  pintarPerfilActivo(perfilActivo());
  if (ruta === 'perfiles') {
    pintarPerfiles(perfiles, idPerfilActivo, edicionPerfil);
  } else if (ruta === 'equipos') {
    pintarEquipos(perfilActivo(), edicionEquipo);
  } else if (ruta === 'buscar') {
    pintarSelectAgregar();
  } else {
    pintarVistaDuelo();
  }
}

/**
 * @param {string} ruta Ruta a la que vamos.
 */
function navegar(ruta) {
  location.hash = `#/${ruta}`;
}

// ─── Perfiles ───

/**
 * Crea un perfil nuevo desde el formulario.
 * @param {SubmitEvent} evento Envío del formulario.
 */
function crearPerfil(evento) {
  evento.preventDefault();
  const campo = document.getElementById('nombre-perfil');
  if (!revisarAlEnviar(campo)) {
    return;
  }
  perfiles.push({ id: generarId('perfil'), nombre: campo.value.trim(), victorias: 0, derrotas: 0, equipos: [] });
  guardarTodo();
  evento.target.reset();
  pintarPerfiles(perfiles, idPerfilActivo, edicionPerfil);
}

/**
 * Pone el foco en un elemento de una tarjeta después de volver a pintarla.
 * @param {string} contenedor id de la lista.
 * @param {string} id data-id de la tarjeta.
 * @param {string} selector Qué enfocar dentro de la tarjeta.
 */
function enfocarEnTarjeta(contenedor, id, selector) {
  document.querySelector(`#${contenedor} [data-id="${id}"] ${selector}`)?.focus();
}

/**
 * Clics en las tarjetas de perfil (delegación: un solo listener para toda la lista).
 * @param {MouseEvent} evento Clic.
 */
function manejarClicEnPerfiles(evento) {
  const boton = evento.target.closest('button[data-accion]');
  if (!boton) {
    return;
  }
  const id = boton.closest('.perfil').dataset.id;
  const accion = boton.dataset.accion;

  if (accion === 'elegir') {
    idPerfilActivo = id;
    edicionEquipo = { id: null, modo: 'normal' };
    guardarTodo();
    navegar('equipos');
    return;
  }
  if (accion === 'renombrar' || accion === 'eliminar') {
    edicionPerfil = { id, modo: accion === 'renombrar' ? 'renombrando' : 'confirmando' };
  } else if (accion === 'confirmar-eliminar') {
    perfiles = perfiles.filter((perfil) => perfil.id !== id);
    if (idPerfilActivo === id) {
      idPerfilActivo = null;
    }
    edicionPerfil = { id: null, modo: 'normal' };
    guardarTodo();
  } else if (accion === 'cancelar') {
    edicionPerfil = { id: null, modo: 'normal' };
  }
  pintarPerfiles(perfiles, idPerfilActivo, edicionPerfil);
  pintarPerfilActivo(perfilActivo());
  if (accion === 'renombrar') {
    enfocarEnTarjeta('lista-perfiles', id, 'input');
  } else if (accion === 'eliminar') {
    enfocarEnTarjeta('lista-perfiles', id, '[data-accion="cancelar"]');
  } else if (accion === 'cancelar') {
    enfocarEnTarjeta('lista-perfiles', id, '[data-accion="renombrar"]');
  }
}

/**
 * Guarda el nombre nuevo de un perfil (formulario dentro de la tarjeta).
 * @param {SubmitEvent} evento Envío.
 */
function renombrarPerfil(evento) {
  if (evento.target.dataset.accion !== 'guardar-nombre') {
    return;
  }
  evento.preventDefault();
  const campo = evento.target.elements.nombre;
  if (!revisarAlEnviar(campo)) {
    return;
  }
  const id = evento.target.closest('.perfil').dataset.id;
  perfiles.find((perfil) => perfil.id === id).nombre = campo.value.trim();
  edicionPerfil = { id: null, modo: 'normal' };
  guardarTodo();
  pintarPerfiles(perfiles, idPerfilActivo, edicionPerfil);
  pintarPerfilActivo(perfilActivo());
  enfocarEnTarjeta('lista-perfiles', id, '[data-accion="renombrar"]');
}

// ─── Equipos ───

/**
 * Crea un equipo en el perfil activo.
 * @param {SubmitEvent} evento Envío del formulario.
 */
function crearEquipo(evento) {
  evento.preventDefault();
  const campo = document.getElementById('nombre-equipo');
  if (!revisarAlEnviar(campo)) {
    return;
  }
  perfilActivo().equipos.push({ id: generarId('equipo'), nombre: campo.value.trim(), pokemon: [] });
  guardarTodo();
  evento.target.reset();
  pintarEquipos(perfilActivo(), edicionEquipo);
}

/**
 * Clics en las tarjetas de equipo (delegación).
 * @param {MouseEvent} evento Clic.
 */
function manejarClicEnEquipos(evento) {
  const boton = evento.target.closest('button[data-accion]');
  if (!boton) {
    return;
  }
  const id = boton.closest('.equipo').dataset.id;
  const equipo = buscarEquipo(id);
  const accion = boton.dataset.accion;

  if (accion === 'usar-en-duelo') {
    equipoPreferidoParaDuelo = id;
    navegar('duelo');
    return;
  }
  if (accion === 'quitar-pokemon') {
    const numero = Number(boton.closest('[data-pokemon]').dataset.pokemon);
    equipo.pokemon = equipo.pokemon.filter((pokemon) => pokemon.id !== numero);
    guardarTodo();
  } else if (accion === 'renombrar' || accion === 'eliminar') {
    edicionEquipo = { id, modo: accion === 'renombrar' ? 'renombrando' : 'confirmando' };
  } else if (accion === 'confirmar-eliminar') {
    perfilActivo().equipos = perfilActivo().equipos.filter((otro) => otro.id !== id);
    edicionEquipo = { id: null, modo: 'normal' };
    guardarTodo();
  } else if (accion === 'cancelar') {
    edicionEquipo = { id: null, modo: 'normal' };
  }
  pintarEquipos(perfilActivo(), edicionEquipo);
  if (accion === 'renombrar') {
    enfocarEnTarjeta('lista-equipos', id, 'input');
  } else if (accion === 'eliminar') {
    enfocarEnTarjeta('lista-equipos', id, '[data-accion="cancelar"]');
  } else if (accion === 'cancelar' || accion === 'quitar-pokemon') {
    enfocarEnTarjeta('lista-equipos', id, '[data-accion="renombrar"]');
  }
}

/**
 * Guarda el nombre nuevo de un equipo.
 * @param {SubmitEvent} evento Envío.
 */
function renombrarEquipo(evento) {
  if (evento.target.dataset.accion !== 'guardar-nombre') {
    return;
  }
  evento.preventDefault();
  const campo = evento.target.elements.nombre;
  if (!revisarAlEnviar(campo)) {
    return;
  }
  const id = evento.target.closest('.equipo').dataset.id;
  buscarEquipo(id).nombre = campo.value.trim();
  edicionEquipo = { id: null, modo: 'normal' };
  guardarTodo();
  pintarEquipos(perfilActivo(), edicionEquipo);
  enfocarEnTarjeta('lista-equipos', id, '[data-accion="renombrar"]');
}

// ─── Buscador ───

/**
 * Traduce un error de la PokéAPI a un mensaje para personas.
 * @param {Error} error Error lanzado por api.js.
 * @param {string} buscado Lo que se buscó.
 * @returns {string} Qué pasó y qué hacer.
 */
function mensajeDeError(error, buscado) {
  if (error.tipo === 'no-encontrado') {
    return `No encontramos «${buscado}». Revisá cómo se escribe en inglés (por ejemplo, mr-mime) o probá con su número.`;
  }
  if (error.tipo === 'sin-conexion') {
    return 'No hay conexión con la PokéAPI. Revisá tu internet y volvé a intentar.';
  }
  console.warn('PokéBattle:', error);
  return 'La PokéAPI no respondió bien. Probá de nuevo en un momento.';
}

/** Llena el select de «Agregar a un equipo» según el perfil activo. */
function pintarSelectAgregar() {
  const select = document.getElementById('equipo-destino');
  const perfil = perfilActivo();
  let texto = 'Elegí un equipo';
  if (!perfil) {
    texto = 'Primero elegí un entrenador';
  } else if (perfil.equipos.length === 0) {
    texto = 'Este entrenador no tiene equipos';
  }
  llenarSelectEquipos(select, perfil ? perfil.equipos : [], texto, select.value);
}

/**
 * Busca un Pokémon (caché o PokéAPI) y pinta su ficha.
 * @param {SubmitEvent} evento Envío del buscador.
 */
async function buscarPokemon(evento) {
  evento.preventDefault();
  const campo = document.getElementById('busqueda');
  if (!revisarAlEnviar(campo)) {
    return;
  }
  const buscado = normalizarBusqueda(campo.value);
  const estado = document.getElementById('estado-busqueda');
  const boton = document.getElementById('boton-buscar');
  numeroDeBusqueda += 1;
  const estaBusqueda = numeroDeBusqueda;
  const sigueVigente = () => estaBusqueda === numeroDeBusqueda;

  document.getElementById('ficha').hidden = true;
  boton.disabled = true;
  mostrarEstado(estado, 'cargando', `Buscando «${buscado}»…`);
  try {
    const pokemon = await obtenerPokemon(buscado, (paso) => {
      if (sigueVigente()) {
        mostrarEstado(estado, 'cargando', `Buscando «${buscado}». ${paso}`);
      }
    });
    if (!sigueVigente()) {
      return;
    }
    pokemonEnFicha = pokemon;
    mostrarEstado(estado, '');
    pintarFicha(pokemon);
    mostrarExitoAgregar('');
    limpiarErrorCampo(document.getElementById('equipo-destino'));
    pintarSelectAgregar();
  } catch (error) {
    if (!sigueVigente()) {
      return;
    }
    pokemonEnFicha = null;
    if (error.tipo === 'no-encontrado') {
      mostrarEstado(estado, '');
      mostrarErrorCampo(campo, mensajeDeError(error, buscado));
      campo.focus();
    } else {
      mostrarEstado(estado, 'error', mensajeDeError(error, buscado));
    }
  } finally {
    if (sigueVigente()) {
      boton.disabled = false;
    }
  }
}

/**
 * Agrega el Pokémon de la ficha al equipo elegido.
 * @param {SubmitEvent} evento Envío.
 */
function agregarAlEquipo(evento) {
  evento.preventDefault();
  mostrarExitoAgregar('');
  const select = document.getElementById('equipo-destino');
  if (!pokemonEnFicha || !revisarAlEnviar(select)) {
    return;
  }
  const equipo = buscarEquipo(select.value);
  equipo.pokemon.push({ id: pokemonEnFicha.id, nombre: pokemonEnFicha.nombre, sprite: pokemonEnFicha.sprite });
  guardarTodo();
  pintarSelectAgregar();
  mostrarExitoAgregar(`${nombreLegible(pokemonEnFicha.nombre)} quedó en ${equipo.nombre} (${equipo.pokemon.length} de ${MAXIMO_POR_EQUIPO}).`);
}

// ─── Duelo ───

/** Muestra el formulario para elegir equipo, o la arena si hay un duelo. */
function pintarVistaDuelo() {
  const hayDuelo = duelo !== null;
  document.getElementById('form-duelo').hidden = hayDuelo;
  document.getElementById('arena').hidden = !hayDuelo;
  if (hayDuelo) {
    pintarArena();
    return;
  }
  document.getElementById('resultado-duelo').hidden = true;
  const select = document.getElementById('equipo-duelo');
  limpiarErrorCampo(select);
  const perfil = perfilActivo();
  const texto = perfil.equipos.length === 0 ? 'Este entrenador no tiene equipos' : 'Elegí un equipo';
  llenarSelectEquipos(select, perfil.equipos, texto, equipoPreferidoParaDuelo ?? select.value);
}

/** Pinta los dos luchadores y los botones de movimiento. */
function pintarArena() {
  pintarLuchador('jugador', duelo.jugador);
  pintarLuchador('ia', duelo.ia);
  pintarBotonesMovimiento(luchadorActivo(duelo.jugador), !duelo.ganador);
}

/**
 * Consulta (o lee de la caché) los Pokémon de una lista, uno por uno.
 * @param {Array<number>} numeros Números de los Pokémon.
 * @param {function(string): void} avisar Para el indicador de carga.
 * @returns {Promise<Array<object>>} Los Pokémon, en el mismo orden.
 */
async function cargarEquipo(numeros, avisar) {
  const pokemon = [];
  for (const [indice, numero] of numeros.entries()) {
    avisar(`${indice + 1} de ${numeros.length}`);
    pokemon.push(await obtenerPokemon(numero));
  }
  return pokemon;
}

/**
 * Empieza un duelo con el equipo elegido contra 3 Pokémon al azar.
 * @param {SubmitEvent} evento Envío.
 */
async function empezarDuelo(evento) {
  evento.preventDefault();
  const select = document.getElementById('equipo-duelo');
  if (!revisarAlEnviar(select)) {
    return;
  }
  const equipo = buscarEquipo(select.value);
  equipoPreferidoParaDuelo = equipo.id;
  const estado = document.getElementById('estado-duelo');
  const boton = document.getElementById('boton-empezar');
  boton.disabled = true;
  try {
    const delJugador = await cargarEquipo(equipo.pokemon.map((pokemon) => pokemon.id), (paso) => {
      mostrarEstado(estado, 'cargando', `Preparando tu equipo (${paso})…`);
    });
    const numerosIA = elegirAlAzar(POKEMON_DE_LA_IA, TAMANO_EQUIPO_IA);
    const deLaIA = await cargarEquipo(numerosIA, (paso) => {
      mostrarEstado(estado, 'cargando', `Preparando el equipo de la IA (${paso})…`);
    });
    if (leerRuta() !== 'duelo') {
      return; // Se fue de la vista mientras cargaba.
    }
    mostrarEstado(estado, '');
    duelo = crearDuelo(delJugador, deLaIA);
    limpiarArena();
    agregarAlRegistro([{ tipo: 'entra', bando: 'jugador', pokemon: delJugador[0].nombre }, { tipo: 'entra', bando: 'ia', pokemon: deLaIA[0].nombre }]);
    pintarVistaDuelo();
    document.querySelector('#botones-movimiento button:not(:disabled)')?.focus();
  } catch (error) {
    mostrarEstado(estado, 'error', mensajeDeError(error, 'el equipo'));
  } finally {
    boton.disabled = false;
  }
}

/**
 * El jugador elige un movimiento: se juega el turno, se actualiza el log y, si terminó, el récord.
 * @param {MouseEvent} evento Clic en un botón de movimiento (delegación).
 */
function elegirMovimiento(evento) {
  const boton = evento.target.closest('button[data-indice]');
  if (!boton || !duelo || duelo.ganador) {
    return;
  }
  const indice = Number(boton.dataset.indice);
  agregarAlRegistro(jugarTurno(duelo, indice));
  pintarArena();

  if (duelo.ganador) {
    const perfil = perfilActivo();
    if (duelo.ganador === 'jugador') {
      perfil.victorias += 1;
    } else {
      perfil.derrotas += 1;
    }
    guardarTodo();
    mostrarResultado(duelo.ganador, perfil, duelo.turno);
    document.getElementById('boton-otro-duelo').focus();
    return;
  }
  const mismo = document.querySelector(`#botones-movimiento [data-indice="${indice}"]:not(:disabled)`);
  (mismo ?? document.querySelector('#botones-movimiento button:not(:disabled)'))?.focus();
}

/** Vuelve al formulario para elegir equipo. */
function otroDuelo() {
  duelo = null;
  pintarVistaDuelo();
  document.getElementById('equipo-duelo').focus();
}

// ─── Validación nativa + mensajes junto al campo ───

/**
 * Cuando la validación nativa del navegador encuentra un campo inválido al enviar, en lugar del
 * globo del navegador mostramos nuestro mensaje junto al campo. (El evento invalid no burbujea:
 * lo escuchamos en fase de captura.)
 * @param {Event} evento Evento invalid.
 */
function alSerInvalido(evento) {
  const campo = evento.target;
  const validar = validacionDe(campo);
  if (!validar) {
    return;
  }
  evento.preventDefault();
  mostrarErrorCampo(campo, validar() || campo.validationMessage);
  const formulario = campo.form;
  if (formulario && formulario.querySelector('[aria-invalid="true"]') === campo) {
    campo.focus();
  }
}

/**
 * Mientras se corrige un campo con error, lo volvemos a validar para quitar el mensaje apenas esté bien.
 * @param {Event} evento input o change.
 */
function alCorregir(evento) {
  const campo = evento.target;
  if (campo.getAttribute('aria-invalid') === 'true') {
    revisarCampo(campo);
  }
}

// ─── Arranque ───

/** Conecta todos los eventos y muestra la vista del hash actual. */
function iniciar() {
  document.addEventListener('invalid', alSerInvalido, true);
  document.addEventListener('input', alCorregir);
  document.addEventListener('change', alCorregir);

  document.getElementById('form-perfil').addEventListener('submit', crearPerfil);
  document.getElementById('lista-perfiles').addEventListener('click', manejarClicEnPerfiles);
  document.getElementById('lista-perfiles').addEventListener('submit', renombrarPerfil);

  document.getElementById('form-equipo').addEventListener('submit', crearEquipo);
  document.getElementById('lista-equipos').addEventListener('click', manejarClicEnEquipos);
  document.getElementById('lista-equipos').addEventListener('submit', renombrarEquipo);

  document.getElementById('form-busqueda').addEventListener('submit', buscarPokemon);
  document.getElementById('form-agregar').addEventListener('submit', agregarAlEquipo);

  document.getElementById('form-duelo').addEventListener('submit', empezarDuelo);
  document.getElementById('botones-movimiento').addEventListener('click', elegirMovimiento);
  document.getElementById('boton-otro-duelo').addEventListener('click', otroDuelo);

  window.addEventListener('hashchange', () => alCambiarRuta(false));
  if (!location.hash) {
    history.replaceState(null, '', '#/perfiles');
  }
  alCambiarRuta(true);
}

iniciar();
