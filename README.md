# relator-ia-futbol

Relator y comentarista de fútbol con IA, en español latino. Dos voces: el relator narra la jugada, el comentarista la analiza.

**Estado:** prototipo. Panel de eventos con relato y comentario por plantillas (equipos ficticios). Voz con la API del navegador (SpeechSynthesis). Todavía no hay IA generando texto.

## Hoja de ruta
1. Investigar proyectos similares en GitHub (licencias y enfoque).
2. Definir formato de eventos de entrada (gol, falta, tiro, cambio).
3. Generar relato + comentario con un modelo de lenguaje a partir de esos eventos.
4. Voz (TTS) con dos voces distintas.
5. Datos reales de partidos solo con licencia clara.

## Reglas del proyecto
- Nada ilegal ni con material con derechos de autor (sin audios de relatores reales, sin logos ni equipos con marca).
- Cero promesas de ventas o ingresos sin respaldo.
- Ninguna acción con dinero real sin aprobación del dueño.

## Publicar en GitHub Pages
Settings → Pages → Deploy from a branch → `main` / root.

Licencia: MIT.

## Agentes (en construcción)
Código en `agentes/` (JavaScript, módulos ES; corre en el navegador y en Node 18+).

| Agente | Archivo | Estado |
|---|---|---|
| 1 Director | `director.js` | Tanda 1 lista |
| 2 Normalizador de eventos | `eventos.js` | Tanda 1 lista |
| 3 Memoria del partido | `memoria.js` | Tanda 1 lista |
| Memoria de aprendizaje | `aprendizaje.js` | Tanda 1 lista |
| 6 Perfil de afición, 7 Estilo regional | — | Tanda 2 |
| 4 Relator, 5 Comentarista | — | Tanda 3 |
| 8 Verificador, 9 Director de voz | — | Tanda 4 |

Probar: `npm run prueba` y `npm run demo`.
La mejora constante viene de `aprendizaje.js`: cada frase tiene un peso que sube o baja según las valoraciones.
