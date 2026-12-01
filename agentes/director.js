// AGENTE 1 — Director
// Recibe eventos, decide quién habla y en qué orden, controla la cola y reintenta si el Verificador rechaza.
import { normalizarEvento, parsearTexto } from "./eventos.js";

const PROB_COMENTARIO = { gol: 1, penal: 1, roja: 1, amarilla: 0.7, atajada: 0.8, afuera: 0.5, falta: 0.4, corner: 0.35, cambio: 0.5, fuera_de_juego: 0.45 };
const CRITICOS = new Set(["gol", "penal", "roja"]);
const MAX_INTENTOS = 3;

/** Etapa por defecto: no repetir frases. "blando" = si tras los reintentos sigue repetida, se acepta (mejor eso que silencio). */
export const etapaAntirrepeticion = (linea, { memoria }) =>
  memoria.yaDicha(linea.texto) ? { rechazar: true, blando: true, motivo: "repetida" } : undefined;

export class Director {
  constructor({ equipos, memoria, aprendizaje, azar = Math.random, normalizador = normalizarEvento }) {
    Object.assign(this, { equipos, memoria, aprendizaje, azar, normalizador });
    this.agentes = {};          // rol -> async (turno) => string | {texto, plantillaId, meta}
    this.etapas = [etapaAntirrepeticion]; // verificador (8), director de voz (9)...
    this.escuchas = {};
    this.historial = [];        // por evento: ¿hubo comentarista?
    this.recientes = new Map(); // id de línea -> línea (para valorar)
    this._n = 0;
    this._cola = Promise.resolve();
  }

  registrarAgente(rol, fn) { this.agentes[rol] = fn; return this; }
  agregarEtapa(fn) { this.etapas.push(fn); return this; }
  on(nombre, fn) { (this.escuchas[nombre] ??= []).push(fn); return this; }
  emit(nombre, dato) { for (const f of this.escuchas[nombre] ?? []) f(dato); }

  reiniciar() {
    this.memoria.reiniciar(); this.aprendizaje.nuevaSesion(); this.historial = [];
  }

  /** Decide los turnos de este evento. */
  planificar(ev, ctx) {
    const turnos = [{ rol: "relator" }];
    let p = PROB_COMENTARIO[ev.tipo] ?? 0.5;
    const ult = this.historial.slice(-2);
    if (!CRITICOS.has(ev.tipo) && ult.length === 2 && ult.every(Boolean)) p *= 0.5;      // no acaparar
    if (ult.length === 2 && ult.every((h) => !h)) p = Math.min(1, p + 0.3);              // no quedarse mudo
    if (this.azar() < p) turnos.push({ rol: "comentarista" });
    if (ev.tipo === "gol" && turnos.length === 2 && (ctx.situacion === "remontada" || ctx.situacion === "goleada" || ctx.rachaGoles >= 2))
      turnos.push({ rol: "relator", cierre: true });
    this.historial.push(turnos.some((t) => t.rol === "comentarista"));
    if (this.historial.length > 10) this.historial.shift();
    return turnos.map((t, i) => ({ ...t, orden: i }));
  }

  /** Procesa un evento (objeto o texto). Los eventos se atienden de uno en uno, en orden. */
  procesar(raw) {
    const p = this._cola.then(() => this._procesar(raw));
    this._cola = p.catch(() => {});
    return p;
  }

  async _procesar(raw) {
    const norm = typeof raw === "string" ? parsearTexto(raw, this.equipos) : this.normalizador(raw, this.equipos);
    if (!norm.ok) { this.emit("error", norm.error); return { ok: false, error: norm.error }; }
    const evento = norm.evento;
    const contexto = this.memoria.registrar(evento);
    const turnos = this.planificar(evento, contexto);
    const base = { evento, contexto, memoria: this.memoria, aprendizaje: this.aprendizaje, equipos: this.equipos };
    const lineas = [];
    for (const turno of turnos) {
      const linea = await this._generar(turno, base);
      if (linea) lineas.push(linea);
    }
    this.emit("evento", { evento, contexto, lineas });
    return { ok: true, evento, contexto, lineas };
  }

  async _generar(turno, base) {
    const gen = this.agentes[turno.rol];
    if (!gen) return null;
    const rechazos = [];
    for (let intento = 1; intento <= MAX_INTENTOS; intento++) {
      const out = await gen({ ...turno, ...base, intento, rechazos });
      let linea = typeof out === "string" ? { texto: out } : { ...out };
      if (!linea.texto) return null;
      linea = { id: `L${++this._n}`, rol: turno.rol, cierre: !!turno.cierre, plantillaId: null, meta: {}, ...linea, intento };
      let rechazo = null;
      for (const etapa of this.etapas) {
        const r = await etapa(linea, base);
        if (!r) continue;
        if (r.rechazar) { rechazo = r; break; }
        if (r.linea) linea = { ...linea, ...r.linea };
      }
      if (rechazo && !(rechazo.blando && intento === MAX_INTENTOS)) { rechazos.push(rechazo.motivo); continue; }
      this.memoria.recordarFrase(linea.texto);
      this.recientes.set(linea.id, linea);
      if (this.recientes.size > 200) this.recientes.delete(this.recientes.keys().next().value);
      this.emit("linea", linea);
      return linea;
    }
    this.emit("omitida", { rol: turno.rol, motivos: rechazos });
    return null;
  }

  /** 👍 / 👎 sobre una línea: alimenta el aprendizaje. */
  valorar(idLinea, delta) {
    const l = this.recientes.get(idLinea);
    if (!l) return false;
    this.aprendizaje.valorar(l.plantillaId, delta);
    return true;
  }
}
