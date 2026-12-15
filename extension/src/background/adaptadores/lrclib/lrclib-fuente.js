/**
 * Adaptador FuenteLetras sobre LRCLIB.
 * - Normaliza metadatos (quita ruido de YouTube).
 * - Prueba /get exacto y luego /search.
 * - Elige el mejor candidato con emparejador estricto (no acepta letra de otra canci?n).
 */

import { obtenerPorGet, buscarPorSearch } from "./lrclib-cliente.js";
import { mapearRegistroLrclib } from "./lrclib-mapeador.js";
import { normalizarMetadatos } from "../../dominio/normalizador-metadatos.js";
import { elegirMejorCandidato } from "../../dominio/emparejador.js";

function esOkStatus(status) {
  return status === 200;
}

function motivoPorStatus(status, headers) {
  if (status === 0) return { ok: false, motivo: "sin_conexion" };
  if (status === 429 || status === 503) {
    const retryAfter = headers?.get?.("retry-after");
    const segundos = retryAfter ? Number(retryAfter) : NaN;
    return {
      ok: false,
      motivo: "limite",
      ...(Number.isFinite(segundos) && segundos > 0 ? { reintentarEnMs: segundos * 1000 } : {}),
    };
  }
  return null;
}

/**
 * @param {{ fetchImpl?: typeof fetch }} [dependencias]
 * @returns {import("../fuente-letras.js").FuenteLetras}
 */
export function crearFuenteLrclib(dependencias = {}) {
  const fetchImpl = dependencias.fetchImpl ?? globalThis.fetch;

  async function buscarMejor(consultaNormalizada) {
    const busqueda = await buscarPorSearch(consultaNormalizada, { fetchImpl });
    const limite = motivoPorStatus(busqueda.status, busqueda.headers);
    if (limite) return limite;
    if (busqueda.status === 0) return { ok: false, motivo: "sin_conexion" };
    if (busqueda.status !== 200 || !Array.isArray(busqueda.cuerpo)) {
      return { ok: false, motivo: "no_encontrada", candidatos: [] };
    }
    const crudos = busqueda.cuerpo.filter((item) => item && typeof item === "object");
    const elegido = elegirMejorCandidato(consultaNormalizada, crudos);
    if (!elegido.candidato) {
      const candidatos = crudos.slice(0, 5).map((item) => mapearRegistroLrclib(item));
      return { ok: false, motivo: "no_encontrada", candidatos };
    }
    return { ok: true, letra: mapearRegistroLrclib(elegido.candidato) };
  }

  return {
    /**
     * @param {import("../../dominio/tipos.js").ConsultaLetra} consulta
     */
    async obtener(consulta) {
      const normalizada = normalizarMetadatos({
        titulo: consulta?.cancion ?? "",
        canal: consulta?.artista ?? "",
        duracionSegundos: consulta?.duracionSegundos,
        videoId: consulta?.videoId,
      });
      // Si no se detect? artista desde el t?tulo, conservar el que ven?a.
      const consultaBase = {
        cancion: normalizada.cancion || consulta?.cancion || "",
        artista: normalizada.artista || consulta?.artista || "",
        album: consulta?.album,
        duracionSegundos: consulta?.duracionSegundos,
        videoId: consulta?.videoId,
        variante: normalizada.variante,
      };

      // 1) Intento exacto con metadatos normalizados.
      if (consultaBase.cancion && consultaBase.artista) {
        const exacta = await obtenerPorGet(consultaBase, { fetchImpl });
        const limite = motivoPorStatus(exacta.status, exacta.headers);
        if (limite) return limite;
        if (esOkStatus(exacta.status) && exacta.cuerpo && typeof exacta.cuerpo === "object") {
          const letra = mapearRegistroLrclib(exacta.cuerpo);
          // Confirmar que el resultado exacto s? corresponde (evita falsos positivos).
          const check = elegirMejorCandidato(consultaBase, [exacta.cuerpo]);
          if (check.candidato) return { ok: true, letra };
          // Si no pas? el emparejador, seguir con b?squeda.
        }
        if (exacta.status !== 404 && exacta.status !== 200) {
          // error inesperado: intentar b?squeda igual
        }
      }

      // 2) B?squeda con metadatos normalizados.
      const porBusqueda = await buscarMejor(consultaBase);
      if (porBusqueda.ok || porBusqueda.motivo === "limite" || porBusqueda.motivo === "sin_conexion") {
        return porBusqueda;
      }

      // 3) Segundo intento: solo nombre de canci?n (?til cuando el artista viene mal desde YouTube).
      if (consultaBase.cancion && consultaBase.artista) {
        const soloCancion = { ...consultaBase, artista: "" };
        const porCancion = await buscarMejor(soloCancion);
        if (porCancion.ok) return porCancion;
        // conservar el mejor "no_encontrada" (con candidatos) si lo hubo
        if (porBusqueda.candidatos?.length) return porBusqueda;
        return porCancion;
      }

      return porBusqueda;
    },
  };
}
