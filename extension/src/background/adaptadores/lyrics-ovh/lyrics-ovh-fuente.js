/**
 * Adaptador FuenteLetras sobre Lyrics.ovh (API p?blica, sin key).
 * Respaldo cuando LRCLIB no tiene la letra (incluye canciones subidas por fans en otras fuentes).
 * No hace scraping HTML; usa endpoint JSON.
 */

const ORIGEN = "https://api.lyrics.ovh";

function limpiar(s) {
  return String(s ?? "").trim();
}

function construirUrl(artista, cancion) {
  return `${ORIGEN}/v1/${encodeURIComponent(artista)}/${encodeURIComponent(cancion)}`;
}

/**
 * @param {{ fetchImpl?: typeof fetch }} [dependencias]
 * @returns {import("../fuente-letras.js").FuenteLetras}
 */
export function crearFuenteLyricsOvh(dependencias = {}) {
  const fetchImpl = dependencias.fetchImpl ?? globalThis.fetch;

  return {
    async obtener(consulta) {
      const artista = limpiar(consulta?.artista);
      const cancion = limpiar(consulta?.cancion);
      if (!artista || !cancion) return { ok: false, motivo: "no_encontrada", candidatos: [] };

      let respuesta;
      try {
        respuesta = await fetchImpl(construirUrl(artista, cancion), {
          method: "GET",
          headers: { Accept: "application/json" },
        });
      } catch (_e) {
        return { ok: false, motivo: "sin_conexion" };
      }

      if (respuesta.status === 404) return { ok: false, motivo: "no_encontrada", candidatos: [] };
      if (respuesta.status === 429 || respuesta.status === 503) {
        return { ok: false, motivo: "limite" };
      }
      if (respuesta.status !== 200) return { ok: false, motivo: "error" };

      let cuerpo;
      try { cuerpo = await respuesta.json(); } catch { return { ok: false, motivo: "error" }; }
      const texto = limpiar(cuerpo?.lyrics);
      if (!texto) return { ok: false, motivo: "no_encontrada", candidatos: [] };

      return {
        ok: true,
        letra: {
          texto,
          idioma: consulta?.idioma ?? null,
          fuente: "lyrics_ovh",
          sincronizada: false,
          instrumental: false,
          lineas: null,
          idFuente: null,
          urlFuente: construirUrl(artista, cancion),
          duracionSegundosResuelta: undefined,
          advertencia: "Letra obtenida de una fuente alternativa (Lyrics.ovh). Puede contener diferencias.",
          atribucion: { texto: "Letra: Lyrics.ovh", url: "https://lyrics.ovh" },
        },
      };
    },
  };
}
