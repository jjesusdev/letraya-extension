/**
 * Pruebas del mapeador LRCLIB -> contrato LetraYa.
 * Se ejecutan sin red: usan fixtures JSON.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import { mapearRegistroLrclib } from "../../extension/src/background/adaptadores/lrclib/lrclib-mapeador.js";

async function cargarFixture(nombre) {
  const url = new URL(`../fixtures/lrclib/${nombre}`, import.meta.url);
  return JSON.parse(await readFile(url, "utf8"));
}

test("mapea un registro sincronizado de LRCLIB al contrato LetraYa", async () => {
  const registro = await cargarFixture("get-i-want-to-hold-your-hand.json");

  const letra = mapearRegistroLrclib(registro);

  assert.equal(letra.fuente, "lrclib");
  assert.equal(letra.idFuente, "13865");
  assert.equal(letra.urlFuente, "https://lrclib.net/tracks/13865");
  assert.equal(letra.instrumental, false);
  assert.equal(letra.sincronizada, true);
  assert.equal(typeof letra.texto, "string");
  assert.ok(letra.texto.includes("I think you'll understand"));
  assert.equal(letra.idioma, null);
  assert.deepEqual(letra.atribucion, {
    texto: "Letra: LRCLIB",
    url: "https://lrclib.net/tracks/13865",
  });
  assert.equal(letra.duracionSegundosResuelta, 147);

  assert.ok(Array.isArray(letra.lineas));
  assert.ok(letra.lineas.length > 5);
  const primeras = letra.lineas.slice(0, 3);
  assert.deepEqual(
    primeras.map((l) => ({ inicioMs: l.inicioMs, texto: l.texto })),
    [
      { inicioMs: 7120, texto: "Oh yeah, I'll tell you somethin'" },
      { inicioMs: 11400, texto: "I think you'll understand" },
      { inicioMs: 13910, texto: "When I say that somethin'" },
    ],
  );
  for (let i = 1; i < letra.lineas.length; i++) {
    assert.ok(
      letra.lineas[i].inicioMs >= letra.lineas[i - 1].inicioMs,
      `inicioMs no creciente en índice ${i}`,
    );
  }
});

test("si no hay syncedLyrics usable, devuelve letra no sincronizada sin lineas", async () => {
  const registro = await cargarFixture("get-i-want-to-hold-your-hand.json");
  const sinSync = { ...registro, syncedLyrics: "", plainLyrics: "Hola mundo\nSegunda línea" };

  const letra = mapearRegistroLrclib(sinSync);

  assert.equal(letra.sincronizada, false);
  assert.equal(letra.lineas, undefined);
  assert.equal(letra.texto, "Hola mundo\nSegunda línea");
});

test("si syncedLyrics está presente pero no parsea, no rompe y marca no sincronizada", async () => {
  const registro = await cargarFixture("get-i-want-to-hold-your-hand.json");
  const roto = { ...registro, syncedLyrics: "esto no es lrc", plainLyrics: "Texto plano" };

  const letra = mapearRegistroLrclib(roto);

  assert.equal(letra.sincronizada, false);
  assert.equal(letra.lineas, undefined);
  assert.equal(letra.texto, "Texto plano");
});

test("preserva el idioma cuando LRCLIB lo entrega", async () => {
  const registro = await cargarFixture("get-i-want-to-hold-your-hand.json");
  const enEspanol = { ...registro, lang: "es" };

  const letra = mapearRegistroLrclib(enEspanol);

  assert.equal(letra.idioma, "es");
});

