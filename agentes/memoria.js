// AGENTE 3 — Memoria del partido
// Guarda marcador, tarjetas, rachas y frases dichas; entrega un CONTEXTO por cada evento.
import { nrm } from "./eventos.js";

const tokens = (t) => new Set(nrm(t).replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 2));

export class MemoriaPartido {
  constructor({ local, visitante }) {
    this.equipos = { local, visitante };
    this.reiniciar();
  }

  reiniciar() {
    this.marcador = { L: 0, V: 0 };
    this.eventos = [];
    this.amarillas = new Map();
    this.rojas = new Set();
    this.expulsados = { L: 0, V: 0 };
    this.faltas = { L: 0, V: 0 };
    this.perdio = { L: false, V: false }; // ¿alguna vez fue perdiendo?
    this.racha = { lado: null, n: 0 };
    this.frases = [];
    this.minuto = null;
  }

  registrar(ev) {
    const antes = { ...this.marcador };
    const previo = this.eventos.at(-1)?.tipo ?? null;
    if (antes.L < antes.V) this.perdio.L = true;
    if (antes.V < antes.L) this.perdio.V = true;
    if (ev.minuto != null) this.minuto = Math.max(this.minuto ?? 0, ev.minuto);

    const clave = ev.jugador ? `${ev.lado}:${nrm(ev.jugador)}` : null;
    let segundaAmarilla = false;
    switch (ev.tipo) {
      case "gol":
        this.marcador[ev.lado]++;
        this.racha = this.racha.lado === ev.lado ? { lado: ev.lado, n: this.racha.n + 1 } : { lado: ev.lado, n: 1 };
        break;
      case "falta":
        this.faltas[ev.lado]++;
        break;
      case "amarilla":
        if (clave) {
          const n = (this.amarillas.get(clave) ?? 0) + 1;
          this.amarillas.set(clave, n);
          if (n >= 2) { segundaAmarilla = true; this.expulsados[ev.lado]++; this.rojas.add(clave); }
        }
        break;
      case "roja":
        this.expulsados[ev.lado]++;
        if (clave) this.rojas.add(clave);
        break;
    }
    this.eventos.push({ ...ev });
    if (this.eventos.length > 500) this.eventos.shift();
    return this._contexto(ev, antes, previo, segundaAmarilla, clave);
  }

  _contexto(ev, antes, previo, segundaAmarilla, clave) {
    const { L, V } = this.marcador;
    const pro = ev.lado === "L" ? L : V, contra = ev.lado === "L" ? V : L;
    const proA = ev.lado === "L" ? antes.L : antes.V, contraA = ev.lado === "L" ? antes.V : antes.L;
    const dif = pro - contra, difA = proA - contraA;

    let situacion = null;
    if (ev.tipo === "gol") {
      if (L + V === 1) situacion = "primer_gol";
      else if (difA < 0 && dif === 0) situacion = "empate";
      else if (difA < 0) situacion = "descuento";
      else if (difA === 0) situacion = this.perdio[ev.lado] ? "remontada" : "toma_ventaja";
      else situacion = dif >= 3 ? "goleada" : "ventaja_ampliada";
    }

    const m = this.minuto;
    const momento = m == null ? null : m <= 15 ? "inicio" : m >= 75 ? "final" : m >= 40 && m <= 46 ? "cierre_primer_tiempo" : "desarrollo";

    return {
      marcador: { ...this.marcador },
      marcadorTxt: `${this.equipos.local} ${L} – ${V} ${this.equipos.visitante}`,
      diferencia: dif, situacion, momento, minuto: m, totalGoles: L + V,
      rachaGoles: ev.tipo === "gol" ? this.racha.n : 0,
      eventoPrevio: previo, segundaAmarilla,
      jugadorExpulsado: clave ? this.rojas.has(clave) : false,
      expulsadosPropios: this.expulsados[ev.lado],
      expulsadosRival: this.expulsados[ev.lado === "L" ? "V" : "L"],
      faltasEquipo: this.faltas[ev.lado],
    };
  }

  // --- anti-repetición (la usa el Director y el Verificador) ---
  yaDicha(texto, umbral = 0.7) {
    const a = tokens(texto);
    if (!a.size) return false;
    return this.frases.some((b) => {
      let inter = 0;
      for (const w of a) if (b.has(w)) inter++;
      return inter / (a.size + b.size - inter) >= umbral;
    });
  }
  recordarFrase(texto) {
    this.frases.push(tokens(texto));
    if (this.frases.length > 40) this.frases.shift();
  }
}
