/**
 * Adaptador FuenteLetras sobre LRCLIB.
 * - No cachea.
 * - No normaliza metadatos.
 * - No decide el matching final: ante /get sin resultado, devuelve candidatos de /search.
 */

import { obtenerPorGet, buscarPorSearch } from "./lrclib-cliente.js";
import { mapearRegistroLrclib } from "./lrclib-mapeador.js";

/**
 * @param {{ fetchImpl?: typeof fetch }} [dependencias]
 * @returns {import("../fuente-letras.js").FuenteLetras}
 */
export function crearFuenteLrclib(dependencias = {}) {
  const fetchImpl = dependencias.fetchImpl ?? globalThis.fetch;

  return {
    /**
     * @param {import("../../dominio/tipos.js").ConsultaLetra} consulta
     * @returns {Promise<import("../../dominio/tipos.js").ResultadoLetra & {candidatos?: import("../../dominio/tipos.js").Letra[]}>}
     */
    async obtener(consulta) {
      const exacta = await obtenerPorGet(consulta, { fetchImpl });

      if (exacta.status === 200 && exacta.cuerpo && typeof exacta.cuerpo === "object") {
        const letra = mapearRegistroLrclib(exacta.cuerpo);
        return { ok: true, letra };
      }

      if (exacta.status === 0) {
        return { ok: false, motivo: "sin_conexion" };
      }

      if (exacta.status === 429 || exacta.status === 503) {
        const retryAfter = exacta.headers?.get?.("retry-after");
        const segundos = retryAfter ? Number(retryAfter) : NaN;
        return {
          ok: false,
          motivo: "limite",
          ...(Number.isFinite(segundos) && segundos > 0 ? { reintentarEnMs: segundos * 1000 } : {}),
        };
      }

      if (exacta.status !== 404) {
        // Para otros errores inesperados, intentar búsqueda antes de fallar.
        // Si la búsqueda también falla, reportar error.
      }

      // Fallback: búsqueda. No decide el matching final; entrega candidatos.
      const busqueda = await buscarPorSearch(consulta, { fetchImpl });

      if (busqueda.status === 0) {
        return { ok: false, motivo: "sin_conexion" };
      }

      if (busqueda.status === 429 || busqueda.status === 503) {
        const retryAfter = busqueda.headers?.get?.("retry-after");
        const segundos = retryAfter ? Number(retryAfter) : NaN;
        return {
          ok: false,
          motivo: "limite",
          ...(Number.isFinite(segundos) && segundos > 0 ? { reintentarEnMs: segundos * 1000 } : {}),
        };
      }

      if (busqueda.status !== 200 || !Array.isArray(busqueda.cuerpo)) {
        // Si /get no fue 404 (fue otro error) y search tampoco sirvió, error genérico.
        if (exacta.status !== 404) {
          return { ok: false, motivo: "error" };
        }
        return { ok: false, motivo: "no_encontrada", candidatos: [] };
      }

      const candidatos = busqueda.cuerpo
        .filter((item) => item && typeof item === "object")
        .map((item) => mapearRegistroLrclib(item));

      return { ok: false, motivo: "no_encontrada", candidatos };
    },
  };
}
