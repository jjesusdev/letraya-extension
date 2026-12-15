/**
 * Agregador de fuentes de letras.
 * Prueba fuentes en orden y devuelve la primera letra aceptable.
 * Si una fuente devuelve no_encontrada, contin?a con la siguiente.
 */

import { normalizarMetadatos } from "../dominio/normalizador-metadatos.js";

/**
 * @param {{ fuentes: Array<import("./fuente-letras.js").FuenteLetras> }} deps
 * @returns {import("./fuente-letras.js").FuenteLetras}
 */
export function crearFuenteMulti(deps) {
  const fuentes = Array.isArray(deps?.fuentes) ? deps.fuentes.filter(Boolean) : [];

  return {
    async obtener(consulta) {
      const normalizada = normalizarMetadatos({
        titulo: consulta?.cancion ?? "",
        canal: consulta?.artista ?? "",
        duracionSegundos: consulta?.duracionSegundos,
        videoId: consulta?.videoId,
      });
      const consultas = [];
      // original
      consultas.push(consulta);
      // normalizada (si aporta algo distinto)
      if (normalizada.cancion && (normalizada.cancion !== consulta?.cancion || normalizada.artista !== consulta?.artista)) {
        consultas.push({
          ...consulta,
          cancion: normalizada.cancion || consulta?.cancion,
          artista: normalizada.artista || consulta?.artista,
        });
      }
      // solo título normalizado (cuando artista confunde)
      if (normalizada.cancion && normalizada.artista) {
        consultas.push({ ...consulta, cancion: normalizada.cancion, artista: "" });
      }

      let ultimoError = null;
      let ultimosCandidatos = [];
      for (const c of consultas) {
        for (const fuente of fuentes) {
          let r;
          try { r = await fuente.obtener(c); } catch (_e) { r = { ok: false, motivo: "error" }; }
          if (r?.ok && r.letra?.texto) return r;
          // sin_conexion real: no vale seguir probando otras fuentes
          if (r?.motivo === "sin_conexion") return r;
          // limite: respetar y no insistir en esta fuente, pero permitir otra fuente distinta
          if (r?.motivo === "limite") { ultimoError = r; continue; }
          if (Array.isArray(r?.candidatos) && r.candidatos.length) ultimosCandidatos = r.candidatos;
          ultimoError = r;
        }
      }
      return ultimoError ?? { ok: false, motivo: "no_encontrada", candidatos: ultimosCandidatos };
    },
  };
}
