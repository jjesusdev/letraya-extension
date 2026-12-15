/**
 * Emparejador estricto de candidatos de letra (dominio puro, sin red).
 * Prefiere "no encontrada" antes que una letra equivocada.
 */

/**
 * Umbral explícito de aceptación (0..1). Ajustable en un solo lugar.
 * Requiere alta confianza en título+artista; la duración solo desempata/penaliza.
 */
export const UMBRAL_ACEPTACION = 0.82;

const RE_ESPACIOS = /\s+/g;

function normalizarClave(texto) {
  return String(texto ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // quitar acentos
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(RE_ESPACIOS, " ")
    .trim();
}

function tokens(texto) {
  const n = normalizarClave(texto);
  if (!n) return [];
  return n.split(" ").filter(Boolean);
}

function similitudTexto(a, b) {
  const na = normalizarClave(a);
  const nb = normalizarClave(b);
  if (!na && !nb) return 1;
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  // contención útil para casos "Track" vs "Track - Remaster" ya limpiados
  if (na.includes(nb) || nb.includes(na)) {
    const ratio = Math.min(na.length, nb.length) / Math.max(na.length, nb.length);
    return 0.8 + 0.2 * ratio;
  }
  const ta = new Set(tokens(na));
  const tb = new Set(tokens(nb));
  if (ta.size === 0 || tb.size === 0) return 0;
  let inter = 0;
  for (const t of ta) if (tb.has(t)) inter += 1;
  const union = ta.size + tb.size - inter;
  const jaccard = inter / union;
  // bonus por prefijo común (errores menores)
  let pref = 0;
  const min = Math.min(na.length, nb.length);
  for (let i = 0; i < min; i++) {
    if (na[i] === nb[i]) pref += 1;
    else break;
  }
  const prefRatio = pref / Math.max(na.length, nb.length);
  return Math.max(jaccard, prefRatio * 0.85);
}

function puntajeDuracion(duracionConsulta, duracionCandidato) {
  if (
    typeof duracionConsulta !== "number" ||
    !Number.isFinite(duracionConsulta) ||
    duracionConsulta <= 0 ||
    typeof duracionCandidato !== "number" ||
    !Number.isFinite(duracionCandidato) ||
    duracionCandidato <= 0
  ) {
    // Sin duración confiable: no suma ni resta mucho.
    return { puntaje: 0.5, delta: null, confiable: false };
  }
  const delta = Math.abs(duracionConsulta - duracionCandidato);
  if (delta <= 2) return { puntaje: 1, delta, confiable: true };
  if (delta <= 5) return { puntaje: 0.75, delta, confiable: true };
  if (delta <= 10) return { puntaje: 0.35, delta, confiable: true };
  if (delta <= 20) return { puntaje: 0.05, delta, confiable: true };
  return { puntaje: 0, delta, confiable: true };
}

function detectarVarianteTexto(texto) {
  const t = String(texto ?? "");
  if (/\b(live|en vivo)\b/i.test(t)) return "live";
  if (/\b(remix)\b/i.test(t)) return "remix";
  if (/\b(cover)\b/i.test(t)) return "cover";
  if (/\b(acoustic|acústico)\b/i.test(t)) return "acoustic";
  if (/\b(karaoke|instrumental)\b/i.test(t)) return "instrumental";
  return null;
}

const RE_SOSPECHOSO = /\b(karaoke|cover|remix|live|en vivo|tutorial|lesson|guitar lesson|piano tutorial|mashup|medley|reaction)\b/i;

function penalizacionVariante(consulta, candidato) {
  const varianteConsulta = consulta.variante ?? detectarVarianteTexto(consulta.cancion) ?? null;
  const textoCandidato = `${candidato?.trackName ?? ""} ${candidato?.albumName ?? ""} ${candidato?.artistName ?? ""}`;
  const varianteCandidato = detectarVarianteTexto(textoCandidato);

  // Si el candidato declara variante distinta (o tiene variante y la consulta no), penalizar fuerte.
  if (varianteCandidato && varianteCandidato !== varianteConsulta) {
    return 0.35;
  }
  // Palabras sospechosas en título del candidato cuando la consulta no las pide.
  if (!varianteConsulta && RE_SOSPECHOSO.test(String(candidato?.trackName ?? ""))) {
    return 0.25;
  }
  // Karaoke explícito nunca debe pasar como original.
  if (!varianteConsulta && /\bkaraoke\b/i.test(textoCandidato)) {
    return 0.5;
  }
  return 0;
}

/**
 * Puntúa un candidato contra una consulta normalizada.
 * @param {{cancion:string, artista:string, duracionSegundos?:number, variante?:string|null}} consulta
 * @param {any} candidato
 */
export function puntuarCandidato(consulta, candidato) {
  const tituloConsulta = consulta.cancion ?? "";
  const artistaConsulta = consulta.artista ?? "";
  const tituloCand = candidato?.trackName ?? candidato?.name ?? "";
  const artistaCand = candidato?.artistName ?? "";

  const simTitulo = similitudTexto(tituloConsulta, tituloCand);
  const simArtista = similitudTexto(artistaConsulta, artistaCand);
  const dur = puntajeDuracion(consulta.duracionSegundos, candidato?.duration);
  const penalizacion = penalizacionVariante(consulta, candidato);

  // Peso alto a título y artista; duración desempata.
  let puntaje = simTitulo * 0.5 + simArtista * 0.35 + dur.puntaje * 0.15;
  puntaje = Math.max(0, Math.min(1, puntaje - penalizacion));

  // Regla dura: si título o artista son claramente distintos, no aceptar.
  const tituloClaro = simTitulo >= 0.88;
  const artistaClaro = simArtista >= 0.8;
  const duracionConfiable = dur.confiable === true;
  const duracionCompatible = !duracionConfiable || dur.delta <= 10;
  const aceptable =
    puntaje >= UMBRAL_ACEPTACION &&
    tituloClaro &&
    artistaClaro &&
    penalizacion < 0.3 &&
    duracionCompatible;

  return {
    puntaje,
    aceptable,
    detalles: {
      simTitulo,
      simArtista,
      puntajeDuracion: dur.puntaje,
      deltaDuracion: dur.delta,
      penalizacion,
    },
  };
}

/**
 * Elige el mejor candidato de forma estricta.
 * @param {{cancion:string, artista:string, duracionSegundos?:number, album?:string, videoId?:string, variante?:string|null}} consulta
 * @param {any[]} candidatos
 * @returns {{ candidato: any | null, puntaje?: number, motivo?: "no_encontrada", detalles?: any }}
 */
export function elegirMejorCandidato(consulta, candidatos) {
  const lista = Array.isArray(candidatos) ? candidatos : [];
  if (lista.length === 0) {
    return { candidato: null, motivo: "no_encontrada" };
  }

  const base = {
    cancion: String(consulta?.cancion ?? "").replace(RE_ESPACIOS, " ").trim(),
    artista: String(consulta?.artista ?? "").replace(RE_ESPACIOS, " ").trim(),
    duracionSegundos: consulta?.duracionSegundos,
    variante: consulta?.variante ?? null,
  };

  let mejor = null;
  for (const candidato of lista) {
    const evaluacion = puntuarCandidato(base, candidato);
    if (!mejor || evaluacion.puntaje > mejor.puntaje) {
      mejor = { candidato, ...evaluacion };
    }
  }

  if (!mejor || !mejor.aceptable) {
    return {
      candidato: null,
      motivo: "no_encontrada",
      detalles: mejor?.detalles,
      puntaje: mejor?.puntaje,
    };
  }

  return { candidato: mejor.candidato, puntaje: mejor.puntaje, detalles: mejor.detalles };
}
