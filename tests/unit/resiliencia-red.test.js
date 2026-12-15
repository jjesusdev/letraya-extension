/**
 * Pruebas de resiliencia de red: Retry-After, backoff, cortacircuitos.
 * Sin red real.
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  crearResilienciaRed,
  calcularBackoffMs,
  leerRetryAfterMs,
} from "../../extension/src/background/dominio/resiliencia-red.js";

function almacenamientoFalso(estadoInicial = {}) {
  let datos = { ...estadoInicial };
  return {
    async obtener(clave) {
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
    _leerDatos() { return structuredClone(datos); },
  };
}

test("leerRetryAfterMs lee segundos y devuelve ms (±1000 en uso)", () => {
  assert.equal(leerRetryAfterMs("60", 0), 60000);
  assert.equal(leerRetryAfterMs("1", 0), 1000);
  assert.equal(leerRetryAfterMs(null, 0), null);
  assert.equal(leerRetryAfterMs("abc", 0), null);
});

test("429 con Retry-After: 60 devuelve limite y reintentarEnMs=60000", async () => {
  const almacenamiento = almacenamientoFalso();
  let reloj = 10_000;
  let llamadas = 0;
  const resiliencia = crearResilienciaRed({ almacenamiento, ahora: () => reloj, maxFallos: 3 });

  const resultado = await resiliencia.ejecutar(async () => {
    llamadas += 1;
    return { ok: false, motivo: "limite", reintentarEnMs: 60000 };
  });

  assert.equal(resultado.ok, false);
  assert.equal(resultado.motivo, "limite");
  assert.equal(resultado.reintentarEnMs, 60000);
  assert.equal(llamadas, 1);
});

test("no hace nueva petición antes de expirar Retry-After (cortacircuitos por limite)", async () => {
  const almacenamiento = almacenamientoFalso();
  let reloj = 10_000;
  let llamadas = 0;
  const resiliencia = crearResilienciaRed({ almacenamiento, ahora: () => reloj, maxFallos: 3 });

  await resiliencia.ejecutar(async () => {
    llamadas += 1;
    return { ok: false, motivo: "limite", reintentarEnMs: 60000 };
  });
  assert.equal(llamadas, 1);

  // Antes de expirar
  reloj += 59_000;
  const bloqueado = await resiliencia.ejecutar(async () => {
    llamadas += 1;
    return { ok: true, letra: { texto: "no debería" } };
  });
  assert.equal(llamadas, 1);
  assert.equal(bloqueado.ok, false);
  assert.equal(bloqueado.motivo, "limite");
  assert.ok(bloqueado.reintentarEnMs > 0);
  assert.ok(bloqueado.reintentarEnMs <= 1000);

  // Al expirar
  reloj += 1_001;
  const despues = await resiliencia.ejecutar(async () => {
    llamadas += 1;
    return { ok: true, letra: { texto: "ok" } };
  });
  assert.equal(llamadas, 2);
  assert.equal(despues.ok, true);
});

test("un fallo aislado se reintenta y no abre el cortacircuitos", async () => {
  const almacenamiento = almacenamientoFalso();
  let reloj = 0;
  let llamadas = 0;
  const resiliencia = crearResilienciaRed({
    almacenamiento,
    ahora: () => reloj,
    maxFallos: 3,
    maxReintentos: 2,
    dormir: async (ms) => { reloj += ms; },
    aleatorio: () => 0, // jitter determinista
  });

  const resultado = await resiliencia.ejecutar(async () => {
    llamadas += 1;
    if (llamadas === 1) return { ok: false, motivo: "sin_conexion" };
    return { ok: true, letra: { texto: "bien" } };
  });

  assert.equal(resultado.ok, true);
  assert.equal(llamadas, 2); // 1 fallo + 1 reintento

  // No debe quedar abierto el cortacircuitos
  const estado = await resiliencia.leerEstado();
  assert.equal(estado.abiertoHastaMs, 0);
  assert.equal(estado.fallosConsecutivos, 0);
});

test("tras N fallos seguidos abre cortacircuitos y deja de llamar; luego expira", async () => {
  const almacenamiento = almacenamientoFalso();
  let reloj = 1_000;
  let llamadas = 0;
  const N = 3;
  const resiliencia = crearResilienciaRed({
    almacenamiento,
    ahora: () => reloj,
    maxFallos: N,
    maxReintentos: 0, // sin reintentos para contar fallos claros
    ventanaCortacircuitosMs: 30_000,
  });

  for (let i = 0; i < N; i++) {
    const r = await resiliencia.ejecutar(async () => {
      llamadas += 1;
      return { ok: false, motivo: "error" };
    });
    assert.equal(r.ok, false);
  }
  assert.equal(llamadas, N);

  // Circuito abierto: no debe llamar.
  const bloqueado = await resiliencia.ejecutar(async () => {
    llamadas += 1;
    return { ok: true, letra: { texto: "no" } };
  });
  assert.equal(llamadas, N);
  assert.equal(bloqueado.ok, false);
  assert.equal(bloqueado.motivo, "limite");
  assert.ok(bloqueado.reintentarEnMs > 0);
  assert.ok(bloqueado.reintentarEnMs <= 30_000);

  // Expira ventana
  reloj += 30_001;
  const despues = await resiliencia.ejecutar(async () => {
    llamadas += 1;
    return { ok: true, letra: { texto: "vuelve" } };
  });
  assert.equal(llamadas, N + 1);
  assert.equal(despues.ok, true);
});

test("el estado del cortacircuitos se conserva al rehidratar (nueva instancia, mismo storage)", async () => {
  const almacenamiento = almacenamientoFalso();
  let reloj = 5_000;
  const opts = { almacenamiento, ahora: () => reloj, maxFallos: 2, maxReintentos: 0, ventanaCortacircuitosMs: 60_000 };

  const r1 = crearResilienciaRed(opts);
  await r1.ejecutar(async () => ({ ok: false, motivo: "error" }));
  await r1.ejecutar(async () => ({ ok: false, motivo: "error" }));

  // Simula suspensión/reinicio: nueva instancia.
  let llamadas = 0;
  const r2 = crearResilienciaRed(opts);
  const bloqueado = await r2.ejecutar(async () => { llamadas += 1; return { ok: true, letra: { texto: "x" } }; });
  assert.equal(llamadas, 0);
  assert.equal(bloqueado.ok, false);
  assert.equal(bloqueado.motivo, "limite");
});

test("backoff exponencial con jitter es determinista con aleatorio inyectado", () => {
  // base 500ms: intento 0 => 500..1000 con jitter 0..1
  const a = calcularBackoffMs(0, { baseMs: 500, maxMs: 8000, aleatorio: () => 0 });
  const b = calcularBackoffMs(0, { baseMs: 500, maxMs: 8000, aleatorio: () => 1 });
  const c = calcularBackoffMs(2, { baseMs: 500, maxMs: 8000, aleatorio: () => 0 });
  assert.equal(a, 500);
  assert.equal(b, 1000);
  assert.equal(c, 2000); // 500 * 2^2
  assert.ok(b >= a);
});

test("éxito tras fallo transitorio no abre cortacircuitos (503 -> éxito)", async () => {
  const almacenamiento = almacenamientoFalso();
  let reloj = 0;
  let llamadas = 0;
  const resiliencia = crearResilienciaRed({
    almacenamiento,
    ahora: () => reloj,
    maxFallos: 3,
    maxReintentos: 2,
    dormir: async (ms) => { reloj += ms; },
    aleatorio: () => 0,
  });

  const resultado = await resiliencia.ejecutar(async () => {
    llamadas += 1;
    if (llamadas === 1) return { ok: false, motivo: "limite", reintentarEnMs: 0 }; // 503 tratado como limite sin Retry-After
    return { ok: true, letra: { texto: "ok" } };
  });

  assert.equal(resultado.ok, true);
  assert.equal(llamadas, 2);
  const estado = await resiliencia.leerEstado();
  assert.equal(estado.abiertoHastaMs, 0);
});
