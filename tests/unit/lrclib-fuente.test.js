/**
 * Pruebas del adaptador LRCLIB (cliente + mapeo) con fetch simulado.
 * Sin red real.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import { crearFuenteLrclib } from "../../extension/src/background/adaptadores/lrclib/lrclib-fuente.js";

async function cargarFixture(nombre) {
  const url = new URL(`../fixtures/lrclib/${nombre}`, import.meta.url);
  return JSON.parse(await readFile(url, "utf8"));
}

function respuestaJson(status, cuerpo) {
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: new Headers({ "content-type": "application/json" }),
    async json() {
      return cuerpo;
    },
    async text() {
      return JSON.stringify(cuerpo);
    },
  };
}

test("consulta exacta devuelve ResultadoLetra ok con campos del contrato", async () => {
  const registro = await cargarFixture("get-i-want-to-hold-your-hand.json");
  const llamadas = [];
  const fetchMock = async (url) => {
    llamadas.push(String(url));
    return respuestaJson(200, registro);
  };

  const fuente = crearFuenteLrclib({ fetchImpl: fetchMock });
  const resultado = await fuente.obtener({
    cancion: "I Want to Hold Your Hand",
    artista: "The Beatles",
    duracionSegundos: 145,
  });

  assert.equal(resultado.ok, true);
  assert.equal(resultado.letra.fuente, "lrclib");
  assert.equal(resultado.letra.idFuente, "13865");
  assert.equal(resultado.letra.sincronizada, true);
  assert.ok(resultado.letra.texto.length > 0);
  assert.equal(resultado.letra.duracionSegundosResuelta, 147);
  assert.equal(resultado.letra.atribucion.url, "https://lrclib.net/tracks/13865");

  assert.equal(llamadas.length, 1);
  assert.ok(llamadas[0].startsWith("https://lrclib.net/api/get?"));
  assert.ok(llamadas[0].includes("track_name=I+Want+to+Hold+Your+Hand"));
  assert.ok(llamadas[0].includes("artist_name=The+Beatles"));
});

test("si /get responde 404, hace /search y devuelve no_encontrada con candidatos", async () => {
  const registro = await cargarFixture("get-i-want-to-hold-your-hand.json");
  const llamadas = [];
  const fetchMock = async (url) => {
    const u = String(url);
    llamadas.push(u);
    if (u.includes("/api/get?")) return respuestaJson(404, { message: "Not found" });
    if (u.includes("/api/search?")) return respuestaJson(200, [registro]);
    return respuestaJson(500, { message: "inesperado" });
  };

  const fuente = crearFuenteLrclib({ fetchImpl: fetchMock });
  const resultado = await fuente.obtener({
    cancion: "Canción Inventada XYZ",
    artista: "Artista Inexistente",
  });

  assert.equal(resultado.ok, false);
  assert.equal(resultado.motivo, "no_encontrada");
  assert.ok(Array.isArray(resultado.candidatos));
  assert.equal(resultado.candidatos.length, 1);
  assert.equal(resultado.candidatos[0].fuente, "lrclib");
  assert.equal(resultado.candidatos[0].idFuente, "13865");
  // /get + /search (y puede haber un reintento extra de b?squeda normalizada)
  assert.ok(llamadas.length >= 2);
  assert.ok(llamadas[0].includes("/api/get?"));
  assert.ok(llamadas.some((u) => u.includes("/api/search?")));
  assert.ok(llamadas.every((u) => u.startsWith("https://lrclib.net/")));
});

test("si no hay coincidencia ni candidatos, devuelve no_encontrada sin excepción", async () => {
  const fetchMock = async (url) => {
    const u = String(url);
    if (u.includes("/api/get?")) return respuestaJson(404, { message: "Not found" });
    if (u.includes("/api/search?")) return respuestaJson(200, []);
    return respuestaJson(500, {});
  };

  const fuente = crearFuenteLrclib({ fetchImpl: fetchMock });
  const resultado = await fuente.obtener({ cancion: "Nada", artista: "Nadie" });

  assert.deepEqual(resultado, { ok: false, motivo: "no_encontrada", candidatos: [] });
});

test("error de red devuelve motivo sin_conexion sin lanzar excepción", async () => {
  const fetchMock = async () => {
    throw new Error("fallo de red");
  };

  const fuente = crearFuenteLrclib({ fetchImpl: fetchMock });
  const resultado = await fuente.obtener({ cancion: "Algo", artista: "Alguien" });

  assert.equal(resultado.ok, false);
  assert.equal(resultado.motivo, "sin_conexion");
});

test("no hace peticiones a dominios distintos de lrclib.net", async () => {
  const vistos = [];
  const fetchMock = async (url) => {
    vistos.push(new URL(String(url)).origin);
    return respuestaJson(404, {});
  };
  const fuente = crearFuenteLrclib({ fetchImpl: fetchMock });
  await fuente.obtener({ cancion: "X", artista: "Y" });
  await fuente.obtener({ cancion: "A", artista: "B" });

  assert.ok(vistos.length > 0);
  for (const origen of vistos) {
    assert.equal(origen, "https://lrclib.net");
  }
});

