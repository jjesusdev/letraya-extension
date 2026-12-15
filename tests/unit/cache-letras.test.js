/**
 * Pruebas de cache de letras (sin chrome real, almacenamiento en memoria).
 * Cubre: hit/miss, deduplicación en vuelo, rehidratación, TTL negativa,
 * purga por límite, borrado y forma de los datos guardados.
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  crearCacheLetras,
  construirClaveCache,
  TTL_POSITIVA_MS,
  TTL_NEGATIVA_MS,
} from "../../extension/src/background/dominio/cache-letras.js";

function crearAlmacenamientoFalso(estadoInicial = {}) {
  let datos = { ...estadoInicial };
  return {
    async obtener(clave) {
      if (Array.isArray(clave)) {
        const out = {};
        for (const k of clave) if (k in datos) out[k] = structuredClone(datos[k]);
        return out;
      }
      if (clave === null || clave === undefined) return structuredClone(datos);
      return { [clave]: structuredClone(datos[clave]) };
    },
    async guardar(obj) {
      for (const [k, v] of Object.entries(obj)) datos[k] = structuredClone(v);
    },
    async eliminar(claves) {
      const lista = Array.isArray(claves) ? claves : [claves];
      for (const k of lista) delete datos[k];
    },
    async limpiar() {
      datos = {};
    },
    // Solo para inspección en pruebas.
    _leerDatos() {
      return structuredClone(datos);
    },
  };
}

function resultadoOk(texto = "Hola mundo") {
  return {
    ok: true,
    letra: {
      texto,
      idioma: "en",
      fuente: "lrclib",
      sincronizada: false,
      instrumental: false,
      idFuente: "1",
      urlFuente: "https://lrclib.net/api/get/1",
      atribucion: { texto: "Letra: LRCLIB", url: "https://lrclib.net/api/get/1" },
    },
  };
}

function resultadoNoEncontrada() {
  return { ok: false, motivo: "no_encontrada", candidatos: [] };
}

test("primera consulta llama a la fuente y la segunda usa cache (sin llamar de nuevo)", async () => {
  const almacenamiento = crearAlmacenamientoFalso();
  let reloj = 1_000_000;
  let llamadas = 0;
  const cache = crearCacheLetras({
    almacenamiento,
    ahora: () => reloj,
    maxEntradas: 50,
  });

  const consulta = { cancion: "I Want to Hold Your Hand", artista: "The Beatles", duracionSegundos: 145 };
  const fuente = async () => {
    llamadas += 1;
    return resultadoOk("letra 1");
  };

  const r1 = await cache.obtenerOConsultar(consulta, fuente);
  const r2 = await cache.obtenerOConsultar(consulta, fuente);

  assert.deepEqual(r1, resultadoOk("letra 1"));
  assert.deepEqual(r2, resultadoOk("letra 1"));
  assert.equal(llamadas, 1);
});

test("la clave se basa en firma normalizada (título+artista+duración redondeada), no en videoId", async () => {
  const a = construirClaveCache({ cancion: "  Hello   World ", artista: "The BEATLES", duracionSegundos: 145, videoId: "aaa" });
  const b = construirClaveCache({ cancion: "hello world", artista: "the beatles", duracionSegundos: 146, videoId: "bbb" });
  const c = construirClaveCache({ cancion: "hello world", artista: "the beatles", duracionSegundos: 160, videoId: "aaa" });

  assert.equal(a, b);
  assert.notEqual(a, c);
});

test("dos consultas simultáneas para la misma canción comparten una sola llamada (deduplicación en vuelo)", async () => {
  const almacenamiento = crearAlmacenamientoFalso();
  let llamadas = 0;
  const cache = crearCacheLetras({ almacenamiento, ahora: () => 1000, maxEntradas: 50 });

  let resolver;
  const promesaFuente = new Promise((resolve) => { resolver = resolve; });
  const fuente = async () => {
    llamadas += 1;
    return promesaFuente;
  };

  const consulta = { cancion: "Song", artista: "Artist", duracionSegundos: 100 };
  const p1 = cache.obtenerOConsultar(consulta, fuente);
  const p2 = cache.obtenerOConsultar(consulta, fuente);
  // Dejar que la lectura async de storage termine y se ejecute la consulta.
  await new Promise((r) => setTimeout(r, 0));

  assert.equal(llamadas, 1);
  resolver(resultadoOk("misma"));
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.deepEqual(r1, resultadoOk("misma"));
  assert.deepEqual(r2, resultadoOk("misma"));
  assert.equal(llamadas, 1);
});

test("rehidratación: una nueva instancia lee la cache guardada en storage (simula worker reiniciado)", async () => {
  const almacenamiento = crearAlmacenamientoFalso();
  let reloj = 5_000;
  const consulta = { cancion: "Track", artista: "Band", duracionSegundos: 200 };

  const cache1 = crearCacheLetras({ almacenamiento, ahora: () => reloj, maxEntradas: 50 });
  let llamadas = 0;
  await cache1.obtenerOConsultar(consulta, async () => {
    llamadas += 1;
    return resultadoOk("persistida");
  });
  assert.equal(llamadas, 1);

  // "Reinicio" del worker: nueva instancia, sin estado en memoria, mismo storage.
  const cache2 = crearCacheLetras({ almacenamiento, ahora: () => reloj + 1000, maxEntradas: 50 });
  const r2 = await cache2.obtenerOConsultar(consulta, async () => {
    llamadas += 1;
    return resultadoOk("no debería");
  });

  assert.deepEqual(r2, resultadoOk("persistida"));
  assert.equal(llamadas, 1);
});

test("no_encontrada se cachea y no se reintenta antes de expirar su TTL", async () => {
  const almacenamiento = crearAlmacenamientoFalso();
  let reloj = 10_000;
  let llamadas = 0;
  const cache = crearCacheLetras({ almacenamiento, ahora: () => reloj, maxEntradas: 50 });
  const consulta = { cancion: "Nada", artista: "Nadie", duracionSegundos: 120 };
  const fuente = async () => { llamadas += 1; return resultadoNoEncontrada(); };

  const r1 = await cache.obtenerOConsultar(consulta, fuente);
  const r2 = await cache.obtenerOConsultar(consulta, fuente);
  assert.equal(r1.motivo, "no_encontrada");
  assert.equal(r2.motivo, "no_encontrada");
  assert.equal(llamadas, 1);

  // Aún dentro del TTL negativo.
  reloj += TTL_NEGATIVA_MS - 1;
  await cache.obtenerOConsultar(consulta, fuente);
  assert.equal(llamadas, 1);

  // Expira el TTL negativo: debe volver a consultar.
  reloj += 2;
  await cache.obtenerOConsultar(consulta, fuente);
  assert.equal(llamadas, 2);
});

test("la cache no guarda cookies, cuentas ni identificadores de usuario; solo letra, metadatos y timestamps", async () => {
  const almacenamiento = crearAlmacenamientoFalso();
  const cache = crearCacheLetras({ almacenamiento, ahora: () => 99_000, maxEntradas: 50 });
  const consulta = { cancion: "Song", artista: "Artist", duracionSegundos: 100, videoId: "abc123" };

  await cache.obtenerOConsultar(consulta, async () => resultadoOk("texto"));

  const guardado = almacenamiento._leerDatos();
  const textoGuardado = JSON.stringify(guardado).toLowerCase();
  assert.ok(!textoGuardado.includes("cookie"));
  assert.ok(!textoGuardado.includes("cuenta"));
  assert.ok(!textoGuardado.includes("userid"));
  assert.ok(!textoGuardado.includes("user_id"));
  assert.ok(!textoGuardado.includes("email"));

  // Verifica forma esperada: hay entrada con resultado y timestamps.
  const raiz = guardado["letraya_cache_v1"];
  assert.ok(raiz && typeof raiz === "object");
  const entradas = Object.values(raiz.entradas);
  assert.equal(entradas.length, 1);
  const entrada = entradas[0];
  assert.equal(typeof entrada.guardadoEnMs, "number");
  assert.equal(typeof entrada.expiraEnMs, "number");
  assert.equal(entrada.resultado.ok, true);
  assert.equal(entrada.resultado.letra.texto, "texto");
  assert.equal(entrada.firma.cancion, "song");
  assert.equal(entrada.firma.artista, "artist");
});

test("borrar la cache deja el almacenamiento sin entradas de letras", async () => {
  const almacenamiento = crearAlmacenamientoFalso();
  const cache = crearCacheLetras({ almacenamiento, ahora: () => 1000, maxEntradas: 50 });
  await cache.obtenerOConsultar({ cancion: "A", artista: "B", duracionSegundos: 1 }, async () => resultadoOk());
  await cache.obtenerOConsultar({ cancion: "C", artista: "D", duracionSegundos: 2 }, async () => resultadoOk("x"));

  await cache.borrarCache();

  const guardado = almacenamiento._leerDatos();
  const raiz = guardado["letraya_cache_v1"];
  assert.ok(!raiz || Object.keys(raiz.entradas ?? {}).length === 0);
});

test("al superar el límite de entradas se purgan las más antiguas", async () => {
  const almacenamiento = crearAlmacenamientoFalso();
  let reloj = 100;
  const cache = crearCacheLetras({ almacenamiento, ahora: () => reloj, maxEntradas: 2 });

  await cache.obtenerOConsultar({ cancion: "A", artista: "X", duracionSegundos: 1 }, async () => resultadoOk("a"));
  reloj += 1;
  await cache.obtenerOConsultar({ cancion: "B", artista: "X", duracionSegundos: 2 }, async () => resultadoOk("b"));
  reloj += 1;
  await cache.obtenerOConsultar({ cancion: "C", artista: "X", duracionSegundos: 3 }, async () => resultadoOk("c"));

  const raiz = almacenamiento._leerDatos()["letraya_cache_v1"];
  const claves = Object.keys(raiz.entradas);
  assert.equal(claves.length, 2);

  // La más antigua (A) debe haberse purgado; B y C quedan.
  const textos = Object.values(raiz.entradas).map((e) => e.resultado.letra.texto).sort();
  assert.deepEqual(textos, ["b", "c"]);
});

test("un resultado positivo expira según TTL_POSITIVA_MS", async () => {
  const almacenamiento = crearAlmacenamientoFalso();
  let reloj = 1000;
  let llamadas = 0;
  const cache = crearCacheLetras({ almacenamiento, ahora: () => reloj, maxEntradas: 50 });
  const consulta = { cancion: "Song", artista: "Art", duracionSegundos: 10 };
  const fuente = async () => { llamadas += 1; return resultadoOk("ok"); };

  await cache.obtenerOConsultar(consulta, fuente);
  reloj += TTL_POSITIVA_MS - 1;
  await cache.obtenerOConsultar(consulta, fuente);
  assert.equal(llamadas, 1);

  reloj += 2;
  await cache.obtenerOConsultar(consulta, fuente);
  assert.equal(llamadas, 2);
});
