/**
 * Romanizaci?n b?sica para letras no latinas (fase 1/2).
 * Objetivo: dar una lectura aproximada para hispanohablantes.
 * Determinista, sin red.
 */

const HIRAGANA = {
  "?":"a","?":"i","?":"u","?":"e","?":"o",
  "?":"ka","?":"ki","?":"ku","?":"ke","?":"ko",
  "?":"ga","?":"gi","?":"gu","?":"ge","?":"go",
  "?":"sa","?":"shi","?":"su","?":"se","?":"so",
  "?":"za","?":"ji","?":"zu","?":"ze","?":"zo",
  "?":"ta","?":"chi","?":"tsu","?":"te","?":"to",
  "?":"da","?":"ji","?":"zu","?":"de","?":"do",
  "?":"na","?":"ni","?":"nu","?":"ne","?":"no",
  "?":"ha","?":"hi","?":"fu","?":"he","?":"ho",
  "?":"ba","?":"bi","?":"bu","?":"be","?":"bo",
  "?":"pa","?":"pi","?":"pu","?":"pe","?":"po",
  "?":"ma","?":"mi","?":"mu","?":"me","?":"mo",
  "?":"ya","?":"yu","?":"yo",
  "?":"ra","?":"ri","?":"ru","?":"re","?":"ro",
  "?":"wa","?":"o","?":"n",
  "?":"a","?":"i","?":"u","?":"e","?":"o",
  "?":"ya","?":"yu","?":"yo","?":"",
  "??":"kya","??":"kyu","??":"kyo",
  "??":"sha","??":"shu","??":"sho",
  "??":"cha","??":"chu","??":"cho",
  "??":"nya","??":"nyu","??":"nyo",
  "??":"hya","??":"hyu","??":"hyo",
  "??":"mya","??":"myu","??":"myo",
  "??":"rya","??":"ryu","??":"ryo",
  "??":"gya","??":"gyu","??":"gyo",
  "??":"ja","??":"ju","??":"jo",
  "??":"bya","??":"byu","??":"byo",
  "??":"pya","??":"pyu","??":"pyo",
};

function kataToHira(ch) {
  const code = ch.codePointAt(0);
  // Katakana block 30A1-30F6 -> Hiragana 3041-3096
  if (code >= 0x30A1 && code <= 0x30F6) return String.fromCodePoint(code - 0x60);
  if (ch === "?") return "?"; // long vowel mark
  return ch;
}

export function romanizarJapones(texto) {
  const chars = Array.from(String(texto ?? ""));
  let out = "";
  for (let i = 0; i < chars.length; i++) {
    const h = kataToHira(chars[i]);
    const h2 = (i + 1 < chars.length) ? h + kataToHira(chars[i + 1]) : null;
    // combos
    if (h2 && HIRAGANA[h2]) { out += HIRAGANA[h2]; i++; continue; }
    // small tsu (gemination)
    if (h === "?") {
      const nextH = kataToHira(chars[i + 1] ?? "");
      const nextH2 = (i + 2 < chars.length) ? nextH + kataToHira(chars[i + 2]) : null;
      const romaji = (nextH2 && HIRAGANA[nextH2]) ? HIRAGANA[nextH2] : (HIRAGANA[nextH] || "");
      if (romaji) out += romaji[0];
      continue;
    }
    // long vowel mark
    if (chars[i] === "?") {
      const last = out.slice(-1);
      if ("aeiou".includes(last)) out += last;
      continue;
    }
    if (HIRAGANA[h] !== undefined) { out += HIRAGANA[h]; continue; }
    // no japones: conservar
    out += chars[i];
  }
  return out;
}

// Hangul b?sico (romanizaci?n simplificada)
const HANGUL_L = ["g","kk","n","d","tt","r","m","b","pp","s","ss","","j","jj","ch","k","t","p","h"];
const HANGUL_V = ["a","ae","ya","yae","eo","e","yeo","ye","o","wa","wae","oe","yo","u","wo","we","wi","yu","eu","ui","i"];
const HANGUL_T = ["","k","k","k","n","n","n","t","l","l","l","l","l","l","l","l","m","p","p","t","t","ng","t","t","k","t","p","t"];

export function romanizarCoreano(texto) {
  let out = "";
  for (const ch of String(texto ?? "")) {
    const code = ch.codePointAt(0);
    if (code >= 0xAC00 && code <= 0xD7A3) {
      const idx = code - 0xAC00;
      const l = Math.floor(idx / 588);
      const v = Math.floor((idx % 588) / 28);
      const t = idx % 28;
      out += (HANGUL_L[l] ?? "") + (HANGUL_V[v] ?? "") + (HANGUL_T[t] ?? "");
    } else {
      out += ch;
    }
  }
  return out;
}

export function romanizarPorIdioma(texto, idioma) {
  const lang = String(idioma || "").toLowerCase();
  if (lang === "ja") return { texto: romanizarJapones(texto), idiomaBase: "ja" };
  if (lang === "ko") return { texto: romanizarCoreano(texto), idiomaBase: "ko" };
  return { texto: String(texto ?? ""), idiomaBase: lang || null };
}
