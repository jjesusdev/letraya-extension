/**
 * Cargador de content script (MV3 no soporta type:module en content_scripts).
 * Importa el módulo principal como ESM.
 */
(async () => {
  try {
    const url = chrome.runtime.getURL("src/content/content-script.js");
    await import(url);
  } catch (error) {
    console.error("[LetraYa] No se pudo cargar el content script:", error);
  }
})();
