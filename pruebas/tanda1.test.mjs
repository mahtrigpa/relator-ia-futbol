import assert from "node:assert/strict";
import { parsearTexto, normalizarEvento, MemoriaPartido, Aprendizaje, Director } from "../agentes/index.js";

const equipos = { local: "Rayos FC", visitante: "Halcones" };
const mem = () => ({ get: () => null, set: () => {} });
let ok = 0; const t = (n, f) => { f(); ok++; console.log("  ✓", n); };

console.log("Agente 2 — Normalizador");
t("texto: minuto, tipo, equipo y jugador", () => {
  const r = parsearTexto("min 23 gol rayos Mendoza", equipos);
  assert.ok(r.ok, r.error); assert.equal(r.evento.tipo, "gol"); assert.equal(r.evento.lado, "L");
  assert.equal(r.evento.jugador, "Mendoza"); assert.equal(r.evento.minuto, 23);
});
t("texto con acentos y comilla de minuto", () => {
  const r = parsearTexto("Tarjeta amarilla Halcones Ortega 40'", equipos);
  assert.ok(r.ok, r.error); assert.equal(r.evento.tipo, "amarilla"); assert.equal(r.evento.minuto, 40); assert.equal(r.evento.jugador, "Ortega");
});
t("alias largo gana: 'fuera de juego' no es 'afuera'", () => {
  assert.equal(parsearTexto("fuera de juego halcones", equipos).evento.tipo, "fuera_de_juego");
});
t("rechaza tipo desconocido, minuto absurdo y equipo ausente", () => {
  assert.equal(normalizarEvento({ tipo: "baile", lado: "L" }, equipos).ok, false);
  assert.equal(normalizarEvento({ tipo: "gol", lado: "L", minuto: 999 }, equipos).ok, false);
  assert.equal(normalizarEvento({ tipo: "gol" }, equipos).ok, false);
});
t("limpia caracteres peligrosos del nombre", () => {
  assert.equal(normalizarEvento({ tipo: "gol", lado: "L", jugador: "<b>Pepe</b>" }, equipos).evento.jugador, "bPepe/b");
});

console.log("Agente 3 — Memoria");
t("primer gol, empate y remontada", () => {
  const m = new MemoriaPartido(equipos); const ev = (tipo, lado, extra = {}) => normalizarEvento({ tipo, lado, ...extra }, equipos).evento;
  assert.equal(m.registrar(ev("gol", "V")).situacion, "primer_gol");
  assert.equal(m.registrar(ev("gol", "L")).situacion, "empate");
  const c = m.registrar(ev("gol", "L"));
  assert.equal(c.situacion, "remontada"); assert.equal(c.marcadorTxt, "Rayos FC 2 – 1 Halcones");
});
t("segunda amarilla = expulsión", () => {
  const m = new MemoriaPartido(equipos); const ev = () => normalizarEvento({ tipo: "amarilla", lado: "V", jugador: "Ortega" }, equipos).evento;
  assert.equal(m.registrar(ev()).segundaAmarilla, false);
  const c = m.registrar(ev()); assert.equal(c.segundaAmarilla, true); assert.equal(c.jugadorExpulsado, true);
});
t("anti-repetición detecta frases casi iguales", () => {
  const m = new MemoriaPartido(equipos); m.recordarFrase("¡Gol de Rayos FC, qué manera de definir!");
  assert.equal(m.yaDicha("Gol de Rayos FC, qué manera de definir"), true);
  assert.equal(m.yaDicha("Falta fuerte en el medio campo"), false);
});

console.log("Aprendizaje");
t("las frases con 👍 se eligen más que las de 👎", () => {
  const a = new Aprendizaje({ almacen: mem() });
  for (let i = 0; i < 6; i++) { a.valorar("buena", 1); a.valorar("mala", -1); }
  const cuenta = { buena: 0, mala: 0 };
  for (let i = 0; i < 2000; i++) { a.nuevaSesion(); cuenta[a.elegir([{ id: "buena" }, { id: "mala" }]).id]++; }
  assert.ok(cuenta.buena > cuenta.mala * 3, JSON.stringify(cuenta));
});
t("persiste y se restaura", () => {
  const store = new Map(); const almacen = { get: (k) => store.get(k) ?? null, set: (k, v) => store.set(k, v) };
  const a = new Aprendizaje({ almacen }); a.valorar("x", 1);
  assert.equal(new Aprendizaje({ almacen }).datos.frases.x.buenas, 1);
});

console.log("Agente 1 — Director");
const crear = () => {
  const m = new MemoriaPartido(equipos), ap = new Aprendizaje({ almacen: mem() });
  return new Director({ equipos, memoria: m, aprendizaje: ap });
};
await (async () => {
  const d = crear(); const orden = [];
  d.registrarAgente("relator", async ({ evento }) => { orden.push("r:" + evento.tipo); return { texto: "x" + Math.random(), plantillaId: "rel" }; });
  d.registrarAgente("comentarista", async ({ evento }) => ({ texto: "analisis " + Math.random(), plantillaId: "com" }));
  await Promise.all([d.procesar("gol rayos"), d.procesar("falta halcones"), d.procesar("corner rayos")]);
  assert.deepEqual(orden, ["r:gol", "r:falta", "r:corner"]); ok++; console.log("  ✓ la cola respeta el orden de llegada");
})();
await (async () => {
  const d = crear(); d.registrarAgente("relator", async () => ({ texto: "Gol de Rayos FC qué definición", plantillaId: "r" }));
  d.agentes.comentarista = null;
  await d.procesar("gol rayos"); const r = await d.procesar("gol rayos");
  assert.equal(r.lineas[0].intento, 3); ok++; console.log("  ✓ reintenta 3 veces si repite y luego acepta (no deja silencio)");
})();
await (async () => {
  const d = crear(); d.registrarAgente("relator", async () => ({ texto: "u" + Math.random(), plantillaId: "p1" }));
  const r = await d.procesar("gol rayos"); d.valorar(r.lineas[0].id, 1);
  assert.equal(d.aprendizaje.datos.frases.p1.buenas, 1); ok++; console.log("  ✓ valorar una línea alimenta el aprendizaje");
})();
await (async () => {
  const d = crear(); d.registrarAgente("relator", async () => "x");
  const r = await d.procesar("baile rayos"); assert.equal(r.ok, false); ok++; console.log("  ✓ evento inválido devuelve error sin romper");
})();
console.log(`\n${ok} pruebas OK`);
