/**
 * Pruebas del panel de letra (DOM simulado, sin red).
 */
import test from "node:test";
import assert from "node:assert/strict";

import { crearPanelLetra } from "../../extension/src/content/panel/panel-letra.js";

function crearDocumentoFalso() {
  class Nodo {
    constructor(nombre) {
      this.nombre = nombre;
      this.children = [];
      this.parentNode = null;
      this.attributes = {};
      this.className = "";
      this.textContent = "";
      this.hidden = false;
      this.id = "";
      this.style = {};
      this.href = "";
      this.target = "";
      this.rel = "";
      this.onclick = null;
      this._listeners = {};
      this.dataset = {};
      this.innerHTMLSet = "";
    }
    setAttribute(k, v) { this.attributes[k] = String(v); if (k === "id") this.id = String(v); if (k === "class") this.className = String(v); }
    getAttribute(k) { return this.attributes[k]; }
    appendChild(hijo) { hijo.parentNode = this; this.children.push(hijo); return hijo; }
    remove() { if (!this.parentNode) return; this.parentNode.children = this.parentNode.children.filter((c) => c !== this); this.parentNode = null; }
    querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; }
    querySelectorAll(sel) {
      const out = [];
      const match = (n) => {
        if (sel.startsWith("#")) return n.id === sel.slice(1);
        if (sel.startsWith(".")) return (n.className || "").split(/\s+/).includes(sel.slice(1));
        if (sel.startsWith("[")) {
          const m = sel.match(/^\[data-([a-z-]+)="([^"]+)"\]$/);
          if (m) return n.dataset[m[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase())] === m[2] || n.attributes[`data-${m[1]}`] === m[2];
          const m2 = sel.match(/^\[([a-z-]+)\]$/);
          if (m2) return n.attributes[m2[1]] !== undefined;
        }
        return n.nombre === sel;
      };
      const walk = (n) => {
        for (const c of n.children) { if (match(c)) out.push(c); walk(c); }
      };
      walk(this);
      return out;
    }
    addEventListener(tipo, fn) { (this._listeners[tipo] ??= []).push(fn); }
    dispatchEvent(ev) { for (const fn of this._listeners[ev.type] ?? []) fn(ev); }
    set innerHTML(v) { this.innerHTMLSet = v; this.children = []; this.textContent = ""; }
    get innerHTML() { return this.innerHTMLSet; }
  }
  class Documento extends Nodo {
    constructor() { super("#document"); this.body = new Nodo("body"); this.children = [this.body]; this.body.parentNode = this; }
    createElement(nombre) { return new Nodo(nombre); }
    getElementById(id) { return this.querySelector(`#${id}`); }
  }
  return new Documento();
}

function crearStorageFalso() {
  const datos = {};
  return {
    async obtener(clave) { return { [clave]: datos[clave] }; },
    async guardar(obj) { Object.assign(datos, obj); },
    _datos: datos,
  };
}

test("muestra estado cargando", async () => {
  const doc = crearDocumentoFalso();
  const panel = crearPanelLetra({ documento: doc, almacenamiento: crearStorageFalso() });
  panel.montar();
  panel.mostrarCargando();
  const estado = doc.querySelector('[data-estado="cargando"]');
  assert.ok(estado);
  assert.ok(estado.textContent.toLowerCase().includes("cargando"));
});

test("con ok:true muestra texto y atribución con enlace correcto", async () => {
  const doc = crearDocumentoFalso();
  const panel = crearPanelLetra({ documento: doc, almacenamiento: crearStorageFalso() });
  panel.montar();
  panel.mostrarResultado({
    ok: true,
    letra: {
      texto: "Hola mundo\nSegunda linea",
      idioma: "es",
      fuente: "lrclib",
      sincronizada: false,
      instrumental: false,
      atribucion: { texto: "Letra: LRCLIB", url: "https://lrclib.net/api/get/123" },
    },
  });

  const texto = doc.querySelector('[data-letraya="texto"]');
  assert.ok(texto);
  assert.ok(texto.textContent.includes("Hola mundo"));
  assert.ok(texto.textContent.includes("Segunda linea"));

  const atribDiv = doc.querySelector(".letraya-atribucion");
  const enlace = doc.querySelector("a");
  assert.ok(enlace);
  assert.equal(enlace.attributes.href, "https://lrclib.net/api/get/123");
  assert.ok(enlace.textContent.includes("Ver fuente"));
  // El texto de atribución debe mencionar LRCLIB.
  const textos = atribDiv.querySelectorAll("span").map((n) => n.textContent).join(" ");
  assert.ok(textos.includes("LRCLIB"));
});

test("con no_encontrada muestra mensaje claro y ningún texto de letra", async () => {
  const doc = crearDocumentoFalso();
  const panel = crearPanelLetra({ documento: doc, almacenamiento: crearStorageFalso() });
  panel.montar();
  panel.mostrarResultado({ ok: false, motivo: "no_encontrada" });

  const estado = doc.querySelector('[data-estado="no_encontrada"]');
  assert.ok(estado);
  assert.ok(estado.textContent.toLowerCase().includes("no encontramos"));
  assert.equal(doc.querySelector('[data-letraya="texto"]'), null);
});

test("con sin_conexion muestra mensaje y opción de reintentar", async () => {
  const doc = crearDocumentoFalso();
  let reintentos = 0;
  const panel = crearPanelLetra({ documento: doc, almacenamiento: crearStorageFalso(), onReintentar: () => { reintentos += 1; } });
  panel.montar();
  panel.mostrarResultado({ ok: false, motivo: "sin_conexion" });

  const estado = doc.querySelector('[data-estado="sin_conexion"]');
  assert.ok(estado);
  const boton = doc.querySelector('[data-accion="reintentar"]');
  assert.ok(boton);
  boton.onclick();
  assert.equal(reintentos, 1);
});

test("cerrar y abrir recuerda preferencia", async () => {
  const storage = crearStorageFalso();
  const doc1 = crearDocumentoFalso();
  const panel1 = crearPanelLetra({ documento: doc1, almacenamiento: storage });
  await panel1.montar();
  panel1.cerrar();
  assert.equal(storage._datos["letraya_panel_abierto"], false);

  const doc2 = crearDocumentoFalso();
  const panel2 = crearPanelLetra({ documento: doc2, almacenamiento: storage });
  await panel2.montar();
  const contenedor = doc2.querySelector("#letraya-panel");
  assert.ok(contenedor);
  assert.equal(contenedor.hidden, true);
});
