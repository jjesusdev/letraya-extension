/**
 * Pruebas del generador de pseudo-inglés (sin red).
 * Cubre: set dorado 20 líneas, determinismo, desactivado por idioma, texto vacío.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import {
  generarPseudoIngles,
  puedeGenerarPseudoIngles,
  AVISO_GENERADO,
} from "../../extension/src/pseudo-ingles/generador-pseudo-ingles.js";

async function cargarSetDorado() {
  const url = new URL("../golden/pseudo-ingles.json", import.meta.url);
  return JSON.parse(await readFile(url, "utf8"));
}

test("puedeGenerarPseudoIngles solo para idioma en (o forzado por llamador)", () => {
  assert.equal(puedeGenerarPseudoIngles("en"), true);
  assert.equal(puedeGenerarPseudoIngles("EN"), true);
  assert.equal(puedeGenerarPseudoIngles({ idioma: "en" }), true);
  assert.equal(puedeGenerarPseudoIngles("es"), false);
  assert.equal(puedeGenerarPseudoIngles("ja"), false);
  assert.equal(puedeGenerarPseudoIngles("ko"), false);
  assert.equal(puedeGenerarPseudoIngles(null), false);
  assert.equal(puedeGenerarPseudoIngles(undefined), false);
});

test("set dorado: 20 líneas producen la salida esperada", async () => {
  const dorado = await cargarSetDorado();
  assert.equal(Array.isArray(dorado.casos), true);
  assert.equal(dorado.casos.length, 20);

  for (const caso of dorado.casos) {
    const resultado = generarPseudoIngles(caso.entrada, { idioma: "en" });
    assert.equal(resultado.generado, true, `Caso ${caso.id} no generó salida`);
    assert.equal(resultado.idioma, "en");
    assert.equal(resultado.aviso, AVISO_GENERADO);
    assert.equal(
      resultado.texto,
      caso.esperado,
      `Caso ${caso.id} ("${caso.entrada}") no coincide`,
    );
  }
});

test("es determinista: misma entrada produce exactamente la misma salida", async () => {
  const dorado = await cargarSetDorado();
  for (const caso of dorado.casos) {
    const a = generarPseudoIngles(caso.entrada, { idioma: "en" });
    const b = generarPseudoIngles(caso.entrada, { idioma: "en" });
    assert.deepEqual(a, b);
  }
});

test("con idioma es, ja o ko no genera salida y queda desactivado", () => {
  const entrada = "I love you";
  for (const idioma of ["es", "ja", "ko"]) {
    const resultado = generarPseudoIngles(entrada, { idioma });
    assert.deepEqual(resultado, {
      texto: null,
      generado: false,
      idioma,
      motivo: "idioma_no_soportado",
    });
  }
});

test("con idioma en pero texto vacío no genera", () => {
  const resultado = generarPseudoIngles("   ", { idioma: "en" });
  assert.equal(resultado.generado, false);
  assert.equal(resultado.motivo, "texto_vacio");
});

test("con forzar=true permite generar aunque el idioma no sea en (uso explícito)", () => {
  const resultado = generarPseudoIngles("hello", { idioma: "es", forzar: true });
  assert.equal(resultado.generado, true);
  assert.equal(resultado.texto, "jelóu");
});

test("conserva saltos de línea y puntuación", () => {
  const resultado = generarPseudoIngles("Hello, world!\nI love you.", { idioma: "en" });
  assert.equal(resultado.generado, true);
  assert.equal(resultado.texto, "Jelóu, uérld!\nAi lov iu.");
});
