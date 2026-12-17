// Datos de una entrada a partir de su código (para mostrarla e imprimirla)
import { db, evento, resp, error } from "../_entradas.js";

export async function onRequestGet(ctx) {
  const t = new URL(ctx.request.url).searchParams.get("t") || "";
  if (!/^[a-f0-9]{24}$/.test(t)) return error("Entrada no válida.", 404);
  const base = await db(ctx.env);
  if (!base) return error("La reserva de butacas todavía no está activada.", 503);
  const p = await base.prepare("SELECT * FROM pedidos WHERE id = ?").bind(t).first();
  if (!p) return error("No encontramos esta entrada.", 404);
  const ev = await evento(ctx, p.evento);
  return resp({
    pedido: p.id, estado: p.estado, nombre: p.nombre, butacas: JSON.parse(p.butacas), importe: p.importe,
    evento: ev ? { id: p.evento, titulo: ev.titulo, fecha: ev.fecha, hora: ev.hora || "", lugar: ev.lugar || "", sala: ev.sala || "teatro-del-mar", cartel: ev.cartel || "" } : { id: p.evento },
  });
}
