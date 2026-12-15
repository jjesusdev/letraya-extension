/**
 * Panel de letra para YouTube (UI pura).
 * - No hace fetch ni conoce LRCLIB.
 * - Recibe ResultadoLetra ya resuelto.
 * - Se monta en el DOM proporcionado (inyectable para pruebas).
 */

const CLAVE_PANEL_ABIERTO = "letraya_panel_abierto";

const ESTILOS = `
#letraya-panel{font-family:Roboto,Arial,sans-serif;font-size:14px;line-height:1.5;border:1px solid #e5e5e5;border-radius:12px;padding:12px;margin:12px 0;background:#fff;color:#0f0f0f;max-height:60vh;overflow:auto}
#letraya-panel[data-oculto="true"]{display:none}
#letraya-panel .letraya-cabecera{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}
#letraya-panel .letraya-titulo{font-weight:600;font-size:14px;margin:0}
#letraya-panel .letraya-boton{border:1px solid #ccc;background:#f8f8f8;border-radius:16px;padding:4px 10px;cursor:pointer;font-size:12px}
#letraya-panel .letraya-estado{color:#606060;padding:8px 0}
#letraya-panel .letraya-texto{white-space:pre-wrap;margin:8px 0}
#letraya-panel .letraya-atribucion{font-size:12px;color:#606060;margin-top:10px}
#letraya-panel .letraya-atribucion a{color:#065fd4}
#letraya-panel .letraya-aviso{font-size:11px;color:#909090;margin-top:6px}
`;

function textoSeguro(valor) {
  return typeof valor === "string" ? valor : "";
}

function crearNodo(documento, nombre, attrs = {}, texto = "") {
  const n = documento.createElement(nombre);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "className") n.className = v;
    else n.setAttribute(k, v);
  }
  if (texto) n.textContent = texto;
  return n;
}

/**
 * @param {{
 *   documento: Document,
 *   contenedor?: HTMLElement | null,
 *   almacenamiento?: { obtener: Function, guardar: Function },
 *   onReintentar?: () => void,
 * }} opciones
 */
export function crearPanelLetra(opciones) {
  const { documento } = opciones;
  const almacenamiento = opciones.almacenamiento ?? {
    async obtener() { return {}; },
    async guardar() {},
  };
  const onReintentar = opciones.onReintentar ?? (() => {});

  let raiz = null;
  let cuerpo = null;
  let abierto = true;

  async function leerPreferencia() {
    try {
      const r = await almacenamiento.obtener(CLAVE_PANEL_ABIERTO);
      if (typeof r?.[CLAVE_PANEL_ABIERTO] === "boolean") return r[CLAVE_PANEL_ABIERTO];
    } catch {
      // sin storage: usar valor por defecto
    }
    return true;
  }

  async function guardarPreferencia(valor) {
    try {
      await almacenamiento.guardar({ [CLAVE_PANEL_ABIERTO]: valor });
    } catch {
      // no bloquear UI por fallo de storage
    }
  }

  function asegurarEstilos() {
    if (!documento.head) return;
    if (documento.getElementById && documento.getElementById("letraya-panel-estilos")) return;
    const style = crearNodo(documento, "style", { id: "letraya-panel-estilos" });
    style.textContent = ESTILOS;
    documento.head.appendChild(style);
  }

  function resolverContenedor() {
    if (opciones.contenedor) return opciones.contenedor;
    const yt = documento.querySelector?.("#secondary-inner") ||
      documento.querySelector?.("#secondary") ||
      documento.querySelector?.("#below");
    if (yt) return yt;
    const href = String(globalThis.location?.href ?? "");
    // En YouTube watch esperamos a que el contenedor aparezca; en otros contextos usamos body.
    if (href.includes("youtube.com/watch")) return null;
    return documento.body || null;
  }

  async function esperarContenedor(intentos = 20, esperaMs = 500) {
    for (let i = 0; i < intentos; i++) {
      await new Promise((r) => setTimeout(r, esperaMs));
      const yt = documento.querySelector?.("#secondary-inner") ||
        documento.querySelector?.("#secondary") ||
        documento.querySelector?.("#below");
      if (yt) return yt;
    }
    return documento.querySelector?.("#secondary") || documento.querySelector?.("#below") || documento.body || null;
  }

  function limpiarCuerpo() {
    if (!cuerpo) return;
    cuerpo.innerHTML = "";
  }

  function renderEstado(tipo, mensaje, conReintentar = false) {
    limpiarCuerpo();
    const estado = crearNodo(documento, "div", { className: "letraya-estado", "data-estado": tipo }, mensaje);
    cuerpo.appendChild(estado);
    if (conReintentar) {
      const boton = crearNodo(documento, "button", { className: "letraya-boton", "data-accion": "reintentar", type: "button" }, "Reintentar");
      boton.onclick = () => onReintentar();
      cuerpo.appendChild(boton);
    }
    renderAviso();
  }

  function renderAviso() {
    const aviso = crearNodo(
      documento,
      "div",
      { className: "letraya-aviso" },
      "La letra puede no estar disponible. Contenido de terceros; revisa la fuente.",
    );
    cuerpo.appendChild(aviso);
  }

  function renderLetra(letra) {
    limpiarCuerpo();
    const texto = crearNodo(documento, "div", { className: "letraya-texto", "data-letraya": "texto" }, textoSeguro(letra?.texto));
    cuerpo.appendChild(texto);

    const atrib = letra?.atribucion ?? { texto: "Letra: LRCLIB", url: letra?.urlFuente };
    const atribDiv = crearNodo(documento, "div", { className: "letraya-atribucion" });
    const label = crearNodo(documento, "span", {}, textoSeguro(atrib?.texto || "Letra: fuente externa"));
    atribDiv.appendChild(label);
    if (atrib?.url) {
      atribDiv.appendChild(crearNodo(documento, "span", {}, " · "));
      const a = crearNodo(documento, "a", { href: atrib.url, target: "_blank", rel: "noopener noreferrer" }, "Ver fuente");
      atribDiv.appendChild(a);
    }
    cuerpo.appendChild(atribDiv);
    renderAviso();
  }

  async function montar() {
    if (raiz && raiz.isConnected) return raiz;
    asegurarEstilos();
    raiz = crearNodo(documento, "section", { id: "letraya-panel", "aria-label": "Letra de la canci?n" });

    const cabecera = crearNodo(documento, "div", { className: "letraya-cabecera" });
    cabecera.appendChild(crearNodo(documento, "p", { className: "letraya-titulo" }, "LetraYa"));
    const btnCerrar = crearNodo(documento, "button", { className: "letraya-boton", type: "button", "data-accion": "cerrar" }, "Ocultar");
    btnCerrar.onclick = () => cerrar();
    cabecera.appendChild(btnCerrar);
    raiz.appendChild(cabecera);

    cuerpo = crearNodo(documento, "div", { className: "letraya-cuerpo" });
    raiz.appendChild(cuerpo);

    const contenedorInmediato = resolverContenedor();
    const contenedor = contenedorInmediato || await esperarContenedor(20, 500);
    if (!contenedor) return raiz;
    // Al lado del video: arriba de la columna secundaria.
    if (contenedor.firstChild) contenedor.insertBefore(raiz, contenedor.firstChild);
    else contenedor.appendChild(raiz);

    const pref = await leerPreferencia();
    const estadoActual = cuerpo?.querySelector?.("[data-estado]")?.getAttribute?.("data-estado");
    const yaMostroContenido = !!cuerpo?.querySelector?.("[data-letraya]") || (estadoActual && estadoActual !== "inicial");
    if (!yaMostroContenido) {
      abierto = pref;
      raiz.hidden = !abierto;
      raiz.setAttribute("data-oculto", String(!abierto));
      if (!cuerpo.querySelector("[data-estado]")) {
        renderEstado("inicial", "Abre un video para ver la letra.");
      }
    }
    return raiz;
  }

  function abrir() {
    if (!raiz) return;
    abierto = true;
    raiz.hidden = false;
    raiz.setAttribute("data-oculto", "false");
    void guardarPreferencia(true);
  }

  function cerrar() {
    if (!raiz) return;
    abierto = false;
    raiz.hidden = true;
    raiz.setAttribute("data-oculto", "true");
    void guardarPreferencia(false);
  }

  function alternar() {
    if (abierto) cerrar(); else abrir();
  }

  function mostrarCargando() {
    if (!raiz) return;
    if (!abierto) abrir();
    renderEstado("cargando", "Cargando letra…");
  }

  function mostrarResultado(resultado) {
    if (!raiz) return;
    if (!abierto) abrir();
    if (!resultado || typeof resultado !== "object") {
      renderEstado("error", "No se pudo mostrar la letra.", true);
      return;
    }
    if (resultado.ok === true && resultado.letra) {
      if (resultado.letra.instrumental) {
        renderEstado("instrumental", "Esta pista parece instrumental.");
        return;
      }
      renderLetra(resultado.letra);
      return;
    }

    const motivo = resultado.motivo;
    if (motivo === "no_encontrada") {
      renderEstado("no_encontrada", "No encontramos la letra de esta canción.");
      return;
    }
    if (motivo === "sin_conexion") {
      renderEstado("sin_conexion", "Sin conexión. Revisa tu internet e inténtalo de nuevo.", true);
      return;
    }
    if (motivo === "limite") {
      renderEstado("limite", "Hay muchas solicitudes. Intenta de nuevo en un momento.", true);
      return;
    }
    renderEstado("error", "Ocurrió un error al cargar la letra.", true);
  }

  function destruir() {
    if (raiz && raiz.parentNode) raiz.remove();
    raiz = null;
    cuerpo = null;
  }

  return {
    montar,
    abrir,
    cerrar,
    alternar,
    mostrarCargando,
    mostrarResultado,
    destruir,
    _obtenerRaiz: () => raiz,
  };
}
