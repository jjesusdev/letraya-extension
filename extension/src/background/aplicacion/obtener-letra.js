/**
 * Caso de uso: obtener letra.
 * Orquesta cache -> fuente -> (guardar) sin normalización ni matching (eso es de otros tickets).
 */

import { crearCacheLetras, crearAlmacenamientoChrome } from "../dominio/cache-letras.js";

/**
 * @param {{
 *   fuenteLetras: { obtener: (consulta: import("../dominio/tipos.js").ConsultaLetra) => Promise<import("../dominio/tipos.js").ResultadoLetra> },
 *   almacenamiento?: { obtener: Function, guardar: Function, eliminar: Function },
 *   ahora?: () => number,
 * }} dependencias
 */
export function crearServicioObtenerLetra(dependencias) {
  const almacenamiento =
    dependencias.almacenamiento ??
    (globalThis.chrome?.storage?.local
      ? crearAlmacenamientoChrome(globalThis.chrome.storage.local)
      : null);

  const cache = almacenamiento
    ? crearCacheLetras({ almacenamiento, ahora: dependencias.ahora })
    : null;

  /**
   * @param {import("../dominio/tipos.js").ConsultaLetra} consulta
   */
  async function obtenerLetra(consulta) {
    const consultaLimpia = {
      cancion: consulta?.cancion ?? "",
      artista: consulta?.artista ?? "",
      album: consulta?.album,
      duracionSegundos: consulta?.duracionSegundos,
      // videoId se acepta para trazabilidad local, pero la cache no lo usa como clave.
      videoId: consulta?.videoId,
    };

    if (!cache) {
      return dependencias.fuenteLetras.obtener(consultaLimpia);
    }

    return cache.obtenerOConsultar(consultaLimpia, (c) => dependencias.fuenteLetras.obtener(c));
  }

  async function borrarCache() {
    if (cache) await cache.borrarCache();
  }

  return { obtenerLetra, borrarCache, _cache: cache };
}
