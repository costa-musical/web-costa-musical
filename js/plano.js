/* Plano de butacas dibujado en SVG a partir de content/salas/<sala>.json */
(() => {
  const NS = "http://www.w3.org/2000/svg";
  const el = (n, a = {}, txt) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; return e; };

  // opciones: zonas (ids visibles), estado(id) -> clase, seleccion (Set), alPulsar(id), titulo(id) -> texto
  function pintar(cont, sala, op) {
    cont.innerHTML = "";
    sala.zonas.filter(z => !op.zonas || op.zonas.includes(z.id)).forEach(z => {
      let min = Infinity, max = -Infinity;
      z.filas.forEach(f => f.tramos.forEach(t => { min = Math.min(min, t.x); max = Math.max(max, t.x + t.n.length - 1); }));
      const etq = 2.4, ancho = max - min + 1 + etq * 2, alto = z.filas.length * 1.08 + 2.2;
      const sv = el("svg", { viewBox: `${min - etq} -0.3 ${ancho} ${alto}`, class: "plano-svg", role: "group", "aria-label": z.nombre });
      z.filas.forEach((f, i) => {
        const y = i * 1.08;
        sv.append(el("text", { x: min - etq + 0.1, y: y + 0.62, class: "plano-fila" }, `Fila ${f.fila}`));
        sv.append(el("text", { x: max + etq - 0.1, y: y + 0.62, class: "plano-fila", "text-anchor": "end" }, `Fila ${f.fila}`));
        f.tramos.forEach(t => t.n.forEach((n, j) => {
          const id = `${z.id}-${f.fila}-${n}`, x = t.x + j;
          const clase = op.estado(id), sel = op.seleccion && op.seleccion.has(id);
          const g = el("g", { class: `butaca ${clase}${sel ? " sel" : ""}`, "data-id": id, tabindex: op.alPulsar && clase !== "ocupada" ? 0 : -1, role: "button", "aria-pressed": sel ? "true" : "false" });
          g.append(el("title", {}, op.titulo ? op.titulo(id) : `${z.nombre}, fila ${f.fila}, butaca ${n}`));
          const r = el("rect", { x: x + 0.07, y, width: 0.86, height: 0.86, rx: 0.16 });
          const col = !sel && op.color && op.color(id);
          if (col) r.setAttribute("style", `fill:${col};stroke:${col}`);
          g.append(r);
          g.append(el("text", { x: x + 0.5, y: y + 0.6, "text-anchor": "middle" }, n));
          sv.append(g);
        }));
      });
      const ye = z.filas.length * 1.08 + 0.5;
      sv.append(el("rect", { x: min + 2, y: ye, width: max - min - 3, height: 1.1, rx: 0.3, class: "plano-escenario" }));
      sv.append(el("text", { x: (min + max + 1) / 2, y: ye + 0.75, "text-anchor": "middle", class: "plano-escenario-txt" }, z.id === "PR" ? "ESCENARIO (abajo, en la planta baja)" : "ESCENARIO"));
      const bloque = document.createElement("div");
      bloque.className = "plano-zona";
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
    return `${zona ? zona.nombre.replace(/ \(.*/, "") : z}, fila ${f}, butaca ${n}`;
  };
  const ordenar = ids => [...ids].sort((a, b) => { const [za, fa, na] = a.split("-"), [zb, fb, nb] = b.split("-"); return za.localeCompare(zb) || fa - fb || na - nb; });
  window.Plano = { pintar, nombre, ordenar, cargar: id => fetch(`/content/salas/${id || "teatro-del-mar"}.json`).then(r => r.json()) };
})();
