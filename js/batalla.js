// PokéBattle · batalla.js
// La mecánica del duelo en funciones puras: reciben datos y devuelven resultados, sin tocar el DOM
// ni localStorage. El azar entra como parámetro (azar = Math.random por defecto) para poder
// repetir un duelo exacto en las pruebas.
//
// Reglas de la consigna:
//   - daño = max(1, floor((poder * ataque) / defensa * 0.5));
//   - el jugador elige su movimiento y la IA elige uno de sus 4 al azar;
//   - ataca primero el más rápido (speed); si empatan, el del jugador;
//   - si el primer ataque deja al rival en 0 HP, el rival no ataca ese turno;
//   - al llegar a 0 HP entra el siguiente del equipo, en orden;
//   - el duelo termina cuando todos los Pokémon de un bando están en 0 HP.
//
// Extras declarados en el README: ventaja por tipos, PP limitados y golpe crítico.

/** Probabilidad de golpe crítico (extra): 15 %. */
const PROBABILIDAD_CRITICO = 0.15;

/** Movimiento que se usa cuando a un Pokémon no le queda PP en ninguno de sus 4 movimientos. */
const FORCEJEO = Object.freeze({ nombre: 'forcejeo', etiqueta: 'Forcejeo', poder: 50, tipo: 'sin-tipo', pp: Infinity });

/** Nombres en español de los 18 tipos (la PokéAPI los da en inglés). */
const TIPOS_EN_ESPANOL = Object.freeze({
  normal: 'Normal', fire: 'Fuego', water: 'Agua', electric: 'Eléctrico', grass: 'Planta', ice: 'Hielo',
  fighting: 'Lucha', poison: 'Veneno', ground: 'Tierra', flying: 'Volador', psychic: 'Psíquico', bug: 'Bicho',
  rock: 'Roca', ghost: 'Fantasma', dragon: 'Dragón', dark: 'Siniestro', steel: 'Acero', fairy: 'Hada',
  'sin-tipo': 'Sin tipo',
});

/**
 * Tabla de eficacia (extra): contra qué tipos hace el doble de daño cada tipo de movimiento («fuerte»)
 * y contra cuáles la mitad («débil»). Las inmunidades del juego original las tratamos como «débil»
 * para que ningún ataque haga 0 y el duelo no se trabe.
 */
const EFICACIA = Object.freeze({
  normal: { fuerte: [], debil: ['rock', 'steel', 'ghost'] },
  fire: { fuerte: ['grass', 'ice', 'bug', 'steel'], debil: ['fire', 'water', 'rock', 'dragon'] },
  water: { fuerte: ['fire', 'ground', 'rock'], debil: ['water', 'grass', 'dragon'] },
  electric: { fuerte: ['water', 'flying'], debil: ['electric', 'grass', 'dragon', 'ground'] },
  grass: { fuerte: ['water', 'ground', 'rock'], debil: ['fire', 'grass', 'poison', 'flying', 'bug', 'dragon', 'steel'] },
  ice: { fuerte: ['grass', 'ground', 'flying', 'dragon'], debil: ['fire', 'water', 'ice', 'steel'] },
  fighting: { fuerte: ['normal', 'ice', 'rock', 'dark', 'steel'], debil: ['poison', 'flying', 'psychic', 'bug', 'fairy', 'ghost'] },
  poison: { fuerte: ['grass', 'fairy'], debil: ['poison', 'ground', 'rock', 'ghost', 'steel'] },
  ground: { fuerte: ['fire', 'electric', 'poison', 'rock', 'steel'], debil: ['grass', 'bug', 'flying'] },
  flying: { fuerte: ['grass', 'fighting', 'bug'], debil: ['electric', 'rock', 'steel'] },
  psychic: { fuerte: ['fighting', 'poison'], debil: ['psychic', 'steel', 'dark'] },
  bug: { fuerte: ['grass', 'psychic', 'dark'], debil: ['fire', 'fighting', 'poison', 'flying', 'ghost', 'steel', 'fairy'] },
  rock: { fuerte: ['fire', 'ice', 'flying', 'bug'], debil: ['fighting', 'ground', 'steel'] },
  ghost: { fuerte: ['psychic', 'ghost'], debil: ['dark', 'normal'] },
  dragon: { fuerte: ['dragon'], debil: ['steel', 'fairy'] },
  dark: { fuerte: ['psychic', 'ghost'], debil: ['fighting', 'dark', 'fairy'] },
  steel: { fuerte: ['ice', 'rock', 'fairy'], debil: ['fire', 'water', 'electric', 'steel'] },
  fairy: { fuerte: ['fighting', 'dragon', 'dark'], debil: ['fire', 'poison', 'steel'] },
});

/**
 * Fórmula de daño de la consigna, tal cual. El mínimo de 1 evita duelos infinitos.
 * @param {number} poderDelMovimiento Campo power del movimiento.
 * @param {number} ataqueDelAtacante Stat attack del Pokémon que ataca.
 * @param {number} defensaDelDefensor Stat defense del Pokémon que recibe el ataque.
 * @returns {number} Daño entero, siempre al menos 1.
 */
function calcularDano(poderDelMovimiento, ataqueDelAtacante, defensaDelDefensor) {
  const danoCalculado = Math.floor((poderDelMovimiento * ataqueDelAtacante) / defensaDelDefensor * 0.5);
  const dano = Math.max(1, danoCalculado); // siempre al menos 1 de daño
  return dano;
}

/**
 * Extra «ventaja por tipos»: cuánto multiplica el tipo del movimiento contra los tipos del defensor.
 * Con dos tipos se multiplican (por ejemplo, ×2 × ×2 = ×4).
 * @param {string} tipoDelMovimiento Tipo en inglés, por ejemplo 'fire'.
 * @param {Array<string>} tiposDelDefensor Por ejemplo ['grass', 'poison'].
 * @returns {number} 0.25, 0.5, 1, 2 o 4.
 */
function multiplicadorPorTipo(tipoDelMovimiento, tiposDelDefensor) {
  const tabla = EFICACIA[tipoDelMovimiento];
  if (!tabla) {
    return 1;
  }
  return tiposDelDefensor.reduce((total, tipo) => {
    if (tabla.fuerte.includes(tipo)) {
      return total * 2;
    }
    if (tabla.debil.includes(tipo)) {
      return total * 0.5;
    }
    return total;
  }, 1);
}

/**
 * Daño final de un ataque: la fórmula de la consigna y, encima, los extras de tipo y crítico.
 * @param {object} movimiento {poder, tipo}.
 * @param {object} atacante Luchador que ataca.
 * @param {object} defensor Luchador que recibe.
 * @param {boolean} esCritico Si salió golpe crítico.
 * @returns {{dano: number, base: number, multiplicador: number}} El daño y cómo se llegó a él.
 */
function calcularDanoFinal(movimiento, atacante, defensor, esCritico) {
  const base = calcularDano(movimiento.poder, atacante.stats.ataque, defensor.stats.defensa);
  const multiplicador = multiplicadorPorTipo(movimiento.tipo, defensor.tipos);
  const dano = Math.max(1, Math.floor(base * multiplicador * (esCritico ? 2 : 1)));
  return { dano, base, multiplicador };
}

/**
 * Prepara un Pokémon para el duelo: HP inicial = su stat hp y los PP llenos de cada movimiento.
 * @param {object} pokemon Pokémon de la caché.
 * @returns {object} Luchador (una copia; el Pokémon de la caché no cambia).
 */
function crearLuchador(pokemon) {
  return {
    ...pokemon,
    hpMax: pokemon.stats.hp,
    hp: pokemon.stats.hp,
    pp: pokemon.movimientos.map((movimiento) => movimiento.pp),
  };
}

/**
 * Crea el estado inicial de un duelo.
 * @param {Array<object>} equipoJugador Pokémon del jugador, en el orden del equipo.
 * @param {Array<object>} equipoIA Pokémon de la IA.
 * @returns {object} {jugador, ia, turno, ganador}.
 */
function crearDuelo(equipoJugador, equipoIA) {
  return {
    jugador: { equipo: equipoJugador.map(crearLuchador), activo: 0 },
    ia: { equipo: equipoIA.map(crearLuchador), activo: 0 },
    turno: 0,
    ganador: null,
  };
}

/**
 * @param {object} bando duelo.jugador o duelo.ia.
 * @returns {object} El Pokémon que está peleando ahora.
 */
function luchadorActivo(bando) {
  return bando.equipo[bando.activo];
}

/**
 * @param {object} bando duelo.jugador o duelo.ia.
 * @returns {number} Cuántos Pokémon del bando todavía tienen HP.
 */
function contarEnPie(bando) {
  return bando.equipo.filter((luchador) => luchador.hp > 0).length;
}

/**
 * ¿Quién ataca primero? El de mayor velocidad; si empatan, el jugador.
 * @param {object} delJugador Luchador del jugador.
 * @param {object} deLaIA Luchador de la IA.
 * @returns {'jugador'|'ia'} El bando que ataca primero.
 */
function quienAtacaPrimero(delJugador, deLaIA) {
  return delJugador.stats.velocidad >= deLaIA.stats.velocidad ? 'jugador' : 'ia';
}

/**
 * Extra «PP limitados»: índices de los movimientos que todavía tienen usos.
 * @param {object} luchador Luchador.
 * @returns {Array<number>} Por ejemplo [0, 2, 3].
 */
function movimientosDisponibles(luchador) {
  return luchador.pp.map((pp, indice) => (pp > 0 ? indice : -1)).filter((indice) => indice >= 0);
}

/**
 * La IA elige al azar uno de sus movimientos con PP. Si no le queda ninguno, usa Forcejeo (-1).
 * @param {object} luchador Luchador de la IA.
 * @param {function(): number} [azar] Número entre 0 y 1.
 * @returns {number} Índice del movimiento, o -1 para Forcejeo.
 */
function elegirMovimientoIA(luchador, azar = Math.random) {
  const disponibles = movimientosDisponibles(luchador);
  if (disponibles.length === 0) {
    return -1;
  }
  return disponibles[Math.floor(azar() * disponibles.length)];
}

/**
 * Ejecuta un ataque: gasta 1 PP, calcula el daño y se lo resta al defensor (sin bajar de 0).
 * @param {object} atacante Luchador que ataca.
 * @param {object} defensor Luchador que recibe.
 * @param {number} indiceMovimiento 0 a 3, o -1 para Forcejeo.
 * @param {function(): number} azar Para el golpe crítico.
 * @returns {object} Registro del ataque para el log.
 */
function atacar(atacante, defensor, indiceMovimiento, azar) {
  const movimiento = indiceMovimiento === -1 ? FORCEJEO : atacante.movimientos[indiceMovimiento];
  if (indiceMovimiento !== -1) {
    atacante.pp[indiceMovimiento] -= 1;
  }
  const esCritico = azar() < PROBABILIDAD_CRITICO;
  const { dano, multiplicador } = calcularDanoFinal(movimiento, atacante, defensor, esCritico);
  defensor.hp = Math.max(0, defensor.hp - dano);
  return {
    tipo: 'ataque',
    atacante: atacante.nombre,
    defensor: defensor.nombre,
    movimiento: movimiento.etiqueta,
    dano,
    critico: esCritico,
    multiplicador,
    hpRestante: defensor.hp,
    hpMax: defensor.hpMax,
  };
}

/**
 * Si el Pokémon activo de un bando quedó en 0 HP, entra el siguiente del equipo.
 * @param {object} bando duelo.jugador o duelo.ia.
 * @param {string} cual 'jugador' o 'ia' (para el registro).
 * @returns {Array<object>} Registros: el debilitado y, si hay, el que entra.
 */
function relevarSiCayo(bando, cual) {
  const caido = luchadorActivo(bando);
  if (caido.hp > 0) {
    return [];
  }
  const registros = [{ tipo: 'debilitado', bando: cual, pokemon: caido.nombre }];
  const siguiente = bando.equipo.findIndex((luchador, indice) => indice > bando.activo && luchador.hp > 0);
  if (siguiente !== -1) {
    bando.activo = siguiente;
    registros.push({ tipo: 'entra', bando: cual, pokemon: bando.equipo[siguiente].nombre });
  }
  return registros;
}

/**
 * Juega un turno completo y modifica el duelo.
 * @param {object} duelo Estado creado con crearDuelo.
 * @param {number} indiceDelJugador Movimiento que eligió el jugador (0 a 3, o -1 para Forcejeo).
 * @param {function(): number} [azar] Número entre 0 y 1 (movimiento de la IA y críticos).
 * @returns {Array<object>} Los registros del turno, en orden, para el log.
 */
function jugarTurno(duelo, indiceDelJugador, azar = Math.random) {
  if (duelo.ganador) {
    return [];
  }
  duelo.turno += 1;
  const registros = [{ tipo: 'turno', numero: duelo.turno }];
  const delJugador = luchadorActivo(duelo.jugador);
  const deLaIA = luchadorActivo(duelo.ia);
  const indiceDeLaIA = elegirMovimientoIA(deLaIA, azar);

  const orden = quienAtacaPrimero(delJugador, deLaIA) === 'jugador'
    ? [['jugador', delJugador, deLaIA, indiceDelJugador], ['ia', deLaIA, delJugador, indiceDeLaIA]]
    : [['ia', deLaIA, delJugador, indiceDeLaIA], ['jugador', delJugador, deLaIA, indiceDelJugador]];

  for (const [bando, atacante, defensor, indice] of orden) {
    // Si el primer ataque dejó al rival en 0 HP, el rival ya no ataca este turno.
    if (atacante.hp === 0) {
      break;
    }
    registros.push({ ...atacar(atacante, defensor, indice, azar), bando });
    if (defensor.hp === 0) {
      break;
    }
  }

  registros.push(...relevarSiCayo(duelo.jugador, 'jugador'), ...relevarSiCayo(duelo.ia, 'ia'));
  if (contarEnPie(duelo.ia) === 0) {
    duelo.ganador = 'jugador';
  } else if (contarEnPie(duelo.jugador) === 0) {
    duelo.ganador = 'ia';
  }
  if (duelo.ganador) {
    registros.push({ tipo: 'fin', ganador: duelo.ganador });
  }
  return registros;
}

/**
 * Equipo de la IA: 3 números distintos elegidos al azar de una lista fija.
 * @param {Array<number>} lista Números de Pokémon permitidos.
 * @param {number} cantidad Cuántos elegir.
 * @param {function(): number} [azar] Número entre 0 y 1.
 * @returns {Array<number>} Números elegidos, sin repetir.
 */
function elegirAlAzar(lista, cantidad, azar = Math.random) {
  const disponibles = [...lista];
  const elegidos = [];
  while (elegidos.length < cantidad && disponibles.length > 0) {
    const [numero] = disponibles.splice(Math.floor(azar() * disponibles.length), 1);
    elegidos.push(numero);
  }
  return elegidos;
}
