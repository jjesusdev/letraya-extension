/**
 * Pruebas del emparejador estricto (dominio puro, sin red).
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import {
  elegirMejorCandidato,
  puntuarCandidato,
  UMBRAL_ACEPTACION,
} from "../../extension/src/background/dominio/emparejador.js";

async function cargarNegativos() {
  const url = new URL("../fixtures/matching/negativos.json", import.meta.url);
  return JSON.parse(await readFile(url, "utf8"));
}

test("el umbral de aceptación está definido en un solo lugar y es explícito", () => {
  assert.equal(typeof UMBRAL_ACEPTACION, "number");
  assert.ok(UMBRAL_ACEPTACION >= 0.7 && UMBRAL_ACEPTACION <= 0.95);
});

test("set negativo: ningún caso produce match (0 falsos positivos)", async () => {
  const casos = await cargarNegativos();
  assert.ok(casos.length >= 10);

  for (const caso of casos) {
    const decision = elegirMejorCandidato(caso.consulta, [caso.candidato]);
    assert.equal(
      decision.motivo,
      "no_encontrada",
      `Falso positivo en caso "${caso.nombre}": ${JSON.stringify(decision)}`,
    );
  }
});

test("acepta match exacto cuando título/artista/duración coinciden", () => {
  const decision = elegirMejorCandidato(
    { cancion: "Yellow", artista: "Coldplay", duracionSegundos: 273 },
    [{ trackName: "Yellow", artistName: "Coldplay", duration: 273, instrumental: false, id: 10 }],
  );
  assert.equal(decision.candidato?.id, 10);
  assert.equal(decision.motivo, undefined);
});

test("cambiar solo la duración en ±1 s no cambia el resultado; ±20 s sí puede descartar", () => {
  const base = { cancion: "Yellow", artista: "Coldplay", duracionSegundos: 273 };
  const candidato = { trackName: "Yellow", artistName: "Coldplay", duration: 273, instrumental: false, id: 10 };

  const cercaMas = elegirMejorCandidato({ ...base, duracionSegundos: 274 }, [candidato]);
  const cercaMenos = elegirMejorCandidato({ ...base, duracionSegundos: 272 }, [candidato]);
  const lejos = elegirMejorCandidato({ ...base, duracionSegundos: 293 }, [{ ...candidato, duration: 273 }]);

  assert.equal(cercaMas.candidato?.id, 10);
  assert.equal(cercaMenos.candidato?.id, 10);

  const puntajeCerca = puntuarCandidato(base, { ...candidato, duration: 272 }).puntaje;
  const puntajeLejos = puntuarCandidato(base, { ...candidato, duration: 293 }).puntaje;
  assert.ok(puntajeCerca > puntajeLejos);
  // ±20 s de diferencia fuerte: no debe aceptarse como match confiable.
  const decisionLejos = elegirMejorCandidato(
    { cancion: "Yellow", artista: "Coldplay", duracionSegundos: 273 },
    [{ trackName: "Yellow", artistName: "Coldplay", duration: 293, instrumental: false, id: 10 }],
  );
  assert.equal(decisionLejos.motivo, "no_encontrada");
});

test("diferencia de duración de 0-2 s no penaliza; >5 s penaliza", () => {
  const consulta = { cancion: "Hello", artista: "Adele", duracionSegundos: 295 };
  const exacto = puntuarCandidato(consulta, { trackName: "Hello", artistName: "Adele", duration: 295 });
  const dosSeg = puntuarCandidato(consulta, { trackName: "Hello", artistName: "Adele", duration: 297 });
  const seisSeg = puntuarCandidato(consulta, { trackName: "Hello", artistName: "Adele", duration: 301 });
  const veinteSeg = puntuarCandidato(consulta, { trackName: "Hello", artistName: "Adele", duration: 315 });

  assert.equal(exacto.puntaje, dosSeg.puntaje);
  assert.ok(dosSeg.puntaje > seisSeg.puntaje);
  assert.ok(seisSeg.puntaje > veinteSeg.puntaje);
});
