/* Programa de mano (díptico A5) a partir de los datos del evento */
(() => {
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const slug = t => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const idEvento = ev => ev.id || `${ev.fecha}-${slug(ev.titulo)}`;
  const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  const fecha = iso => { const [a, m, d] = iso.slice(0, 10).split("-").map(Number); return new Date(a, m - 1, d); };
  const fechaLarga = ev => { const f = fecha(ev.fecha); const t = ev.fecha_texto ? `${ev.fecha_texto} de ${f.getFullYear()}` : `${DIAS[f.getDay()]} ${f.getDate()} de ${MESES[f.getMonth()]} de ${f.getFullYear()}`; return t.charAt(0).toUpperCase() + t.slice(1); };
  const corta = ev => { const f = fecha(ev.fecha), m = MESES[f.getMonth()].slice(0, 3); const t = String(ev.fecha_texto || "").trim(); if (!t) return `${f.getDate()} ${m}`; return /^\d/.test(t) ? `${t} ${m}` : t.toLowerCase(); };
  const parrafos = t => String(t || "").split(/\n+/).map(x => x.trim()).filter(Boolean).map(p => `<p>${esc(p)}</p>`).join("");
  const cargar = n => fetch(`content/${n}.json`, { cache: "no-cache" }).then(r => r.ok ? r.json() : {}).catch(() => ({}));
  const qr = texto => { const q = qrcode(0, "M"); q.addData(texto); q.make(); return q.createDataURL(8, 2); };

  Promise.all(["agenda", "agrupaciones", "ajustes", "inicio"].map(cargar)).then(([ag, ens, aj, ini]) => {
    const id = decodeURIComponent(location.hash.slice(1));
    const eventos = (ag.eventos || []).filter(e => e && e.fecha);
    const ev = eventos.find(e => idEvento(e) === id);
    if (!ev) { $("#folleto").innerHTML = `<p class="cargando">No se ha encontrado el concierto. Vuelve a la agenda y pulsa «Programa de mano» en su página.</p>`; return; }
    const agr = (ens.agrupaciones || []).find(a => a.id === ev.agrupacion) || {};
    const dirActual = (agr.directores || []).find(d => /hoy|actual/i.test(d.periodo || ""));
    const director = ev.director || (dirActual && dirActual.nombre) || "";
    const web = String(aj.web_url || "https://costamusical.pages.dev").replace(/\/+$/, "");
    const url = `${web}/evento/${encodeURIComponent(idEvento(ev))}`;
    const organizan = ((ev.organizadores || []).length ? ev.organizadores : (aj.organizadores || [])).filter(c => c && c.nombre);
    const apoyos = (ev.apoyos || []).filter((c, i, t) => c && c.nombre && t.findIndex(x => x.nombre === c.nombre) === i && !organizan.some(o => o.nombre === c.nombre));
    const esLira = c => /(^|\/)logo\.png$/.test(c.logo || "");
    const logo = c => esLira(c) ? `<span class="org-lira"><span class="lira"></span><b>${esc(c.nombre).replace(/ (Costa)/, "<br>$1")}</b></span>` : c.logo ? `<img src="${esc(encodeURI(c.logo))}" alt="${esc(c.nombre)}">` : `<b>${esc(c.nombre)}</b>`;
    const hoy = fecha(ev.fecha);
    const proximos = eventos.filter(e => fecha(e.fecha) > hoy && e !== ev).sort((a, b) => a.fecha.localeCompare(b.fecha)).slice(0, 3);
    const ICONOS = {
      instagram: '<svg viewBox="0 0 24 24" aria-label="Instagram"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="17.4" cy="6.6" r="1.4" fill="currentColor"/></svg>',
      tiktok: '<svg viewBox="0 0 24 24" aria-label="TikTok"><path fill="currentColor" d="M16.6 2h-3.4v13.3a2.9 2.9 0 1 1-2.9-2.9c.3 0 .6 0 .9.1V9.1a6.4 6.4 0 1 0 5.4 6.3V8.6a8 8 0 0 0 4.4 1.4V6.6a4.5 4.5 0 0 1-4.4-4.6z"/></svg>',
      youtube: '<svg viewBox="0 0 24 24" aria-label="YouTube"><path fill="currentColor" d="M22 7.5a3 3 0 0 0-2.1-2.1C18 5 12 5 12 5s-6 0-7.9.4A3 3 0 0 0 2 7.5 31 31 0 0 0 1.6 12 31 31 0 0 0 2 16.5a3 3 0 0 0 2.1 2.1C6 19 12 19 12 19s6 0 7.9-.4a3 3 0 0 0 2.1-2.1 31 31 0 0 0 .4-4.5 31 31 0 0 0-.4-4.5zM10 15.2V8.8l5.3 3.2z"/></svg>',
    };
    const cuentas = [["instagram", aj.instagram], ["tiktok", aj.tiktok], ["youtube", aj.youtube]].filter(([, v]) => v);
    const norm = v => String(v).trim().replace(/^@?/, "@").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const mismoUsuario = cuentas.length && cuentas.every(([, v]) => norm(v) === norm(cuentas[0][1]));
    const redes = !cuentas.length ? "" : mismoUsuario
      ? `<p class="redes"><span class="iconos">${cuentas.map(([k]) => ICONOS[k]).join("")}</span><span>${esc(String(cuentas[0][1]).trim().replace(/^@?/, "@"))}</span></p>`
      : `<p class="redes">${cuentas.map(([k, v]) => `<span class="red">${ICONOS[k]}${esc(v)}</span>`).join("")}</p>`;
    document.title = `Programa de mano · ${ev.titulo} · Costa Musical`;
    $("#volver").href = `/evento/${encodeURIComponent(idEvento(ev))}`;

    const portada = ev.cartel
      ? `<section class="panel portada"><span class="fondo" style="background-image:url('${esc(encodeURI(ev.cartel))}')"></span><img class="cartel" src="${esc(encodeURI(ev.cartel))}" alt=""></section>`
      : `<section class="panel portada sin-cartel"><div><span class="p-agr">${esc(agr.nombre || "Costa Musical")}</span><h1>${esc(ev.titulo)}</h1></div><span class="lira" style="width:30mm;height:40mm;color:var(--oro);opacity:.9"></span><div class="p-fecha"><b>${esc(fechaLarga(ev))}</b>${esc([ev.hora, ev.lugar].filter(Boolean).join(" · "))}</div></section>`;

    const contra = `<section class="panel contra">
      <div class="marca"><span class="lira"></span><b>${esc(agr.nombre || "Costa Musical")}</b></div>
      ${proximos.length ? `<div class="prox"><h3>Próximas citas</h3><ul>${proximos.map(e => `<li><b>${esc(corta(e))}</b><span>${esc(e.titulo)}${e.lugar && !/^\s*salida/i.test(e.lugar) ? " · " + esc(e.lugar.split(",")[0]) : ""}</span></li>`).join("")}</ul></div>` : ""}
      <div class="qr"><img src="${qr(url)}" alt=""><div><b>Toda la información en la web</b><span>${esc(web.replace(/^https?:\/\//, ""))}<br>Agenda, fotos, cursos y cómo unirte.</span></div></div>
      ${organizan.length || apoyos.length ? `<div class="entidades">${organizan.length ? `<div><h3>Organizan</h3><div class="apoyos">${organizan.map(logo).join("")}</div></div>` : ""}${apoyos.length ? `<div><h3>Colaboran</h3><div class="apoyos">${apoyos.map(logo).join("")}</div></div>` : ""}</div>` : ""}
      ${redes}
    </section>`;

    const ficha = [["Dirección", director], [/^\s*coro\b/i.test(ev.solistas || "") ? "Coro" : "Solistas", ev.solistas], ["Fecha", `${fechaLarga(ev)}${ev.hora ? " · " + ev.hora : ""}`], ["Lugar", ev.lugar]].filter(([, v]) => v);
    const izq = `<section class="panel interior">
      <span class="etq">${esc(agr.nombre || "Costa Musical")}</span>
      <h2>${esc(ev.titulo)}</h2>
      <div class="texto">${parrafos(ev.texto_folleto || ev.texto || ev.descripcion)}</div>
      <dl class="ficha">${ficha.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
    </section>`;
    const obras = (ev.programa || []).filter(o => o && o.obra);
    const der = `<section class="panel interior">
      <h2>Programa</h2>
      <div class="programa-caja"><ol class="programa${obras.some(o => o.temas) || obras.length > 7 ? " compacto" : ""}">${obras.map(o => /^\s*(—|-{2,}|descanso|primera parte|segunda parte|parte)/i.test(o.obra) && !o.autor
        ? `<li class="parte">${esc(o.obra.replace(/^[\s—-]+|[\s—-]+$/g, ""))}</li>`
        : `<li><b>${esc(o.obra)}</b>${o.autor ? `<span>${esc(o.autor)}</span>` : ""}${o.temas ? `<em>${esc(o.temas)}</em>` : ""}</li>`).join("")}</ol></div>
      ${ev.agradecimientos ? `<p class="agradece">${esc(ev.agradecimientos)}</p>` : ""}
      <div class="pie-int"><span class="lira"></span>Gracias por acompañarnos. Por favor, silencia tu móvil durante el concierto.</div>
    </section>`;

    if (new URLSearchParams(location.search).get("formato") === "movil") {
      // Una página A5 por cara, en orden de lectura, para leer en el móvil
      document.body.classList.add("movil");
      const st = document.createElement("style"); st.textContent = "@page{size:A5 portrait;margin:0}"; document.head.append(st);
      $("#folleto").innerHTML = [portada, izq, der, contra].map(p => `<div class="hoja a5">${p}</div>`).join("");
    } else
    $("#folleto").innerHTML = `<p class="cara-etq no-imprimir">Cara exterior (contraportada · portada)</p><div class="hoja">${contra}${portada}</div>
      <p class="cara-etq no-imprimir">Cara interior</p><div class="hoja">${izq}${der}</div>`;
  });
  document.getElementById("imprimir").addEventListener("click", () => window.print());
})();
