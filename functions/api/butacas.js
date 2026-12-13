// Estado público de las butacas de un evento (solo libre / ocupada)
import { db, evento, resp, error, zonasAbiertas, precio, yaPaso } from "../_entradas.js";

export async function onRequestGet(ctx) {
  const id = new URL(ctx.request.url).searchParams.get("evento") || "";
  const ev = await evento(ctx, id);
  if (!ev || !ev.venta_web) return error("Este evento no tiene reserva de butacas.", 404);
  const base = await db(ctx.env);
  if (!base) return resp({ activa: false, motivo: "La reserva de butacas todavía no está activada." });
  const { results } = await base.prepare("SELECT butaca FROM butacas WHERE evento = ?").bind(id).all();
  return resp({
    activa: !yaPaso(ev), prueba: !ctx.env.STRIPE_SECRET_KEY, sala: ev.sala || "teatro-del-mar",
    zonas: zonasAbiertas(ev), precio: precio(ev), ocupadas: results.map(r => r.butaca),
  });
}
