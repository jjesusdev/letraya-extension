/**
 * Reglas fonéticas simples inglés -> pseudo-inglés (aproximación para hispanohablantes).
 * No busca exactitud fonética IPA: prioriza legibilidad en español.
 */

const VOCALES = new Set(["a", "e", "i", "o", "u"]);

/**
 * Normaliza una palabra para búsqueda en léxico/reglas.
 * @param {string} palabra
 * @returns {string}
 */
export function normalizarPalabra(palabra) {
  return palabra
    .toLowerCase()
    .normalize("NFC")
    .replace(/^[^\p{L}']+|[^\p{L}']+$/gu, "");
}

/**
 * Transforma una palabra normalizada (minúsculas, solo letras/apóstrofo) a pseudo-inglés.
 * @param {string} palabra
 * @returns {string}
 */
export function transformarPalabra(palabra) {
  if (!palabra) return palabra;

  // Contracciones/apóstrofos: quitar el apóstrofo para simplificar.
  const limpia = palabra.replace(/'/g, "");
  if (!limpia) return limpia;

  let salida = "";
  for (let i = 0; i < limpia.length; i++) {
    const c = limpia[i];
    const prev = limpia[i - 1] ?? "";
    const next = limpia[i + 1] ?? "";
    const next2 = limpia[i + 2] ?? "";
    const resto = limpia.slice(i);
    const esInicio = i === 0;
    const esFin = i === limpia.length - 1;
    const vocalAntes = VOCALES.has(prev);
    const vocalDespues = VOCALES.has(next);

    // Dígrafos/trígrafos
    if (resto.startsWith("tion")) {
      salida += "shon";
      i += 3;
      continue;
    }
    if (resto.startsWith("sion")) {
      salida += "shon";
      i += 3;
      continue;
    }
    if (resto.startsWith("igh")) {
      salida += "ai";
      i += 2;
      continue;
    }
    if (resto.startsWith("tch")) {
      salida += "ch";
      i += 2;
      continue;
    }
    if (resto.startsWith("sch")) {
      salida += "sk";
      i += 2;
      continue;
    }
    if (resto.startsWith("sh")) {
      salida += "sh";
      i += 1;
      continue;
    }
    if (resto.startsWith("ch")) {
      salida += "ch";
      i += 1;
      continue;
    }
    if (resto.startsWith("ph")) {
      salida += "f";
      i += 1;
      continue;
    }
    if (resto.startsWith("th")) {
      // Aproximación simple y consistente.
      salida += esInicio ? "d" : "z";
      i += 1;
      continue;
    }
    if (resto.startsWith("wh")) {
      salida += "u";
      i += 1;
      continue;
    }
    if (resto.startsWith("qu")) {
      salida += "ku";
      i += 1;
      continue;
    }
    if (resto.startsWith("ck")) {
      salida += "k";
      i += 1;
      continue;
    }
    if (resto.startsWith("ng")) {
      salida += esFin ? "ng" : "ng";
      i += 1;
      continue;
    }
    if (resto.startsWith("kn") && esInicio) {
      salida += "n";
      i += 1;
      continue;
    }
    if (resto.startsWith("wr") && esInicio) {
      salida += "r";
      i += 1;
      continue;
    }
    if (resto.startsWith("gh")) {
      // ghost: g, light/night: tratado por "igh"; otros: silencioso
      salida += esInicio ? "g" : "";
      i += 1;
      continue;
    }
    if (resto.startsWith("ee") || resto.startsWith("ea")) {
      salida += "íi";
      i += 1;
      continue;
    }
    if (resto.startsWith("oo")) {
      salida += "uu";
      i += 1;
      continue;
    }
    if (resto.startsWith("ou") || resto.startsWith("ow")) {
      salida += "áu";
      i += 1;
      continue;
    }
    if (resto.startsWith("oi") || resto.startsWith("oy")) {
      salida += "ói";
      i += 1;
      continue;
    }
    if (resto.startsWith("ai") || resto.startsWith("ay")) {
      salida += "éi";
      i += 1;
      continue;
    }
    if (resto.startsWith("ei") || resto.startsWith("ey")) {
      salida += "éi";
      i += 1;
      continue;
    }

    // Vocales con "e" final muda (make -> meik) aproximación
    if (c === "a") {
      if (next && !VOCALES.has(next) && next2 === "e" && i + 3 === limpia.length) {
        salida += "éi";
        continue;
      }
      salida += "a";
      continue;
    }
    if (c === "e") {
      if (esFin && limpia.length > 2) {
        // e muda final
        continue;
      }
      salida += "e";
      continue;
    }
    if (c === "i") {
      if (next && !VOCALES.has(next) && next2 === "e" && i + 3 === limpia.length) {
        salida += "ái";
        continue;
      }
      salida += esFin ? "i" : "i";
      continue;
    }
    if (c === "o") {
      if (next && !VOCALES.has(next) && next2 === "e" && i + 3 === limpia.length) {
        salida += "óu";
        continue;
      }
      salida += "o";
      continue;
    }
    if (c === "u") {
      if (next && !VOCALES.has(next) && next2 === "e" && i + 3 === limpia.length) {
        salida += "iú";
        continue;
      }
      salida += "u";
      continue;
    }
    if (c === "y") {
      if (esFin) {
        salida += "i";
      } else if (!vocalAntes && vocalDespues) {
        salida += "y";
      } else {
        salida += "i";
      }
      continue;
    }

    // Consonantes
    if (c === "c") {
      if (next === "e" || next === "i" || next === "y") salida += "s";
      else salida += "k";
      continue;
    }
    if (c === "g") {
      if (next === "e" || next === "i" || next === "y") salida += "y";
      else salida += "g";
      continue;
    }
    if (c === "j") {
      salida += "y";
      continue;
    }
    if (c === "h") {
      salida += "j";
      continue;
    }
    if (c === "r") {
      salida += "r";
      continue;
    }
    if (c === "w") {
      salida += "u";
      continue;
    }
    if (c === "x") {
      salida += esInicio ? "z" : "ks";
      continue;
    }
    if (c === "q") {
      salida += "k";
      continue;
    }
    if (c === "v") {
      salida += "v";
      continue;
    }
    if (c === "z") {
      salida += "z";
      continue;
    }
    if (c === "s") {
      // "s" final/entre vocales simple; no intentamos voicing perfecto.
      salida += "s";
      continue;
    }

    // Consonantes directas
    if ("bdfklmnpt".includes(c)) {
      salida += c;
      continue;
    }

    // Cualquier otro carácter de letra: conservar.
    salida += c;
  }

  return salida;
}
