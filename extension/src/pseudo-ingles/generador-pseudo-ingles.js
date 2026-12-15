/**
 * Generador de pronunciaci?n aproximada para hispanohablantes.
 * M?dulo puro: sin red, sin DOM, sin chrome.*, sin LLM.
 * Misma entrada => misma salida.
 *
 * - Ingl?s: reglas fon?ticas EN -> lectura en espa?ol (pseudo-ingl?s).
 * - Japon?s/Coreano: romanizaci?n b?sica -> lectura en espa?ol.
 * - Otros idiomas latinos: se devuelve lectura simplificada (ya legible) con aviso.
 */

import { LEXICO_IRREGULARES } from "./lexico-irregulares.js";
import { normalizarPalabra, transformarPalabra } from "./reglas.js";
import { romanizarPorIdioma } from "./romanizar.js";

const IDIOMA_INGLES = "en";
const AVISO_GENERADO =
  "Pronunciaci?n generada (pseudo-ingl?s): aproximaci?n, no traducci?n.";
const AVISO_ROMANIZADO =
  "Pronunciaci?n aproximada (romanizaci?n): gu?a para cantar, no traducci?n.";
const AVISO_LATINO =
  "Pronunciaci?n aproximada: lectura simplificada para hispanohablantes.";

export function puedeGenerarPseudoIngles(letraOIdioma) {
  const idioma =
    typeof letraOIdioma === "string"
      ? letraOIdioma
      : letraOIdioma && typeof letraOIdioma === "object"
        ? letraOIdioma.idioma
        : null;
  // ahora soporta todos los idiomas (modo forzado por defecto desde UI)
  return typeof idioma === "string" && idioma.trim().length > 0;
}

function convertirPalabraIngles(palabra) {
  const clave = normalizarPalabra(palabra);
  if (clave === "") return palabra;
  const irregular = LEXICO_IRREGULARES[clave];
  const base = irregular ?? transformarPalabra(clave);
  return aplicarMayusculaComoOriginal(palabra, base);
}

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

function convertirTextoIngles(texto) {
  const partes = texto.match(/[\p{L}']+|[^\p{L}']+/gu) ?? [texto];
  return partes
    .map((parte) => {
      if (/^[\p{L}']+$/u.test(parte)) return convertirPalabraIngles(parte);
      return parte;
    })
    .join("");
}

function aLecturaEspanola(texto) {
  // Mapea romaji/lat?n a lectura m?s "espa?ola"
  return String(texto ?? "")
    .replace(/sh/gi, "sh")
    .replace(/ch/gi, "ch")
    .replace(/tsu/gi, "tsu")
    .replace(/shi/gi, "shi")
    .replace(/chi/gi, "chi")
    .replace(/ji/gi, "yi")
    .replace(/j/gi, "y")
    .replace(/w/gi, "u")
    .replace(/y([aeiou])/gi, "y$1")
    .replace(/r/gi, "r")
    .replace(/z/gi, "s")
    .replace(/v/gi, "b")
    .replace(/ph/gi, "f")
    .replace(/th/gi, "t")
    .replace(/oo/gi, "u")
    .replace(/ee/gi, "i")
    .replace(/ou/gi, "ou")
    .replace(/kh/gi, "j")
    .replace(/ng/g, "ng");
}

function convertirTextoPorIdioma(texto, idioma) {
  const lang = String(idioma || "en").toLowerCase();
  if (lang === "en") {
    return { texto: convertirTextoIngles(texto), aviso: AVISO_GENERADO };
  }
  if (lang === "ja" || lang === "ko") {
    const r = romanizarPorIdioma(texto, lang);
    return { texto: aLecturaEspanola(r.texto), aviso: AVISO_ROMANIZADO };
  }
  // Idiomas latinos / otros: dejar legible, con una normalizaci?n suave.
  return { texto: aLecturaEspanola(String(texto ?? "")), aviso: AVISO_LATINO };
}

/**
 * Genera pronunciaci?n aproximada.
 *
 * @param {string} texto
 * @param {{ idioma?: string | null, forzar?: boolean }} [opciones]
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

  const convertido = convertirTextoPorIdioma(texto, idiomaNormalizado || "en");
  return {
    texto: convertido.texto,
    generado: true,
    idioma: idiomaNormalizado || IDIOMA_INGLES,
    aviso: convertido.aviso,
  };
}

export { AVISO_GENERADO, IDIOMA_INGLES };
