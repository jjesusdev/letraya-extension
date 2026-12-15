/**
 * Traductor simple (respaldo) usando MyMemory API p?blica.
 * Nota: traducción automática, puede contener errores. Sin API key.
 */
const ORIGEN = "https://api.mymemory.translated.net";

function partirTexto(texto, max = 450) {
  const lineas = String(texto ?? "").split("\n");
  const bloques = [];
  let actual = "";
  for (const linea of lineas) {
    const candidata = actual ? actual + "\n" + linea : linea;
    if (candidata.length > max && actual) {
      bloques.push(actual);
      actual = linea;
    } else {
      actual = candidata;
    }
  }
  if (actual) bloques.push(actual);
  return bloques;
}

export function crearTraductorMyMemory({ fetchImpl = globalThis.fetch } = {}) {
  return {
    async traducir(texto, { idiomaOrigen = "en", idiomaDestino = "es" } = {}) {
      const limpio = String(texto ?? "").trim();
      if (!limpio) return { ok: false, motivo: "vacio" };
      const langpair = `${encodeURIComponent(idiomaOrigen || "en")}|${encodeURIComponent(idiomaDestino || "es")}`;
      const bloques = partirTexto(limpio, 450).slice(0, 40); // l?mite prudente
      const partes = [];
      for (const bloque of bloques) {
        const url = `${ORIGEN}/get?q=${encodeURIComponent(bloque)}&langpair=${langpair}`;
        let resp;
        try { resp = await fetchImpl(url, { headers: { Accept: "application/json" } }); }
        catch (_e) { return { ok: false, motivo: "sin_conexion" }; }
        if (resp.status === 429) return { ok: false, motivo: "limite" };
        if (resp.status !== 200) return { ok: false, motivo: "error" };
        let cuerpo;
        try { cuerpo = await resp.json(); } catch { return { ok: false, motivo: "error" }; }
        const traducido = cuerpo?.responseData?.translatedText;
        if (typeof traducido !== "string" || !traducido) return { ok: false, motivo: "error" };
        partes.push(traducido);
      }
      return { ok: true, texto: partes.join("\n"), fuente: "mymemory", advertencia: "Traducción automática (puede contener errores)." };
    },
  };
}
