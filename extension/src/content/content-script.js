/**
 * Content script de LetraYa (YouTube) - v2 con detección robusta.
 * Responsabilidad: extraer metadatos y pedir la letra al service worker.
 * Sin fetch directo a LRCLIB.
 */

import { crearMensajeObtenerLetra, TIPOS_MENSAJE } from "../compartido/mensajes.js";
import { crearPanelLetra } from "./panel/panel-letra.js";
import { generarPseudoIngles } from "../pseudo-ingles/generador-pseudo-ingles.js";

/** IDs y selectores primarios y secundarios para la extracción de YouTube. */
const SELECCIONADORES_TITULO = [
  // Primario: del metadato del reproductor (más estable)
  "h1.ytd-watch-metadata yt-formatted-string",
  // Secundario: del meta tag og:title
  'meta[property="og:title"]',
  // Tercero: del title de la página
  "title",
];

/** Selectores para el canal/artista. */
const SELECCIONADORES_CANAL = [
  "ytd-channel-name a",
  "#channel-name a",
  "ytd-video-owner-renderer a",
];

/** Extiende un objeto con otro, sobrescribiendo undefined. */
function extender(original, ampliación) {
  const resultado = { ...original };
  for (const [k, v] of Object.entries(ampliación)) {
    if (v !== undefined && v !== null) resultado[k] = v;
  }
  return resultado;
}

/** Intenta extraer el título usando la lista de selectores. */
function extraerTitulo() {
  for (const sel of SELECCIONADORES_TITULO) {
    try {
      const elem = document.querySelector(sel);
      if (elem) {
        const texto = (elem.textContent || elem.getAttribute("content") || "").trim();
        if (texto.length > 2) return texto;
      }
    } catch {
      // selector fallido, pasar al siguiente
    }
  }
  return null;
}

/** Intenta extraer la duración del video en segundos. */
function extraerDuracion() {
  // YouTube pone la duración en varios lugares.
  // 1) El badge "4:32" dentro del título o al lado.
  const badge = document.querySelector("span.ytduration");
  if (badge) {
    const texto = (badge.textContent || "").trim();
    const m = texto.match(/^(\d+):(\d+)$/);
    if (m) {
      const minutos = Number(m[1]);
      const segundos = Number(m[2]);
      if (minutos >= 0 && segundos >= 0 && segundos < 60) return minutos * 60 + segundos;
    }
  }
  // 2) Desde ytInitialPlayerResponse (si está inyectado por YouTube).
  try {
    const playerResponse = window.ytInitialPlayerResponse;
    if (playerResponse && playerResponse.videoDetails) {
      const durMs = playerResponse.videoDetails.lengthSeconds * 1000;
      return Math.round(durMs / 1000);
    }
  } catch {
    // ignored
  }
  return null;
}

/** Extrae título, canal y videoId usando la mejor estrategia disponible. */
function extraerMetadatosBasicos() {
  const titulo = extraerTitulo();
  if (!titulo) return null;

  // Canal: probar selectores en cascada.
  let canal = "";
  for (const sel of SELECCIONADORES_CANAL) {
    try {
      const elem = document.querySelector(sel);
      if (elem) {
        canal = (elem.textContent || "").trim();
        if (canal) break;
      }
    } catch {
      // continue
    }
  }

  const videoId = obtenerVideoIdActual();

  const duracionSegundos = extraerDuracion();

  return { cancion: titulo, artista: canal, videoId, duracionSegundos };
}

/** Obtiene el videoId actual de la URL de YouTube. */
function obtenerVideoIdActual() {
  try {
    const url = new URL(globalThis.location?.href ?? "");
    return url.searchParams.get("v");
  } catch {
    return null;
  }
}

/** Crea el almacenamiento local del panel (chrome.storage). */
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
  console.info("[LetraYa] content script iniciado");
  let ultimoVideoId = null;
  let solicitudActual = 0;
  let pendingRequestId = null; // para descartar respuestas viejas

  const panel = crearPanelLetra({
    documento: document,
    almacenamiento: crearAlmacenamientoPanel(),
    onReintentar: () => solicitarLetraActual({ forzar: true }),
    generarPseudoIngles: (texto, opciones) => generarPseudoIngles(texto, opciones),
    pedirTraduccion: async (texto, idiomaOrigen) => {
      try {
        return await chrome.runtime.sendMessage({
          tipo: "LETRAYA_TRADUCIR",
          payload: { texto, idiomaOrigen: idiomaOrigen || "en", idiomaDestino: "es" },
        });
      } catch (e) {
        return { ok: false, motivo: "error" };
      }
    },
  });

  async function solicitarLetraActual({ forzar = false } = {}) {
    const meta = extraerMetadatosBasicos();
    const videoId = obtenerVideoIdActual();
    if (!meta || !videoId || !meta.cancion) {
      console.info("[LetraYa] sin metadatos detectados todav?a", { videoId, meta });
      // Sin t?tulo: no pedir letra a ciegas.
      ultimoVideoId = videoId || null;
      return;
    }

    if (!forzar && meta.videoId === ultimoVideoId) return;
    ultimoVideoId = meta.videoId;

    pendingRequestId = `${Date.now()}-${++solicitudActual}`;
    await panel.montar();
    panel.mostrarCargando();

    try {
      const respuesta = await chrome.runtime.sendMessage(
        crearMensajeObtenerLetra({
          ...meta,
          solicitudId: pendingRequestId,
        }),
      );

      // Descartar si vino de una petici?n anterior (video cambi?).
      const idRespuesta = respuesta?.payload?.solicitudId ?? respuesta?.solicitudId;
      if (idRespuesta !== pendingRequestId) return;

      const resultado =
        respuesta?.payload?.resultado ?? respuesta?.resultado ?? respuesta;

      panel.mostrarResultado(resultado);
    } catch (error) {
      console.warn("[LetraYa] error al pedir letra", error);
      panel.mostrarResultado({ ok: false, motivo: "error" });
    }
  }

  /** Detecta cambio de video en la SPA de YouTube y pide la letra del nuevo video. */
  function onNavegacion() {
    const actual = obtenerVideoIdActual();
    if (!actual) {
      panel.destruir();
      ultimoVideoId = null;
      pendingRequestId = null;
      return;
    }
    if (actual !== ultimoVideoId) {
      // Cancela cualquier petición anterior pendiente.
      pendingRequestId = null;
      void solicitarLetraActual();
    }
  }

  // Eventos de navegación de YouTube (SPA).
  window.addEventListener("yt-navigate-finish", onNavegacion);
  window.addEventListener("popstate", onNavegacion);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) onNavegacion();
  });

  // Alternar panel al hacer clic en el icono de la extensi?n.
  chrome.runtime.onMessage.addListener((mensaje) => {
    if (mensaje?.tipo === "LETRAYA_TOGGLE_PANEL") {
      void (async () => {
        await panel.montar();
        panel.alternar();
        // Si se abri? y hay video, intentar cargar.
        const actual = obtenerVideoIdActual();
        if (actual) void solicitarLetraActual({ forzar: false });
      })();
    }
  });

  // Arranque inicial.
  onNavegacion();
}

// No ejecutar en contextos sin DOM.
if (typeof document !== "undefined") {
  void iniciar();
}
