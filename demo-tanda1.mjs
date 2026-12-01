// Demo de la tanda 1. Los generadores son PROVISIONALES: en la tanda 3 los reemplazan el Relator y el Comentarista reales.
import { Director, MemoriaPartido, Aprendizaje } from "./agentes/index.js";

const equipos = { local: "Rayos FC", visitante: "Halcones" };
const d = new Director({ equipos, memoria: new MemoriaPartido(equipos), aprendizaje: new Aprendizaje() });

const banco = {
  relator: { gol: ["¡GOOOL de {eq}! ¡{j} la manda a guardar!", "¡Y la red se sacude! ¡Gol de {eq}!", "¡Lo hizo {j}! ¡Gol, gol, gol!"],
             falta: ["Falta de {eq}, suena el silbato.", "Choque fuerte y el árbitro marca falta de {eq}."],
             amarilla: ["Amarilla para {j}, de {eq}.", "El árbitro saca la amarilla: amonestado {j}."],
             corner: ["Córner para {eq}, atención en el área."] },
  comentarista: { gol: ["{rival} perdió la marca y {eq} castigó de inmediato.", "Buena definición, no le dejó opciones al arquero."],
                  falta: ["Llegó tarde a la disputa."], amarilla: ["Ahora tendrá que cuidarse."], corner: ["Ojo con el primer palo."] },
};
for (const rol of ["relator", "comentarista"]) {
  d.registrarAgente(rol, async ({ evento, contexto, aprendizaje }) => {
    const lista = banco[rol][evento.tipo] ?? [];
    if (!lista.length) return null;
    const c = aprendizaje.elegir(lista.map((t, i) => ({ id: `${rol}.${evento.tipo}.${i}`, t })));
    const extra = rol === "relator" && contexto.situacion === "remontada" ? " ¡Y es la remontada!" : "";
    return { texto: c.t.replace("{eq}", evento.equipo).replace("{rival}", evento.rival).replace("{j}", evento.jugador ?? "el delantero") + extra, plantillaId: c.id };
  });
}
d.on("linea", (l) => console.log(`  ${l.rol === "relator" ? "RELATOR     " : "COMENTARISTA"}: ${l.texto}`));

for (const txt of ["min 10 gol halcones Ortega", "min 25 falta rayos", "min 31 gol rayos Mendoza", "min 44 amarilla halcones Ortega", "min 60 gol rayos Mendoza", "min 70 corner rayos"]) {
  console.log(`\n> ${txt}`);
  const r = await d.procesar(txt);
  if (!r.ok) console.log("  error:", r.error); else console.log(`  [${r.contexto.marcadorTxt} | ${r.contexto.situacion ?? "-"}]`);
}
console.log("\nRanking de aprendizaje (se guarda entre partidos si hay localStorage):", d.aprendizaje.ranking(3));
