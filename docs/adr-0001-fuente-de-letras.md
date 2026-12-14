# ADR 0001: Fuente de letras para LetraYa

- **Estado:** Aceptada (decisión de producto y revisión técnica). Revisión de Architect completada el 2026-12-14 sin bloqueantes.
- **Fecha:** 2026-12-14
- **Issue:** [#1](https://github.com/jjesusdev/letraya-extension/issues/1)
- **Decisores:** jjesusdev (producto), Spec Writer (spec), Architect (revisión técnica)
- **Alcance:** decidir la fuente de letras antes de construir la extensión.

## 1. Resumen ejecutivo

**Decisión: Opción C, enfoque híbrido.**

- **Fuente principal:** [LRCLIB](https://lrclib.net), API pública, gratuita, sin API key y con CORS.
- **Fallback:** una segunda pasada de búsqueda en LRCLIB con metadatos normalizados. No se scrapea HTML.
- **Fuente licenciada futura:** adaptador para un proveedor con contrato (Musixmatch, LyricFind u otro) cuando el producto se distribuya públicamente.
- **Scraping directo:** descartado para el producto distribuido. Viola términos de uso, se rompe con cambios de HTML y añade riesgo legal.

LRCLIB cubre la fase 1 (letra original y pseudo-inglés) y deja preparada la fase 2 (traducción y sincronización) porque ya devuelve letras sincronizadas por línea e, incluso, por palabra.

**Riesgo que no desaparece:** la letra sigue siendo contenido de terceros con copyright. Los términos de LRCLIB permiten integrar su API, pero no ceden los derechos de las letras. Para publicar la extensión en una tienda o monetizarla hace falta revisión legal o una licencia de un proveedor.

## 2. Contexto y problema

LetraYa es una extensión de navegador para YouTube. Debe mostrar:

1. La letra en el idioma original.
2. La traducción al español (fase 2).
3. Para canciones en inglés, un modo **pseudo-inglés**: la letra original escrita como suena para un hispanohablante. Ejemplo ilustrativo: `I wanna hold your hand` se muestra como `ai uána jóuld yor jánd`.

Antes de escribir código hay que decidir de dónde sale la letra. Esa decisión condiciona el contrato interno, la legalidad, la cobertura, el coste, la privacidad y la viabilidad de la sincronización.

## 3. Criterios de decisión

| # | Criterio | Qué significa para LetraYa |
|---|---|---|
| 1 | Legalidad y licencia | Poder usar la API y mostrar la letra sin violar términos; conocer el riesgo de copyright. |
| 2 | Cobertura | Canciones populares en inglés, español, japonés, coreano y otros idiomas. |
| 3 | Sincronización | Disponibilidad de marcas de tiempo por línea (fase 2) y, si es posible, por palabra. |
| 4 | Coste y límites | Precio, necesidad de API key, rate limit y posibilidad de cachear. |
| 5 | Estabilidad | Baja dependencia de HTML frágil y un plan claro de fallback. |
| 6 | Privacidad | Cuántos dominios reciben datos y qué datos salen del navegador. |
| 7 | Pseudo-inglés | Que la fuente entregue la letra en inglés para poder transformarla sin inventar texto. |
| 8 | Esfuerzo | Tiempo de integración y mantenimiento para un proyecto nuevo. |

## 4. Opciones consideradas

### Opción A: API de letras con permiso o licencia

| Proveedor | Qué ofrece | Límites reales | Veredicto |
|---|---|---|---|
| **Musixmatch** | Letras, letras sincronizadas y richsync. API comercial con contrato. | Sus términos permiten uso no comercial por defecto; para mostrar la letra al público hace falta aprobación escrita; exige crédito "powered by Musixmatch"; prohíbe usar sus datos con sistemas de IA sin aprobación. El plan gratuito devuelve una vista parcial de la letra (dato reportado por la comunidad; hay que verificarlo al contratar). | Viable solo con contrato y aprobación. Buen candidato para fase 3, no para el MVP. |
| **LyricFind** | Licencia B2B de letras para productos comerciales. | Requiere contrato y negociación; no hay plan público gratuito. | Viable para distribución pública; evaluar coste en fase 3. |
| **Genius** | Metadatos, anotaciones y búsqueda. | Su API oficial **no devuelve el texto completo de la letra**. El scraping de Genius está prohibido por sus términos. | Descartado como fuente de letra. |
| **LRCLIB** | Letras planas, LRC sincronizado y Lyricsfile con sincronización por palabra. | Gratis, sin key, CORS abierto. Rate limit aproximado: 45 req/min genérico, 90 req/min identificado, 180 req/min registrado por IP. Sus términos permiten integrar la API en apps comerciales, pero no ceden derechos sobre las letras. | **Fuente principal elegida.** |

### Opción B: Scraping de sitios de letras

Sitios habituales: Genius, AZLyrics, Letras.mus.br, Lyrics.com, eLyrics, Paroles.net.

Problemas verificables:

- Los términos de Genius prohíben el scraping. AZLyrics y otros sitios también bloquean el acceso automatizado y usan protección anti-bot.
- El HTML cambia sin aviso. Cada sitio necesita selectores y mantenimiento permanente.
- Un fallo de selector puede mostrar la letra equivocada, no solo un error visible.
- Añade riesgo de copyright y de términos de servicio, justo lo que el issue pide evitar.
- Obliga a llamar a varios dominios desde el navegador, lo que empeora la privacidad.

**Descartado como estrategia del producto distribuido.** No se implementará un scraper de HTML en la extensión.

### Opción C: Híbrido (API principal + fallback)

Composición propuesta:

1. **LRCLIB como fuente principal.** Una llamada exacta por firma de canción (título, artista, álbum y duración).
2. **Fallback dentro de la misma API.** Si la llamada exacta devuelve 404, se hace una búsqueda (`/api/search`) y se puntúan los resultados por título, artista y duración. Esto evita scraping y mantiene una sola dependencia.
3. **Adaptador de proveedor licenciado.** La interfaz `FuenteLetras` permite añadir Musixmatch o LyricFind en fase 3 sin reescribir la extensión.
4. **Sin scraping.** Si no hay coincidencia, se muestra un estado vacío honesto: "No encontramos la letra" y un enlace a LRCLIB.

Esta es la opción elegida.

## 5. Matriz de decisión

| Criterio | A: API licenciada | B: Scraping | C: Híbrido propuesto |
|---|---|---|---|
| Derechos sobre la letra | Altos si hay contrato | Muy bajos | Medios: API permitida, letra de terceros |
| Cobertura | Alta con contrato | Alta pero frágil | Alta en música popular; huecos en nicho |
| Sincronización | Musixmatch richsync | Depende del HTML | LRC por línea y por palabra en LRCLIB |
| Coste | Medio o alto | Bajo | 0 en fase 1 |
| API key | Sí | No | No en fase 1 |
| Estabilidad | Alta | Baja | Alta, con cache y backoff |
| Privacidad | Depende del proveedor | Mala: varios dominios | Buena: un dominio |
| Esfuerzo de integración | Medio | Alto y permanente | Bajo o medio |
| Encaje con el MVP | Lento por aprobación | Rápido pero arriesgado | Rápido y con camino a licencia |

## 6. Evidencia verificada (2026-12-14)

No se inventaron letras ni fuentes. Estas son pruebas reales ejecutadas contra los servicios:

### 6.1 LRCLIB responde y permite CORS

```bash
curl -s -D - -o NUL "https://lrclib.net/api/get?artist_name=The%20Beatles&track_name=I%20Want%20to%20Hold%20Your%20Hand" \
  -H "User-Agent: LetraYa/0.1 (research)"
```

Resultado observado:

- `HTTP/1.1 200 OK`
- `access-control-allow-origin: *`
- `access-control-expose-headers: retry-after`

El preflight también permite los headers de identificación:

- `access-control-allow-headers: content-type,x-user-agent,lrclib-client,lrclib-app-id,lrclib-api-key`
- `access-control-allow-methods: *`

### 6.2 LRCLIB devuelve letra y sincronización

| Consulta | Resultado observado |
|---|---|
| The Beatles, `I Want to Hold Your Hand` | `id 13865`, `instrumental: false`, `hasWordSync: true`, con `syncedLyrics` y `lyricsfile` |
| Luis Fonsi, `Despacito` | `id 1017356`, `instrumental: false`, `hasWordSync: true`, letra en español y sincronizada |
| YOASOBI (búsqueda) | 20 resultados; varios con `hasWordSync: true`, títulos de YouTube con metadatos sucios |
| BTS, `Dynamite` (búsqueda) | 20 resultados; letra disponible en varios registros |

Conclusión: hay cobertura multilingüe y sincronización real. La calidad de los metadatos de YouTube es el principal problema de matching, no la falta de letras.

### 6.3 lyrics.ovh devuelve letra plana y permite CORS

```bash
curl -s -D - "https://api.lyrics.ovh/v1/The%20Beatles/I%20Want%20to%20Hold%20Your%20Hand" \
  -H "Origin: https://www.youtube.com"
```

Resultado observado: `HTTP/1.1 200`, `access-control-allow-origin: *`, JSON `{"lyrics": "..."}`. No devuelve marcas de tiempo.

Su propio README explica que el servidor consulta primero LRCLIB y, si no hay resultado, scrapea otros sitios (NetEase, eLyrics, Genius, AZLyrics, Letras.mus.br y otros). Por eso no se usa como fallback del producto: sería scraping indirecto, sin licencia clara sobre los datos.

### 6.4 Musixmatch exige contrato para mostrar la letra en público

De sus términos de API (última actualización: 24 de junio de 2025):

- La licencia es no exclusiva y, salvo acuerdo escrito, **solo para fines no comerciales**.
- Hay que **obtener aprobación escrita previa** antes de hacer públicas páginas que contengan datos de Musixmatch.
- Hay que mostrar el crédito "powered by Musixmatch".
- No se pueden usar sus datos con sistemas de IA sin aprobación previa.

### 6.5 Genius no entrega la letra por su API

La documentación oficial lista canciones, artistas, anotaciones y búsqueda, pero **no un endpoint que devuelva el texto completo de la letra**. Además, el uso comercial requiere licencia.

### 6.6 Revisión técnica de Architect

El 2026-12-14, Architect revisó esta ADR y confirmó que:

- la costura `FuenteLetras` es suficiente si se mantiene estrecha y separada de `NormalizadorMetadatos`, `Emparejador` y `CacheLetras`;
- el matching debe correr en el **service worker** (background), no en el content script;
- la traducción necesita una costura aparte, `TraductorLetra`, y no debe mezclarse con `FuenteLetras`;
- el contrato de fase 2 es suficiente; añadir `atribucion` y `duracionSegundosResuelta` es compatible;
- no hay riesgo técnico bloqueante para fase 1.

## 7. Decisión

Se adopta la **Opción C** con este orden:

1. **LRCLIB** para letra original, idioma, fuente y sincronización.
2. **Búsqueda normalizada en LRCLIB** como fallback.
3. **Estado vacío honesto** si no hay coincidencia. Nunca se inventa ni se completa la letra.
4. **Adaptador licenciado** preparado para fase 3.
5. **Cero scraping** en el producto distribuido.

### Por qué esta opción

- Es la única que permite empezar hoy sin API key, sin contrato y sin scrapear.
- Da sincronización gratis, lo que desbloquea la fase 2 sin cambiar de proveedor.
- Mantiene una sola dependencia de red en fase 1, lo que simplifica privacidad y permisos.
- Deja una costura limpia (`FuenteLetras`) para sustituir o añadir proveedores cuando el producto crezca.
- No promete una licencia que LRCLIB no da: el riesgo de copyright queda documentado y con un plan.

### Lo que esta decisión no resuelve

- No autoriza a distribuir letras con copyright. Para una publicación pública hace falta licencia o revisión legal.
- No garantiza cobertura del 100 %. Habrá canciones sin letra.
- No elige todavía el proveedor licenciado de fase 3.

## 8. Contrato de interfaz propuesto

Contrato solicitado, ampliado de forma compatible:

```ts
type ConsultaLetra = {
  cancion: string;          // título tal como aparece en YouTube
  artista: string;          // canal o artista detectado
  album?: string;
  duracionSegundos?: number; // duración del reproductor de YouTube
  videoId?: string;          // solo para cache, no se envía a la API
};

type LineaLetra = {
  inicioMs: number;
  finMs?: number;
  texto: string;
  palabras?: { inicioMs: number; finMs?: number; texto: string }[];
};

type Letra = {
  texto: string;             // letra plana, sin marcas de tiempo
  idioma: string | null;     // ISO 639-1: "en", "es", "ja"...
  fuente: "lrclib" | "musixmatch" | "lyricfind" | "otra";
  sincronizada: boolean;     // true si hay lineas con tiempos
  lineas?: LineaLetra[];     // presente solo si sincronizada
  instrumental: boolean;
  idFuente?: string;         // id del registro en la fuente
  urlFuente?: string;        // para atribución y reporte
  duracionSegundosResuelta?: number; // duración del registro elegido
  atribucion?: {             // crédito visible y aviso de licencia
    texto: string;
    url?: string;
    licenciaAviso?: string;
  };
};

type ResultadoLetra =
  | { ok: true; letra: Letra }
  | {
      ok: false;
      motivo: "no_encontrada" | "sin_conexion" | "limite" | "error";
      reintentarEnMs?: number;
    };

async function obtenerLetra(
  cancion: string,
  artista: string,
  opciones?: Omit<ConsultaLetra, "cancion" | "artista">
): Promise<ResultadoLetra>;
```

Reglas del contrato:

- `texto` nunca se inventa ni se completa con otra canción.
- `fuente` siempre se muestra en la interfaz y acompaña a la letra.
- `sincronizada` es `false` si no hay `lineas` utilizables.
- `idioma` puede ser `null`; el modo pseudo-inglés solo se activa con `idioma === "en"` o con confirmación explícita del usuario.
- `atribucion` alimenta el crédito visible. En fase 1: `texto: "Letra: LRCLIB"`, `url` al registro y `licenciaAviso` si aplica.
- `duracionSegundosResuelta` permite detectar versiones distintas (estudio, directo, remix) y afinar la sincronización.
- Los errores se modelan como resultado, no como excepción, para que la interfaz muestre estados claros.
- `opciones.videoId` es solo para cache local y nunca viaja a la API.

### Traducción: costura aparte

La traducción no entra en `FuenteLetras`. Se define una interfaz separada:

```ts
type LetraTraducida = {
  texto: string;
  lineas?: LineaLetra[];
  idiomaDestino: "es";
  generada: true;            // siempre true: no es traducción oficial
  fuenteTraduccion: string;  // "on-device" | proveedor
};

type TraductorLetra = {
  traducir(letra: Letra, idiomaDestino: "es"): Promise<LetraTraducida>;
};
```

Así se puede cambiar el motor de traducción (en dispositivo o servidor) sin tocar la obtención de letras, el matching ni la UI.

### Mapeo desde LRCLIB

| Campo del contrato | Origen en LRCLIB |
|---|---|
| `texto` | `plainLyrics`, o el texto sin marcas de `syncedLyrics` |
| `idioma` | `lyricsfile.metadata.language` si existe; si no, detector local o `null` |
| `fuente` | `"lrclib"` |
| `sincronizada` | `true` si `syncedLyrics` se puede parsear |
| `lineas` | Parseo de `syncedLyrics` (LRC); `palabras` si se usa `lyricsfile` |
| `instrumental` | `instrumental` |
| `idFuente` | `id` |
| `urlFuente` | `https://lrclib.net/tracks/{id}` |
| `duracionSegundosResuelta` | `duration` |
| `atribucion` | `"Letra: LRCLIB"` + `https://lrclib.net/tracks/{id}` |

## 9. Arquitectura y flujo

```mermaid
flowchart TD
    A[YouTube: título, canal, duración] --> B[Normalizar metadatos]
    B --> C{/api/get exacto<br/>título + artista + duración ±2 s}
    C -- 200 --> D[Registro LRCLIB]
    C -- 404 --> E[/api/search<br/>título + artista/]
    E --> F[Puntuar resultados<br/>título, artista, duración, sync]
    F -- match aceptable --> D
    F -- sin match --> G[Estado: no encontrada]
    D --> H[Adaptador LRCLIB]
    H --> I[Contrato obtenerLetra]
    I --> J{idioma = en}
    J -- sí --> K[Generar pseudo-inglés]
    J -- no --> L[Mostrar letra original]
    K --> L
```

### Dónde corre cada cosa (decisión de Architect)

```mermaid
flowchart LR
    subgraph CS[Content script]
        M[Extraer metadatos del reproductor]
        U[Renderizar la UI]
    end
    subgraph SW[Service worker MV3]
        N[NormalizadorMetadatos]
        E[Emparejador]
        C[CacheLetras]
        F[Adaptador FuenteLetras]
        L[Rate limit, backoff, circuit breaker]
    end
    M --> N --> E --> F
    F <--> API[(LRCLIB)]
    C <--> E
    L <--> F
    F --> U
```

- El **service worker** concentra la lógica de dominio: normalización, matching, cache, rate limit, backoff y circuit breaker. Es testeable sin navegador y evita duplicar llamadas por pestaña.
- El **content script** solo extrae metadatos del reproductor y renderiza la UI. No hace matching ni guarda la lógica de proveedores.
- Los permisos de host viven en el manifiesto y el service worker es el único que llama a `lrclib.net`.

### Costura de módulos

- `FuenteLetras`: interfaz estrecha que implementa cada proveedor. Recibe una `ConsultaLetra` normalizada y devuelve `ResultadoLetra`. No normaliza, no empareja y no cachea.
- `NormalizadorMetadatos`: convierte títulos de YouTube en título y artista probables.
- `Emparejador`: puntúa candidatos y decide si hay coincidencia suficiente.
- `CacheLetras`: cache local con TTL y clave por firma normalizada.
- `GeneradorPseudoIngles`: transforma solo texto en inglés; no busca letras.
- `TraductorLetra` (fase 2): costura aparte que recibe la letra original y devuelve texto o líneas en español, marcados como generados. No sustituye la letra.
- `Sincronizador` (fase 2): alinea `lineas` con `currentTime` del reproductor.

La extensión no debe depender de selectores frágiles de YouTube para la letra. Los metadatos se obtienen de la forma más estable disponible y el flujo de letra no bloquea la reproducción.

> **Nota MV3:** el service worker puede suspenderse. La cache y el estado de reintentos se guardan en `chrome.storage`, no en variables globales, y se rehidratan al despertar.

## 10. Estrategia de matching

El mayor riesgo de calidad no es la API, es el título de YouTube. Ejemplos reales observados en LRCLIB: `YOASOBI「群青」`, `BTS-Dynamite`, `YOASOBI / Monster (「怪物」English Ver.)`.

Pasos:

1. **Extraer** título, canal, duración del reproductor y, si está disponible, álbum.
2. **Normalizar**:
   - quitar `(Official Video)`, `(Official Music Video)`, `(Lyrics)`, `(Audio)`, `[HD]`, `4K`, `MV`, `M/V`;
   - separar `Artista - Canción` cuando el patrón sea claro;
   - quitar `feat.` y colaboradores solo para la consulta principal, conservándolos como variante;
   - unificar mayúsculas, espacios, guiones y comillas.
3. **Intentar** `/api/get` con `track_name`, `artist_name`, `album_name` (si existe) y `duration`.
4. **Si falla**, `/api/search` con variantes y puntuar:
   - similitud de título (peso alto);
   - similitud de artista (peso alto);
   - diferencia de duración: 0 a 2 s suma; más de 5 s penaliza;
   - preferir `hasWordSync` y luego `syncedLyrics`;
   - descartar `instrumental` si la canción no lo es.
5. **Umbral**: si el mejor candidato no supera el umbral, devolver `no_encontrada`. Mostrar la letra de otra canción es peor que no mostrar nada.
6. **Cache**:
   - positiva: 7 días;
   - negativa: 24 horas;
   - clave: `videoId` + firma normalizada;
   - límite de tamaño y botón para limpiar.
7. **Rate limit**: respetar `Retry-After`, backoff exponencial con jitter, y un cortacircuitos tras varios 429/503.

## 11. Modo pseudo-inglés

El pseudo-inglés **no es una fuente de letra**. Es una transformación de la letra original en inglés.

Reglas:

- Solo se activa si `idioma === "en"` o si el usuario lo fuerza.
- Si no hay letra en inglés, no hay pseudo-inglés. No se inventa texto.
- Se genera en el dispositivo con reglas deterministas de pronunciación aproximada y un pequeño léxico de palabras irregulares.
- No se usa un modelo de lenguaje en fase 1: sería más caro, menos reproducible y añadiría dudas de licencia y privacidad.
- Se conservan puntuación, saltos de línea y estructura.
- La interfaz muestra la letra original y, al lado o debajo, la pronunciación generada, con la etiqueta "Pronunciación generada (pseudo-inglés)".
- Es una obra derivada de la letra original. No cambia la situación de copyright ni sustituye una licencia.
- Calidad: set de 20 líneas de referencia con revisión manual de un hispanohablante; el mismo texto debe producir siempre la misma salida.

Ejemplo ilustrativo, no extraído de una letra real:

```text
Original:        I wanna hold your hand
Pseudo-inglés:   ai uána jóuld yor jánd
```

## 12. Fase 2: traducción y sincronización

### Traducción al español

- Se implementa detrás de `TraductorLetra`, separada de `FuenteLetras`.
- Se traduce el texto original, nunca el pseudo-inglés.
- Preferencia: traducción en el dispositivo si el navegador ofrece una API estable (por privacidad y coste).
- Alternativa: servicio de traducción con cache y sin datos de usuario.
- La traducción se marca como generada. La letra original sigue visible.
- No se traduce si la letra ya está en español.
- La calidad de traducción de canciones es limitada; no se presenta como traducción oficial.

### Sincronización

- Parsear `syncedLyrics` en formato LRC: `[mm:ss.xx] texto`.
- Resaltar la línea activa según `currentTime` del reproductor.
- Permitir ajuste manual de desfase y, si se puede, estimar un desfase automático con la primera y la última línea.
- Si no hay letra sincronizada, mostrar letra estática sin fingir sincronización.
- El soporte por palabra (`lyricsfile`) es opcional y posterior; no es requisito de fase 2.

## 13. Privacidad

En fase 1, la extensión solo habla con `https://lrclib.net`.

Datos que salen del navegador:

- título de la canción;
- artista;
- álbum, si está disponible;
- duración en segundos;
- identificador del cliente (`Lrclib-Client`), no un identificador de usuario.

Datos que no salen:

- cookies;
- cuenta de Google o de YouTube;
- historial de reproducción;
- `videoId`;
- texto de la letra ya obtenida.

LRCLIB ve la IP y el `User-Agent` del cliente, como cualquier servicio web. Su política indica que registra información estándar de la petición y que las búsquedas pueden usarse de forma agregada para sugerencias. No se enviarán datos personales.

La cache de letras se guarda en el almacenamiento local de la extensión y se puede borrar. En fase 1 no hay analítica ni telemetría.

## 14. Riesgos y mitigaciones

| Riesgo | Probabilidad | Impacto | Mitigación |
|---|---|---|---|
| Letra de otra canción por metadatos sucios | Media | Alto | Normalización, puntuación, umbral estricto y estado vacío antes que letra incorrecta |
| Canción no encontrada | Media | Medio | Variantes de búsqueda, cache negativa y enlace a LRCLIB para reportar |
| Copyright o DMCA por mostrar letras | Media | Alto | Atribución, revisión legal antes de distribuir y proveedor licenciado en fase 3. Condiciona la distribución, no el prototipo local |
| LRCLIB cambia o limita la API | Baja | Medio | Adaptador `FuenteLetras`, tests de contrato y plan de proveedor alternativo |
| 429 o 503 | Media | Bajo | Cache, backoff, `Retry-After` y mensaje de reintento sin romper YouTube |
| Ciclo de vida del service worker MV3 | Media | Medio | Cache y estado de reintentos en `chrome.storage`; rehidratar al despertar; no depender de memoria global |
| Cambios en el DOM de YouTube | Media | Medio | No depender de selectores para la letra; usar la API del reproductor cuando sea posible |
| Pseudo-inglés ininteligible | Media | Medio | Léxico de irregulares, set dorado y revisión manual; mantener original visible |
| Traducción de baja calidad | Alta | Bajo | Mostrar original, marcar traducción como generada y permitir ocultarla |
| Fuga de datos por terceros | Baja | Alto | Una sola dependencia en fase 1, HTTPS, sin cookies ni identificadores |

## 15. Plan por fases y criterios de aceptación

### Fase 0: decisión (este documento)

**Hecho cuando:**

- la ADR está en `docs/` y el issue #1 queda resuelto;
- el contrato `obtenerLetra` está acordado;
- Architect revisó la costura técnica el 2026-12-14 y no hay objeciones bloqueantes.

### Fase 1: letra original + pseudo-inglés

**Incluye:**

- adaptador LRCLIB;
- normalización y matching en el service worker;
- content script limitado a extraer metadatos y renderizar la UI;
- cache;
- estados de error y "sin letra";
- atribución de fuente;
- generador de pseudo-inglés para inglés.

**Hecho cuando:**

- un set curado de 20 videos (mezcla de inglés, español, japonés y coreano) devuelve la letra correcta en al menos 16 casos;
- en 0 casos se muestra la letra de otra canción;
- los 4 casos restantes muestran "no encontrada", no una letra inventada;
- el set dorado de pseudo-inglés (20 líneas) es determinista y pasa revisión manual;
- una segunda visita a la misma canción funciona desde cache sin red;
- tras suspender y despertar el service worker, la cache sigue disponible y no se duplican llamadas;
- un 429 se maneja con `Retry-After` y la interfaz permite reintentar;
- DevTools muestra peticiones solo a `lrclib.net` durante el flujo de letra.

### Fase 2: traducción al español + sincronización

**Hecho cuando:**

- la letra original y la traducción se pueden ver por separado;
- la traducción se etiqueta como generada y no sustituye al original;
- la letra sincronizada resalta la línea activa;
- el desfase medido en 5 canciones es menor o igual a 300 ms durante 3 minutos;
- el usuario puede ajustar el desfase manualmente;
- si no hay sincronización, se muestra letra estática sin fingir tiempos.

### Fase 3: distribución pública

**Hecho cuando:**

- hay licencia de un proveedor o una revisión legal que cubra la distribución;
- el crédito y el enlace a la fuente son visibles;
- existe un camino para reportar o retirar una letra;
- si el proveedor exige una key secreta, hay un proxy propio y la key no viaja al cliente;
- la política de privacidad de la tienda coincide con lo que realmente se envía.

## 16. Fuera de alcance

- Implementar la extensión.
- Elegir el diseño visual.
- Construir un backend.
- Firmar un contrato con Musixmatch o LyricFind.
- Implementar traducción o sincronización en esta fase.
- Crear un sistema de cuentas.
- Publicar en la tienda de extensiones.

## 17. Decisiones abiertas

**Resueltas por Architect (2026-12-14):** el matching corre en el service worker; el content script solo extrae metadatos y renderiza la UI; `TraductorLetra` es una costura separada de `FuenteLetras`; el contrato se amplía con `atribucion` y `duracionSegundosResuelta`.

| # | Decisión | Quién | Cuándo |
|---|---|---|---|
| 1 | Modelo de distribución: uso local, repo público o tienda | jjesusdev | Antes de fase 3 |
| 2 | Proveedor licenciado de fase 3 | jjesusdev | Al validar tracción |
| 3 | Traducción en dispositivo o servidor | Architect + Implementer | Inicio de fase 2 |
| 4 | Registrar LetraYa como app cliente en LRCLIB para subir el rate limit | Implementer | Antes de distribución pública |

## 18. Referencias

- LRCLIB, documentación de API: <https://lrclib.net/docs>
- LRCLIB, términos de la API: <https://lrclib.net/developers/terms>
- LRCLIB, términos del sitio: <https://lrclib.net/terms>
- LRCLIB, política de privacidad: <https://lrclib.net/privacy>
- LRCLIB, código fuente: <https://github.com/tranxuanthang/lrclib>
- Lyricsfile, formato abierto: <https://github.com/tranxuanthang/lyricsfile>
- lyrics.ovh, API y fuentes: <https://github.com/NTag/lyrics.ovh>
- Musixmatch, términos de la API: <https://about.musixmatch.com/apiterms>
- Genius, documentación de API: <https://docs.genius.com>
- Issue de origen: <https://github.com/jjesusdev/letraya-extension/issues/1>
