/* Reserva de butacas en la página de cada evento */
(() => {
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const euros = n => n.toLocaleString("es-ES", { style: "currency", currency: "EUR" });

  window.iniciarReserva = async (ev, idEv) => {
    const caja = document.getElementById("reserva");
    if (!caja) return;
    let info;
    try { info = await fetch(`/api/butacas?evento=${encodeURIComponent(idEv)}`, { cache: "no-store" }).then(r => r.json()); } catch (_) { info = null; }
    if (!info || info.error || !info.activa) { caja.innerHTML = `<h2 class="titulo">Reserva de butacas</h2><p class="suave">${esc((info && (info.motivo || info.error)) || "La reserva no está disponible ahora mismo.")}</p>`; return; }
    const sala = await Plano.cargar(info.sala);
    const ocupadas = new Set(info.ocupadas), sel = new Set();
    caja.innerHTML = `
      <div class="reserva-cab"><h2 class="titulo">Elige tus butacas</h2>
        <p>${info.precio ? `${euros(info.precio)} por butaca.` : "Entrada gratuita con reserva."} Puedes elegir hasta 10.</p>
        ${info.prueba ? `<p class="aviso-prueba"><b>Modo de prueba.</b> Estamos probando el sistema: estas reservas todavía no son entradas válidas ni se cobra nada.</p>` : ""}
      </div>
      <div class="plano-leyenda"><span><i class="libre"></i>Libre</span><span><i class="sel"></i>Tu elección</span><span><i class="ocupada"></i>Ocupada</span></div>
      <div id="plano"></div>
      <div class="reserva-barra" id="reserva-barra" hidden><p class="reserva-resumen" id="reserva-resumen"></p><button type="button" class="boton amarillo peq" id="reserva-seguir">Continuar ↓</button></div>
      <form class="reserva-form" id="reserva-form" hidden>
        <h3 class="titulo" style="font-size:26px">Tus datos</h3>
        <div class="campos">
          <label>Nombre y apellidos<input name="nombre" required autocomplete="name"></label>
          <label>Correo<input name="email" type="email" required autocomplete="email"></label>
          <label>Teléfono (opcional)<input name="telefono" type="tel" autocomplete="tel"></label>
          <input name="web" class="oculto" tabindex="-1" autocomplete="off" aria-hidden="true">
        </div>
        <label class="check"><input type="checkbox" name="acepto" required> Acepto las <a href="/condiciones-entradas.html" target="_blank" rel="noopener">condiciones de venta</a> y la <a href="/unete.html#privacidad" target="_blank" rel="noopener">política de privacidad</a>.</label>
        <button class="boton amarillo" type="submit">${info.prueba ? "Hacer reserva de prueba" : info.precio ? "Pagar" : "Reservar"}</button>
        <p class="aviso" id="reserva-aviso" role="status" hidden></p>
      </form>`;
    const pintar = () => Plano.pintar(document.getElementById("plano"), sala, {
      zonas: info.zonas, seleccion: sel,
      estado: id => ocupadas.has(id) ? "ocupada" : "libre",
      alPulsar: id => {
        if (sel.has(id)) sel.delete(id); else if (sel.size < 10) sel.add(id);
        document.getElementById("reserva-form").hidden = !sel.size;
        document.getElementById("reserva-barra").hidden = !sel.size;
        document.getElementById("reserva-resumen").innerHTML = `<b>${sel.size} ${sel.size === 1 ? "butaca" : "butacas"}</b>${info.precio ? ` · ${euros(sel.size * info.precio)}` : ""}<br><span>${Plano.ordenar(sel).map(b => esc(Plano.nombre(sala, b))).join(" · ")}</span>`;
        pintar();
      },
    });
    pintar();
    document.getElementById("reserva-seguir").onclick = () => { const f = document.getElementById("reserva-form"); f.scrollIntoView({ behavior: "smooth", block: "start" }); setTimeout(() => f.nombre.focus({ preventScroll: true }), 400); };
    document.querySelectorAll("#plano .plano-scroll").forEach(c => { c.scrollLeft = (c.scrollWidth - c.clientWidth) / 2; });
    document.getElementById("reserva-form").addEventListener("submit", async e => {
      e.preventDefault();
      const f = e.target, aviso = document.getElementById("reserva-aviso"), boton = f.querySelector("button");
      boton.disabled = true; aviso.hidden = true;
      const datos = { evento: idEv, butacas: [...sel], nombre: f.nombre.value, email: f.email.value, telefono: f.telefono.value, web: f.web.value, acepto: f.acepto.checked };
      const r = await fetch("/api/reservar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(datos) }).then(x => x.json()).catch(() => ({ error: "No hay conexión. Vuelve a intentarlo." }));
      if (r.ok && r.pedido) { location.href = `/entrada.html#${r.pedido}`; return; }
      boton.disabled = false; aviso.hidden = false; aviso.textContent = r.error || "No se ha podido reservar.";
      if (r.error && /cogido|coger|disponible/.test(r.error)) {
        const n = await fetch(`/api/butacas?evento=${encodeURIComponent(idEv)}`, { cache: "no-store" }).then(x => x.json()).catch(() => null);
        if (n && n.ocupadas) { ocupadas.clear(); n.ocupadas.forEach(b => ocupadas.add(b)); [...sel].forEach(b => ocupadas.has(b) && sel.delete(b)); pintar(); }
      }
    });
  };
})();
