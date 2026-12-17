/* Muestra una entrada (o reserva de prueba) con su QR */
(() => {
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  const larga = iso => { const [a, m, d] = String(iso).slice(0, 10).split("-").map(Number); const f = new Date(a, m - 1, d); const t = `${DIAS[f.getDay()]} ${d} de ${MESES[m - 1]} de ${a}`; return t[0].toUpperCase() + t.slice(1); };
  const caja = document.getElementById("entrada");
  const t = location.hash.slice(1);
  fetch(`/api/entrada?t=${encodeURIComponent(t)}`, { cache: "no-store" }).then(r => r.json()).then(async e => [e, await fetch(`/content/salas/${(e.evento && e.evento.sala) || "teatro-del-mar"}.json`).then(r => r.json())]).then(([e, sala]) => {
    if (e.error) { caja.innerHTML = `<h1 class="titulo">Entrada no encontrada</h1><p>${esc(e.error)}</p><p><a href="agenda.html">Volver a la agenda</a></p>`; return; }
    const nombreButaca = id => { const [z, f, n] = id.split("-"); const zona = sala.zonas.find(x => x.id === z), fila = zona && zona.filas.find(x => String(x.fila) === f); return `${zona ? zona.nombre.replace(/ \(.*/, "") : z} · ${fila && fila.etiqueta ? fila.etiqueta.toLowerCase() : `fila ${f}`} · ${(sala.pmr || []).includes(id) ? "silla de ruedas" : "butaca"} ${n}`; };
    const q = qrcode(0, "M"); q.addData(`${location.origin}/entrada.html#${e.pedido}`); q.make();
    const anulada = e.estado === "anulado", prueba = e.estado === "prueba", taquilla = e.estado === "taquilla", invitacion = e.estado === "invitacion";
    document.title = `Entrada · ${e.evento.titulo || "Concierto"} · Costa Musical`;
    caja.innerHTML = `
      <p class="no-imprimir" style="font-weight:700">${anulada ? "Esta entrada está anulada." : invitacion ? "Esta es tu invitación. Guárdala o imprímela y enséñala en la entrada." : prueba ? "¡Reserva de prueba hecha! Así se verá tu entrada." : "¡Listo! Esta es tu entrada. Guárdala o imprímela."}</p>
      <article class="entrada">
        <div class="entrada-cab"><small>Costa Musical · ${invitacion ? `Invitación${e.butacas.length > 1 ? ` (${e.butacas.length} butacas)` : ""}` : `Entrada${e.butacas.length > 1 ? `s (${e.butacas.length})` : ""}`}</small><h1>${esc(e.evento.titulo || "Concierto")}</h1></div>
        <div class="entrada-cuerpo">
          <dl>
            <div><dt>Cuándo</dt><dd>${e.evento.fecha ? esc(larga(e.evento.fecha)) : ""}${e.evento.hora ? ` · ${esc(e.evento.hora)}` : ""}</dd></div>
            ${e.evento.lugar ? `<div><dt>Dónde</dt><dd>${esc(e.evento.lugar)}</dd></div>` : ""}
            ${e.nombre && !["Invitación", "Sin nombre"].includes(e.nombre) ? `<div><dt>A nombre de</dt><dd>${esc(e.nombre)}</dd></div>` : ""}
            <div><dt>Butacas</dt><dd class="entrada-butacas">${e.butacas.map(b => `<span>${esc(nombreButaca(b))}</span>`).join("")}</dd></div>
            ${e.importe ? `<div><dt>Importe</dt><dd>${e.importe.toLocaleString("es-ES", { style: "currency", currency: "EUR" })}</dd></div>` : ""}
          </dl>
          <div class="entrada-qr">${anulada ? "<p><b>ANULADA</b></p>" : `<img src="${q.createDataURL(6, 2)}" alt="Código QR de la entrada"><p>${esc(e.pedido.slice(0, 8).toUpperCase())}</p>`}</div>
        </div>
        ${prueba ? `<p class="entrada-prueba"><b>Reserva de prueba:</b> no es una entrada válida todavía.</p>` : ""}
      </article>
      <div class="acciones no-imprimir" style="justify-content:center">
        <button class="boton amarillo" type="button" onclick="print()">Imprimir o guardar PDF</button>
        ${e.evento.id ? `<a class="boton blanco" href="/evento/${encodeURIComponent(e.evento.id)}">Volver al concierto</a>` : ""}
      </div>
      <p class="suave no-imprimir" style="text-align:center">Guarda el enlace de esta página: es tu entrada.</p>`;
  }).catch(() => { caja.innerHTML = `<p>No se ha podido cargar la entrada. Comprueba la conexión y recarga la página.</p>`; });
})();
