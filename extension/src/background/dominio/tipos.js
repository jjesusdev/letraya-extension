/**
 * Tipos del contrato de LetraYa (JSDoc).
 * Fuente de verdad: ADR 0001 §8 + arquitectura fase 1.
 * No contiene lógica.
 */

/**
 * Consulta para obtener una letra.
 * `videoId` se usa solo para cache local y nunca se envía a la red.
 * @typedef {Object} ConsultaLetra
 * @property {string} cancion - Título de la canción.
 * @property {string} artista - Artista o canal.
 * @property {string} [album] - Álbum, si se conoce.
 * @property {number} [duracionSegundos] - Duración del video/canción en segundos.
 * @property {string} [videoId] - Identificador del video (solo cache local).
 */

/**
 * Palabra sincronizada dentro de una línea.
 * @typedef {Object} PalabraLetra
 * @property {number} inicioMs
 * @property {number} finMs
 * @property {string} texto
 */

/**
 * Línea de letra, opcionalmente sincronizada.
 * @typedef {Object} LineaLetra
 * @property {number} inicioMs
 * @property {number} [finMs]
 * @property {string} texto
 * @property {PalabraLetra[]} [palabras]
 */

/**
 * Atribución de la fuente de la letra.
 * @typedef {Object} AtribucionLetra
 * @property {string} texto
 * @property {string} [url]
 * @property {string} [licenciaAviso]
 */

/**
 * Letra obtenida de una fuente.
 * @typedef {Object} Letra
 * @property {string} texto - Letra en texto plano.
 * @property {string|null} idioma - Código ISO 639-1 o null.
 * @property {"lrclib"|"musixmatch"|"lyricfind"|"otra"} fuente
 * @property {boolean} sincronizada
 * @property {LineaLetra[]} [lineas] - Presente solo si sincronizada.
 * @property {boolean} instrumental
 * @property {string} [idFuente]
 * @property {string} [urlFuente]
 * @property {AtribucionLetra} [atribucion]
 * @property {number} [duracionSegundosResuelta]
 */

/**
 * Resultado exitoso.
 * @typedef {{ ok: true, letra: Letra }} ResultadoLetraOk
 */

/**
 * Resultado fallido.
 * @typedef {{ ok: false, motivo: "no_encontrada"|"sin_conexion"|"limite"|"error", reintentarEnMs?: number }} ResultadoLetraError
 */

/**
 * Resultado de obtener una letra. Los errores se modelan como dato, no como excepción.
 * @typedef {ResultadoLetraOk | ResultadoLetraError} ResultadoLetra
 */

export {};
