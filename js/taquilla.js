/* Taquilla: marcar butacas vendidas en físico, invitaciones y bloqueos */
(() => {
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const euros = n => (n || 0).toLocaleString("es-ES", { style: "currency", currency: "EUR" });
  const cuerpo = $("#taq-cuerpo");
  const CLAVE = "cm_taquilla";
  let tok = sessionStorage.getItem(CLAVE), sala, eventos = [], actual = null, datos = null;
  const sel = new Set();
  const NOMBRES = { web: "Reserva web", taquilla: "Vendida en taquilla", invitacion: "Invitación", bloqueada: "Bloqueada" };

  const api = (ruta, op = {}) => fetch(ruta, { ...op, cache: "no-store", headers: { ...(op.headers || {}), Authorization: `Bearer ${tok}`, "Content-Type": "application/json" } })
    .then(async r => { const j = await r.json().catch(() => ({})); if (r.status === 401) { sessionStorage.removeItem(CLAVE); tok = null; entrar(j.error); throw new Error("401"); } if (!r.ok) throw new Error(j.error || "Error"); return j; });

  function entrar(msg) {
    cuerpo.innerHTML = `<div class="pila"><p>Para usar la taquilla entra con tu cuenta de GitHub (la misma del panel de la web).</p>${msg ? `<p class="aviso">${esc(msg)}</p>` : ""}<button class="boton amarillo" id="taq-entrar">Entrar con GitHub</button></div>`;
    $("#taq-entrar").onclick = () => {
      const v = window.open("/api/auth?scope=read:user", "taquilla-login", "width=600,height=700");
      const oir = e => {
        if (e.origin !== location.origin || typeof e.data !== "string") return;
        if (e.data === "authorizing:github") { e.source.postMessage("authorizing:github", e.origin); return; }
        const m = e.data.match(/^authorization:github:(success|error):(.*)$/s);
        if (!m) return;
        window.removeEventListener("message", oir);
        const d = JSON.parse(m[2]);
        if (m[1] === "success") { tok = d.token; sessionStorage.setItem(CLAVE, tok); iniciar(); } else entrar(d.message);
        try { v.close(); } catch (_) {}
      };
      window.addEventListener("message", oir);
    };
  }

  async function iniciar() {
    if (!tok) return entrar();
    cuerpo.innerHTML = `<p class="suave">Cargando…</p>`;
    try { [sala, { eventos }] = await Promise.all([Plano.cargar(), api("/api/taquilla")]); } catch (e) { if (e.message !== "401") cuerpo.innerHTML = `<p class="aviso">${esc(e.message)}</p>`; return; }
    if (!eventos.length) { cuerpo.innerHTML = `<p>No hay ningún concierto con reserva de butacas. Actívala en el panel: Agenda → el evento → «Reserva de butacas en la web».</p>`; return; }
    const hoy = new Date().toISOString().slice(0, 10);
    const prox = eventos.find(e => e.fecha >= hoy) || eventos[eventos.length - 1];
    cuerpo.innerHTML = `
      <div class="taq-barra"><select id="taq-evento">${eventos.map(e => `<option value="${esc(e.id)}"${e.id === prox.id ? " selected" : ""}>${esc(e.fecha.split("-").reverse().join("/"))} · ${esc(e.titulo)}</option>`).join("")}</select>
        <button class="boton blanco peq" id="taq-recargar" type="button">Actualizar</button></div>
      <div class="taq-cifras" id="taq-cifras"></div>
      <div class="plano-leyenda"><span><i class="libre"></i>Libre</span><span><i class="web"></i>Reserva web</span><span><i class="taquilla"></i>Taquilla</span><span><i class="invitacion"></i>Invitación</span><span><i class="bloqueada"></i>Bloqueada</span><span><i class="sel"></i>Seleccionada</span></div>
      <p class="suave">Toca las butacas para seleccionarlas y elige abajo qué hacer con ellas.</p>
      <div id="plano"></div>
      <div class="taq-acciones" id="taq-acciones" hidden>
        <p id="taq-sel"></p>
        <input id="taq-nota" placeholder="Nombre (de quien compra o de quien recibe la invitación)" maxlength="120">
        <div class="fila-botones">
          <button class="boton verde" data-accion="taquilla" type="button">Vendidas en taquilla</button>
          <button class="boton morado" data-accion="invitacion" type="button">Invitación</button>
          <button class="boton gris" data-accion="bloqueada" type="button">Bloquear</button>
          <button class="boton blanco" data-accion="liberar" type="button">Liberar</button>
          <button class="boton blanco" id="taq-limpiar" type="button">Quitar selección</button>
        </div>
        <p class="aviso" id="taq-aviso" hidden></p>
      </div>
      <div id="taq-nueva" class="aviso-prueba" hidden></div>
      <h2 class="titulo" style="font-size:28px;margin-top:24px">Reservas web e invitaciones</h2>
      <div class="taq-tabla" id="taq-pedidos"></div>
      <p class="suave" style="margin-top:20px">Sesión de ${esc(datos && datos.usuario || "")} · <a href="#" id="taq-salir">Salir</a></p>`;
    $("#taq-evento").onchange = () => { sel.clear(); cargar(); };
    $("#taq-recargar").onclick = cargar;
    $("#taq-limpiar").onclick = () => { sel.clear(); pintar(); };
    $("#taq-salir").onclick = e => { e.preventDefault(); sessionStorage.removeItem(CLAVE); tok = null; entrar(); };
    $("#taq-acciones").querySelectorAll("[data-accion]").forEach(b => b.onclick = () => accion(b.dataset.accion));
    cargar();
  }

  async function cargar() {
    actual = eventos.find(e => e.id === $("#taq-evento").value);
    try { datos = await api(`/api/taquilla?evento=${encodeURIComponent(actual.id)}`); } catch (e) { if (e.message !== "401") $("#plano").innerHTML = `<p class="aviso">${esc(e.message)}</p>`; return; }
    const salir = $("#taq-salir"); if (salir) salir.parentNode.firstChild.textContent = `Sesión de ${datos.usuario} · `;
    pintar();
  }

  function pintar() {
    const estado = Object.fromEntries(datos.butacas.map(b => [b.butaca, b]));
    Plano.pintar($("#plano"), sala, {
      zonas: actual.principal_cerrado ? ["PL"] : null, seleccion: sel,
      estado: id => estado[id] ? estado[id].estado : "libre",
      titulo: id => `${Plano.nombre(sala, id)}${estado[id] ? ` — ${NOMBRES[estado[id].estado]}${estado[id].nota ? ` (${estado[id].nota})` : ""}` : ""}`,
      alPulsar: id => { if (estado[id] && estado[id].estado === "web") { aviso("Esa butaca es de una reserva web. Para liberarla, anula el pedido en la lista de abajo."); return; } sel.has(id) ? sel.delete(id) : sel.add(id); pintar(); },
    });
    const c = k => datos.butacas.filter(b => b.estado === k).length;
    const total = sala.zonas.filter(z => !actual.principal_cerrado || z.id === "PL").reduce((n, z) => n + z.filas.reduce((m, f) => m + f.tramos.reduce((o, t) => o + t.n.length, 0), 0), 0);
    const ocupadas = datos.butacas.length;
    $("#taq-cifras").innerHTML = `
      <div><b>${total - ocupadas}</b><span>Libres de ${total}</span></div>
      <div><b>${c("web")}</b><span>Reservas web</span></div>
      <div><b>${c("taquilla")}</b><span>Taquilla</span></div>
      <div><b>${c("invitacion")}</b><span>Invitaciones</span></div>
      <div><b>${c("bloqueada")}</b><span>Bloqueadas</span></div>
      <div><b>${euros(c("taquilla") * actual.precio + datos.pedidos.filter(p => p.estado === "pagado").reduce((s, p) => s + p.importe, 0))}</b><span>Recaudado${actual.precio ? "" : " (sin precio)"}</span></div>`;
    const acc = $("#taq-acciones"); acc.hidden = !sel.size;
    $("#taq-sel").innerHTML = `<b>${sel.size} seleccionada${sel.size === 1 ? "" : "s"}</b>${actual.precio ? ` · ${euros(sel.size * actual.precio)}` : ""}<br><span class="suave">${Plano.ordenar(sel).map(b => esc(Plano.nombre(sala, b))).join(" · ")}</span>`;
    $("#taq-pedidos").innerHTML = datos.pedidos.length ? `<table class="taq-pedidos"><thead><tr><th>Fecha</th><th>Nombre</th><th>Contacto</th><th>Butacas</th><th>Estado</th><th></th></tr></thead><tbody>${datos.pedidos.map(p => `
      <tr class="${p.estado}"><td>${new Date(p.creado).toLocaleString("es-ES", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</td><td>${esc(p.nombre)}</td><td>${p.estado === "invitacion" ? "—" : esc(p.email)}${p.telefono ? `<br>${esc(p.telefono)}` : ""}</td>
      <td>${p.butacas.map(b => esc(b.replace(/^PL-/, "Platea ").replace(/^PR-/, "Principal ").replace(/-(\d+)$/, ", butaca $1").replace(/ (\d+),/, " fila $1,"))).join("<br>")}</td>
      <td>${{ prueba: "Prueba", pagado: "Pagado", pendiente: "Pendiente de pago", anulado: "Anulado", invitacion: "Invitación" }[p.estado] || esc(p.estado)}</td>
      <td>${p.estado !== "anulado" ? `<a href="/entrada.html#${esc(p.id)}" target="_blank">Ver QR</a> · <a href="#" data-compartir="${esc(p.id)}" data-nombre="${esc(p.nombre)}">Enviar</a> · <a href="#" data-anular="${esc(p.id)}">Anular</a>` : ""}</td></tr>`).join("")}</tbody></table>` : `<p class="suave">Todavía no hay reservas web ni invitaciones.</p>`;
    $("#taq-pedidos").querySelectorAll("[data-compartir]").forEach(a => a.onclick = e => { e.preventDefault(); compartir(a.dataset.compartir, a.dataset.nombre); });
    $("#taq-pedidos").querySelectorAll("[data-anular]").forEach(a => a.onclick = async e => {
      e.preventDefault();
      if (!confirm("¿Anular este pedido y liberar sus butacas?")) return;
      try { await api("/api/taquilla", { method: "POST", body: JSON.stringify({ evento: actual.id, accion: "anular", pedido: a.dataset.anular }) }); cargar(); } catch (er) { if (er.message !== "401") alert(er.message); }
    });
  }

  async function compartir(id, nombre) {
    const url = `${location.origin}/entrada.html#${id}`;
    const texto = `${nombre && nombre !== "Invitación" ? nombre + ", aquí" : "Aquí"} tienes tu invitación para «${actual.titulo}». Enséñala en la entrada:`;
    try {
      if (navigator.share) { await navigator.share({ title: `Invitación · ${actual.titulo}`, text: texto, url }); return; }
      await navigator.clipboard.writeText(`${texto} ${url}`); aviso("Enlace copiado. Pégalo en WhatsApp o en un correo.");
    } catch (_) { /* cancelado */ }
  }

  function aviso(t) { const a = $("#taq-aviso"); if (!a) return; $("#taq-acciones").hidden = false; a.hidden = false; a.textContent = t; setTimeout(() => { a.hidden = true; if (!sel.size) $("#taq-acciones").hidden = true; }, 4000); }

  async function accion(que) {
    if (!sel.size) return;
    if (que === "liberar" && !confirm(`¿Liberar ${sel.size} butaca(s)?`)) return;
    try {
      const nombre = $("#taq-nota").value.trim();
      const r = await api("/api/taquilla", { method: "POST", body: JSON.stringify({ evento: actual.id, accion: que, butacas: [...sel], nota: nombre }) });
      sel.clear(); $("#taq-nota").value = ""; await cargar();
      const n = $("#taq-nueva");
      if (r.pedido) {
        n.hidden = false;
        n.innerHTML = `<b>Invitación creada${nombre ? ` para ${esc(nombre)}` : ""}.</b> <a href="/entrada.html#${esc(r.pedido)}" target="_blank">Ver QR</a> · <a href="#" id="taq-enviar">Enviar</a>`;
        $("#taq-enviar").onclick = e => { e.preventDefault(); compartir(r.pedido, nombre); };
        n.scrollIntoView({ behavior: "smooth", block: "center" });
      } else n.hidden = true;
      if (r.omitidas) aviso(`${r.omitidas} butaca(s) eran de reservas web y no se han cambiado.`);
    } catch (e) { if (e.message !== "401") aviso(e.message); }
  }
  iniciar();
})();
