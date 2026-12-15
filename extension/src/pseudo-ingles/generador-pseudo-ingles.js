/**
 * Generador de pseudo-inglés (pronunciación aproximada para hispanohablantes).
 * Módulo puro: sin red, sin DOM, sin chrome.*, sin LLM.
 * Misma entrada => misma salida.
 */

import { LEXICO_IRREGULARES } from "./lexico-irregulares.js";
import { normalizarPalabra, transformarPalabra } from "./reglas.js";

const IDIOMA_INGLES = "en";
const AVISO_GENERADO =
  "Pronunciación generada (pseudo-inglés): aproximación, no traducción.";

/**
 * Indica si se puede generar pseudo-inglés para la letra indicada.
 * Solo se activa para inglés (o cuando el llamador ya validó el idioma).
 * @param {{ idioma?: string | null } | string | null | undefined} letraOIdioma
 * @returns {boolean}
 */
export function puedeGenerarPseudoIngles(letraOIdioma) {
  const idioma =
    typeof letraOIdioma === "string"
      ? letraOIdioma
      : letraOIdioma && typeof letraOIdioma === "object"
        ? letraOIdioma.idioma
        : null;
  return typeof idioma === "string" && idioma.trim().toLowerCase() === IDIOMA_INGLES;
}

/**
 * Convierte una palabra en inglés a su forma pseudo-inglés.
 * Conserva mayúsculas iniciales de forma simple.
 * @param {string} palabra
 * @returns {string}
 */
function convertirPalabra(palabra) {
  const clave = normalizarPalabra(palabra);
  if (clave === "") return palabra;

  const irregular = LEXICO_IRREGULARES[clave];
  const base = irregular ?? transformarPalabra(clave);
  return aplicarMayusculaComoOriginal(palabra, base);
}

/**
 * Replica capitalización simple (MAYÚSCULA, Capitalizada, minúscula).
 * @param {string} original
 * @param {string} convertido
 * @returns {string}
 */
function aplicarMayusculaComoOriginal(original, convertido) {
  if (!convertido) return convertido;
  const letras = Array.from(original).filter((c) => /\p{L}/u.test(c)).join("");
  if (letras.length === 0) return convertido;

  if (letras.length > 1 && letras === letras.toUpperCase()) {
    return convertido.toUpperCase();
  }

  const primeraLetraOriginal = Array.from(original).find((c) => /\p{L}/u.test(c));
  if (primeraLetraOriginal && primeraLetraOriginal === primeraLetraOriginal.toUpperCase()) {
    return capitalizar(convertido);
  }
  return convertido;
}

function capitalizar(texto) {
  const chars = Array.from(texto);
  const indice = chars.findIndex((c) => /\p{L}/u.test(c));
  if (indice === -1) return texto;
  chars[indice] = chars[indice].toUpperCase();
  return chars.join("");
}

/**
 * Convierte un texto (puede tener varias líneas) a pseudo-inglés.
 * Preserva saltos de línea, espacios y puntuación.
 * @param {string} texto
 * @returns {string}
 */
function convertirTexto(texto) {
  // Separa en tokens de letras/apóstrofes y todo lo demás (puntuación, espacios, números).
  const partes = texto.match(/[\p{L}']+|[^\p{L}']+/gu) ?? [texto];
  return partes
    .map((parte) => {
      if (/^[\p{L}']+$/u.test(parte)) return convertirPalabra(parte);
      return parte;
    })
    .join("");
}

/**
 * Genera pseudo-inglés a partir de la letra original en inglés.
 *
 * @param {string} texto - Letra original en inglés.
 * @param {{ idioma?: string | null, forzar?: boolean }} [opciones]
 * @returns {{ texto: string, generado: true, idioma: "en", aviso: string } | { texto: null, generado: false, idioma: string | null, motivo: "idioma_no_soportado" | "texto_vacio" }}
 */
export function generarPseudoIngles(texto, opciones = {}) {
  const idioma = opciones.idioma ?? IDIOMA_INGLES;
  const forzar = opciones.forzar === true;
  const idiomaNormalizado = typeof idioma === "string" ? idioma.trim().toLowerCase() : null;

  if (!forzar && idiomaNormalizado !== IDIOMA_INGLES) {
    return {
      texto: null,
      generado: false,
      idioma: idiomaNormalizado,
      motivo: "idioma_no_soportado",
    };
  }

  if (typeof texto !== "string" || texto.trim() === "") {
    return {
      texto: null,
      generado: false,
      idioma: idiomaNormalizado ?? IDIOMA_INGLES,
      motivo: "texto_vacio",
    };
  }

  return {
    texto: convertirTexto(texto),
    generado: true,
    idioma: IDIOMA_INGLES,
    aviso: AVISO_GENERADO,
  };
}

export { AVISO_GENERADO, IDIOMA_INGLES };
