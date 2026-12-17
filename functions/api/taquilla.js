// Taquilla: estado completo y cambios manuales (venta física, invitaciones, bloqueos)
import { db, evento, sala, resp, error, autorizado, precio, token } from "../_entradas.js";
import { json, idEvento } from "../_comun.js";

const ESTADOS = ["taquilla", "invitacion", "bloqueada"];

// Quita butacas de los lotes de taquilla o invitaciones a los que pertenecían (si se quedan vacíos, se anulan)
async function sacarDeLotes(base, idEv, butacas) {
  const { results } = await base.prepare(`SELECT DISTINCT pedido FROM butacas WHERE evento = ? AND estado IN ('invitacion', 'taquilla') AND pedido IS NOT NULL AND butaca IN (${butacas.map(() => "?").join(",")})`).bind(idEv, ...butacas).all();
  for (const { pedido } of results) {
    const p = await base.prepare("SELECT butacas, importe FROM pedidos WHERE id = ?").bind(pedido).first();
    if (!p) continue;
    const antes = JSON.parse(p.butacas), quedan = antes.filter(b => !butacas.includes(b));
    const importe = antes.length ? (p.importe / antes.length) * quedan.length : 0;
    await base.prepare(quedan.length ? "UPDATE pedidos SET butacas = ?, importe = ? WHERE id = ?" : "UPDATE pedidos SET butacas = ?, importe = ?, estado = 'anulado' WHERE id = ?").bind(JSON.stringify(quedan), importe, pedido).run();
  }
}

export async function onRequestGet(ctx) {
  const quien = await autorizado(ctx.request, ctx.env);
  if (!quien) return error("Necesitas entrar con una cuenta que pueda editar la web.", 401);
  const id = new URL(ctx.request.url).searchParams.get("evento");
  if (!id) {
    const ag = await json(ctx, "/content/agenda.json");
    const lista = ((ag && ag.eventos) || []).filter(e => e && e.fecha && e.venta_web)
      .map(e => ({ id: idEvento(e), titulo: e.titulo, fecha: e.fecha, hora: e.hora || "", precio: precio(e), sala: e.sala || "teatro-del-mar", principal_cerrado: !!e.principal_cerrado }))
      .sort((a, b) => a.fecha.localeCompare(b.fecha));
    return resp({ usuario: quien, eventos: lista, base: !!ctx.env.DB });
  }
  const base = await db(ctx.env);
  if (!base) return error("Falta enlazar la base de datos (DB) en Cloudflare.", 503);
  const [b, p] = await Promise.all([
    base.prepare("SELECT butaca, estado, pedido, nota FROM butacas WHERE evento = ?").bind(id).all(),
    base.prepare("SELECT id, nombre, email, telefono, butacas, importe, estado, creado, grupo FROM pedidos WHERE evento = ? ORDER BY creado DESC").bind(id).all(),
  ]);
  return resp({ usuario: quien, butacas: b.results, pedidos: p.results.map(x => ({ ...x, butacas: JSON.parse(x.butacas) })) });
}

export async function onRequestPost(ctx) {
  const quien = await autorizado(ctx.request, ctx.env);
  if (!quien) return error("Necesitas entrar con una cuenta que pueda editar la web.", 401);
  const d = await ctx.request.json().catch(() => null);
  if (!d) return error("Datos no válidos.");
  const ev = await evento(ctx, String(d.evento || ""));
  if (!ev) return error("Evento no encontrado.", 404);
  const base = await db(ctx.env);
  if (!base) return error("Falta enlazar la base de datos (DB) en Cloudflare.", 503);
  const ahora = Date.now(), idEv = String(d.evento);

  if (d.accion === "grupo") {
    const r = await base.prepare("UPDATE pedidos SET grupo = ? WHERE id = ? AND evento = ? AND estado = 'taquilla'").bind(String(d.grupo || "").trim().slice(0, 40) || null, String(d.pedido || ""), idEv).run();
    return resp({ ok: true, cambiados: r.meta && r.meta.changes });
  }
  if (d.accion === "anular") {
    const p = await base.prepare("SELECT id FROM pedidos WHERE id = ? AND evento = ?").bind(String(d.pedido || ""), idEv).first();
    if (!p) return error("Pedido no encontrado.", 404);
    await base.batch([
      base.prepare("DELETE FROM butacas WHERE evento = ? AND pedido = ?").bind(idEv, p.id),
      base.prepare("UPDATE pedidos SET estado = 'anulado' WHERE id = ?").bind(p.id),
    ]);
    return resp({ ok: true });
  }

  const s = await sala(ctx, ev.sala || "teatro-del-mar");
  if (!s) return error("No encontramos el plano de esta sala.", 404);
  const butacas = [...new Set((Array.isArray(d.butacas) ? d.butacas : []).map(String))].filter(b => s.ids.has(b));
  if (!butacas.length) return error("No has elegido butacas.");
  const nota = String(d.nota || "").trim().slice(0, 120) || null;

  const libres = (await base.prepare(`SELECT butaca FROM butacas WHERE evento = ? AND estado = 'web' AND butaca IN (${butacas.map(() => "?").join(",")})`).bind(idEv, ...butacas).all()).results.map(r => r.butaca);
  const cambiables = butacas.filter(b => !libres.includes(b));
  if (!cambiables.length) return error("Esas butacas son de reservas web. Anula el pedido para liberarlas.");
  await sacarDeLotes(base, idEv, cambiables);

  if (d.accion === "liberar") {
    await base.batch(cambiables.map(b => base.prepare("DELETE FROM butacas WHERE evento = ? AND butaca = ? AND estado != 'web'").bind(idEv, b)));
    return resp({ ok: true });
  }
  if (!ESTADOS.includes(d.accion)) return error("Acción no válida.");
  const pedido = d.accion === "invitacion" || d.accion === "taquilla" ? token() : null;
  const importe = d.accion === "taquilla" ? precio(ev) * cambiables.length : 0;
  await base.batch([
    ...cambiables.map(b => base.prepare(
      `INSERT INTO butacas (evento, butaca, estado, pedido, nota, creado) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (evento, butaca) DO UPDATE SET estado = excluded.estado, pedido = excluded.pedido, nota = excluded.nota, creado = excluded.creado WHERE butacas.estado != 'web'`
    ).bind(idEv, b, d.accion, pedido, nota ? `${nota} · ${quien}` : quien, ahora)),
    ...(pedido ? [base.prepare("INSERT INTO pedidos (id, evento, nombre, email, telefono, butacas, importe, estado, creado, grupo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(pedido, idEv, nota || (d.accion === "invitacion" ? "Invitación" : "Sin nombre"), quien, d.accion, JSON.stringify(cambiables), importe, d.accion, ahora, d.accion === "taquilla" ? (String(d.grupo || "").trim().slice(0, 40) || null) : null)] : []),
  ]);
  return resp({ ok: true, pedido, omitidas: libres.length });
}
