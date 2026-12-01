// AGENTE 2 — Normalizador de eventos
// Convierte entradas sueltas (objeto o texto) en un evento único y validado.

export const nrm = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export const TIPOS = ["gol", "atajada", "afuera", "falta", "amarilla", "roja", "corner", "cambio", "penal", "fuera_de_juego"];

const ALIAS = {
  gol: ["goool", "gooool", "anotacion", "goal"],
  atajada: ["ataja", "atajado", "tiro atajado", "parada"],
  afuera: ["tiro afuera", "desviado", "tiro desviado"],
  falta: ["infraccion"],
  amarilla: ["tarjeta amarilla", "amonestado"],
  roja: ["tarjeta roja", "expulsion", "expulsado"],
  corner: ["tiro de esquina", "esquina"],
  cambio: ["sustitucion"],
  penal: ["penalti", "penalty"],
  fuera_de_juego: ["fuera de juego", "offside", "orsay", "posicion adelantada"],
};
const LOOKUP = new Map();
for (const [tipo, lista] of Object.entries(ALIAS)) {
  LOOKUP.set(tipo, tipo);
  for (const a of lista) LOOKUP.set(nrm(a), tipo);
}
const ALIAS_LARGOS = [...LOOKUP.keys()].sort((a, b) => b.length - a.length);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

let _id = 0;
const limpiarNombre = (x) =>
  String(x ?? "").replace(/[<>&"`]/g, "").replace(/\s+/g, " ").trim().slice(0, 30) || null;

// Palabras con las que se puede nombrar a un equipo: nombre completo y cada palabra de 4+ letras ("Rayos FC" -> "rayos fc", "rayos")
const nombresDe = (nombre) => {
  const n = nrm(nombre).trim();
  return n ? [n, ...n.split(/\s+/).filter((w) => w.length >= 4)].sort((a, b) => b.length - a.length) : [];
};

function resolverLado(raw, equipos) {
  const v = nrm(raw.lado ?? raw.equipo ?? "").trim();
  if (!v) return null;
  if (v === "l" || v === "local" || nombresDe(equipos.local).includes(v)) return "L";
  if (v === "v" || v === "visitante" || nombresDe(equipos.visitante).includes(v)) return "V";
  return null;
}

/** raw: {tipo, lado|equipo, jugador?, minuto?}  equipos: {local, visitante} */
export function normalizarEvento(raw, equipos) {
  if (!raw || typeof raw !== "object") return { ok: false, error: "Evento vacío" };
  const tipo = LOOKUP.get(nrm(raw.tipo).trim());
  if (!tipo) return { ok: false, error: `Tipo de evento desconocido: ${raw.tipo}` };
  const lado = resolverLado(raw, equipos);
  if (!lado) return { ok: false, error: "No se reconoce el equipo (usa local, visitante o el nombre exacto)" };
  let minuto = null;
  if (raw.minuto !== undefined && raw.minuto !== null && raw.minuto !== "") {
    const n = Number(raw.minuto);
    if (!Number.isFinite(n) || n < 0 || n > 130) return { ok: false, error: "Minuto fuera de rango (0 a 130)" };
    minuto = Math.round(n);
  }
  const equipo = lado === "L" ? equipos.local : equipos.visitante;
  const rival = lado === "L" ? equipos.visitante : equipos.local;
  return { ok: true, evento: { id: ++_id, tipo, lado, equipo, rival, jugador: limpiarNombre(raw.jugador), minuto, ts: Date.now() } };
}

/** Ejemplos: "min 23 gol rayos mendoza" · "amarilla Halcones Ortega 40'" */
export function parsearTexto(texto, equipos) {
  const original = String(texto ?? "");
  const s = nrm(original); // misma longitud que el original: permite borrar por posición
  let resto = original;
  const borrar = (i, n) => { resto = resto.slice(0, i) + " ".repeat(n) + resto.slice(i + n); };

  let minuto = null;
  const mm = /min(?:uto)?\.?\s*(\d{1,3})|(\d{1,3})\s*(?:'|′|min)/.exec(s);
  if (mm) { minuto = Number(mm[1] ?? mm[2]); borrar(mm.index, mm[0].length); }

  let tipo = null;
  for (const alias of ALIAS_LARGOS) {
    const m = new RegExp(`(^|[^a-z0-9_])(${esc(alias)})(?![a-z0-9_])`).exec(s);
    if (m) { tipo = LOOKUP.get(alias); borrar(m.index + m[1].length, alias.length); break; }
  }

  let equipo = null;
  for (const [lado, nombre] of [["L", equipos.local], ["V", equipos.visitante]]) {
    const hallado = nombresDe(nombre).map((n) => [n, s.indexOf(n)]).find(([, i]) => i >= 0);
    if (hallado) { equipo = lado; borrar(hallado[1], hallado[0].length); break; }
  }

  const jugador = resto.replace(/\b(de|del|para|a favor|equipo|jugador|por)\b/gi, " ").replace(/\s+/g, " ").trim();
  return normalizarEvento({ tipo, lado: equipo, jugador, minuto }, equipos);
}
