// Taquilla: estado completo y cambios manuales (venta física, invitaciones, bloqueos)
import { db, evento, sala, resp, error, autorizado, precio, token } from "../_entradas.js";
import { json, idEvento } from "../_comun.js";

const ESTADOS = ["taquilla", "invitacion", "bloqueada"];

// Quita butacas de las invitaciones a las que pertenecían (si se quedan vacías, se anulan)
async function sacarDeInvitaciones(base, idEv, butacas) {
  const { results } = await base.prepare(`SELECT DISTINCT pedido FROM butacas WHERE evento = ? AND estado = 'invitacion' AND pedido IS NOT NULL AND butaca IN (${butacas.map(() => "?").join(",")})`).bind(idEv, ...butacas).all();
  for (const { pedido } of results) {
    const p = await base.prepare("SELECT butacas FROM pedidos WHERE id = ?").bind(pedido).first();
    if (!p) continue;
    const quedan = JSON.parse(p.butacas).filter(b => !butacas.includes(b));
    await base.prepare(quedan.length ? "UPDATE pedidos SET butacas = ? WHERE id = ?" : "UPDATE pedidos SET butacas = ?, estado = 'anulado' WHERE id = ?").bind(JSON.stringify(quedan), pedido).run();
  }
}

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

  const libres = (await base.prepare(`SELECT butaca FROM butacas WHERE evento = ? AND estado = 'web' AND butaca IN (${butacas.map(() => "?").join(",")})`).bind(idEv, ...butacas).all()).results.map(r => r.butaca);
  const cambiables = butacas.filter(b => !libres.includes(b));
  if (!cambiables.length) return error("Esas butacas son de reservas web. Anula el pedido para liberarlas.");
  await sacarDeInvitaciones(base, idEv, cambiables);

  if (d.accion === "liberar") {
    await base.batch(cambiables.map(b => base.prepare("DELETE FROM butacas WHERE evento = ? AND butaca = ? AND estado != 'web'").bind(idEv, b)));
    return resp({ ok: true });
  }
  if (!ESTADOS.includes(d.accion)) return error("Acción no válida.");
  const pedido = d.accion === "invitacion" ? token() : null;
  await base.batch([
    ...cambiables.map(b => base.prepare(
      `INSERT INTO butacas (evento, butaca, estado, pedido, nota, creado) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (evento, butaca) DO UPDATE SET estado = excluded.estado, pedido = excluded.pedido, nota = excluded.nota, creado = excluded.creado WHERE butacas.estado != 'web'`
    ).bind(idEv, b, d.accion, pedido, nota ? `${nota} · ${quien}` : quien, ahora)),
    ...(pedido ? [base.prepare("INSERT INTO pedidos (id, evento, nombre, email, telefono, butacas, importe, estado, creado) VALUES (?, ?, ?, '', '', ?, 0, 'invitacion', ?)")
      .bind(pedido, idEv, nota || "Invitación", JSON.stringify(cambiables), ahora)] : []),
  ]);
  return resp({ ok: true, pedido, omitidas: libres.length });
}
