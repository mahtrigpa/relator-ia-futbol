// MEMORIA DE APRENDIZAJE — hace que el sistema mejore con el uso.
// Cada frase (plantilla) tiene un peso que sube con 👍 y baja con 👎, y se guarda entre partidos.

export function almacenamientoPorDefecto() {
  try {
    const ls = globalThis.localStorage;
    if (ls) { ls.setItem("__t", "1"); ls.removeItem("__t"); return { get: (k) => ls.getItem(k), set: (k, v) => ls.setItem(k, v) }; }
  } catch { /* sin localStorage: usa memoria */ }
  const m = new Map();
  return { get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } };
}

export class Aprendizaje {
  constructor({ almacen = almacenamientoPorDefecto(), clave = "relator-ia:aprendizaje:v1", azar = Math.random } = {}) {
    this.almacen = almacen; this.clave = clave; this.azar = azar;
    this.sesion = new Map(); // usos en el partido actual (evita repetir)
    this.datos = this._cargar();
  }

  _cargar() {
    try {
      const raw = this.almacen.get(this.clave);
      if (raw) { const d = JSON.parse(raw); if (d && typeof d.frases === "object") return d; }
    } catch { /* datos dañados: empieza limpio */ }
    return { version: 1, frases: {} };
  }
  _ficha(id) { return (this.datos.frases[id] ??= { usos: 0, buenas: 0, malas: 0 }); }

  /** Peso = gusto aprendido (0.2 a 2.0) atenuado por usos en este partido. */
  peso(id) {
    const f = this.datos.frases[id] ?? { buenas: 0, malas: 0 };
    const p = (f.buenas + 1) / (f.buenas + f.malas + 2);
    return (0.2 + 1.8 * p) / (1 + 0.5 * (this.sesion.get(id) ?? 0));
  }

  /** candidatos: [{id, ...}]  multiplicador(c): ajuste extra (ej. gustos por equipo, estilo regional) */
  elegir(candidatos, multiplicador = () => 1) {
    if (!candidatos.length) return null;
    const pesos = candidatos.map((c) => Math.max(0.01, this.peso(c.id) * multiplicador(c)));
    let r = this.azar() * pesos.reduce((a, b) => a + b, 0);
    for (let i = 0; i < candidatos.length; i++) {
      r -= pesos[i];
      if (r <= 0) { this.registrarUso(candidatos[i].id); return candidatos[i]; }
    }
    const ult = candidatos.at(-1);
    this.registrarUso(ult.id);
    return ult;
  }

  registrarUso(id) {
    this._ficha(id).usos++;
    this.sesion.set(id, (this.sesion.get(id) ?? 0) + 1);
    this.guardar();
  }
  valorar(id, delta) {
    if (!id || !delta) return;
    const f = this._ficha(id);
    if (delta > 0) f.buenas += Math.min(delta, 3); else f.malas += Math.min(-delta, 3);
    this.guardar();
  }
  nuevaSesion() { this.sesion.clear(); }
  guardar() { try { this.almacen.set(this.clave, JSON.stringify(this.datos)); } catch { /* ignorar */ } }
  exportar() { return JSON.stringify(this.datos, null, 2); }
  importar(json) {
    const d = JSON.parse(json);
    if (!d || typeof d.frases !== "object") throw new Error("Archivo de aprendizaje inválido");
    this.datos = d; this.guardar();
  }
  ranking(n = 5) {
    return Object.entries(this.datos.frases)
      .map(([id, f]) => ({ id, peso: +this.peso(id).toFixed(2), ...f }))
      .sort((a, b) => b.peso - a.peso).slice(0, n);
  }
}
