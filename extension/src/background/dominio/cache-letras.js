/**
 * Cache de letras en chrome.storage.local (MV3-safe: sin estado global).
 * - Clave por firma normalizada (canción + artista + duración redondeada).
 * - TTL distinto para positivas y negativas.
 * - Purga por límite de entradas (las más antiguas).
 * - Deduplicación de peticiones en vuelo (por clave) en memoria efímera del worker.
 *
 * No guarda cookies, cuentas ni identificadores de usuario.
 */

export const CLAVE_STORAGE = "letraya_cache_v1";
export const TTL_POSITIVA_MS = 30 * 24 * 60 * 60 * 1000; // 30 días
export const TTL_NEGATIVA_MS = 24 * 60 * 60 * 1000; // 24 horas
export const MAX_ENTRADAS = 200;

/**
 * Normaliza texto para la firma de cache.
 * @param {string} valor
 * @returns {string}
 */
function normalizarTexto(valor) {
  return String(valor ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/**
 * Redondea duración para tolerar pequeñas diferencias entre fuentes.
 * @param {number | undefined} duracionSegundos
 * @returns {number | null}
 */
function normalizarDuracion(duracionSegundos) {
  if (typeof duracionSegundos !== "number" || !Number.isFinite(duracionSegundos) || duracionSegundos <= 0) {
    return null;
  }
  // Redondeo a 2 s para agrupar variantes mínimas de duración.
  return Math.round(duracionSegundos / 2) * 2;
}

/**
 * Construye la clave de cache a partir de la firma normalizada.
 * No usa videoId (ese identificador no debe salir a la red y no sirve para reusar entre videos equivalentes).
 * @param {import("./tipos.js").ConsultaLetra} consulta
 * @returns {string}
 */
export function construirClaveCache(consulta) {
  const firma = {
    cancion: normalizarTexto(consulta?.cancion),
    artista: normalizarTexto(consulta?.artista),
    duracion: normalizarDuracion(consulta?.duracionSegundos),
  };
  return `v1|${firma.artista}|${firma.cancion}|${firma.duracion ?? "x"}`;
}

function ahoraMs(ahora) {
  return typeof ahora === "function" ? ahora() : Date.now();
}

function esEntradaValida(entrada) {
  return (
    entrada &&
    typeof entrada === "object" &&
    typeof entrada.expiraEnMs === "number" &&
    typeof entrada.guardadoEnMs === "number" &&
    entrada.resultado &&
    typeof entrada.resultado === "object"
  );
}

function limpiarExpiradas(entradas, ahora) {
  const vivas = {};
  for (const [clave, entrada] of Object.entries(entradas)) {
    if (esEntradaValida(entrada) && entrada.expiraEnMs > ahora) {
      vivas[clave] = entrada;
    }
  }
  return vivas;
}

function purgarPorLimite(entradas, maxEntradas) {
  const claves = Object.keys(entradas);
  if (claves.length <= maxEntradas) return { ...entradas };
  const ordenadas = claves
    .map((clave) => ({ clave, guardadoEnMs: entradas[clave]?.guardadoEnMs ?? 0 }))
    .sort((a, b) => a.guardadoEnMs - b.guardadoEnMs);
  const aBorrar = ordenadas.slice(0, Math.max(0, ordenadas.length - maxEntradas));
  const resultado = { ...entradas };
  for (const item of aBorrar) delete resultado[item.clave];
  return resultado;
}

function ttlParaResultado(resultado) {
  if (resultado?.ok === true) return TTL_POSITIVA_MS;
  if (resultado?.ok === false && resultado?.motivo === "no_encontrada") return TTL_NEGATIVA_MS;
  // Errores transitorios (sin_conexion/limite/error) no se cachean.
  return 0;
}

/**
 * Adaptador de almacenamiento sobre chrome.storage.local.
 * @param {{ get: Function, set: Function, remove: Function }} area
 */
export function crearAlmacenamientoChrome(area) {
  return {
    async obtener(clave) {
      return area.get(clave);
    },
    async guardar(obj) {
      await area.set(obj);
    },
    async eliminar(claves) {
      await area.remove(claves);
    },
    async limpiar() {
      if (typeof area.clear === "function") {
        await area.clear();
      } else {
        // Fallback: borrar solo nuestra clave.
        await area.remove(CLAVE_STORAGE);
      }
    },
  };
}

async function cargarEstado(almacenamiento) {
  const leido = await almacenamiento.obtener(CLAVE_STORAGE);
  const raiz = leido?.[CLAVE_STORAGE];
  const entradas =
    raiz && typeof raiz === "object" && raiz.entradas && typeof raiz.entradas === "object"
      ? raiz.entradas
      : {};
  return { version: 1, entradas };
}

async function guardarEstado(almacenamiento, estado) {
  await almacenamiento.guardar({ [CLAVE_STORAGE]: { version: 1, entradas: estado.entradas } });
}

/**
 * Crea una cache de letras respaldada por almacenamiento persistente.
 * @param {{
 *   almacenamiento: { obtener: Function, guardar: Function, eliminar: Function },
 *   ahora?: () => number,
 *   maxEntradas?: number,
 *   ttlPositivaMs?: number,
 *   ttlNegativaMs?: number,
 * }} opciones
 */
export function crearCacheLetras(opciones) {
  const almacenamiento = opciones.almacenamiento;
  const reloj = opciones.ahora ?? (() => Date.now());
  const maxEntradas = opciones.maxEntradas ?? MAX_ENTRADAS;
  const ttlPositivaMs = opciones.ttlPositivaMs ?? TTL_POSITIVA_MS;
  const ttlNegativaMs = opciones.ttlNegativaMs ?? TTL_NEGATIVA_MS;
  const enVuelo = new Map();

  function ttl(resultado) {
    if (resultado?.ok === true) return ttlPositivaMs;
    if (resultado?.ok === false && resultado?.motivo === "no_encontrada") return ttlNegativaMs;
    return 0;
  }

  async function leer(clave) {
    const ahora = ahoraMs(reloj);
    const estado = await cargarEstado(almacenamiento);
    const entrada = estado.entradas[clave];
    if (!esEntradaValida(entrada)) return null;
    if (entrada.expiraEnMs <= ahora) {
      // Expirada: limpiar de forma perezosa.
      delete estado.entradas[clave];
      await guardarEstado(almacenamiento, estado);
      return null;
    }
    return entrada.resultado;
  }

  async function guardar(clave, consulta, resultado) {
    const msTtl = ttl(resultado);
    if (msTtl <= 0) return; // no cachear errores transitorios

    const ahora = ahoraMs(reloj);
    const estado = await cargarEstado(almacenamiento);
    let entradas = limpiarExpiradas(estado.entradas, ahora);

    entradas[clave] = {
      clave,
      firma: {
        cancion: normalizarTexto(consulta?.cancion),
        artista: normalizarTexto(consulta?.artista),
        duracionSegundos: normalizarDuracion(consulta?.duracionSegundos),
      },
      guardadoEnMs: ahora,
      expiraEnMs: ahora + msTtl,
      resultado,
    };

    entradas = purgarPorLimite(entradas, maxEntradas);
    await guardarEstado(almacenamiento, { version: 1, entradas });
  }

  async function obtenerOConsultar(consulta, consultarFuente) {
    const clave = construirClaveCache(consulta);

    // Deduplicación síncrona: si ya hay una consulta en vuelo para esta clave,
    // se reutiliza aunque todavía esté leyendo storage.
    if (enVuelo.has(clave)) {
      return enVuelo.get(clave);
    }

    const promesa = (async () => {
      const cacheado = await leer(clave);
      if (cacheado) {
        return cacheado;
      }

      const resultado = await consultarFuente(consulta);
      try {
        await guardar(clave, consulta, resultado);
      } catch {
        // Si falla la escritura en storage, igual devolvemos el resultado.
      }
      return resultado;
    })();

    enVuelo.set(clave, promesa);
    try {
      return await promesa;
    } finally {
      enVuelo.delete(clave);
    }
  }

  async function borrarCache() {
    enVuelo.clear();
    const estado = await cargarEstado(almacenamiento);
    estado.entradas = {};
    await guardarEstado(almacenamiento, estado);
  }

  async function contarEntradas() {
    const ahora = ahoraMs(reloj);
    const estado = await cargarEstado(almacenamiento);
    const vivas = limpiarExpiradas(estado.entradas, ahora);
    return Object.keys(vivas).length;
  }

  return {
    construirClave: construirClaveCache,
    leer,
    guardar,
    obtenerOConsultar,
    borrarCache,
    contarEntradas,
  };
}
