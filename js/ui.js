// PokéBattle · ui.js
// Funciones que crean y actualizan elementos del DOM. No guardan estado ni registran eventos:
// reciben los datos y los pintan. Todo con createElement y textContent (nada de innerHTML),
// así un nombre escrito por la persona nunca se interpreta como HTML.
/* global TIPOS_EN_ESPANOL, movimientosDisponibles */

const MAXIMO_POR_EQUIPO = 6;
const IMAGEN_VACIA = 'img/sin-imagen.svg';

/**
 * Crea un elemento con clase y texto opcionales.
 * @param {string} etiqueta Por ejemplo 'li'.
 * @param {string} [clase] Clases separadas por espacio.
 * @param {string} [texto] Texto del elemento.
 * @returns {HTMLElement} El elemento nuevo.
 */
function crear(etiqueta, clase = '', texto = '') {
  const elemento = document.createElement(etiqueta);
  if (clase) {
    elemento.className = clase;
  }
  if (texto) {
    elemento.textContent = texto;
  }
  return elemento;
}

/**
 * Crea un botón con sus datos para la delegación de eventos.
 * @param {string} texto Texto visible.
 * @param {string} accion Valor de data-accion.
 * @param {string} [clase] Clases extra.
 * @returns {HTMLButtonElement} El botón.
 */
function crearBoton(texto, accion, clase = 'boton') {
  const boton = crear('button', clase, texto);
  boton.type = 'button';
  boton.dataset.accion = accion;
  return boton;
}

/**
 * Nombre legible: «mr-mime» → «Mr Mime».
 * @param {string} nombre Nombre en minúsculas de la PokéAPI.
 * @returns {string} Nombre con mayúscula inicial en cada palabra.
 */
function nombreLegible(nombre) {
  return nombre.split('-').map((parte) => parte.charAt(0).toUpperCase() + parte.slice(1)).join(' ');
}

/**
 * @param {number} numero Número del Pokémon.
 * @returns {string} Por ejemplo «N.º 025».
 */
function formatearNumero(numero) {
  return `N.º ${String(numero).padStart(3, '0')}`;
}

/**
 * @param {number} cantidad Cuántos.
 * @param {string} singular Palabra en singular.
 * @param {string} plural Palabra en plural.
 * @returns {string} Por ejemplo «1 victoria» o «3 victorias».
 */
function contar(cantidad, singular, plural) {
  return `${cantidad} ${cantidad === 1 ? singular : plural}`;
}

/**
 * @param {object} perfil Perfil con victorias y derrotas.
 * @returns {string} Por ejemplo «3 victorias y 1 derrota».
 */
function textoRecord(perfil) {
  return `${contar(perfil.victorias, 'victoria', 'victorias')} y ${contar(perfil.derrotas, 'derrota', 'derrotas')}`;
}

/**
 * Vacía un contenedor.
 * @param {HTMLElement} contenedor Elemento a vaciar.
 */
function vaciar(contenedor) {
  contenedor.replaceChildren();
}

// ─── Mensajes y errores ───

/**
 * Muestra el error junto al campo y lo marca como inválido (también para lectores de pantalla).
 * @param {HTMLInputElement|HTMLSelectElement} campo El campo.
 * @param {string} mensaje Qué está mal y cómo arreglarlo.
 */
function mostrarErrorCampo(campo, mensaje) {
  const error = document.getElementById(`error-${campo.id}`);
  campo.setAttribute('aria-invalid', 'true');
  campo.classList.add('campo__control--invalido');
  error.textContent = mensaje;
  error.hidden = false;
}

/**
 * Quita el error de un campo.
 * @param {HTMLInputElement|HTMLSelectElement} campo El campo.
 */
function limpiarErrorCampo(campo) {
  const error = document.getElementById(`error-${campo.id}`);
  campo.removeAttribute('aria-invalid');
  campo.classList.remove('campo__control--invalido');
  if (error) {
    error.textContent = '';
    error.hidden = true;
  }
}

/**
 * Pinta un estado en un contenedor: 'cargando', 'error' o '' (vacío, sin mensaje).
 * @param {HTMLElement} contenedor Contenedor del estado.
 * @param {string} tipo 'cargando' | 'error' | ''.
 * @param {string} [mensaje] Texto del estado.
 */
function mostrarEstado(contenedor, tipo, mensaje = '') {
  vaciar(contenedor);
  contenedor.className = tipo ? `estado estado--${tipo}` : 'estado';
  if (mensaje) {
    contenedor.append(crear('p', 'estado__mensaje', mensaje));
  }
}

/**
 * Muestra (o esconde, con texto vacío) el aviso de arriba de la página, por ejemplo al redirigir.
 * @param {string} mensaje Texto del aviso.
 */
function mostrarAvisoRuta(mensaje) {
  const aviso = document.getElementById('aviso-ruta');
  aviso.textContent = mensaje;
  aviso.hidden = mensaje === '';
}

// ─── Navegación ───

/**
 * Muestra solo la vista de la ruta, marca el enlace activo del menú y mueve el foco al título.
 * @param {string} ruta 'perfiles' | 'equipos' | 'buscar' | 'duelo'.
 * @param {boolean} moverFoco Si movemos el foco al título (no en la primera carga).
 */
function mostrarVista(ruta, moverFoco) {
  document.querySelectorAll('.vista').forEach((vista) => {
    vista.hidden = vista.dataset.vista !== ruta;
  });
  document.querySelectorAll('.navegacion__enlace').forEach((enlace) => {
    if (enlace.dataset.ruta === ruta) {
      enlace.setAttribute('aria-current', 'page');
    } else {
      enlace.removeAttribute('aria-current');
    }
  });
  if (moverFoco) {
    document.getElementById(`titulo-${ruta}`).focus();
  }
}

/**
 * Muestra en la cabecera quién es el entrenador activo.
 * @param {object|null} perfil Perfil activo o null.
 */
function pintarPerfilActivo(perfil) {
  const destino = document.getElementById('perfil-activo');
  destino.textContent = perfil ? `Entrenador: ${perfil.nombre}` : 'Sin entrenador elegido';
  destino.classList.toggle('perfil-activo--elegido', Boolean(perfil));
}

// ─── Perfiles ───

/**
 * Formulario en línea para renombrar (un perfil o un equipo), dentro de su propia tarjeta.
 * @param {string} idCampo id del input (el error usa error-{idCampo}).
 * @param {string} etiqueta Texto del label.
 * @param {string} valor Nombre actual.
 * @param {number} maximo maxlength del campo.
 * @param {number} minimo minlength del campo (0 para no poner).
 * @returns {HTMLFormElement} El formulario.
 */
function crearFormularioRenombrar(idCampo, etiqueta, valor, maximo, minimo) {
  const formulario = crear('form', 'formulario formulario--renombrar');
  formulario.dataset.accion = 'guardar-nombre';
  const campo = crear('div', 'campo');
  const label = crear('label', 'campo__etiqueta', etiqueta);
  label.htmlFor = idCampo;
  const input = crear('input', 'campo__control');
  input.id = idCampo;
  input.name = 'nombre';
  input.type = 'text';
  input.required = true;
  input.maxLength = maximo;
  if (minimo > 0) {
    input.minLength = minimo;
  }
  input.autocomplete = 'off';
  input.value = valor;
  input.setAttribute('aria-describedby', `error-${idCampo}`);
  const error = crear('p', 'mensaje-error');
  error.id = `error-${idCampo}`;
  error.hidden = true;
  campo.append(label, input, error);

  const guardar = crear('button', 'boton boton--principal', 'Guardar nombre');
  guardar.type = 'submit';
  formulario.append(campo, guardar, crearBoton('Cancelar', 'cancelar'));
  return formulario;
}

/**
 * Confirmación dentro de la tarjeta antes de eliminar (sin confirm() del navegador).
 * @param {string} pregunta Qué se va a eliminar.
 * @returns {HTMLDivElement} El bloque de confirmación.
 */
function crearConfirmacion(pregunta) {
  const bloque = crear('div', 'confirmacion');
  bloque.setAttribute('role', 'group');
  bloque.setAttribute('aria-label', 'Confirmar eliminación');
  bloque.append(
    crear('p', 'confirmacion__pregunta', pregunta),
    crearBoton('Sí, eliminar', 'confirmar-eliminar', 'boton boton--peligro'),
    crearBoton('Cancelar', 'cancelar'),
  );
  return bloque;
}

/**
 * Tarjeta de un perfil. modo: 'normal', 'renombrando' o 'confirmando'.
 * @param {object} perfil {id, nombre, victorias, derrotas, equipos}.
 * @param {boolean} esActivo Si es el perfil activo.
 * @param {string} modo Qué muestra la tarjeta.
 * @returns {HTMLLIElement} El elemento de la lista.
 */
function crearTarjetaPerfil(perfil, esActivo, modo) {
  const item = crear('li', 'lista-perfiles__item');
  const tarjeta = crear('article', esActivo ? 'perfil perfil--activo' : 'perfil');
  tarjeta.dataset.id = perfil.id;

  const nombre = crear('h3', 'perfil__nombre', perfil.nombre);
  const record = crear('p', 'perfil__record', textoRecord(perfil));
  const equipos = crear('p', 'perfil__equipos', contar(perfil.equipos.length, 'equipo', 'equipos'));
  tarjeta.append(nombre);
  if (esActivo) {
    tarjeta.append(crear('p', 'perfil__marca', 'Activo'));
  }
  tarjeta.append(record, equipos);

  if (modo === 'renombrando') {
    tarjeta.append(crearFormularioRenombrar(`renombrar-${perfil.id}`, `Nuevo nombre para ${perfil.nombre}`, perfil.nombre, 20, 3));
  } else if (modo === 'confirmando') {
    const cuantos = contar(perfil.equipos.length, 'equipo', 'equipos');
    tarjeta.append(crearConfirmacion(`¿Eliminar a ${perfil.nombre} con sus ${cuantos} y su récord? No se puede deshacer.`));
  } else {
    const acciones = crear('div', 'acciones');
    const elegir = crearBoton(esActivo ? 'Ver sus equipos' : 'Elegir', 'elegir', 'boton boton--principal');
    acciones.append(elegir, crearBoton('Renombrar', 'renombrar'), crearBoton('Eliminar', 'eliminar', 'boton boton--sutil'));
    tarjeta.append(acciones);
  }
  item.append(tarjeta);
  return item;
}

/**
 * Pinta la lista de perfiles y el estado vacío.
 * @param {Array<object>} perfiles Todos los perfiles.
 * @param {string|null} idActivo Perfil activo.
 * @param {{id: string|null, modo: string}} edicion Qué tarjeta está renombrando o confirmando.
 */
function pintarPerfiles(perfiles, idActivo, edicion) {
  const lista = document.getElementById('lista-perfiles');
  vaciar(lista);
  for (const perfil of perfiles) {
    const modo = edicion.id === perfil.id ? edicion.modo : 'normal';
    lista.append(crearTarjetaPerfil(perfil, perfil.id === idActivo, modo));
  }
  document.getElementById('perfiles-vacio').hidden = perfiles.length > 0;
}

// ─── Equipos ───

/**
 * Lista ordenada de los Pokémon de un equipo, con un hueco por cada lugar libre.
 * @param {object} equipo {id, nombre, pokemon}.
 * @returns {HTMLOListElement} La lista.
 */
function crearListaPokemonDeEquipo(equipo) {
  const lista = crear('ol', 'equipo__pokemon');
  lista.setAttribute('aria-label', `Pokémon de ${equipo.nombre}`);
  for (const pokemon of equipo.pokemon) {
    const item = crear('li', 'mini');
    item.dataset.pokemon = String(pokemon.id);
    const imagen = crear('img', 'mini__sprite');
    imagen.src = pokemon.sprite ?? IMAGEN_VACIA;
    imagen.alt = '';
    imagen.width = 64;
    imagen.height = 64;
    const quitar = crearBoton('Quitar', 'quitar-pokemon', 'boton boton--mini');
    quitar.setAttribute('aria-label', `Quitar a ${nombreLegible(pokemon.nombre)} de ${equipo.nombre}`);
    item.append(imagen, crear('span', 'mini__nombre', nombreLegible(pokemon.nombre)), quitar);
    lista.append(item);
  }
  for (let hueco = equipo.pokemon.length; hueco < MAXIMO_POR_EQUIPO; hueco += 1) {
    const vacio = crear('li', 'mini mini--hueco');
    vacio.setAttribute('aria-hidden', 'true');
    lista.append(vacio);
  }
  return lista;
}

/**
 * Tarjeta de un equipo. modo: 'normal', 'renombrando' o 'confirmando'.
 * @param {object} equipo {id, nombre, pokemon}.
 * @param {string} modo Qué muestra la tarjeta.
 * @returns {HTMLElement} El article del equipo.
 */
function crearTarjetaEquipo(equipo, modo) {
  const tarjeta = crear('article', 'equipo');
  tarjeta.dataset.id = equipo.id;
  const cabeza = crear('div', 'equipo__cabeza');
  cabeza.append(
    crear('h3', 'equipo__nombre', equipo.nombre),
    crear('p', 'equipo__cupo', `${equipo.pokemon.length} de ${MAXIMO_POR_EQUIPO}`),
  );
  tarjeta.append(cabeza, crearListaPokemonDeEquipo(equipo));
  if (equipo.pokemon.length === 0) {
    tarjeta.append(crear('p', 'equipo__vacio', 'Sin Pokémon todavía. Buscá uno y agregalo a este equipo.'));
  }

  if (modo === 'renombrando') {
    tarjeta.append(crearFormularioRenombrar(`renombrar-${equipo.id}`, `Nuevo nombre para ${equipo.nombre}`, equipo.nombre, 30, 0));
  } else if (modo === 'confirmando') {
    tarjeta.append(crearConfirmacion(`¿Eliminar el equipo ${equipo.nombre}? No se puede deshacer.`));
  } else {
    const acciones = crear('div', 'acciones');
    const buscar = crear('a', 'boton', 'Buscar Pokémon');
    buscar.href = '#/buscar';
    acciones.append(
      buscar,
      crearBoton('Usar en un duelo', 'usar-en-duelo', 'boton boton--principal'),
      crearBoton('Renombrar', 'renombrar'),
      crearBoton('Eliminar', 'eliminar', 'boton boton--sutil'),
    );
    tarjeta.append(acciones);
  }
  return tarjeta;
}

/**
 * Pinta los equipos del perfil activo.
 * @param {object} perfil Perfil activo.
 * @param {{id: string|null, modo: string}} edicion Qué tarjeta está renombrando o confirmando.
 */
function pintarEquipos(perfil, edicion) {
  document.getElementById('titulo-equipos').textContent = `Equipos de ${perfil.nombre}`;
  const lista = document.getElementById('lista-equipos');
  vaciar(lista);
  for (const equipo of perfil.equipos) {
    lista.append(crearTarjetaEquipo(equipo, edicion.id === equipo.id ? edicion.modo : 'normal'));
  }
  document.getElementById('equipos-vacio').hidden = perfil.equipos.length > 0;
}

/**
 * Llena un select con los equipos del perfil.
 * @param {HTMLSelectElement} select El select.
 * @param {Array<object>} equipos Equipos del perfil.
 * @param {string} textoInicial Opción vacía del principio.
 * @param {string|null} seleccionado id del equipo que queda elegido.
 */
function llenarSelectEquipos(select, equipos, textoInicial, seleccionado) {
  vaciar(select);
  const inicial = crear('option', '', textoInicial);
  inicial.value = '';
  select.append(inicial);
  for (const equipo of equipos) {
    const opcion = crear('option', '', `${equipo.nombre} (${equipo.pokemon.length} de ${MAXIMO_POR_EQUIPO})`);
    opcion.value = equipo.id;
    select.append(opcion);
  }
  select.value = equipos.some((equipo) => equipo.id === seleccionado) ? seleccionado : '';
}

// ─── Ficha ───

/**
 * Cambia la imagen de un elemento img. Primero quitamos la anterior: si no, mientras carga la nueva
 * el navegador sigue mostrando la del Pokémon de antes.
 * @param {HTMLImageElement} imagen El elemento img.
 * @param {string|null} url Dirección del sprite (o null si la PokéAPI no tiene).
 * @param {string} texto Texto alternativo.
 */
function cambiarImagen(imagen, url, texto) {
  const nueva = url ?? IMAGEN_VACIA;
  if (imagen.getAttribute('src') !== nueva) {
    imagen.removeAttribute('src');
    imagen.src = nueva;
  }
  imagen.alt = texto;
}

/**
 * Lista de chips de tipo.
 * @param {HTMLUListElement} lista Lista donde van.
 * @param {Array<string>} tipos Tipos en inglés.
 */
function pintarTipos(lista, tipos) {
  vaciar(lista);
  for (const tipo of tipos) {
    const chip = crear('li', 'tipo', TIPOS_EN_ESPANOL[tipo] ?? nombreLegible(tipo));
    chip.dataset.tipo = tipo;
    lista.append(chip);
  }
}

/**
 * Pinta la ficha completa de un Pokémon.
 * @param {object} pokemon Pokémon resumido (de la caché o recién consultado).
 */
function pintarFicha(pokemon) {
  cambiarImagen(document.getElementById('ficha-sprite'), pokemon.sprite, `${nombreLegible(pokemon.nombre)}, vista de frente`);
  document.getElementById('ficha-numero').textContent = formatearNumero(pokemon.id);
  document.getElementById('ficha-nombre').textContent = nombreLegible(pokemon.nombre);
  pintarTipos(document.getElementById('ficha-tipos'), pokemon.tipos);

  const stats = document.getElementById('ficha-stats');
  vaciar(stats);
  const filas = [['HP', pokemon.stats.hp], ['Ataque', pokemon.stats.ataque], ['Defensa', pokemon.stats.defensa], ['Velocidad', pokemon.stats.velocidad]];
  for (const [nombre, valor] of filas) {
    const fila = crear('div', 'stats__fila');
    const barra = crear('meter', 'stats__barra');
    barra.min = 0;
    barra.max = 200;
    barra.value = Math.min(valor, 200);
    barra.setAttribute('aria-label', `${nombre}: ${valor}`);
    const valorTexto = crear('dd', 'stats__valor');
    valorTexto.append(crear('span', 'stats__numero', String(valor)), barra);
    fila.append(crear('dt', 'stats__nombre', nombre), valorTexto);
    stats.append(fila);
  }

  const movimientos = document.getElementById('ficha-movimientos');
  vaciar(movimientos);
  for (const movimiento of pokemon.movimientos) {
    const item = crear('li', 'movimiento-ficha');
    item.dataset.tipo = movimiento.tipo;
    item.append(
      crear('span', 'movimiento-ficha__nombre', movimiento.etiqueta),
      crear('span', 'movimiento-ficha__detalle', `${TIPOS_EN_ESPANOL[movimiento.tipo] ?? movimiento.tipo}, poder ${movimiento.poder}, ${movimiento.pp} PP`),
    );
    movimientos.append(item);
  }
  document.getElementById('ficha').hidden = false;
}

/**
 * Muestra el mensaje de éxito del formulario «Agregar a un equipo» (texto vacío lo esconde).
 * @param {string} mensaje Texto del mensaje.
 */
function mostrarExitoAgregar(mensaje) {
  const exito = document.getElementById('exito-agregar');
  exito.textContent = mensaje;
  exito.hidden = mensaje === '';
}

// ─── Duelo ───

/**
 * Pinta a un luchador en su panel: nombre, tipos, sprite, barra de HP y su equipo.
 * @param {'jugador'|'ia'} cual Bando.
 * @param {object} bando duelo.jugador o duelo.ia.
 */
function pintarLuchador(cual, bando) {
  const luchador = bando.equipo[bando.activo];
  document.getElementById(`nombre-${cual}`).textContent = nombreLegible(luchador.nombre);
  pintarTipos(document.getElementById(`tipos-${cual}`), luchador.tipos);

  const deEspaldas = cual === 'jugador' && Boolean(luchador.spriteEspalda);
  cambiarImagen(
    document.getElementById(`sprite-${cual}`),
    deEspaldas ? luchador.spriteEspalda : luchador.sprite,
    `${nombreLegible(luchador.nombre)}, vista ${deEspaldas ? 'de espaldas' : 'de frente'}`,
  );

  const barra = document.getElementById(`hp-${cual}`);
  barra.max = luchador.hpMax;
  barra.low = luchador.hpMax * 0.25;
  barra.high = luchador.hpMax * 0.5;
  barra.optimum = luchador.hpMax;
  barra.value = luchador.hp;
  document.getElementById(`hp-${cual}-texto`).textContent = `${luchador.hp} / ${luchador.hpMax}`;
  document.getElementById(`luchador-${cual}`).classList.toggle('luchador--debilitado', luchador.hp === 0);

  const reserva = document.getElementById(`reserva-${cual}`);
  vaciar(reserva);
  bando.equipo.forEach((miembro, indice) => {
    let estado = 'en pie';
    if (miembro.hp === 0) {
      estado = 'debilitado';
    } else if (indice === bando.activo) {
      estado = 'peleando';
    }
    const item = crear('li', `reserva__item reserva__item--${estado.replace(' ', '-')}`);
    item.title = `${nombreLegible(miembro.nombre)}: ${estado}`;
    item.append(crear('span', 'reserva__texto', `${nombreLegible(miembro.nombre)}, ${estado}`));
    reserva.append(item);
  });
}

/**
 * Pinta los botones de los 4 movimientos del Pokémon del jugador, con su tipo, poder y PP.
 * Si ya no le queda PP en ninguno, muestra solo Forcejeo.
 * @param {object} luchador Luchador activo del jugador.
 * @param {boolean} habilitados false cuando el duelo terminó.
 */
function pintarBotonesMovimiento(luchador, habilitados) {
  const contenedor = document.getElementById('botones-movimiento');
  vaciar(contenedor);
  const crearBotonMovimiento = (indice, movimiento, ppTexto, sinPp) => {
    const boton = crear('button', 'movimiento');
    boton.type = 'button';
    boton.dataset.indice = String(indice);
    boton.dataset.tipo = movimiento.tipo;
    boton.disabled = !habilitados || sinPp;
    boton.append(
      crear('span', 'movimiento__nombre', movimiento.etiqueta),
      crear('span', 'movimiento__detalle', `${TIPOS_EN_ESPANOL[movimiento.tipo] ?? movimiento.tipo}, poder ${movimiento.poder}`),
      crear('span', 'movimiento__pp', ppTexto),
    );
    return boton;
  };
  if (movimientosDisponibles(luchador).length === 0) {
    contenedor.append(crearBotonMovimiento(-1, { etiqueta: 'Forcejeo', tipo: 'sin-tipo', poder: 50 }, 'Sin PP en sus movimientos', false));
    return;
  }
  luchador.movimientos.forEach((movimiento, indice) => {
    const pp = luchador.pp[indice];
    contenedor.append(crearBotonMovimiento(indice, movimiento, `PP ${pp} / ${movimiento.pp}`, pp === 0));
  });
}

/**
 * Convierte un registro del turno en texto para el log.
 * @param {object} registro Registro creado por jugarTurno.
 * @returns {string} La frase del log.
 */
function describirRegistro(registro) {
  const quien = (bando, nombre) => (bando === 'jugador' ? `Tu ${nombreLegible(nombre)}` : `${nombreLegible(nombre)} rival`);
  if (registro.tipo === 'turno') {
    return `Turno ${registro.numero}`;
  }
  if (registro.tipo === 'ataque') {
    const extras = [];
    if (registro.critico) {
      extras.push('¡Golpe crítico!');
    }
    if (registro.multiplicador > 1) {
      extras.push('¡Es muy eficaz!');
    } else if (registro.multiplicador < 1) {
      extras.push('No es muy eficaz.');
    }
    const otro = registro.bando === 'jugador' ? 'ia' : 'jugador';
    return `${quien(registro.bando, registro.atacante)} usó ${registro.movimiento} e hizo ${registro.dano} de daño. ${extras.join(' ')}${extras.length ? ' ' : ''}${quien(otro, registro.defensor)} queda con ${registro.hpRestante} / ${registro.hpMax} HP.`;
  }
  if (registro.tipo === 'debilitado') {
    return `${quien(registro.bando, registro.pokemon)} se debilitó.`;
  }
  if (registro.tipo === 'entra') {
    return `Entra ${registro.bando === 'jugador' ? 'tu' : 'el rival'} ${nombreLegible(registro.pokemon)}.`;
  }
  return registro.ganador === 'jugador' ? 'Ganaste el duelo.' : 'La IA ganó el duelo.';
}

/**
 * Agrega los registros de un turno al log, con una barra de HP en cada ataque.
 * @param {Array<object>} registros Registros del turno.
 */
function agregarAlRegistro(registros) {
  const lista = document.getElementById('registro-duelo');
  for (const registro of registros) {
    const item = crear('li', `registro__item registro__item--${registro.tipo}`, describirRegistro(registro));
    if (registro.bando) {
      item.dataset.bando = registro.bando;
    }
    if (registro.tipo === 'ataque') {
      const barra = crear('meter', 'registro__hp');
      barra.min = 0;
      barra.max = registro.hpMax;
      barra.low = registro.hpMax * 0.25;
      barra.high = registro.hpMax * 0.5;
      barra.optimum = registro.hpMax;
      barra.value = registro.hpRestante;
      barra.setAttribute('aria-label', `HP de ${nombreLegible(registro.defensor)}: ${registro.hpRestante} de ${registro.hpMax}`);
      item.append(barra);
    }
    lista.append(item);
  }
  lista.lastElementChild?.scrollIntoView({ block: 'nearest' });
}

/**
 * Prepara la arena para un duelo nuevo (log vacío, sin resultado).
 */
function limpiarArena() {
  vaciar(document.getElementById('registro-duelo'));
  document.getElementById('resultado-duelo').hidden = true;
}

/**
 * Muestra quién ganó y el récord actualizado del perfil.
 * @param {'jugador'|'ia'} ganador Bando ganador.
 * @param {object} perfil Perfil activo, ya con el récord actualizado.
 * @param {number} turnos Cuántos turnos duró.
 */
function mostrarResultado(ganador, perfil, turnos) {
  const resultado = document.getElementById('resultado-duelo');
  resultado.classList.toggle('resultado--victoria', ganador === 'jugador');
  resultado.classList.toggle('resultado--derrota', ganador === 'ia');
  document.getElementById('resultado-titulo').textContent = ganador === 'jugador' ? 'Ganaste el duelo' : 'La IA ganó el duelo';
  document.getElementById('resultado-detalle').textContent = `Duró ${contar(turnos, 'turno', 'turnos')}. Récord de ${perfil.nombre}: ${textoRecord(perfil)}.`;
  resultado.hidden = false;
}
