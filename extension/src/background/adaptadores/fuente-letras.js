/**
 * Costura de proveedor de letras.
 * Cada fuente (LRCLIB, Musixmatch, etc.) implementa esta interfaz.
 * No cachea, no normaliza metadatos y no decide el matching final.
 */

/**
 * @typedef {Object} FuenteLetras
 * @property {(consulta: import("../dominio/tipos.js").ConsultaLetra) => Promise<import("../dominio/tipos.js").ResultadoLetra>} obtener
 */

/**
 * Nombres de motivo de error soportados por el contrato.
 * @type {readonly ["no_encontrada","sin_conexion","limite","error"]}
 */
export const MOTIVOS_ERROR = Object.freeze([
  "no_encontrada",
  "sin_conexion",
  "limite",
  "error",
]);

export {};
