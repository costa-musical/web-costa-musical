// Reserva de butacas por el público. De momento en modo prueba (sin pago).
import { db, evento, sala, resp, error, zonasAbiertas, precio, yaPaso, token, MAX_BUTACAS } from "../_entradas.js";

export async function onRequestPost(ctx) {
  const d = await ctx.request.json().catch(() => null);
  if (!d) return error("Datos no válidos.");
  if (d.web) return resp({ ok: true }); // trampa para robots
  const ev = await evento(ctx, String(d.evento || ""));
  if (!ev || !ev.venta_web) return error("Este evento no tiene reserva de butacas.", 404);
  if (yaPaso(ev)) return error("La reserva para este evento ya está cerrada.");
  const base = await db(ctx.env);
  if (!base) return error("La reserva de butacas todavía no está activada.", 503);
  const s = await sala(ctx, ev.sala || "teatro-del-mar");
  if (!s || s.numeracion_provisional) return error("El plano de esta sala todavía no está listo para la venta.");
  const abiertas = zonasAbiertas(ev, s);
  const butacas = [...new Set((Array.isArray(d.butacas) ? d.butacas : []).map(String))];
  if (!butacas.length) return error("Elige al menos una butaca.");
  if (butacas.length > MAX_BUTACAS) return error(`Puedes reservar como máximo ${MAX_BUTACAS} butacas por pedido.`);
  if (butacas.some(b => !s.ids.has(b) || !abiertas.includes(b.split("-")[0]))) return error("Alguna butaca no está disponible.");
  const nombre = String(d.nombre || "").trim().slice(0, 120), email = String(d.email || "").trim().slice(0, 160), telefono = String(d.telefono || "").trim().slice(0, 30);
  if (nombre.length < 2) return error("Escribe tu nombre.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return error("Escribe un correo válido.");
  if (!d.acepto) return error("Tienes que aceptar las condiciones.");

  const id = token(), ahora = Date.now(), prueba = !ctx.env.STRIPE_SECRET_KEY;
  try {
    await base.batch([
      ...butacas.map(b => base.prepare("INSERT INTO butacas (evento, butaca, estado, pedido, creado) VALUES (?, ?, 'web', ?, ?)").bind(String(d.evento), b, id, ahora)),
      base.prepare("INSERT INTO pedidos (id, evento, nombre, email, telefono, butacas, importe, estado, creado) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(id, String(d.evento), nombre, email, telefono, JSON.stringify(butacas), precio(ev) * butacas.length, prueba ? "prueba" : "pendiente", ahora),
    ]);
  } catch (e) {
    if (/UNIQUE|PRIMARY/i.test(String(e))) return error("Alguien acaba de coger alguna de esas butacas. Elige otras.", 409);
    throw e;
  }
  return resp({ ok: true, pedido: id, prueba });
}
