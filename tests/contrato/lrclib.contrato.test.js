/**
 * Prueba de contrato contra la API real de LRCLIB.
 * Se salta por defecto. Para ejecutarla:
 *   RUN_CONTRACT_TESTS=1 node --test tests/contrato/lrclib.contrato.test.js
 *
 * No imprime la letra completa (copyright); solo metadatos.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { crearFuenteLrclib } from "../../extension/src/background/adaptadores/lrclib/lrclib-fuente.js";

const debeCorrer = process.env.RUN_CONTRACT_TESTS === "1";

test(
  "contrato real: I Want to Hold Your Hand / The Beatles devuelve letra de LRCLIB",
  { skip: !debeCorrer ? "Definir RUN_CONTRACT_TESTS=1 para ejecutar" : false },
  async () => {
    const fuente = crearFuenteLrclib();
    const resultado = await fuente.obtener({
      cancion: "I Want to Hold Your Hand",
      artista: "The Beatles",
      duracionSegundos: 145,
    });

    assert.equal(resultado.ok, true);
    const { letra } = resultado;
    assert.equal(letra.fuente, "lrclib");
    assert.equal(typeof letra.idFuente, "string");
    assert.ok(letra.idFuente.length > 0);
    assert.equal(typeof letra.texto, "string");
    assert.ok(letra.texto.length > 0);
    assert.equal(typeof letra.sincronizada, "boolean");
    assert.equal(typeof letra.duracionSegundosResuelta, "number");
    assert.equal(letra.atribucion?.texto, "Letra: LRCLIB");
    assert.ok(letra.atribucion?.url?.includes("lrclib.net"));

    // Evidencia segura (sin letra completa).
    console.log(
      JSON.stringify({
        ok: resultado.ok,
        fuente: letra.fuente,
        idFuente: letra.idFuente,
        idioma: letra.idioma,
        sincronizada: letra.sincronizada,
        duracionSegundosResuelta: letra.duracionSegundosResuelta,
        longitudTexto: letra.texto.length,
        primerasPalabras: letra.texto.slice(0, 40),
        atribucion: letra.atribucion,
      }),
    );
  },
);
