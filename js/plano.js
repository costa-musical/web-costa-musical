/* Plano de butacas dibujado en SVG a partir de content/salas/<sala>.json */
(() => {
  const NS = "http://www.w3.org/2000/svg";
  const el = (n, a = {}, txt) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; return e; };

  // opciones: zonas (ids visibles), estado(id) -> clase, seleccion (Set), alPulsar(id), titulo(id) -> texto
  function pintar(cont, sala, op) {
    cont.innerHTML = sala.numeracion_provisional ? `<p class="aviso-prueba"><b>Numeración provisional.</b> Los números de butaca de esta sala están sin confirmar: no imprimas entradas con ellos todavía.</p>` : "";
    const pmr = new Set(sala.pmr || []);
    sala.zonas.filter(z => !op.zonas || op.zonas.includes(z.id)).forEach(z => {
      let min = Infinity, max = -Infinity;
      z.filas.forEach(f => f.tramos.forEach(t => { min = Math.min(min, t.x); max = Math.max(max, t.x + t.n.length - 1); }));
      const etq = 2.4, ancho = max - min + 1 + etq * 2, alto = z.filas.length * 1.08 + (z.escenario ? 2.2 : 0.2);
      const sv = el("svg", { viewBox: `${min - etq} -0.3 ${ancho} ${alto}`, class: "plano-svg", role: "group", "aria-label": z.nombre });
      z.filas.forEach((f, i) => {
        const y = i * 1.08;
        const et = f.etiqueta || `Fila ${f.fila}`;
        sv.append(el("text", { x: min - etq + 0.1, y: y + 0.62, class: "plano-fila" }, et));
        if (!f.etiqueta) sv.append(el("text", { x: max + etq - 0.1, y: y + 0.62, class: "plano-fila", "text-anchor": "end" }, et));
        (f.pilares || []).forEach(p => { const r = el("rect", { x: p + 0.25, y: y + 0.18, width: 0.5, height: 0.5, class: "plano-pilar" }); r.append(el("title", {}, "Pilar")); sv.append(r); });
        f.tramos.forEach(t => t.n.forEach((n, j) => {
          const id = `${z.id}-${f.fila}-${n}`, x = t.x + j;
          const clase = op.estado(id), sel = op.seleccion && op.seleccion.has(id);
          const g = el("g", { class: `butaca ${clase}${sel ? " sel" : ""}${pmr.has(id) ? " pmr" : ""}`, "data-id": id, tabindex: op.alPulsar && clase !== "ocupada" ? 0 : -1, role: "button", "aria-pressed": sel ? "true" : "false" });
          g.append(el("title", {}, op.titulo ? op.titulo(id) : nombre(sala, id)));
          const r = el("rect", { x: x + 0.07, y, width: 0.86, height: 0.86, rx: 0.16 });
          const col = !sel && op.color && op.color(id);
          if (col) r.setAttribute("style", `fill:${col};stroke:${col}`);
          g.append(r);
          if (pmr.has(id)) g.append(el("path", { class: "plano-silla", transform: `translate(${x + 0.17} ${y + 0.11}) scale(.0275)`, d: "M9.5 3.2a1.9 1.9 0 1 1 0 .01M9.5 7v7h7l3 6M9.5 10h5.5M7 11a6 6 0 1 0 8.2 7.6" }));
          else g.append(el("text", { x: x + 0.5, y: y + 0.6, "text-anchor": "middle" }, n));
          sv.append(g);
        }));
      });
      const ye = z.filas.length * 1.08 + 0.5;
      if (z.escenario) {
        sv.append(el("rect", { x: min + 2, y: ye, width: max - min - 3, height: 1.1, rx: 0.3, class: "plano-escenario" }));
        sv.append(el("text", { x: (min + max + 1) / 2, y: ye + 0.75, "text-anchor": "middle", class: "plano-escenario-txt" }, z.escenario));
      }
      // Las zonas pequeñas (palcos) no se estiran: misma escala aproximada que las grandes
      if (ancho < 20) { sv.style.minWidth = "0"; sv.style.maxWidth = `${Math.round(ancho * 30)}px`; }
      const bloque = document.createElement("div");
      bloque.className = `plano-zona${ancho < 20 ? " pequena" : ""}`;
      bloque.innerHTML = `<h3>${z.nombre}</h3>`;
      const caja = document.createElement("div"); caja.className = "plano-scroll"; caja.append(sv); bloque.append(caja);
      cont.append(bloque);
      if (op.alPulsar) {
        const pulsar = e => { const g = e.target.closest(".butaca"); if (g && !g.classList.contains("ocupada")) op.alPulsar(g.dataset.id); };
        sv.addEventListener("click", pulsar);
        sv.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pulsar(e); } });
      }
    });
  }
  const nombre = (sala, id) => {
    const [z, f, n] = id.split("-"); const zona = sala.zonas.find(x => x.id === z);
    const fila = zona && zona.filas.find(x => String(x.fila) === f), silla = (sala.pmr || []).includes(id);
    return `${zona ? zona.nombre.replace(/ \(.*/, "") : z}, ${fila && fila.etiqueta ? fila.etiqueta.toLowerCase() : `fila ${f}`}, ${silla ? "plaza para silla de ruedas" : "butaca"} ${n}`;
  };
  const ordenar = ids => [...ids].sort((a, b) => { const [za, fa, na] = a.split("-"), [zb, fb, nb] = b.split("-"); return za.localeCompare(zb) || fa - fb || na - nb; });
  window.Plano = { pintar, nombre, ordenar, cargar: id => fetch(`/content/salas/${id || "teatro-del-mar"}.json`).then(r => r.json()) };
})();
