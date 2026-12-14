# Arquitectura de fase 1: LetraYa

- **Estado:** Propuesta para implementación (fase 1).
- **Fecha:** 2026-12-14
- **Issue paraguas:** [#3](https://github.com/jjesusdev/letraya-extension/issues/3)
- **ADR base:** [`docs/adr-0001-fuente-de-letras.md`](./adr-0001-fuente-de-letras.md)
- **Primer ticket:** [#4 Adaptador FuenteLetras sobre LRCLIB y esqueleto MV3](https://github.com/jjesusdev/letraya-extension/issues/4)

## 1. Objetivo

Definir la estructura mínima para que la fase 1 se implemente por tickets pequeños, con costuras claras y sin acoplar la UI a LRCLIB.

La arquitectura sigue dos principios (ver skill `codebase-design` / `architect`): **boundary-discipline** (la red, el DOM de YouTube y el almacenamiento quedan detrás de costuras) y **domain-modeling** (el dominio habla de consulta, letra, candidato y resultado; LRCLIB es un detalle de adaptador).

## 2. Estructura propuesta

```text
letraya-extension/
  docs/
    adr-0001-fuente-de-letras.md
    arquitectura-fase-1.md
  extension/
    manifest.json
    src/
      background/
        service-worker.js            # entrada MV3; registra listeners; enruta mensajes
        aplicacion/
          obtener-letra.js           # caso de uso: cache -> fuente -> matching -> cache
        adaptadores/
          fuente-letras.js           # costura (contrato del proveedor)
          lrclib/
            lrclib-cliente.js        # HTTP a lrclib.net (único lugar con fetch)
            lrclib-mapeador.js       # respuesta LRCLIB -> Letra/ResultadoLetra
        dominio/
          tipos.js                   # JSDoc/tipos del contrato compartido
          normalizador-metadatos.js  # texto de YouTube -> ConsultaLetra normalizada
          emparejador.js             # candidatos -> mejor coincidencia o no_encontrada
          cache-letras.js            # leer/guardar TTL en chrome.storage.local
          limites-red.js             # Retry-After, backoff, circuit breaker
      content/
        content-script.js            # orquesta extracción + panel + mensajes
        extractor-youtube.js         # lee título/canal/duración/videoId del DOM/API
        panel/
          panel-letra.js             # renderiza estados; sin red
      compartido/
        mensajes.js                  # nombres y forma de mensajes content <-> worker
      pseudo-ingles/
        generador-pseudo-ingles.js   # función pura: texto EN -> pseudo-inglés
        lexico-irregulares.js
        reglas.js
  tests/
    unit/
      lrclib-mapeador.test.js
      normalizador-metadatos.test.js
      emparejador.test.js
      cache-letras.test.js
      limites-red.test.js
      generador-pseudo-ingles.test.js
    contrato/
      lrclib.contrato.test.js        # real, opcional/saltable en CI
    fixtures/
      lrclib/
        get-i-want-to-hold-your-hand.json
        search-no-match.json
    golden/
      pseudo-ingles.json
  package.json                       # solo scripts de test/lint; sin bundler obligatorio
```

### Reglas de dependencia

- `content/` **no importa** nada de `background/adaptadores/lrclib/` y **no hace `fetch`**.
- `background/adaptadores/lrclib/` es el **único** lugar con llamadas HTTP a LRCLIB.
- `dominio/` y `pseudo-ingles/` son **puros** (sin `chrome.*`, sin DOM, sin red). Esto hace que #5, #8 y el mapeo de #4 sean testeables con `node --test`.
- `service-worker.js` solo compone dependencias y registra listeners; la lógica vive en `aplicacion/` y `dominio/`.
- Los tipos del contrato se definen una sola vez (`dominio/tipos.js` con JSDoc) y se reutilizan en todos los módulos.

## 3. Costuras clave

### 3.1 `FuenteLetras` (proveedor)

Costura de infraestructura (ADR §8, §9). Recibe una consulta ya normalizada y devuelve el resultado del proveedor, sin cache ni UI.

```js
/**
 * @typedef {Object} FuenteLetras
 * @property {(consulta: ConsultaLetra) => Promise<ResultadoLetra>} obtener
 */
```

Contrato del caso de uso (el que pidió el producto):

```js
obtenerLetra(cancion, artista, opciones?) -> Promise<ResultadoLetra>
```

Diferencia importante:
- `obtenerLetra(...)` es el **caso de uso** de aplicación: orquesta normalización, cache, proveedor, emparejador y persistencia.
- `FuenteLetras.obtener(consulta)` es la **costura del proveedor**: solo habla con una fuente (LRCLIB en fase 1).

Así se cumple el criterio de #4 ("el adaptador no cachea, no normaliza metadatos y no empareja") y se deja lista la fase 3 (añadir Musixmatch/LyricFind) sin tocar contenido ni dominio.

### 3.2 Tipos del contrato (fase 1, compatible con fase 2)

Se mantienen los tipos de la ADR §8, con los ajustes compatibles ya revisados:

```ts
type ConsultaLetra = {
  cancion: string;
  artista: string;
  album?: string;
  duracionSegundos?: number;
  videoId?: string; // solo cache local; nunca sale a la red
};

type LineaLetra = {
  inicioMs: number;
  finMs?: number;
  texto: string;
  palabras?: { inicioMs: number; finMs?: number; texto: string }[];
};

type Letra = {
  texto: string;
  idioma: string | null;        // ISO 639-1 o null
  fuente: "lrclib" | "musixmatch" | "lyricfind" | "otra";
  sincronizada: boolean;
  lineas?: LineaLetra[];        // presente solo si sincronizada
  instrumental: boolean;
  idFuente?: string;
  urlFuente?: string;
  atribucion?: { texto: string; url?: string; licenciaAviso?: string }; // útil fase 3
  duracionSegundosResuelta?: number; // duración del registro fuente
};

type ResultadoLetra =
  | { ok: true; letra: Letra }
  | { ok: false; motivo: "no_encontrada" | "sin_conexion" | "limite" | "error"; reintentarEnMs?: number };
```

Nota de fase 2: la traducción **no** entra en `FuenteLetras` ni en `Letra` original. Se define otra costura futura:

```js
traducirLetra(letra, idiomaDestino) -> Promise<{ texto: string; lineas?: LineaLetra[]; generado: true; idiomaDestino: string }>
```

Esto evita mezclar "obtener letra original" con "generar texto derivado" (boundary-discipline).

### 3.3 `NormalizadorMetadatos` y `Emparejador`

Funciones puras en `dominio/`. Corren en el **service worker** (no en content script) porque:
- necesitan compartir cache/rate limit con el adaptador;
- se prueban como lógica de dominio sin DOM;
- el content script no debe decidir matching ni hacer red.

```js
normalizarMetadatos({ titulo, canal, duracionSegundos, videoId }) -> ConsultaLetraNormalizada
puntuarCandidato(consulta, candidato) -> { puntaje, motivos, aceptable }
elegirMejorCandidato(consulta, candidatos) -> { candidato } | { motivo: "no_encontrada" }
```

Regla de oro (ADR §10): si no supera el umbral, `no_encontrada`. Nunca mostrar letra de otra canción.

### 3.4 `CacheLetras`

Costura de almacenamiento (infra). API mínima:

```js
leerCache(clave) -> Promise<ResultadoLetra | null>
guardarCache(clave, resultado, ttlMs) -> Promise<void>
borrarCache() -> Promise<void>
deduplicarEnVuelo(clave, fabricarPromesa) -> Promise<ResultadoLetra>
```

Detalles obligatorios por #6/ADR §14: usar `chrome.storage.local` (no variables globales del worker), TTL distinto para positiva/negativa, purga por límite, y clave por firma normalizada (no solo `videoId`).

### 3.5 `GeneradorPseudoIngles`

Módulo puro, independiente del flujo de red (puede hacerse en paralelo, #5).

```js
generarPseudoIngles(texto, opciones?) -> { texto: string; generado: true; idioma: "en" }
puedeGenerarPseudoIngles(letra) -> boolean
```

Reglas:
- solo si `idioma === "en"` (o activación explícita del usuario, decidida por UI);
- determinista: misma entrada = misma salida;
- sin red, sin LLM;
- no modifica ni inventa la letra original; recibe texto ya obtenido.

### 3.6 Mensajes content <-> service worker

El content script no llama a LRCLIB. Pide al worker:

```js
// content -> worker
{ tipo: "LETRAYA_OBTENER_LETRA", payload: { videoId, titulo, canal, duracionSegundos, solicitudId } }

// worker -> content
{ tipo: "LETRAYA_RESULTADO_LETRA", payload: { videoId, solicitudId, resultado: ResultadoLetra } }
```

`solicitudId`/`videoId` permiten descartar respuestas viejas (criterio #10).

## 4. Flujo de fase 1

```mermaid
flowchart TD
    A[Content script: extractor-youtube] -->|LETRAYA_OBTENER_LETRA| B[service-worker]
    B --> C[obtener-letra]
    C --> D[normalizador-metadatos]
    D --> E[cache-letras: leer/deduplicar]
    E -- hit --> F[ResultadoLetra]
    E -- miss --> G[FuenteLetras LRCLIB: /api/get]
    G -- 404/no usable --> H[LRCLIB /api/search + emparejador]
    H --> I[ResultadoLetra]
    G -- ok --> I
    I --> J[cache-letras: guardar TTL]
    J --> F
    F -->|LETRAYA_RESULTADO_LETRA| K[panel-letra]
    K --> L{idioma == en y modo activo?}
    L -- sí --> M[generador-pseudo-ingles]
    L -- no --> N[mostrar original + atribución]
    M --> N
```

## 5. Decisiones técnicas mínimas

1. **Manifest V3** con `background.service_worker` y `type: "module"`. Permisos mínimos: `storage`; host permission solo `https://lrclib.net/*` (fase 1).
2. **JavaScript ESM + JSDoc** (sin bundler obligatorio en fase 1). Motivo: carga directa en MV3, menos tooling, y `node --test` cubre la lógica pura. Si Implementer necesita bundler después, la estructura de carpetas no cambia.
3. **Tests con `node --test`** para módulos puros/mapeo; fixtures JSON para respuestas LRCLIB; test de contrato real separado y saltado por defecto en CI (`RUN_CONTRACT_TESTS=1`).
4. **Sin scraping, sin backend, sin claves**. Toda red de letras sale del worker hacia `lrclib.net`.
5. **El estado transitorio del worker no se confía a memoria**: cache/circuit breaker en `chrome.storage.local` (regla MV3).
6. **Sin dependencias de runtime** en fase 1. El generador pseudo-inglés usa léxico/reglas propias versionadas en el repo.
7. **Atribución visible** siempre que haya letra (`fuente` + `urlFuente`/`atribucion`).

## 6. Qué debe hacer Implementer primero en #4

Ticket #4 está **listo para implementar**. Orden recomendado dentro del ticket:

1. Crear `extension/manifest.json` (MV3) con `service_worker` en módulo, permiso `storage` y host `https://lrclib.net/*`.
2. Crear `extension/src/background/dominio/tipos.js` con los JSDoc/tipos del contrato (ADR §8 + `atribucion?` y `duracionSegundosResuelta?`).
3. Crear la costura `extension/src/background/adaptadores/fuente-letras.js` (documentar la interfaz; no hace falta clase compleja).
4. Implementar `lrclib-cliente.js` (solo `fetch` a `/api/get` y `/api/search`, con `User-Agent`/cliente identificable) y `lrclib-mapeador.js` (mapeo puro).
5. Implementar `lrclib-fuente.js` (adaptador que compone cliente + mapeador y expone `obtener(consulta)`): exacto por `get`; si 404, `search` y devolver candidatos crudos/resultado de búsqueda según contrato interno mínimo, **sin** decidir matching final (el emparejador llega en #8).
6. Conectar un handler mínimo en `service-worker.js` para poder probar manualmente la consulta desde la consola del worker.
7. Agregar fixtures y tests: mapeo con fixtures (sin red) + test de contrato real saltado por defecto.
8. Verificar en Chrome: extensión carga sin errores; consulta real de "I Want to Hold Your Hand" / "The Beatles" devuelve campos esperados; 0 peticiones a dominios distintos de `lrclib.net`.

### Definición de "listo" para #4

#4 puede empezar ya porque:
- el ADR #1 está aceptado y mergeado;
- el contrato está definido en ADR §8 y refinado aquí;
- la costura y ubicación de matching están confirmadas (service worker; matching fuera del adaptador);
- los criterios de aceptación del issue #4 son verificables.

No falta decisión de producto ni de arquitectura para arrancar #4.

## 7. Fuera de alcance (no tocar en #4)

- No implementar normalizador/emparejador ( #8 ).
- No implementar cache ( #6 ).
- No implementar panel/UI ( #7 ).
- No implementar backoff/circuit breaker ( #9 ).
- No implementar pseudo-inglés ( #5 ).
- No agregar scraping, backend ni claves.

## 8. Riesgos técnicos a vigilar

- **MV3 service worker efímero:** no guardar estado solo en memoria (afecta #6/#9).
- **Matching falso positivo:** umbral estricto y set negativo (#8).
- **Títulos sucios de YouTube:** normalización con fixtures reales (#8/#10).
- **Rate limit LRCLIB:** respetar `Retry-After` y centralizar en worker (#9).
- **Copyright/distribución:** riesgo legal, no técnico de fase 1; no bloquear prototipo local.

## 9. Referencias

- ADR: `docs/adr-0001-fuente-de-letras.md`
- Issue paraguas: #3
- Tickets: #4 #5 #6 #7 #8 #9 #10 #11
- LRCLIB API: https://lrclib.net/docs
