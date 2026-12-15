/**
 * Content script de LetraYa (YouTube).
 * Responsabilidad: extraer metadatos básicos y pintar el panel.
 * NO hace fetch directo a LRCLIB; pide la letra al service worker.
 */

import { crearMensajeObtenerLetra, TIPOS_MENSAJE } from "../compartido/mensajes.js";
import { crearPanelLetra } from "./panel/panel-letra.js";

function obtenerVideoIdActual() {
  try {
    const url = new URL(globalThis.location?.href ?? "");
    return url.searchParams.get("v");
  } catch {
    return null;
  }
}

function limpiarTexto(valor) {
  return String(valor ?? "").replace(/\s+/g, " ").trim();
}

function extraerMetadatosBasicos() {
  const titulo =
    limpiarTexto(document.querySelector("h1.ytd-watch-metadata yt-formatted-string")?.textContent) ||
    limpiarTexto(document.querySelector("meta[name='title']")?.getAttribute("content")) ||
    limpiarTexto(document.title.replace(/- YouTube\s*$/, ""));

  const canal =
    limpiarTexto(document.querySelector("ytd-channel-name a")?.textContent) ||
    limpiarTexto(document.querySelector("#channel-name a")?.textContent) ||
    limpiarTexto(document.querySelector("ytd-video-owner-renderer a")?.textContent);

  return { cancion: titulo, artista: canal, videoId: obtenerVideoIdActual() };
}

function crearAlmacenamientoPanel() {
  return {
    async obtener(clave) {
      if (!globalThis.chrome?.storage?.local) return {};
      return globalThis.chrome.storage.local.get(clave);
    },
    async guardar(obj) {
      if (!globalThis.chrome?.storage?.local) return;
      await globalThis.chrome.storage.local.set(obj);
    },
  };
}

async function iniciar() {
  let ultimoVideoId = null;
  let solicitudActual = 0;

  const panel = crearPanelLetra({
    documento: document,
    almacenamiento: crearAlmacenamientoPanel(),
    onReintentar: () => solicitarLetraActual({ forzar: true }),
  });

  async function solicitarLetraActual({ forzar = false } = {}) {
    const meta = extraerMetadatosBasicos();
    if (!meta.videoId || !meta.cancion) {
      return;
    }
    if (!forzar && meta.videoId === ultimoVideoId) return;
    ultimoVideoId = meta.videoId;

    await panel.montar();
    panel.mostrarCargando();

    const solicitudId = `${Date.now()}-${++solicitudActual}`;
    let respuesta;
    try {
      respuesta = await chrome.runtime.sendMessage(
        crearMensajeObtenerLetra({
          ...meta,
          solicitudId,
        }),
      );
    } catch {
      panel.mostrarResultado({ ok: false, motivo: "error" });
      return;
    }

    // Ignorar respuestas viejas.
    if (solicitudId !== `${solicitudId}`) return;
    const resultado = respuesta?.payload?.resultado ?? respuesta?.resultado ?? respuesta;
    const videoIdRespuesta = respuesta?.payload?.videoId;
    if (videoIdRespuesta && videoIdRespuesta !== obtenerVideoIdActual()) return;

    panel.mostrarResultado(resultado);
  }

  function onNavegacion() {
    // YouTube es SPA: detectar cambio de video.
    const actual = obtenerVideoIdActual();
    if (!actual) {
      panel.destruir();
      ultimoVideoId = null;
      return;
    }
    if (actual !== ultimoVideoId) {
      void solicitarLetraActual();
    }
  }

  // Eventos de navegación de YouTube (SPA).
  window.addEventListener("yt-navigate-finish", onNavegacion);
  window.addEventListener("popstate", onNavegacion);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) onNavegacion();
  });

  // Arranque inicial.
  onNavegacion();
}

// No ejecutar en contextos sin DOM.
if (typeof document !== "undefined") {
  void iniciar();
}
