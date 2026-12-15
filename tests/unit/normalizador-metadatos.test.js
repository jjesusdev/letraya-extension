/**
 * Pruebas de normalización de metadatos de YouTube (dominio puro, sin red/DOM).
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import { normalizarMetadatos } from "../../extension/src/background/dominio/normalizador-metadatos.js";

async function cargarFixture() {
  const url = new URL("../fixtures/matching/titulos-youtube.json", import.meta.url);
  return JSON.parse(await readFile(url, "utf8"));
}

test("normaliza al menos 15 títulos reales de YouTube al título/artista esperado", async () => {
  const casos = await cargarFixture();
  assert.ok(casos.length >= 15);

  for (const caso of casos) {
    const resultado = normalizarMetadatos({
      titulo: caso.titulo,
      canal: caso.canal,
      duracionSegundos: caso.duracionSegundos,
      videoId: "vid",
    });

    assert.equal(resultado.cancion, caso.esperado.cancion, `canción mal normalizada para: ${caso.titulo}`);
    assert.equal(resultado.artista, caso.esperado.artista, `artista mal normalizado para: ${caso.titulo}`);
  }
});

test("detecta variante declarada y la conserva como metadato", () => {
  const r = normalizarMetadatos({
    titulo: "Song Name (Live at Wembley) [Official Video]",
    canal: "ArtistVEVO",
    duracionSegundos: 300,
  });
  assert.equal(r.cancion, "Song Name");
  assert.equal(r.artista, "Artist");
  assert.equal(r.variante, "live");
});

test("quita adornos comunes sin romper el título base", () => {
  const r = normalizarMetadatos({
    titulo: "Track (Official Music Video) (Lyrics) HD 4K",
    canal: "Some Artist - Topic",
    duracionSegundos: 200,
  });
  assert.equal(r.cancion, "Track");
  assert.equal(r.artista, "Some Artist");
  assert.equal(r.variante, null);
});
