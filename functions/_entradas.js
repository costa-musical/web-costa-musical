// Utilidades de la venta y reserva de entradas (base de datos D1 enlazada como "DB")
import { json, idEvento } from "./_comun.js";

export const REPO = "costa-musical/web-costa-musical";
export const MAX_BUTACAS = 10;

export const resp = (datos, status = 200) => new Response(JSON.stringify(datos), {
  status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
});
export const error = (mensaje, status = 400) => resp({ error: mensaje }, status);

let listo = false;
export async function db(env) {
  if (!env.DB) return null;
  if (!listo) {
    await env.DB.batch([
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS butacas (evento TEXT NOT NULL, butaca TEXT NOT NULL, estado TEXT NOT NULL, pedido TEXT, nota TEXT, creado INTEGER NOT NULL, PRIMARY KEY (evento, butaca))`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS pedidos (id TEXT PRIMARY KEY, evento TEXT NOT NULL, nombre TEXT, email TEXT, telefono TEXT, butacas TEXT NOT NULL, importe REAL NOT NULL DEFAULT 0, estado TEXT NOT NULL, creado INTEGER NOT NULL)`),
      env.DB.prepare(`CREATE INDEX IF NOT EXISTS pedidos_evento ON pedidos (evento)`),
    ]);
    try { await env.DB.prepare("ALTER TABLE pedidos ADD COLUMN grupo TEXT").run(); } catch (_) { /* ya existe */ }
    listo = true;
  }
  return env.DB;
}

// Sala y lista de ids de butaca válidos ("PL-3-15" = platea, fila 3, butaca 15)
export async function sala(ctx, id = "teatro-del-mar") {
  const s = await json(ctx, `/content/salas/${id}.json`);
  if (!s) return null;
  s.ids = new Set();
  s.zonas.forEach(z => z.filas.forEach(f => f.tramos.forEach(t => t.n.forEach(n => s.ids.add(`${z.id}-${f.fila}-${n}`)))));
  return s;
}

export async function evento(ctx, id) {
  const ag = await json(ctx, "/content/agenda.json");
  return ((ag && ag.eventos) || []).find(e => e && e.fecha && idEvento(e) === id) || null;
}

// Zonas a la venta: todas, o solo las básicas de la sala si se marca «Abrir solo la zona principal»
export const zonasAbiertas = (ev, s) => (ev.principal_cerrado ? s.basicas || ["PL"] : s.zonas.map(z => z.id));
// Precio por butaca: el campo numérico y, si está vacío, el primer número del texto «Precio» (p. ej. «3 €»)
export const precio = ev => {
  const n = Number(String(ev.precio_entrada ?? "").replace(",", "."));
  if (n > 0) return n;
  const m = String(ev.gratis ? "" : ev.precio || "").match(/\d+(?:[.,]\d+)?/);
  return m ? Number(m[0].replace(",", ".")) : 0;
};
export const yaPaso = ev => new Date(`${String(ev.fecha).slice(0, 10)}T23:59:59+01:00`) < new Date();

// Solo pueden entrar en la taquilla quienes pueden editar la web en GitHub
export async function autorizado(request, env = {}) {
  const m = (request.headers.get("Authorization") || "").match(/^Bearer\s+(\S+)$/);
  if (!m) return null;
  if (env.TAQUILLA_TOKEN_LOCAL && m[1] === env.TAQUILLA_TOKEN_LOCAL) return "pruebas-local"; // solo para pruebas en local
  const r = await fetch(`https://api.github.com/repos/${REPO}`, {
    headers: { Authorization: `Bearer ${m[1]}`, Accept: "application/vnd.github+json", "User-Agent": "costa-musical-taquilla" },
  });
  if (!r.ok) return null;
  const d = await r.json().catch(() => ({}));
  if (!d.permissions || !d.permissions.push) return null;
  const u = await fetch("https://api.github.com/user", { headers: { Authorization: `Bearer ${m[1]}`, "User-Agent": "costa-musical-taquilla" } }).then(x => x.json()).catch(() => ({}));
  return u.login || "equipo";
}

export const token = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, "0")).join("");
