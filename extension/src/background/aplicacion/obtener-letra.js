/**
 * Caso de uso: obtener letra.
 * Orquesta cache -> (resiliencia) -> fuente -> (guardar).
 * La resiliencia (backoff/cortacircuitos/Retry-After) vive aquí para no machacar la API.
 */

import { crearCacheLetras, crearAlmacenamientoChrome } from "../dominio/cache-letras.js";
import { crearResilienciaRed } from "../dominio/resiliencia-red.js";

/**
 * @param {{
 *   fuenteLetras: { obtener: (consulta: import("../dominio/tipos.js").ConsultaLetra) => Promise<import("../dominio/tipos.js").ResultadoLetra> },
 *   almacenamiento?: { obtener: Function, guardar: Function, eliminar: Function },
 *   ahora?: () => number,
 *   resiliencia?: ReturnType<typeof crearResilienciaRed>,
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

  const resiliencia =
    dependencias.resiliencia ??
    (almacenamiento
      ? crearResilienciaRed({ almacenamiento, ahora: dependencias.ahora })
      : null);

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

    const consultarFuente = (c) => dependencias.fuenteLetras.obtener(c);
    const consultarConResiliencia = resiliencia
      ? (c) => resiliencia.ejecutar(() => consultarFuente(c))
      : consultarFuente;

    if (!cache) {
      return consultarConResiliencia(consultaLimpia);
    }

    return cache.obtenerOConsultar(consultaLimpia, consultarConResiliencia);
  }

  async function borrarCache() {
    if (cache) await cache.borrarCache();
  }

  return { obtenerLetra, borrarCache, _cache: cache, _resiliencia: resiliencia };
}
