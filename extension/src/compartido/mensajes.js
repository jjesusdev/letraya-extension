/**
 * Nombres y forma de mensajes content <-> service worker.
 * (Sin lógica de red ni DOM.)
 */
export const TIPOS_MENSAJE = Object.freeze({
  OBTENER_LETRA: "LETRAYA_OBTENER_LETRA",
  RESULTADO_LETRA: "LETRAYA_RESULTADO_LETRA",
  PING: "LETRAYA_PING",
  BORRAR_CACHE: "LETRAYA_BORRAR_CACHE",
});

/**
 * Construye el mensaje para pedir una letra al service worker.
 * @param {{ cancion: string, artista: string, album?: string, duracionSegundos?: number, videoId?: string, solicitudId: string }} payload
 */
export function crearMensajeObtenerLetra(payload) {
  return { tipo: TIPOS_MENSAJE.OBTENER_LETRA, payload };
}
