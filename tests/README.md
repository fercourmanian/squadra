# Pruebas de Squadra

Pruebas automáticas de `squadra_v22.html` en Chromium, con pantalla de celular (390x844), `localStorage` limpio y sin red.

## Cómo correrlas
Necesitan Node.js y Playwright con Chromium (`npm i -g playwright && npx playwright install chromium`).

```bash
node tests/check-script.js
```

```bash
node tests/flows.js
```

```bash
node tests/crawl.js
```

| Prueba | Qué revisa | Tiempo |
|---|---|---|
| `check-script.js` | Sintaxis del `<script>` (`node --check`) y funciones duplicadas | segundos |
| `flows.js` | El guion de la demo (7 de 9 → 9 de 9), préstamos, respuestas de padres, Match Day y Guardar resultado, citación, mínimo de confirmados, asistencia con préstamos y Reiniciar demo | ~15 s |
| `crawl.js` | Toca cada botón de los 3 roles y 4 pestañas (y los de los modales que abren) y falla ante cualquier error de JavaScript o texto "undefined"/"NaN" | ~1,5 min |

Para correr los flujos con hora argentina (los días de la semana dependen de la zona horaria):

```bash
SQ_TZ=America/Argentina/Buenos_Aires node tests/flows.js
```

Cada una termina con código 0 si todo está bien y 1 si algo falla. `crawl.js --verbose` muestra cuántos botones tiene cada pantalla.

**Regla:** después de cada cambio en `squadra_v22.html`, correr las tres antes de hacer commit.
