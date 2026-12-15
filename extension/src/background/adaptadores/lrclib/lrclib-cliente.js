/**
 * Cliente HTTP de LRCLIB.
 * Único lugar con fetch a lrclib.net.
 */

export const LRCLIB_BASE_URL = "https://lrclib.net";
export const LRCLIB_CLIENTE_HEADER = "LetraYa/0.1 (https://github.com/jjesusdev/letraya-extension)";

/**
 * @typedef {Object} RespuestaLrclib
 * @property {number} status
 * @property {any} cuerpo
 * @property {Headers | null} headers
 */

/**
 * Realiza una petición GET a LRCLIB y devuelve status + cuerpo parseado.
 * @param {string} ruta
 * @param {Record<string, string | number | undefined>} parametros
 * @param {{ fetchImpl?: typeof fetch, signal?: AbortSignal }} [opciones]
 * @returns {Promise<RespuestaLrclib>}
 */
export async function pedirLrclib(ruta, parametros, opciones = {}) {
  const fetchImpl = opciones.fetchImpl ?? globalThis.fetch;
  const url = new URL(ruta, LRCLIB_BASE_URL);

  for (const [clave, valor] of Object.entries(parametros)) {
    if (valor === undefined || valor === null || valor === "") continue;
    url.searchParams.set(clave, String(valor));
  }

  let respuesta;
  try {
    respuesta = await fetchImpl(url, {
      method: "GET",
      headers: {
        "User-Agent": LRCLIB_CLIENTE_HEADER,
        "Lrclib-Client": LRCLIB_CLIENTE_HEADER,
      },
      signal: opciones.signal,
    });
  } catch (error) {
    return { status: 0, cuerpo: null, headers: null, error };
  }

  let cuerpo = null;
  const contentType = respuesta.headers?.get?.("content-type") ?? "";
  if (contentType.includes("application/json")) {
    try {
      cuerpo = await respuesta.json();
    } catch {
      cuerpo = null;
    }
  } else {
    try {
      const texto = await respuesta.text();
      cuerpo = texto;
    } catch {
      cuerpo = null;
    }
  }

  return { status: respuesta.status, cuerpo, headers: respuesta.headers ?? null };
}

/**
 * Obtiene una letra exacta por firma (track + artist + duration/album).
 * @param {import("../../dominio/tipos.js").ConsultaLetra} consulta
 * @param {{ fetchImpl?: typeof fetch }} [opciones]
 */
export async function obtenerPorGet(consulta, opciones = {}) {
  return pedirLrclib(
    "/api/get",
    {
      track_name: consulta.cancion,
      artist_name: consulta.artista,
      album_name: consulta.album,
      duration: consulta.duracionSegundos,
    },
    opciones,
  );
}

/**
 * Busca candidatos por texto.
 * @param {import("../../dominio/tipos.js").ConsultaLetra} consulta
 * @param {{ fetchImpl?: typeof fetch }} [opciones]
 */
export async function buscarPorSearch(consulta, opciones = {}) {
  const q = [consulta.cancion, consulta.artista].filter(Boolean).join(" ").trim();
  return pedirLrclib(
    "/api/search",
    {
      q,
      track_name: consulta.cancion,
      artist_name: consulta.artista,
      album_name: consulta.album,
    },
    opciones,
  );
}
