"use strict";

const CLAVE = "tahiti-pedido-v1";
const CLAVE_LETRA = "tahiti-letra-v1";
const CADUCIDAD_MS = 6 * 60 * 60 * 1000;
const TAMANOS_LETRA = [16, 18, 20]; // normal, grande, muy grande

let platos = [];
let porId = new Map();
let pedido = new Map(); // id -> {cantidad, nota}
let busqueda = "";
let notasAbiertas = new Set(); // ids con la caja de nota desplegada
let nivelLetra = 0;

const $ = (sel) => document.querySelector(sel);
const escapar = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[c]));
const precio = (p) =>
  p.precio_eur.toLocaleString("es-ES", { style: "currency", currency: "EUR" }) +
  (p.unidad === "unidad" ? ' <small>/ unidad</small>' : "");
const fotoDe = (p) => {
  const f = (p.foto && (p.foto.archivo || p.foto.url)) || null;
  // Solo https o ruta relativa del propio sitio: nada de javascript:, data: ni http
  return f && (/^https:\/\//i.test(f) || /^[\w./-]+$/.test(f)) ? f : null;
};
const normalizar = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/* ---------- Fuente de datos: hoja de Google, con platos.json de respaldo ---------- */
const HOJA_CSV = "https://docs.google.com/spreadsheets/d/1qcuonbDEoMbf_8PJjvPXwwEN9Wrg7zLXAl9MEtcyWno/gviz/tq?tqx=out:csv&sheet=Platos";

/* Parser CSV con comillas, comas y saltos de línea dentro de las celdas */
function parseCSV(texto) {
  const filas = [];
  let fila = [], celda = "", enComillas = false;
  const s = String(texto ?? "").replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (enComillas) {
      if (c === '"') {
        if (s[i + 1] === '"') { celda += '"'; i++; }
        else enComillas = false;
      } else celda += c;
    } else if (c === '"') {
      enComillas = true;
    } else if (c === ",") {
      fila.push(celda); celda = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      fila.push(celda); celda = "";
      filas.push(fila); fila = [];
    } else celda += c;
  }
  if (celda !== "" || fila.length) { fila.push(celda); filas.push(fila); }
  return filas.filter((f) => f.some((v) => String(v).trim() !== ""));
}

const claveCabecera = (s) => normalizar(s).replace(/[^a-z0-9]/g, "");
const textoONulo = (s) => { const t = String(s ?? "").trim(); return t === "" ? null : t; };

function parsePrecio(s) {
  let t = String(s ?? "").replace(/[€\s]/g, "");
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : 0;
}

function parseDisponible(s) {
  const t = normalizar(s).trim();
  if (["no", "false", "0"].includes(t)) return false;
  return true; // sí / si / true / 1 / vacío
}


/* Alérgenos oficiales: color característico y símbolo de cada pictograma */
const ALERGENOS = {
  gluten:            { nombre: "Gluten",            color: "#c98a2d", icono: "M12 21v-9M12 12c-3 0-5-2-5-5 3 0 5 2 5 5Zm0 0c3 0 5-2 5-5-3 0-5 2-5 5Zm0-4c-2.5 0-4-1.8-4-4.5C10.5 3.5 12 5.3 12 8Zm0 0c2.5 0 4-1.8 4-4.5C13.5 3.5 12 5.3 12 8Z" },
  crustaceos:        { nombre: "Crustáceos",        color: "#e4572e", icono: "M6 18c-2-1-3-3-2.5-5C4.5 9 8 6 12 6c4.5 0 8 3 8 7 0 1-.3 2-1 3M6 18c2 1.5 5 2 8 1M9 9c-1 2-1 4 0 6M13 8c-1 2.5-1 5 0 7M17 15l3 4M14 17l1 4" },
  huevo:             { nombre: "Huevo",             color: "#d9a441", icono: "M12 3c3.5 0 6.5 6 6.5 10.5a6.5 6.5 0 1 1-13 0C5.5 9 8.5 3 12 3Z" },
  pescado:           { nombre: "Pescado",           color: "#2e86ab", icono: "M3 12c3-4 7-6 10-6 4 0 7 3 8 6-1 3-4 6-8 6-3 0-7-2-10-6Zm14-1h.01M3 12l-1-4m1 4-1 4" },
  cacahuetes:        { nombre: "Cacahuetes",        color: "#b5651d", icono: "M9 4a4.5 4.5 0 0 1 4 6.5A4.5 4.5 0 1 1 6.5 17 4.5 4.5 0 0 1 5 10 4.5 4.5 0 0 1 9 4Zm1 5h.01M8 14h.01M12 8h.01" },
  soja:              { nombre: "Soja",              color: "#6a994e", icono: "M5 19C5 10 11 4 20 4c0 9-6 15-15 15Zm0 0c3-5 7-9 12-12M9 15h.01M12 12h.01M15 9h.01" },
  leche:             { nombre: "Leche",             color: "#5b8db8", icono: "M10 3h4M10 3v3l-1.5 3v11a1.5 1.5 0 0 0 1.5 1.5h4A1.5 1.5 0 0 0 15.5 20V9L14 6V3M8.5 14h7" },
  frutosdecascara:   { nombre: "Frutos de cáscara", color: "#8d5524", icono: "M12 8c4 0 7 3 7 7 0 4-3 6-7 6s-7-2-7-6c0-4 3-7 7-7Zm0 0c0-2 1-3.5 3-4.5M8 12c1 3 2.5 5 4 6 1.5-1 3-3 4-6" },
  apio:              { nombre: "Apio",              color: "#57a773", icono: "M8 21c-1-6 0-11 2-15M13 21c0-6 1-11 3-15M18 21c1-5 1-9 0-13M10 6C8 4 6 4 4.5 5 6 7 8 7.5 10 6Zm6 0c2-2 4-2 5.5-1C20 7 18 7.5 16 6Z" },
  mostaza:           { nombre: "Mostaza",           color: "#c9a227", icono: "M9 8h6l1 12a1.5 1.5 0 0 1-1.5 1.5h-5A1.5 1.5 0 0 1 8 20L9 8Zm0 0V5h6v3M12 5V3M10.5 14.5c1-1.5 2-1.5 3 0" },
  sesamo:            { nombre: "Sésamo",            color: "#b08954", icono: "M8 7c1.5 0 2.5 1.5 2.5 3S9.5 13 8 13 5.5 11.5 5.5 10 6.5 7 8 7Zm8 0c1.5 0 2.5 1.5 2.5 3S17.5 13 16 13s-2.5-1.5-2.5-3S14.5 7 16 7ZM12 14c1.5 0 2.5 1.5 2.5 3S13.5 20 12 20s-2.5-1.5-2.5-3 1-3 2.5-3Z" },
  sulfitos:          { nombre: "Sulfitos",          color: "#7d5ba6", icono: "M10 3h4M11 3v5l-4.5 9A2.5 2.5 0 0 0 8.7 21h6.6a2.5 2.5 0 0 0 2.2-4L13 8V3M8 15h8M11 18h.01M14 12h.01" },
  altramuces:        { nombre: "Altramuces",        color: "#d96c8a", icono: "M12 21v-8M12 13c-3.5 0-6-2.5-6-6 3.5 0 6 2.5 6 6Zm0 0c3.5 0 6-2.5 6-6-3.5 0-6 2.5-6 6Zm0-5c-2 0-3.5-1.8-3.5-4.5C10.5 3.5 12 5.3 12 8Zm0 0c2 0 3.5-1.8 3.5-4.5C13.5 3.5 12 5.3 12 8Z" },
  moluscos:          { nombre: "Moluscos",          color: "#4a6fa5", icono: "M12 20 4 10a9 9 0 0 1 16 0L12 20Zm0 0V8M7.5 6.5 10 18M16.5 6.5 14 18" }
};
const claveAlergeno = (s) => normalizar(s).replace(/[^a-z0-9]/g, "");
function alergenoHTML(a) {
  const m = ALERGENOS[claveAlergeno(a)];
  const nombre = m ? m.nombre : String(a);
  const color = m ? m.color : "#888888";
  const icono = m ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${m.icono}"/></svg>` : "";
  return `<span class="alergeno" style="--al:${color}"><span class="alergeno-icono">${icono}</span>${escapar(nombre)}</span>`;
}

function parseAlergenos(s) {
  const t = String(s ?? "").trim();
  if (!t) return null;
  const partes = (t.includes(";") ? t.split(";") : t.split(","))
    .map((a) => a.trim()).filter(Boolean);
  return partes.length ? partes : null;
}

/* Enlace de Drive -> miniatura mostrable; otros enlaces tal cual */
function convertirFoto(url) {
  const t = textoONulo(url);
  if (!t) return null;
  const m = t.match(/drive\.google\.com\/file\/d\/([\w-]+)/) ||
            t.match(/drive\.google\.com\/[^?]*[?&]id=([\w-]+)/);
  if (m) return `https://drive.google.com/thumbnail?id=${m[1]}&sz=w1200`;
  return /^https:\/\//i.test(t) ? t : null;
}

function platosDesdeCSV(texto) {
  const filas = parseCSV(texto);
  if (filas.length < 2) throw new Error("hoja vacía");
  const cabecera = filas[0].map(claveCabecera);
  const col = (...nombres) => {
    for (const n of nombres) {
      const i = cabecera.indexOf(n);
      if (i >= 0) return i;
    }
    return -1;
  };
  const idx = {
    id: col("id", "idnotocar"),
    nombre: col("plato", "nombre"),
    categoria: col("grupo", "categoria"),
    precio: col("precio", "precioeur"),
    unidad: col("unidad"),
    ingredientes: col("ingredientes"),
    acompanamiento: col("acompanamiento"),
    foto: col("fotoenlace", "foto", "fotourl"),
    alergenos: col("alergenos", "alergenosautomatico"),
    alergenosEstado: col("estadoalergenos", "alergenosestado"),
    disponible: col("disponible"),
    orden: col("orden")
  };
  const casillas = Object.keys(ALERGENOS)
    .map((k) => ({ clave: k, i: cabecera.indexOf(k) }))
    .filter((c) => c.i >= 0);
  if (idx.nombre < 0 || idx.precio < 0) throw new Error("cabecera no reconocida");
  const valor = (fila, i) => (i >= 0 ? String(fila[i] ?? "").trim() : "");
  const lista = [];
  for (const fila of filas.slice(1)) {
    const nombre = valor(fila, idx.nombre);
    if (!nombre) continue;
    const idCrudo = valor(fila, idx.id);
    const id = (/^[a-z0-9][a-z0-9-]*$/i.test(idCrudo) ? idCrudo.toLowerCase() : "") ||
      normalizar(nombre).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const foto = convertirFoto(valor(fila, idx.foto));
    const marcados = casillas
      .filter((c) => ["true", "verdadero", "si", "1", "x", "✓"].includes(normalizar(valor(fila, c.i)).trim()))
      .map((c) => ALERGENOS[c.clave].nombre.toLowerCase());
    const orden = parseFloat(valor(fila, idx.orden).replace(",", "."));
    lista.push({
      id,
      nombre,
      categoria: valor(fila, idx.categoria) || "Carta",
      precio_eur: parsePrecio(valor(fila, idx.precio)),
      unidad: textoONulo(valor(fila, idx.unidad)),
      ingredientes: textoONulo(valor(fila, idx.ingredientes)),
      acompanamiento: textoONulo(valor(fila, idx.acompanamiento)),
      foto: foto ? { url: foto } : null,
      alergenos: casillas.length
        ? (marcados.length ? marcados : null)
        : parseAlergenos(valor(fila, idx.alergenos)),
      alergenos_estado: textoONulo(valor(fila, idx.alergenosEstado)),
      disponible: parseDisponible(valor(fila, idx.disponible)),
      orden: Number.isFinite(orden) ? orden : lista.length + 1
    });
  }
  if (!lista.length) throw new Error("hoja sin platos");
  return lista;
}

async function cargarPlatos() {
  try {
    const controlador = new AbortController();
    const temporizador = setTimeout(() => controlador.abort(), 6000);
    // Cache-buster suave: cambia cada minuto, para ver los cambios de la hoja pronto
    const url = `${HOJA_CSV}&_=${Math.floor(Date.now() / 60000)}`;
    const r = await fetch(url, { signal: controlador.signal });
    clearTimeout(temporizador);
    if (!r.ok) throw new Error(r.status);
    const texto = await r.text();
    if (/^\s*</.test(texto)) throw new Error("la hoja aún no es pública");
    return platosDesdeCSV(texto);
  } catch (e) {
    const r = await fetch("data/platos.json");
    if (!r.ok) throw new Error(r.status);
    const datos = await r.json();
    return datos.platos;
  }
}

/* ---------- Guardado en el móvil ---------- */
function guardar() {
  try {
    const datos = {
      items: [...pedido.entries()].map(([id, v]) => ({ id, cantidad: v.cantidad, nota: v.nota })),
      ts: Date.now()
    };
    if (datos.items.length === 0) localStorage.removeItem(CLAVE);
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
    for (const item of datos.items || []) {
      const cantidad = Math.floor(Number(item.cantidad));
      if (porId.has(item.id) && cantidad > 0) {
        pedido.set(item.id, { cantidad: Math.min(cantidad, 99), nota: String(item.nota || "").slice(0, 120) });
      }
    }
  } catch (e) { /* pedido corrupto o sin almacenamiento: se empieza de cero */ }
}

/* ---------- Carta ---------- */
function controlesPlato(p) {
  if (p.disponible === false) return "";
  const enPedido = pedido.get(p.id);
  if (!enPedido) {
    return `<button type="button" class="btn-anadir" data-accion="anadir" data-id="${escapar(p.id)}">Añadir</button>`;
  }
  return `<span class="cantidad" role="group" aria-label="Cantidad de ${escapar(p.nombre)}">
      <button type="button" data-accion="menos" data-id="${escapar(p.id)}" aria-label="Quitar uno">−</button>
      <output aria-live="polite">${enPedido.cantidad}</output>
      <button type="button" data-accion="mas" data-id="${escapar(p.id)}" aria-label="Añadir uno más">+</button>
    </span>`;
}

/* Nota plegada tras un botoncito; escrita, se ve en una línea */
function notaHTML(p) {
  const enPedido = pedido.get(p.id);
  if (!enPedido) return "";
  if (notasAbiertas.has(p.id)) {
    return `<div class="nota-editor">
      <input class="nota" data-nota="${escapar(p.id)}" type="text" maxlength="120"
        placeholder="Nota para cocina: sin cebolla, poco hecho…" value="${escapar(enPedido.nota)}"
        aria-label="Nota para ${escapar(p.nombre)}">
      <button type="button" class="btn-nota" data-accion="nota-listo" data-id="${escapar(p.id)}">Listo</button>
    </div>`;
  }
  if (enPedido.nota) {
    return `<div class="nota-linea">
      <span class="nota-texto">Nota: ${escapar(enPedido.nota)}</span>
      <button type="button" class="btn-nota" data-accion="nota" data-id="${escapar(p.id)}">Editar</button>
      <button type="button" class="btn-nota-borrar" data-accion="nota-borrar" data-id="${escapar(p.id)}">Borrar</button>
    </div>`;
  }
  return `<div class="nota-linea">
    <button type="button" class="btn-nota" data-accion="nota" data-id="${escapar(p.id)}">Añadir nota</button>
  </div>`;
}

function platoHTML(p) {
  const foto = fotoDe(p);
  const alergenos = Array.isArray(p.alergenos) && p.alergenos.length
    ? `<p class="alergenos"><span class="alergenos-titulo">Alérgenos:</span> ${p.alergenos.map(alergenoHTML).join("")}</p>`
    : "";
  return `<article class="plato" data-plato="${escapar(p.id)}">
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
      ${foto ? `<button type="button" class="btn-ver-imagen" data-accion="ver-imagen" data-id="${escapar(p.id)}">Ver imagen</button>` : ""}
    </div>
    ${notaHTML(p)}
  </article>`;
}

function pintarCarta() {
  const termino = normalizar(busqueda.trim());
  const visibles = termino
    ? platos.filter((p) => normalizar(p.nombre).includes(termino) ||
        normalizar(p.ingredientes).includes(termino))
    : platos;
  const categorias = [...new Set(visibles.map((p) => p.categoria))];
  $("#categorias").innerHTML = categorias.map((c) =>
    `<a href="#cat-${escapar(c.toLowerCase().replace(/\s+/g, "-"))}" data-cat="${escapar(c)}">${escapar(c)}</a>`
  ).join("");
  $("#secciones").innerHTML = visibles.length === 0
    ? `<p class="sin-resultados">Ningún plato coincide con «${escapar(busqueda.trim())}». Prueba con otro nombre o ingrediente.</p>`
    : categorias.map((c) => {
        const deCategoria = visibles.filter((p) => p.categoria === c);
        const nota = c === "Platos combinados"
          ? `<p class="seccion-nota">Todos van acompañados de ensalada, patatas y huevo.</p>` : "";
        return `<section class="seccion" id="cat-${escapar(c.toLowerCase().replace(/\s+/g, "-"))}" data-seccion="${escapar(c)}">
          <h2>${escapar(c)}</h2>${nota}${deCategoria.map(platoHTML).join("")}
        </section>`;
      }).join("");
  observarSecciones();
}

let observadorSecciones = null;
function observarSecciones() {
  if (observadorSecciones) observadorSecciones.disconnect();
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
  observadorSecciones = observador;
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
            <button type="button" data-accion="menos" data-id="${escapar(id)}" aria-label="Quitar uno">−</button>
            <output aria-live="polite">${v.cantidad}</output>
            <button type="button" data-accion="mas" data-id="${escapar(id)}" aria-label="Añadir uno más">+</button>
          </span>
          <button type="button" class="btn-quitar" data-accion="quitar" data-id="${escapar(id)}">Quitar</button>
        </div>
        ${notaHTML(p)}
      </div>`;
    }).join("");
  }
  $("#btn-confirmar").disabled = pedido.size === 0;
  $("#btn-confirmar-arriba").disabled = pedido.size === 0;
}

function pintarCamarero() {
  $("#camarero-lista").innerHTML = [...pedido.entries()].map(([id, v]) => {
    const p = porId.get(id);
    return `<div class="camarero-linea">
      <span class="camarero-grupo">${escapar(p.categoria)}</span>
      <div class="plato-cabecera">
        <span class="plato-nombre">${v.cantidad} × ${escapar(p.nombre)}</span>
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
      if (actual.cantidad <= 0) { pedido.delete(id); notasAbiertas.delete(id); }
    }
    else if (accion === "quitar") { pedido.delete(id); notasAbiertas.delete(id); }
    else if (accion === "nota") {
      notasAbiertas.add(id);
      refrescar();
      const pantalla = $("#pantalla-pedido").hidden ? document : $("#pantalla-pedido");
      const input = pantalla.querySelector(`[data-nota="${id}"]`);
      if (input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
      return;
    }
    else if (accion === "nota-listo") {
      notasAbiertas.delete(id);
      refrescar();
      return;
    }
    else if (accion === "nota-borrar" && actual) {
      actual.nota = "";
      notasAbiertas.delete(id);
      refrescar();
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
  if (e.target.id === "buscador") {
    busqueda = e.target.value;
    $("#btn-limpiar-busqueda").hidden = busqueda.length === 0;
    pintarCarta();
  }
});

$("#btn-limpiar-busqueda").addEventListener("click", () => {
  busqueda = "";
  $("#buscador").value = "";
  $("#btn-limpiar-busqueda").hidden = true;
  pintarCarta();
  $("#buscador").focus();
});

/* ---------- Letra grande ---------- */
function aplicarLetra() {
  document.documentElement.style.fontSize = `${TAMANOS_LETRA[nivelLetra]}px`;
  $("#btn-letra-menos").disabled = nivelLetra === 0;
  $("#btn-letra-mas").disabled = nivelLetra === TAMANOS_LETRA.length - 1;
}
function cambiarLetra(delta) {
  nivelLetra = Math.min(TAMANOS_LETRA.length - 1, Math.max(0, nivelLetra + delta));
  aplicarLetra();
  try { localStorage.setItem(CLAVE_LETRA, String(nivelLetra)); } catch (e) { /* sin almacenamiento */ }
}
try {
  const guardado = parseInt(localStorage.getItem(CLAVE_LETRA), 10);
  if (guardado >= 0 && guardado < TAMANOS_LETRA.length) nivelLetra = guardado;
} catch (e) { /* sin almacenamiento */ }
aplicarLetra();
$("#btn-letra-menos").addEventListener("click", () => cambiarLetra(-1));
$("#btn-letra-mas").addEventListener("click", () => cambiarLetra(1));

$("#btn-ver-pedido").addEventListener("click", () => {
  pintarPedido();
  $("#pantalla-pedido").hidden = false;
  $("#pantalla-pedido").scrollTop = 0;
});
$("#btn-seguir").addEventListener("click", () => { $("#pantalla-pedido").hidden = true; });
function confirmar() {
  if (pedido.size === 0) return;
  pintarCamarero();
  $("#pantalla-pedido").hidden = true;
  $("#pantalla-camarero").hidden = false;
  $("#pantalla-camarero").scrollTop = 0;
}
$("#btn-confirmar").addEventListener("click", confirmar);
$("#btn-confirmar-arriba").addEventListener("click", confirmar);
$("#btn-editar").addEventListener("click", () => {
  $("#pantalla-camarero").hidden = true;
  pintarPedido();
  $("#pantalla-pedido").hidden = false;
});
$("#visor-cerrar").addEventListener("click", () => { $("#visor").hidden = true; });
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") $("#visor").hidden = true;
});

/* ---------- Arranque ---------- */
cargarPlatos()
  .then((lista) => {
    platos = [...lista].sort((a, b) => a.orden - b.orden);
    porId = new Map(platos.map((p) => [p.id, p]));
    restaurar();
    guardar(); // reescribe sin campos antiguos (p. ej. la mesa ya retirada)
    pintarCarta();
    pintarBarra();
  })
  .catch(() => {
    $("#secciones").innerHTML =
      `<p class="pedido-vacio">No se ha podido cargar la carta. Recarga la página o pide la carta al camarero.</p>`;
  });
