/**
 * Service worker MV3 de LetraYa.
 * Punto de entrada: registra listeners y compone dependencias.
 * La orquestación usa cache en chrome.storage.local (rehidratable).
 */

import { crearFuenteLrclib } from "./adaptadores/lrclib/lrclib-fuente.js";
import { crearFuenteLyricsOvh } from "./adaptadores/lyrics-ovh/lyrics-ovh-fuente.js";
import { crearFuenteMulti } from "./adaptadores/fuente-multi.js";
import { crearServicioObtenerLetra } from "./aplicacion/obtener-letra.js";
import { crearTraductorMyMemory } from "./adaptadores/traductor-mymemory.js";

const fuenteLetras = crearFuenteMulti({
  fuentes: [
    crearFuenteLrclib(),
    crearFuenteLyricsOvh(),
  ],
});
const servicioObtenerLetra = crearServicioObtenerLetra({ fuenteLetras });
const traductor = crearTraductorMyMemory();

const TIPOS_MENSAJE = Object.freeze({
  OBTENER_LETRA: "LETRAYA_OBTENER_LETRA",
  RESULTADO_LETRA: "LETRAYA_RESULTADO_LETRA",
  PING: "LETRAYA_PING",
  BORRAR_CACHE: "LETRAYA_BORRAR_CACHE",
  TOGGLE_PANEL: "LETRAYA_TOGGLE_PANEL",
  TRADUCIR: "LETRAYA_TRADUCIR",
});

/**
 * Maneja una solicitud de letra.
 * @param {{cancion?: string, artista?: string, album?: string, duracionSegundos?: number, videoId?: string}} payload
 */
async function manejarObtenerLetra(payload) {
  const consulta = {
    cancion: payload?.cancion ?? "",
    artista: payload?.artista ?? "",
    album: payload?.album,
    duracionSegundos: payload?.duracionSegundos,
    videoId: payload?.videoId,
  };

  return servicioObtenerLetra.obtenerLetra(consulta);
}

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab?.id) return;
  try {
    await chrome.tabs.sendMessage(tab.id, { tipo: TIPOS_MENSAJE.TOGGLE_PANEL });
  } catch (_e) {
    // La pesta?a puede no tener el content script (no es YouTube / no recargada).
  }
});

chrome.runtime.onMessage.addListener((mensaje, _sender, sendResponse) => {
  if (!mensaje || typeof mensaje !== "object") return false;

  if (mensaje.tipo === TIPOS_MENSAJE.PING) {
    sendResponse({ ok: true, nombre: "LetraYa", estado: "activo" });
    return false;
  }

  if (mensaje.tipo === TIPOS_MENSAJE.BORRAR_CACHE) {
    (async () => {
      await servicioObtenerLetra.borrarCache();
      sendResponse({ ok: true, borrada: true });
    })();
    return true;
  }

  if (mensaje.tipo === TIPOS_MENSAJE.TRADUCIR) {
    (async () => {
      try {
        const r = await traductor.traducir(mensaje.payload?.texto ?? "", {
          idiomaOrigen: mensaje.payload?.idiomaOrigen || "en",
          idiomaDestino: mensaje.payload?.idiomaDestino || "es",
        });
        sendResponse(r);
      } catch (error) {
        sendResponse({ ok: false, motivo: "error" });
      }
    })();
    return true;
  }

  if (mensaje.tipo === TIPOS_MENSAJE.OBTENER_LETRA) {
    (async () => {
      try {
        const resultado = await manejarObtenerLetra(mensaje.payload ?? {});
        sendResponse({
          tipo: TIPOS_MENSAJE.RESULTADO_LETRA,
          payload: {
            videoId: mensaje.payload?.videoId,
            solicitudId: mensaje.payload?.solicitudId,
            resultado,
          },
        });
      } catch (error) {
        sendResponse({
          tipo: TIPOS_MENSAJE.RESULTADO_LETRA,
          payload: {
            videoId: mensaje.payload?.videoId,
            solicitudId: mensaje.payload?.solicitudId,
            resultado: {
              ok: false,
              motivo: "error",
              detalle: error instanceof Error ? error.message : String(error),
            },
          },
        });
      }
    })();

    // Mantiene el canal abierto para la respuesta async.
    return true;
  }

  return false;
});
