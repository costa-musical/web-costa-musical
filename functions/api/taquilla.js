// Taquilla: estado completo y cambios manuales (venta física, invitaciones, bloqueos)
import { db, evento, sala, resp, error, autorizado, precio } from "../_entradas.js";
import { json, idEvento } from "../_comun.js";

const ESTADOS = ["taquilla", "invitacion", "bloqueada"];

export async function onRequestGet(ctx) {
  const quien = await autorizado(ctx.request, ctx.env);
  if (!quien) return error("Necesitas entrar con una cuenta que pueda editar la web.", 401);
  const id = new URL(ctx.request.url).searchParams.get("evento");
  if (!id) {
    const ag = await json(ctx, "/content/agenda.json");
    const lista = ((ag && ag.eventos) || []).filter(e => e && e.fecha && e.venta_web)
      .map(e => ({ id: idEvento(e), titulo: e.titulo, fecha: e.fecha, hora: e.hora || "", precio: precio(e), principal_cerrado: !!e.principal_cerrado }))
      .sort((a, b) => a.fecha.localeCompare(b.fecha));
    return resp({ usuario: quien, eventos: lista, base: !!ctx.env.DB });
  }
  const base = await db(ctx.env);
  if (!base) return error("Falta enlazar la base de datos (DB) en Cloudflare.", 503);
  const [b, p] = await Promise.all([
    base.prepare("SELECT butaca, estado, pedido, nota FROM butacas WHERE evento = ?").bind(id).all(),
    base.prepare("SELECT id, nombre, email, telefono, butacas, importe, estado, creado FROM pedidos WHERE evento = ? ORDER BY creado DESC").bind(id).all(),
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
  const butacas = [...new Set((Array.isArray(d.butacas) ? d.butacas : []).map(String))].filter(b => s.ids.has(b));
  if (!butacas.length) return error("No has elegido butacas.");
  const nota = String(d.nota || "").trim().slice(0, 120) || null;

  if (d.accion === "liberar") {
    await base.batch(butacas.map(b => base.prepare("DELETE FROM butacas WHERE evento = ? AND butaca = ? AND estado != 'web'").bind(idEv, b)));
    return resp({ ok: true });
  }
  if (!ESTADOS.includes(d.accion)) return error("Acción no válida.");
  await base.batch(butacas.map(b => base.prepare(
    `INSERT INTO butacas (evento, butaca, estado, nota, creado) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (evento, butaca) DO UPDATE SET estado = excluded.estado, nota = excluded.nota, creado = excluded.creado WHERE butacas.estado != 'web'`
  ).bind(idEv, b, d.accion, nota ? `${nota} · ${quien}` : quien, ahora)));
  return resp({ ok: true });
}
