/**
 * Resiliencia de red para llamadas a proveedores (dominio puro).
 * - Retry-After (429/503)
 * - Backoff exponencial con jitter para fallos transitorios
 * - Cortacircuitos con estado persistido en storage (rehidrata tras suspensión MV3)
 *
 * Sin DOM, sin fetch, sin chrome.* directo (storage inyectado).
 */

export const CLAVE_RESILIENCIA = "letraya_resiliencia_v1";
export const MAX_FALLOS_CONSECUTIVOS = 3;
export const MAX_REINTENTOS = 2; // reintentos adicionales ante fallo transitorio aislado
export const BASE_BACKOFF_MS = 500;
export const MAX_BACKOFF_MS = 8000;
export const VENTANA_CORTACIRCUITOS_MS = 60_000; // cuando abre por fallos consecutivos
export const JITTER_MS = 250;

/** @typedef {{ abiertoHastaMs: number, fallosConsecutivos: number, ultimoMotivo: string|null }} EstadoResiliencia */

function estadoInicial() {
  return { abiertoHastaMs: 0, fallosConsecutivos: 0, ultimoMotivo: null };
}

function normalizarEstado(estado) {
  if (!estado || typeof estado !== "object") return estadoInicial();
  return {
    abiertoHastaMs: typeof estado.abiertoHastaMs === "number" ? estado.abiertoHastaMs : 0,
    fallosConsecutivos: typeof estado.fallosConsecutivos === "number" ? estado.fallosConsecutivos : 0,
    ultimoMotivo: typeof estado.ultimoMotivo === "string" ? estado.ultimoMotivo : null,
  };
}

/**
 * Lee Retry-After en segundos o fecha HTTP y devuelve ms.
 * @param {string | null | undefined} valor
 * @param {number} ahoraMs
 * @returns {number | null}
 */
export function leerRetryAfterMs(valor, ahoraMs = Date.now()) {
  if (valor == null || valor === "") return null;
  const texto = String(valor).trim();
  if (/^\d+$/.test(texto)) {
    const segundos = Number(texto);
    if (Number.isFinite(segundos) && segundos >= 0) return Math.round(segundos * 1000);
    return null;
  }
  const fecha = Date.parse(texto);
  if (Number.isFinite(fecha)) {
    const delta = fecha - ahoraMs;
    return delta > 0 ? delta : 0;
  }
  return null;
}

/**
 * Calcula backoff exponencial con jitter.
 * @param {number} intento Cero-based (0 = primer reintento)
 * @param {{ baseMs?: number, maxMs?: number, aleatorio?: () => number, jitterMs?: number }} [opciones]
 */
export function calcularBackoffMs(intento, opciones = {}) {
  const baseMs = opciones.baseMs ?? BASE_BACKOFF_MS;
  const maxMs = opciones.maxMs ?? MAX_BACKOFF_MS;
  const aleatorio = opciones.aleatorio ?? Math.random;
  const jitterMax = opciones.jitterMs ?? baseMs;
  const exponencial = Math.min(maxMs, baseMs * Math.pow(2, Math.max(0, intento)));
  const jitter = Math.floor(Math.max(0, Math.min(1, aleatorio())) * jitterMax);
  return Math.min(maxMs, exponencial + jitter);
}

function esTransitorio(resultado) {
  if (!resultado || resultado.ok === true) return false;
  if (resultado.motivo === "sin_conexion" || resultado.motivo === "error") return true;
  // limite sin Retry-After explícito (p.ej. 503 sin header) se puede reintentar con backoff.
  if (resultado.motivo === "limite" && !(Number(resultado.reintentarEnMs) > 0)) return true;
  return false;
}

function esFalloParaCortacircuitos(resultado) {
  if (!resultado || resultado.ok === true) return false;
  return (
    resultado.motivo === "sin_conexion" ||
    resultado.motivo === "error" ||
    resultado.motivo === "limite"
  );
}

function msRestantes(abiertoHastaMs, ahora) {
  return Math.max(0, Math.ceil(abiertoHastaMs - ahora));
}

/**
 * Crea un controlador de resiliencia con estado persistido.
 * @param {{
 *   almacenamiento: { obtener: Function, guardar: Function },
 *   ahora?: () => number,
 *   dormir?: (ms: number) => Promise<void>,
 *   aleatorio?: () => number,
 *   maxFallos?: number,
 *   maxReintentos?: number,
 *   ventanaCortacircuitosMs?: number,
 *   baseBackoffMs?: number,
 *   maxBackoffMs?: number,
 * }} opciones
 */
export function crearResilienciaRed(opciones) {
  const almacenamiento = opciones.almacenamiento;
  const reloj = opciones.ahora ?? (() => Date.now());
  const dormir = opciones.dormir ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const aleatorio = opciones.aleatorio ?? Math.random;
  const maxFallos = opciones.maxFallos ?? MAX_FALLOS_CONSECUTIVOS;
  const maxReintentos = opciones.maxReintentos ?? MAX_REINTENTOS;
  const ventanaCortacircuitosMs = opciones.ventanaCortacircuitosMs ?? VENTANA_CORTACIRCUITOS_MS;
  const baseBackoffMs = opciones.baseBackoffMs ?? BASE_BACKOFF_MS;
  const maxBackoffMs = opciones.maxBackoffMs ?? MAX_BACKOFF_MS;

  async function leerEstado() {
    const leido = await almacenamiento.obtener(CLAVE_RESILIENCIA);
    return normalizarEstado(leido?.[CLAVE_RESILIENCIA]);
  }

  async function guardarEstado(estado) {
    await almacenamiento.guardar({ [CLAVE_RESILIENCIA]: normalizarEstado(estado) });
  }

  async function registrarExito() {
    await guardarEstado(estadoInicial());
  }

  async function registrarFallo(resultado) {
    const ahora = reloj();
    const estado = await leerEstado();
    const fallosConsecutivos = estado.fallosConsecutivos + 1;

    let abiertoHastaMs = estado.abiertoHastaMs;
    // 429/503 con Retry-After: respetar ventana indicada.
    const retryAfterMs = Number(resultado?.reintentarEnMs);
    if (resultado?.motivo === "limite" && Number.isFinite(retryAfterMs) && retryAfterMs > 0) {
      abiertoHastaMs = Math.max(abiertoHastaMs, ahora + retryAfterMs);
    }
    // N fallos seguidos: abrir cortacircuitos por ventana.
    if (fallosConsecutivos >= maxFallos) {
      abiertoHastaMs = Math.max(abiertoHastaMs, ahora + ventanaCortacircuitosMs);
    }

    const nuevo = {
      abiertoHastaMs,
      fallosConsecutivos,
      ultimoMotivo: resultado?.motivo ?? "error",
    };
    await guardarEstado(nuevo);
    return nuevo;
  }

  /**
   * Ejecuta una operación con reintentos/backoff y cortacircuitos.
   * @param {() => Promise<any>} operacion
   */
  async function ejecutar(operacion) {
    const ahora = reloj();
    const estado = await leerEstado();
    if (estado.abiertoHastaMs > ahora) {
      return {
        ok: false,
        motivo: "limite",
        reintentarEnMs: msRestantes(estado.abiertoHastaMs, ahora),
        cortacircuitosAbierto: true,
      };
    }

    let ultimoResultado = null;
    for (let intento = 0; intento <= maxReintentos; intento++) {
      ultimoResultado = await operacion();

      if (ultimoResultado?.ok === true) {
        await registrarExito();
        return ultimoResultado;
      }

      // No encontrado es un resultado válido (no transitorio).
      if (ultimoResultado?.motivo === "no_encontrada") {
        await registrarExito(); // no es fallo del proveedor
        return ultimoResultado;
      }

      // 429/503 con Retry-After: no reintentar antes de tiempo.
      if (
        ultimoResultado?.motivo === "limite" &&
        Number(ultimoResultado?.reintentarEnMs) > 0
      ) {
        const nuevoEstado = await registrarFallo(ultimoResultado);
        return {
          ...ultimoResultado,
          reintentarEnMs: msRestantes(nuevoEstado.abiertoHastaMs, reloj()),
          cortacircuitosAbierto: nuevoEstado.abiertoHastaMs > reloj(),
        };
      }

      const transitorio = esTransitorio(ultimoResultado);
      const quedaIntento = intento < maxReintentos;
      if (transitorio && quedaIntento) {
        const espera = calcularBackoffMs(intento, {
          baseMs: baseBackoffMs,
          maxMs: maxBackoffMs,
          aleatorio,
        });
        await dormir(espera);
        continue;
      }

      // Fallo definitivo (tras reintentos o no transitorio).
      if (esFalloParaCortacircuitos(ultimoResultado)) {
        const nuevoEstado = await registrarFallo(ultimoResultado);
        if (nuevoEstado.abiertoHastaMs > reloj()) {
          return {
            ...ultimoResultado,
            reintentarEnMs: msRestantes(nuevoEstado.abiertoHastaMs, reloj()),
            cortacircuitosAbierto: true,
          };
        }
      }
      return ultimoResultado;
    }

    return ultimoResultado ?? { ok: false, motivo: "error" };
  }

  return { ejecutar, leerEstado, registrarExito, registrarFallo };
}
