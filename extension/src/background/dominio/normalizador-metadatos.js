/**
 * Normalizador de metadatos de YouTube (dominio puro, sin DOM/red).
 * Convierte títulos/canales sucios en una consulta de letra más confiable.
 */

/** @typedef {{ cancion: string, artista: string, album?: string, duracionSegundos?: number, videoId?: string, variante: "live"|"remix"|"cover"|"acoustic"|"instrumental"|null, tituloOriginal: string, canalOriginal: string }} ConsultaLetraNormalizada */

const RE_ESPACIOS = /\s+/g;

const RE_FEAT = /\b(feat\.?|ft\.?|featuring)\s+[^)\]-]+/gi;
const RE_VARIANTE = /\b(live|en vivo|remix|cover|acoustic|acústico|instrumental|karaoke)\b/i;
const RE_ADORNOS = [
  /\((?:[^)]*(?:official|video|audio|lyrics?|lyric|hd|4k|mv|visualizer|remaster(?:ed)?|performance|version|vevo)[^)]*)\)/gi,
  /\[(?:[^\]]*(?:official|video|audio|lyrics?|lyric|hd|4k|mv|visualizer|remaster(?:ed)?|performance|version|vevo)[^\]]*)\]/gi,
  /\b(official\s+music\s+video|official\s+video|official\s+audio|official\s+lyric\s+video|lyrics?|lyric\s+video|hd|4k|uhd|mv|m\/v|visualizer)\b/gi,
  /\b(remaster(?:ed)?(?:\s+\d{2,4})?)\b/gi,
];

// Separadores de metadatos no-musicales al final ("| Álbum/Show/Campaña").
const RE_COLA_PIPA = /\s*[|｜]\s*[^|｜]+$/;

const RE_NOISE_PARENS = /\((?:\s*|[^)]*(?:official|video|audio|lyrics?|hd|4k|mv|remaster|visualizer)[^)]*)\)|\[(?:\s*|[^\]]*(?:official|video|audio|lyrics?|hd|4k|mv|remaster|visualizer)[^\]]*)\]/gi;

function limpiarBasico(texto) {
  return String(texto ?? "")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, "-")
    .replace(/[♪♫★☆▶●•|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function quitarAdornos(texto) {
  // Quitar cola tipo "| Un Verano Sin Ti" antes de normalizar (limpiarBasico convierte | en espacio).
  let t = String(texto ?? "").replace(RE_COLA_PIPA, " ");
  t = limpiarBasico(t);
  // Quitar emojis/símbolos raros que suelen aparecer en títulos.
  t = t.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, " ");
  // Quitar feats entre paréntesis/corchetes o al final.
  t = t.replace(/\((?:[^)]*\b(?:feat\.?|ft\.?|featuring)\b[^)]*)\)/gi, " ");
  t = t.replace(/\[(?:[^\]]*\b(?:feat\.?|ft\.?|featuring)\b[^\]]*)\]/gi, " ");
  t = t.replace(/\b(?:feat\.?|ft\.?|featuring)\s+[A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ' .,&-]+$/gi, " ");

  // Quitar marcadores de oficial/audio/lyrics/etc.
  for (const re of RE_ADORNOS) t = t.replace(re, " ");
  t = t.replace(RE_NOISE_PARENS, " ");

  // Quitar etiquetas sueltas tipo [4K UPGRADE]
  t = t.replace(/\[[^\]]*\b(4k|hd|upgrade|remaster(?:ed)?\s*\d*)\b[^\]]*\]/gi, " ");

  // Quitar comillas envolventes y separadores residuales.
  t = t.replace(/^[\s"'`-]+|[\s"'`-]+$/g, " ");
  t = t.replace(/\s*-\s*$/g, " ");
  t = t.replace(RE_ESPACIOS, " ").trim();
  return t;
}

function detectarVariante(texto) {
  const t = String(texto ?? "");
  if (/\b(karaoke)\b/i.test(t)) return "instrumental"; // se trata como variante especial
  const m = t.match(RE_VARIANTE);
  if (!m) return null;
  const v = m[1].toLowerCase();
  if (v === "en vivo") return "live";
  if (v === "acústico") return "acoustic";
  if (v === "live" || v === "remix" || v === "cover" || v === "acoustic" || v === "instrumental") return v;
  return null;
}

function limpiarArtistaCanal(canal) {
  let c = limpiarBasico(canal);
  if (!c) return "";
  const original = c;
  c = c.replace(/\s*-\s*Topic\s*$/i, "");
  c = c.replace(/VEVO\s*$/i, "");
  c = c.replace(/\s*Official\s*(?:Channel|Artist Channel)?\s*$/i, "");
  c = c.replace(/\s+/g, " ").trim();
  // Si quitar VEVO/Topic dejó el nombre pegado (ej. "LuisFonsi"), intentar separar CamelCase.
  if (c && !/\s/.test(c) && (/VEVO\s*$/i.test(original) || /-\s*Topic\s*$/i.test(original))) {
    const camel = c
      .replace(/([a-záéíóúüñ])([A-ZÁÉÍÓÚÜÑ])/g, "$1 $2")
      .replace(/([A-ZÁÉÍÓÚÜÑ]+)([A-ZÁÉÍÓÚÜÑ][a-záéíóúüñ])/g, "$1 $2")
      .trim();
    if (camel !== c && /\s/.test(camel)) return camel;
    // No se pudo separar de forma fiable: devolver tal cual (puede servir como pista).
    return c;
  }
  return c;
}

function separarArtistaTitulo(tituloLimpio) {
  // "Artista - Título" (solo si parece separación real)
  const partes = tituloLimpio.split(/\s+-\s+|\s+[–—]\s+/);
  if (partes.length >= 2) {
    const artista = partes[0].trim();
    const cancion = partes.slice(1).join(" - ").trim();
    if (artista && cancion && artista.length <= 60) {
      return { artista, cancion };
    }
  }
  return null;
}

function quitarFeatDeNombre(texto) {
  return String(texto ?? "")
    .replace(/\s*\((?:[^)]*\b(?:feat\.?|ft\.?|featuring)\b[^)]*)\)\s*/gi, " ")
    .replace(/\s*\[(?:[^\]]*\b(?:feat\.?|ft\.?|featuring)\b[^\]]*)\]\s*/gi, " ")
    .replace(/\b(?:feat\.?|ft\.?|featuring)\s+.*/gi, "")
    .replace(RE_ESPACIOS, " ")
    .trim();
}

/**
 * Normaliza metadatos del video de YouTube.
 * @param {{ titulo?: string, canal?: string, duracionSegundos?: number, videoId?: string }} entrada
 * @returns {ConsultaLetraNormalizada}
 */
export function normalizarMetadatos(entrada = {}) {
  const tituloOriginal = String(entrada.titulo ?? "");
  const canalOriginal = String(entrada.canal ?? "");
  const variante = detectarVariante(`${tituloOriginal} ${canalOriginal}`);

  let titulo = quitarAdornos(tituloOriginal);
  let artista = limpiarArtistaCanal(canalOriginal);

  const separado = separarArtistaTitulo(titulo);
  if (separado) {
    const artistaDesdeTitulo = quitarAdornos(separado.artista);
    // El título "Artista - Canción" suele ser más fiable que el canal VEVO.
    artista = artistaDesdeTitulo || artista;
    titulo = separado.cancion;
  }

  // Si el título trae "Artista 'Track' Official MV" sin guion (caso BTS)
  if (!separado) {
    const m = titulo.match(/^(.+?)\s+["'‘’](.+?)["'‘’](?:\s+.*)?$/);
    if (m) {
      const posibleArtista = limpiarBasico(quitarAdornos(m[1]).replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim());
      const posibleCancion = quitarAdornos(m[2]);
      if (posibleCancion) {
        artista = posibleArtista || artista;
        titulo = posibleCancion;
      }
    }
  }

  // Quitar sufijos residuales de variante en el título (pero se conserva en `variante`).
  titulo = titulo
    .replace(/\s*\((?:[^)]*\b(?:live|remix|cover|acoustic|acústico|instrumental|karaoke|en vivo)\b[^)]*)\)\s*/gi, " ")
    .replace(/\s*\[(?:[^\]]*\b(?:live|remix|cover|acoustic|acústico|instrumental|karaoke|en vivo)\b[^\]]*)\]\s*/gi, " ")
    .replace(RE_ESPACIOS, " ")
    .trim();

  artista = quitarFeatDeNombre(artista);
  titulo = quitarAdornos(titulo);
  artista = limpiarBasico(artista);

  // Si el canal no aportó artista pero el título quedó tipo "Artista - Canción" invertido mal, no adivinar.
  if (!artista) {
    const sep2 = separarArtistaTitulo(tituloOriginal);
    if (sep2) artista = quitarAdornos(sep2.artista);
  }

  return {
    cancion: titulo,
    artista,
    album: entrada.album,
    duracionSegundos: entrada.duracionSegundos,
    videoId: entrada.videoId,
    variante,
    tituloOriginal,
    canalOriginal,
  };
}
