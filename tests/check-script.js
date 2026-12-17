// Chequeo estático de squadra_v22.html: sintaxis del <script> (node --check) y funciones duplicadas.
// Uso: node tests/check-script.js
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const FILE = path.resolve(__dirname, '..', 'squadra_v22.html');
const html = fs.readFileSync(FILE, 'utf8');
const m = html.match(/<script>([\s\S]*?)<\/script>/);
if (!m) { console.error('No encontré el <script> principal'); process.exit(1); }

const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sq-')), 'app.js');
fs.writeFileSync(tmp, m[1]);
let ok = true;
try {
  execFileSync(process.execPath, ['--check', tmp], { stdio: 'pipe' });
  console.log('✔ node --check: sin errores de sintaxis');
} catch (e) {
  ok = false;
  console.error('✘ node --check falló:\n' + e.stderr.toString());
}

const counts = {};
for (const f of m[1].matchAll(/function\s+([\w$]+)\s*\(/g)) counts[f[1]] = (counts[f[1]] || 0) + 1;
const dups = Object.keys(counts).filter(k => counts[k] > 1);
if (dups.length) { ok = false; console.error('✘ Funciones duplicadas: ' + dups.join(', ')); }
else console.log('✔ Sin funciones duplicadas (' + Object.keys(counts).length + ' funciones)');

process.exit(ok ? 0 : 1);
