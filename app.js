"use strict";

const CLAVE = "tahiti-pedido-v1";
const CADUCIDAD_MS = 6 * 60 * 60 * 1000;

let platos = [];
let porId = new Map();
let pedido = new Map(); // id -> {cantidad, nota}
let mesa = "";

const $ = (sel) => document.querySelector(sel);
const escapar = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[c]));
const precio = (p) =>
  p.precio_eur.toLocaleString("es-ES", { style: "currency", currency: "EUR" }) +
  (p.unidad === "unidad" ? ' <small>/ unidad</small>' : "");
const fotoDe = (p) => (p.foto && (p.foto.archivo || p.foto.url)) || null;

/* ---------- Guardado en el móvil ---------- */
function guardar() {
  try {
    const datos = {
      items: [...pedido.entries()].map(([id, v]) => ({ id, cantidad: v.cantidad, nota: v.nota })),
      mesa,
      ts: Date.now()
    };
    if (datos.items.length === 0 && !mesa) localStorage.removeItem(CLAVE);
    else localStorage.setItem(CLAVE, JSON.stringify(datos));
  } catch (e) { /* sin almacenamiento: la carta sigue funcionando */ }
}

function restaurar() {
  try {
    const crudo = localStorage.getItem(CLAVE);
    if (!crudo) return;
    const datos = JSON.parse(crudo);
    if (!datos.ts || Date.now() - datos.ts > CADUCIDAD_MS) {
      localStorage.removeItem(CLAVE);
      return;
    }
    mesa = typeof datos.mesa === "string" ? datos.mesa : "";
    for (const item of datos.items || []) {
      if (porId.has(item.id) && item.cantidad > 0) {
        pedido.set(item.id, { cantidad: item.cantidad, nota: item.nota || "" });
      }
    }
  } catch (e) { /* pedido corrupto o sin almacenamiento: se empieza de cero */ }
}

/* ---------- Carta ---------- */
function controlesPlato(p) {
  if (p.disponible === false) return "";
  const enPedido = pedido.get(p.id);
  if (!enPedido) {
    return `<button type="button" class="btn-anadir" data-accion="anadir" data-id="${p.id}">Añadir</button>`;
  }
  return `<span class="cantidad" role="group" aria-label="Cantidad de ${escapar(p.nombre)}">
      <button type="button" data-accion="menos" data-id="${p.id}" aria-label="Quitar uno">−</button>
      <output aria-live="polite">${enPedido.cantidad}</output>
      <button type="button" data-accion="mas" data-id="${p.id}" aria-label="Añadir uno más">+</button>
    </span>`;
}

function platoHTML(p) {
  const foto = fotoDe(p);
  const enPedido = pedido.get(p.id);
  const alergenos = Array.isArray(p.alergenos) && p.alergenos.length
    ? `<ul class="alergenos" aria-label="Alérgenos">${p.alergenos.map((a) => `<li>${escapar(a)}</li>`).join("")}</ul>`
    : "";
  return `<article class="plato" data-plato="${p.id}">
    <div class="plato-cabecera">
      <h3 class="plato-nombre">${escapar(p.nombre)}</h3>
      <span class="plato-puntos" aria-hidden="true"></span>
      <span class="plato-precio">${precio(p)}</span>
    </div>
    ${p.ingredientes ? `<p class="plato-ingredientes">${escapar(p.ingredientes)}</p>` : ""}
    ${p.acompanamiento ? `<p class="plato-acompanamiento">Con ${escapar(p.acompanamiento.toLowerCase())}</p>` : ""}
    ${alergenos}
    ${p.disponible === false ? `<span class="agotado">Agotado</span>` : ""}
    <div class="plato-controles">
      ${controlesPlato(p)}
      ${foto ? `<button type="button" class="btn-ver-imagen" data-accion="ver-imagen" data-id="${p.id}">Ver imagen</button>` : ""}
      ${enPedido ? `<button type="button" class="btn-nota" data-accion="nota" data-id="${p.id}">${enPedido.nota ? "Editar nota" : "Añadir nota"}</button>` : ""}
    </div>
    ${enPedido ? `<input class="nota" data-nota="${p.id}" type="text" maxlength="120"
      placeholder="Nota para cocina: sin cebolla, poco hecho…" value="${escapar(enPedido.nota)}"
      aria-label="Nota para ${escapar(p.nombre)}" ${enPedido.nota ? "" : "hidden"}>` : ""}
  </article>`;
}

function pintarCarta() {
  const categorias = [...new Set(platos.map((p) => p.categoria))];
  $("#categorias").innerHTML = categorias.map((c) =>
    `<a href="#cat-${escapar(c.toLowerCase().replace(/\s+/g, "-"))}" data-cat="${escapar(c)}">${escapar(c)}</a>`
  ).join("");
  $("#secciones").innerHTML = categorias.map((c) => {
    const deCategoria = platos.filter((p) => p.categoria === c);
    const nota = c === "Platos combinados"
      ? `<p class="seccion-nota">Todos van acompañados de ensalada, patatas y huevo.</p>` : "";
    return `<section class="seccion" id="cat-${escapar(c.toLowerCase().replace(/\s+/g, "-"))}" data-seccion="${escapar(c)}">
      <h2>${escapar(c)}</h2>${nota}${deCategoria.map(platoHTML).join("")}
    </section>`;
  }).join("");
  observarSecciones();
}

function observarSecciones() {
  const enlaces = new Map([...document.querySelectorAll("#categorias a")].map((a) => [a.dataset.cat, a]));
  const observador = new IntersectionObserver((entradas) => {
    for (const e of entradas) {
      if (e.isIntersecting) {
        enlaces.forEach((a) => a.classList.remove("activa"));
        const activo = enlaces.get(e.target.dataset.seccion);
        if (activo) {
          activo.classList.add("activa");
          activo.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
        }
      }
    }
  }, { rootMargin: "-30% 0px -60% 0px" });
  document.querySelectorAll("[data-seccion]").forEach((s) => observador.observe(s));
}

/* ---------- Pedido ---------- */
function totalPlatos() {
  let n = 0;
  for (const v of pedido.values()) n += v.cantidad;
  return n;
}

function pintarBarra() {
  const n = totalPlatos();
  $("#barra-pedido").hidden = n === 0;
  $("#barra-resumen").textContent = n === 1 ? "1 plato en el pedido" : `${n} platos en el pedido`;
}

function pintarPedido() {
  const lista = $("#pedido-lista");
  if (pedido.size === 0) {
    lista.innerHTML = `<p class="pedido-vacio">Todavía no has añadido ningún plato.</p>`;
  } else {
    lista.innerHTML = [...pedido.entries()].map(([id, v]) => {
      const p = porId.get(id);
      return `<div class="pedido-linea">
        <div class="plato-cabecera">
          <h3 class="plato-nombre">${escapar(p.nombre)}</h3>
          <span class="plato-puntos" aria-hidden="true"></span>
          <span class="plato-precio">${precio(p)}</span>
        </div>
        <div class="plato-controles">
          <span class="cantidad" role="group" aria-label="Cantidad de ${escapar(p.nombre)}">
            <button type="button" data-accion="menos" data-id="${id}" aria-label="Quitar uno">−</button>
            <output aria-live="polite">${v.cantidad}</output>
            <button type="button" data-accion="mas" data-id="${id}" aria-label="Añadir uno más">+</button>
          </span>
          <button type="button" class="btn-quitar" data-accion="quitar" data-id="${id}">Quitar</button>
        </div>
        <input class="nota" data-nota="${id}" type="text" maxlength="120"
          placeholder="Nota para cocina: sin cebolla, poco hecho…" value="${escapar(v.nota)}"
          aria-label="Nota para ${escapar(p.nombre)}">
      </div>`;
    }).join("");
  }
  $("#mesa").value = mesa;
  $("#btn-confirmar").disabled = pedido.size === 0;
}

function pintarCamarero() {
  $("#camarero-mesa").textContent = mesa ? `Mesa ${mesa}` : "";
  $("#camarero-lista").innerHTML = [...pedido.entries()].map(([id, v]) => {
    const p = porId.get(id);
    return `<div class="camarero-linea">
      <div class="plato-cabecera">
        <span class="plato-nombre">${v.cantidad} × ${escapar(p.nombre)}</span>
        <span class="plato-puntos" aria-hidden="true"></span>
        <span class="plato-precio">${precio(p)}</span>
      </div>
      ${v.nota ? `<p class="camarero-nota">Nota: ${escapar(v.nota)}</p>` : ""}
    </div>`;
  }).join("");
}

function refrescar() {
  pintarCarta();
  pintarBarra();
  if (!$("#pantalla-pedido").hidden) pintarPedido();
  guardar();
}

/* ---------- Acciones ---------- */
document.addEventListener("click", (e) => {
  const boton = e.target.closest("[data-accion]");
  if (boton) {
    const { accion, id } = boton.dataset;
    const actual = pedido.get(id);
    if (accion === "anadir") pedido.set(id, { cantidad: 1, nota: "" });
    else if (accion === "mas" && actual) actual.cantidad += 1;
    else if (accion === "menos" && actual) {
      actual.cantidad -= 1;
      if (actual.cantidad <= 0) pedido.delete(id);
    }
    else if (accion === "quitar") pedido.delete(id);
    else if (accion === "nota") {
      const input = document.querySelector(`[data-plato="${id}"] .nota`);
      if (input) { input.hidden = false; input.focus(); }
      return;
    }
    else if (accion === "ver-imagen") {
      const p = porId.get(id);
      $("#visor-foto").src = fotoDe(p);
      $("#visor-foto").alt = `Foto de ${p.nombre}`;
      $("#visor-nombre").textContent = p.nombre;
      $("#visor").hidden = false;
      $("#visor-cerrar").focus();
      return;
    }
    refrescar();
    return;
  }
  const cerrar = e.target.closest("[data-cerrar]");
  if (cerrar) document.getElementById(cerrar.dataset.cerrar).hidden = true;
});

document.addEventListener("input", (e) => {
  if (e.target.matches("[data-nota]")) {
    const enPedido = pedido.get(e.target.dataset.nota);
    if (enPedido) { enPedido.nota = e.target.value; guardar(); }
  }
  if (e.target.id === "mesa") { mesa = e.target.value.trim(); guardar(); }
});

$("#btn-ver-pedido").addEventListener("click", () => {
  pintarPedido();
  $("#pantalla-pedido").hidden = false;
  $("#pantalla-pedido").scrollTop = 0;
});
$("#btn-seguir").addEventListener("click", () => { $("#pantalla-pedido").hidden = true; });
$("#btn-confirmar").addEventListener("click", () => {
  pintarCamarero();
  $("#pantalla-pedido").hidden = true;
  $("#pantalla-camarero").hidden = false;
  $("#pantalla-camarero").scrollTop = 0;
});
$("#btn-editar").addEventListener("click", () => {
  $("#pantalla-camarero").hidden = true;
  pintarPedido();
  $("#pantalla-pedido").hidden = false;
});
$("#btn-nuevo").addEventListener("click", () => {
  pedido.clear();
  mesa = "";
  try { localStorage.removeItem(CLAVE); } catch (e) { /* sin almacenamiento */ }
  $("#pantalla-camarero").hidden = true;
  refrescar();
  window.scrollTo({ top: 0, behavior: "smooth" });
});
$("#visor-cerrar").addEventListener("click", () => { $("#visor").hidden = true; });
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") $("#visor").hidden = true;
});

/* ---------- Arranque ---------- */
fetch("data/platos.json")
  .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then((datos) => {
    platos = [...datos.platos].sort((a, b) => a.orden - b.orden);
    porId = new Map(platos.map((p) => [p.id, p]));
    restaurar();
    pintarCarta();
    pintarBarra();
  })
  .catch(() => {
    $("#secciones").innerHTML =
      `<p class="pedido-vacio">No se ha podido cargar la carta. Recarga la página o pide la carta al camarero.</p>`;
  });
