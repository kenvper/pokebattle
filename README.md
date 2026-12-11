# PokéBattle

**Enunciado escogido: Opción A (PokéBattle).**

Aplicación web de duelos Pokémon por turnos. Creás perfiles de entrenador, armás equipos de hasta 6 Pokémon con datos reales de la PokéAPI y peleás contra la IA. No hay backend: todo se guarda en el navegador con `localStorage`.

**Proyecto final, Diseño y Programación Web (UCENFOTEC)** · Kenneth Andrey Cedeño Carrillo

- **Repositorio:** https://github.com/kenvper/pokebattle
- **Sitio publicado:** https://kenvper.github.io/pokebattle/

## Cómo correr el proyecto

No hace falta instalar nada.

1. Descargue el ZIP o clone el repositorio.
2. Abra `index.html` en el navegador, con doble clic o con Live Server.
3. Se necesita internet para consultar la PokéAPI. Lo que ya consultó queda guardado y vuelve a cargar sin conexión.

También se puede usar directo en el sitio publicado.

## Cómo se usa

| Vista | Ruta | Qué se hace |
|:--|:--|:--|
| **Entrenadores** | `#/perfiles` | Crear, renombrar y eliminar perfiles (eliminar pide confirmación). Cada tarjeta muestra el récord de victorias y derrotas. «Elegir» deja el perfil activo y lleva a sus equipos. |
| **Equipos** | `#/equipos` | Crear, renombrar y eliminar equipos del perfil activo. Ver los Pokémon de cada equipo, en el orden en que salen al duelo, y quitarlos. |
| **Buscar** | `#/buscar` | Buscar por nombre o número. La ficha muestra sprite, nombre, tipos, HP, ataque, defensa, velocidad y los 4 movimientos de batalla. Desde ahí se agrega el Pokémon a un equipo. |
| **Duelo** | `#/duelo` | Elegir un equipo y pelear contra la IA turno a turno. El log cuenta quién atacó, con qué movimiento, cuánto daño hizo y cuánto HP le queda al otro, con barra de HP. Al terminar se muestra quién ganó y se actualiza el récord. |

Es una SPA: hay un solo `index.html` y JavaScript muestra una vista y esconde las otras según el hash de la URL. Los botones Atrás y Adelante del navegador funcionan.

**Rutas protegidas:**

- Sin un perfil activo, Equipos y Duelo redirigen a Entrenadores con un aviso.
- No se puede empezar un duelo sin elegir equipo ni con un equipo vacío: el mensaje aparece junto al campo.
- Salir de la vista Duelo a mitad de un duelo lo abandona y no cuenta para el récord.

## Estructura de archivos

```
pokebattle/
├── index.html        Las 4 vistas: header con nav, main con una section por vista, footer
├── README.md         Este archivo
├── css/
│   └── estilos.css   Paleta en :root, Flexbox y Grid, 3 breakpoints (600, 900 y 1200 px)
├── img/
│   ├── emblema.svg   Logo y favicon (dibujo propio)
│   └── sin-imagen.svg  Imagen de reemplazo si la PokéAPI no trae sprite
└── js/
    ├── storage.js    El único archivo que usa localStorage
    ├── api.js        El único archivo que usa fetch (PokéAPI y caché)
    ├── batalla.js    La mecánica del duelo en funciones puras, sin DOM
    ├── ui.js         Funciones que crean y actualizan el DOM
    └── app.js        Estado, rutas, validación, eventos y control del duelo
```

Los cinco scripts se cargan con `defer`, en ese orden.

| Archivo | Responsabilidad |
|:--|:--|
| `js/storage.js` | Lee y guarda cada dato con su propia clave. La lectura usa `try...catch` y devuelve un valor por defecto si no hay nada o el contenido está dañado. |
| `js/api.js` | `obtenerPokemon()`: primero mira la caché; si no está, consulta la PokéAPI, elige los 4 movimientos con daño y lo guarda. Revisa `respuesta.ok` y distingue tres casos: «no existe», «la API falló» y «no hay conexión». |
| `js/batalla.js` | Fórmula de daño, orden del turno, cambio de Pokémon al quedar en 0 HP, fin del duelo, equipo y movimientos de la IA, y los extras. El azar entra como parámetro, para poder probar un duelo exacto. |
| `js/ui.js` | Crea tarjetas, fichas, barras de HP, botones de movimiento y el log con `createElement` y `textContent` (nunca `innerHTML`). No guarda estado. |
| `js/app.js` | Guarda el estado (perfiles, perfil activo, duelo en curso), el enrutador por hash y las validaciones. Atiende los eventos con `addEventListener` y delegación: un listener por lista, con `closest` y `data-id`. |

## PokéAPI: endpoints que usamos

URL base: `https://pokeapi.co/api/v2/`

| Endpoint | Para qué |
|:--|:--|
| `/pokemon/{nombre o número}` | Sprite, tipos, stats (`hp`, `attack`, `defense`, `speed`) y la lista `moves`. |
| `/move/{nombre o número}` | `power`, `type`, `pp` y el nombre en español de cada movimiento. |
| `/pokemon?limit=2000` | Índice de nombres y números, que pedimos una sola vez. Con él avisamos «no existe» sin hacer una petición que termine en 404 y deje un error en la consola. |

- **Búsqueda:** lo que escribe la persona se convierte con `toLowerCase()` y `trim()`. Los espacios pasan a guiones (`mr mime` → `mr-mime`) y se quitan los ceros a la izquierda (`025` → `25`).
- **Movimientos de batalla:** recorremos la lista `moves` en orden y consultamos cada uno en `/move/` hasta tener 4 con `power` distinto de `null`. Los movimientos de estado, como `growl`, se saltan. Si no alcanzan, completamos con **Placaje**, de poder 40.
- **Caché obligatoria:** cada Pokémon queda guardado en `localStorage` con sus 4 movimientos. Si ya está, lo usamos y no hacemos otro `fetch`, tampoco después de recargar. Además guardamos cada movimiento consultado: muchos Pokémon comparten movimientos, y así no repetimos esas consultas.
- **Carga y errores:** mientras se consulta, se ve un indicador de carga y el botón queda deshabilitado. Si el Pokémon no existe, el mensaje aparece junto al buscador. Si falla la red o la API, aparece un aviso. Nada falla en silencio.

## Mecánica de batalla

```js
const danoCalculado = Math.floor((poderDelMovimiento * ataqueDelAtacante) / defensaDelDefensor * 0.5);
const dano = Math.max(1, danoCalculado); // siempre al menos 1 de daño
```

- El HP inicial es el stat `hp` del Pokémon.
- **Cada turno:**
  1. El jugador elige uno de los 4 movimientos de su Pokémon activo, y la IA elige uno de los suyos al azar.
  2. Ataca primero el Pokémon con mayor `speed`. Si empatan, ataca primero el del jugador.
  3. Si el primer ataque deja al rival en 0 HP, el rival no ataca en ese turno.
- Cuando un Pokémon llega a 0 HP, entra el siguiente de su equipo, en orden.
- El duelo termina cuando todos los Pokémon de un bando están en 0 HP.
- **Equipo de la IA:** 3 Pokémon distintos, elegidos al azar de la lista fija `POKEMON_DE_LA_IA` en `js/app.js` (28 números de la primera generación). Sus datos se piden igual que los del jugador y también usan la caché.

## Validación de formularios

Los campos tienen validación nativa de HTML (`required`, `minlength` y `maxlength`) y, además, validación en JavaScript:

- Cuando el navegador detecta un campo inválido, escuchamos el evento `invalid` y mostramos nuestro mensaje junto al campo, en lugar del globo del navegador.
- Las reglas que el HTML no puede expresar se revisan en JS al enviar, como «sin repetir».
- El mensaje desaparece apenas se corrige el campo.
- Los campos llevan `aria-invalid` y `aria-describedby`.

| Formulario | Reglas |
|:--|:--|
| Crear o renombrar perfil | Obligatorio, de 3 a 20 caracteres, sin repetir el nombre de otro perfil (sin importar mayúsculas ni tildes) |
| Crear o renombrar equipo | Obligatorio, hasta 30 caracteres, sin repetir dentro del mismo perfil |
| Agregar Pokémon a un equipo | Necesita perfil activo y un equipo; máximo 6 por equipo y sin repetir el mismo Pokémon |
| Buscador | No se puede buscar vacío; si el Pokémon no existe, mensaje claro junto al campo |
| Empezar duelo | Hay que elegir un equipo y no puede estar vacío |

## Persistencia en `localStorage`

| Clave | Qué guarda |
|:--|:--|
| `pokebattle:perfiles` | Los perfiles con su récord (victorias y derrotas) y sus equipos |
| `pokebattle:perfil-activo` | El id del perfil activo |
| `pokebattle:cache-pokemon` | Los Pokémon ya consultados, cada uno con sus 4 movimientos |
| `pokebattle:cache-movimientos` | Los movimientos ya consultados |
| `pokebattle:indice-pokemon` | El índice nombre → número de la PokéAPI |

Todo se restaura al recargar la página.

## Extras

Los tres extras opcionales del enunciado están hechos y probados. El mínimo está completo.

| Extra | Cómo funciona |
|:--|:--|
| **Ventaja por tipos** (+8) | El tipo del movimiento multiplica el daño contra los tipos del defensor: ×2 si es muy eficaz y ×0,5 si no es muy eficaz, combinando los dos tipos (×4 o ×0,25). La tabla está en `EFICACIA`, en `js/batalla.js`. Las inmunidades del juego original cuentan como ×0,5, para que ningún ataque haga 0 y el mínimo de 1 se mantenga. El log avisa «¡Es muy eficaz!» o «No es muy eficaz». |
| **PP limitados** (+4) | Cada movimiento trae sus usos (`pp`) de la PokéAPI. Cada uso descuenta 1, y en 0 el botón queda deshabilitado para el resto del duelo. Si a un Pokémon no le queda PP en ninguno, usa **Forcejeo** (poder 50, sin tipo); la IA hace lo mismo. |
| **Golpe crítico** (+3) | Cada ataque tiene 15 % de probabilidad (`PROBABILIDAD_CRITICO`) de hacer el doble de daño. El log avisa «¡Golpe crítico!». |

El daño con extras parte de la fórmula de la consigna, sin cambios: `dano final = max(1, floor(dano × tipo × crítico))`.

## Calidad: pruebas y GitHub Actions

En la carpeta `.github/` están las pruebas automáticas y el workflow **CI** (`.github/workflows/ci.yml`), que en cada push ejecuta:

- el validador del W3C (vnu) sobre el HTML y el CSS;
- html-validate;
- ESLint;
- Stylelint;
- las pruebas de Playwright de `.github/pruebas/`, una o más por cada criterio de la rúbrica.

Las pruebas simulan la PokéAPI para cubrir la carga, el 404, la API caída y la falta de conexión. Una prueba aparte consulta la PokéAPI real.

El sitio se publica con GitHub Pages desde la rama `main`. Nada de `.github/` forma parte del sitio.

Para correr las pruebas en local:

```bash
cd .github
npm ci
npx playwright install chromium
npm run verificar
```

## Ficha técnica: qué quisimos construir

Antes de escribir código fijamos qué tenía que hacer la aplicación y cuándo la íbamos a dar por terminada. Sobre esta ficha iteramos hasta cumplir la rúbrica.

| Definición | Lo que fijamos |
|:--|:--|
| Enunciado | Opción A, PokéBattle. |
| Objetivo | Duelos Pokémon por turnos contra la IA con datos reales de la PokéAPI, sin backend. |
| Quién la usa | Una o varias personas en el mismo navegador, cada una con su perfil de entrenador. Tiene que poder jugarse en el celular. |
| Vistas | Entrenadores, Equipos, Buscar y Duelo, en un solo `index.html`. Equipos y Duelo exigen un perfil activo. |
| Datos | Perfiles con récord, equipos de hasta 6, caché de Pokémon y perfil activo, todo en `localStorage`. |
| Reglas de batalla | La fórmula de daño del enunciado sin cambios, con mínimo 1; ataca primero el más rápido (empate: el jugador); sin contraataque tras un K.O.; relevo en orden; IA con 3 Pokémon al azar de una lista fija. |
| Reglas de los formularios | Las de la tabla «Validación de formularios», con el error junto al campo. |
| Calidad | HTML semántico, CSS propio con Flexbox, Grid y 3 breakpoints; JavaScript puro, sin `innerHTML`; validadores sin errores. |
| Extras | Los tres del enunciado: ventaja por tipos, PP limitados y golpe crítico. |
| Fuera de alcance | Cuentas en línea, duelos entre personas, animaciones de ataque y estados como veneno o parálisis. |
| Terminado cuando | Cada fila de la rúbrica y cada requisito del enunciado tienen una prueba automática que pasa, y el sitio publicado funciona en incógnito. |

### Cómo iteramos

1. **Primera versión completa** a partir de la ficha: los cinco scripts, las cuatro vistas y los estilos.
2. **Validadores:** marcaron encabezados vacíos antes de cargar datos y listas desplegables sin opción inicial. Los corregimos.
3. **Revisión visual con capturas a 400, 1000 y 1440 px:**
   - mientras cargaba la imagen nueva se seguía viendo el Pokémon anterior;
   - había un hueco grande en la arena de escritorio;
   - el botón «Agregar al equipo» ocupaba todo el ancho;
   - el pedestal de la ficha se veía como una mancha.

   Corregimos las cuatro cosas.
4. **Pruebas automáticas:**
   - a 400 px aparecía scroll horizontal en el buscador;
   - la caché aceptaba un dato dañado con forma de lista.

   Corregimos las dos.
5. **Revisión de seguridad:** el servidor local de las pruebas podía salirse de su carpeta. Lo corregimos.
6. **Publicación:** lo jugamos completo en el sitio publicado, con la PokéAPI real, y volvimos a revisar todo contra la rúbrica.

## Declaración de uso de IA

Usamos **Claude (Anthropic)** como asistente durante todo el proyecto.

**Qué decidimos:**
- escoger la opción A;
- lo que contiene la ficha técnica de arriba;
- el nivel de calidad: que todo cumpliera la rúbrica y lo verificaran pruebas automáticas;
- incluir los tres extras.

**Qué le pedimos a Claude:** que generara el código, los estilos y las pruebas automáticas a partir de esa ficha, y que nos explicara:
- cómo navegar entre vistas con el hash de la URL y proteger las rutas que necesitan un perfil activo;
- cómo repartir el código en archivos con una sola responsabilidad;
- cómo recorrer la lista `moves` hasta tener 4 movimientos con daño y cómo armar la caché;
- cómo mostrar los errores junto al campo sin perder la validación nativa (el evento `invalid`);
- cómo ordenar los turnos y los cambios de Pokémon.

**Cómo iteramos:** revisamos cada versión contra la rúbrica y pedimos correcciones hasta cumplirla (ver «Cómo iteramos»). Probamos perfiles, equipos, la búsqueda con y sin internet, un duelo ganado y uno perdido, la recarga y el celular.

## Créditos

- Datos e imágenes: [PokéAPI](https://pokeapi.co/).
- Pokémon es una marca de Nintendo, Game Freak y The Pokémon Company. Este es un proyecto académico sin fines de lucro.
- El emblema de `img/` es un dibujo propio.
