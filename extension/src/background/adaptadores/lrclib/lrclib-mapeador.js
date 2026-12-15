/**
 * Mapeo puro de respuestas LRCLIB al contrato de LetraYa.
 * No hace red ni accede a chrome.*.
 */

const ORIGEN_LRCLIB = "https://lrclib.net";

/**
 * Convierte una marca LRC [mm:ss.xx] a milisegundos.
 * @param {string} minutos
 * @param {string} segundos
 * @param {string|undefined} fraccion
 * @returns {number}
 */
function marcaLrcAMilisegundos(minutos, segundos, fraccion) {
  const min = Number(minutos);
  const seg = Number(segundos);
  const fracTexto = (fraccion ?? "0").padEnd(3, "0").slice(0, 3);
  const ms = Number(fracTexto);
  if ([min, seg, ms].some((n) => Number.isNaN(n))) return null;
  return min * 60_000 + seg * 1000 + ms;
}

/**
 * Parsea letras sincronizadas en formato LRC.
 * Si no puede parsear ninguna línea con tiempo, devuelve null.
 * @param {string | null | undefined} syncedLyrics
 * @returns {{inicioMs:number, texto:string}[] | null}
 */
export function parsearLrc(syncedLyrics) {
  if (typeof syncedLyrics !== "string" || syncedLyrics.trim() === "") return null;

  const lineas = [];
  const patron = /^\[(\d{2,}):(\d{2})(?:\.(\d{1,3}))?\]\s?(.*)$/;

  for (const cruda of syncedLyrics.split(/\r?\n/)) {
    const linea = cruda.trimEnd();
    if (linea.trim() === "") continue;
    const m = linea.match(patron);
    if (!m) {
      // Línea no-LRC dentro de un contenido LRC: se considera no parseable.
      return null;
    }
    const inicioMs = marcaLrcAMilisegundos(m[1], m[2], m[3]);
    if (inicioMs === null) return null;
    lineas.push({ inicioMs, texto: m[4] ?? "" });
  }

  if (lineas.length === 0) return null;
  return lineas;
}

/**
 * Normaliza el idioma a un valor utilizable o null.
 * @param {unknown} valor
 * @returns {string | null}
 */
function normalizarIdioma(valor) {
  if (typeof valor !== "string") return null;
  const limpio = valor.trim().toLowerCase();
  return limpio === "" ? null : limpio;
}

/**
 * Mapea un registro de LRCLIB al tipo Letra del contrato de LetraYa.
 * @param {Record<string, any>} registro
 * @returns {import("../../dominio/tipos.js").Letra}
 */
export function mapearRegistroLrclib(registro) {
  const idFuente = registro?.id !== undefined && registro?.id !== null ? String(registro.id) : undefined;
  const urlFuente = idFuente ? `${ORIGEN_LRCLIB}/tracks/${idFuente}` : undefined;

  const plainLyrics = typeof registro?.plainLyrics === "string" ? registro.plainLyrics : "";
  const lineas = parsearLrc(registro?.syncedLyrics);
  const sincronizada = Array.isArray(lineas) && lineas.length > 0;

  const duracion =
    typeof registro?.duration === "number" && Number.isFinite(registro.duration)
      ? registro.duration
      : undefined;

  return {
    texto: plainLyrics,
    idioma: normalizarIdioma(registro?.lang),
    fuente: "lrclib",
    sincronizada,
    ...(sincronizada ? { lineas } : {}),
    instrumental: Boolean(registro?.instrumental),
    ...(idFuente ? { idFuente } : {}),
    ...(urlFuente ? { urlFuente } : {}),
    ...(urlFuente
      ? {
          atribucion: {
            texto: "Letra: LRCLIB",
            url: urlFuente,
          },
        }
      : { atribucion: { texto: "Letra: LRCLIB" } }),
    ...(duracion !== undefined ? { duracionSegundosResuelta: duracion } : {}),
  };
}

export { ORIGEN_LRCLIB };

