// Graba el video de demo de Squadra (vertical de celular, con subtítulos y marcas de toque).
// Uso: node tools/grabar-demo.js            → genera media/squadra-demo-dt-<fecha>.mp4
// Requiere Playwright con Chromium y ffmpeg.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const FILE = 'file://' + path.join(ROOT, 'squadra_v22.html');
const OUT = process.argv[2] || path.join(ROOT, 'media', 'squadra-demo-dt-2026-12-17.mp4');
const W = 390, H = 844;

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sqvid-'));
  const browser = await chromium.launch();
  // El video graba los píxeles de la ventana: ventana al doble y página con zoom 2,
  // así la app ve un celular de 390x844 y el video sale nítido a 780x1688.
  const ctx = await browser.newContext({
    viewport: { width: W * 2, height: H * 2 }, deviceScaleFactor: 1, hasTouch: true,
    timezoneId: 'America/Argentina/Buenos_Aires', locale: 'es-AR',
    recordVideo: { dir: tmp, size: { width: W * 2, height: H * 2 } },
  });
  await ctx.addInitScript(() => { document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.zoom = '2'; }); });
  await ctx.route(/^https?:/, r => r.abort());
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());

  await page.goto(FILE);
  await page.evaluate(() => localStorage.clear());
  await page.goto(FILE);
  await page.waitForTimeout(200);

  // Capa de presentación: subtítulo, marca de toque, placas de título y vista previa del mensaje de WhatsApp
  await page.evaluate(() => {
    const css = document.createElement('style');
    css.textContent = `
      /* con zoom 2 las unidades vh no se reducen: se compensan para que los modales entren en pantalla */
      .app{height:50vh !important}.modal{max-height:44vh !important}.wiz{max-height:46vh !important}
      #vx-cap{position:fixed;left:12px;right:12px;bottom:76px;z-index:99999;background:rgba(12,13,15,.92);color:#fff;
        font:700 17px/1.3 system-ui,sans-serif;padding:12px 14px;border-radius:14px;text-align:center;
        box-shadow:0 6px 24px rgba(0,0,0,.35);transition:opacity .25s;opacity:0;pointer-events:none}
      #vx-cap b{color:#F26419}
      .vx-tap{position:fixed;z-index:99998;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;
        border:4px solid #F26419;background:rgba(242,100,25,.25);pointer-events:none;animation:vxt .7s ease-out forwards}
      @keyframes vxt{0%{transform:scale(.4);opacity:1}100%{transform:scale(1.4);opacity:0}}
      #vx-card{position:fixed;inset:0;z-index:100000;background:#0C0D0F;color:#F9F7F4;display:flex;flex-direction:column;
        align-items:center;justify-content:center;text-align:center;padding:32px;font-family:system-ui,sans-serif;transition:opacity .4s}
      #vx-card .t{font:800 40px/1.05 system-ui,sans-serif;letter-spacing:2px;margin:18px 0 10px}
      #vx-card .s{font:600 18px/1.35 system-ui,sans-serif;color:rgba(249,247,244,.75)}
      #vx-card .k{margin-top:22px;font:700 15px/1.4 system-ui,sans-serif;color:#F26419}
      #vx-wa{position:fixed;left:16px;right:16px;top:120px;z-index:99997;background:#DCF8C6;color:#111;border-radius:12px;
        padding:12px 14px;font:500 14px/1.4 system-ui,sans-serif;white-space:pre-wrap;box-shadow:0 8px 30px rgba(0,0,0,.35)}
      #vx-wa .h{font-weight:800;color:#075E54;margin-bottom:6px}`;
    document.head.appendChild(css);
    const cap = document.createElement('div'); cap.id = 'vx-cap'; document.body.appendChild(cap);
    window.__cap = (html) => { cap.innerHTML = html; cap.style.opacity = html ? 1 : 0; };
    window.__tapAt = (x, y) => { const d = document.createElement('div'); d.className = 'vx-tap'; d.style.left = x + 'px'; d.style.top = y + 'px'; document.body.appendChild(d); setTimeout(() => d.remove(), 800); };
    window.__card = (html) => { let c = document.getElementById('vx-card'); if (!html) { if (c) { c.style.opacity = 0; setTimeout(() => c.remove(), 400); } return; }
      if (!c) { c = document.createElement('div'); c.id = 'vx-card'; document.body.appendChild(c); } c.innerHTML = html; c.style.opacity = 1; };
    // "Recordar por WhatsApp" abre wa.me: en el video mostramos el mensaje armado
    window.open = (u) => { const t = decodeURIComponent((u.split('text=')[1] || '')); const w = document.createElement('div'); w.id = 'vx-wa';
      w.innerHTML = '<div class="h">WhatsApp · mensaje listo</div>' + t.replace(/</g, '&lt;'); document.body.appendChild(w); setTimeout(() => w.remove(), 4200); };
  });

  const logo = '<svg viewBox="0 0 72 72" width="84" height="84"><polygon points="36,4 68,25 56,63 16,63 4,25" fill="none" stroke="#F26419" stroke-width="3" stroke-linejoin="round"/><text x="36" y="48" text-anchor="middle" font-family="serif" font-size="36" fill="#F26419">S</text></svg>';
  // RITMO > 1 alarga las pausas para que los subtítulos se lean con calma
  const RITMO = 1.45;
  const wait = ms => page.waitForTimeout(ms * RITMO);
  const cap = async (html, ms) => { await page.evaluate(h => window.__cap(h), html); if (ms) await wait(ms); };
  // Toca el último elemento visible cuyo texto coincide (y opcionalmente su onclick), marcando el toque
  async function tap(root, re, onclickRe) {
    const ok = await page.evaluate(([root, re, oc]) => {
      const els = [...document.querySelectorAll('#' + root + ' button, #' + root + ' [onclick]')]
        .filter(x => new RegExp(re).test(x.innerText) && (!oc || new RegExp(oc).test(x.getAttribute('onclick') || '')) && x.getClientRects().length);
      const inner = els.filter(e => !els.some(o => o !== e && e.contains(o)));
      const el = inner[inner.length - 1]; if (!el) return false;
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect(); window.__tapAt(r.left + r.width / 2, r.top + r.height / 2);
      setTimeout(() => el.click(), 350); return true;
    }, [root, re, onclickRe || null]);
    if (!ok) throw new Error('No encontré "' + re + '" en ' + root);
    await wait(900);
  }
  const scrollTo = (y) => page.evaluate(y => { const s = document.getElementById('scroll'); s.scrollTo({ top: y, behavior: 'smooth' }); }, y);
  const scrollToText = (re) => page.evaluate(re => { const el = [...document.querySelectorAll('#content *')].find(x => new RegExp(re).test(x.textContent) && x.children.length < 4); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, re);

  // ---- Placa de título ----
  await page.evaluate(l => window.__card(l + '<div class="t">SQUADRA</div><div class="s">⚪ Astu Blanco · Promocionales</div><div class="k">Saber el viernes quién viene el domingo</div>'), logo);
  await page.evaluate(() => { setRole('dt'); });
  await wait(2600);
  await page.evaluate(() => window.__card(''));
  await wait(500);

  // 1. Inicio del DT
  await cap('Viernes. El DT abre Squadra: <b>7 de 9 · faltan 2</b> para el domingo.', 3800);
  // 2. Convocatoria agrupada
  await tap('content', 'Ver convocatoria');
  await cap('Arriba, los que <b>todavía no respondieron</b>.', 1200);
  await scrollToText('^⏳ Sin responder');
  await wait(2600);
  // 3. Recordar por WhatsApp
  await cap('Un toque y le recuerda <b>solo a los que faltan</b>.', 600);
  await tap('content', 'Recordar por WhatsApp');
  await wait(3600);
  // 4. Compartir con su formato
  await scrollTo(0); await wait(700);
  await cap('Y la convocatoria sale <b>con su mismo formato</b> de WhatsApp.', 400);
  await tap('content', 'Compartir');
  // El modal arranca arriba: se ve el mensaje con su formato, no las invitaciones
  await page.evaluate(() => { document.querySelectorAll('#overlay-root .modal, #overlay-root .overlay').forEach(m => { m.scrollTop = 0; }); });
  await wait(3600);
  await page.evaluate(() => closeOverlay()); await wait(500);
  // 5. Préstamo
  await cap('¿Faltan chicos? Sumás a uno de <b>🔵 Azul</b> y le avisa a su DT.', 500);
  await tap('content', 'Sumar jugador');
  await wait(1200);
  await page.evaluate(() => { const r = [...document.querySelectorAll('#overlay-root .card-row')].find(x => /Gael Ortiz/.test(x.innerText)); r && r.scrollIntoView({ block: 'center', behavior: 'smooth' }); });
  await wait(1200);
  await page.evaluate(() => { const r = [...document.querySelectorAll('#overlay-root .card-row')].find(x => /Gael Ortiz/.test(x.innerText)); const b = r.querySelector('button'); const q = b.getBoundingClientRect(); window.__tapAt(q.left + q.width / 2, q.top + q.height / 2); setTimeout(() => b.click(), 350); });
  await wait(1800);
  await page.evaluate(() => closeOverlay()); await wait(400);
  // 6. Padres
  await cap('La familia responde <b>con un toque</b>, sin escribir en el grupo.', 300);
  await page.evaluate(() => { setRole('padre'); ACCT_ID = 1; CID = 1; navTo(0); });
  await wait(1500);
  await tap('content', 'Sí asiste', '^qRsvp\\(1');
  await wait(1200);
  await cap('La mamá de Gael confirma el <b>préstamo</b>.', 300);
  await page.evaluate(() => { ACCT_ID = 3; CID = 2; navTo(0); });
  await wait(1000);
  await scrollToText('convocó a Gael');
  await wait(1000);
  await tap('content', 'Sí asiste', '^loanRsvp');
  await wait(1200);
  // 7. Listo
  await page.evaluate(() => { setRole('dt'); TID = 1; navTo(1); });
  await cap('Sin contar mensajes: <b>9 de 9 ✅ Listo</b>.', 3600);
  // 8. Entrenamientos
  await page.evaluate(() => { navTo(0); });
  await wait(600);
  await scrollToText('^🏃 Entrenamientos · van todos$');
  await cap('Entrenamientos: <b>van todos</b>. El DT solo toma lista.', 3000);
  await page.evaluate(() => { setRole('padre'); ACCT_ID = 1; CID = 1; navTo(0); });
  await cap('Y si un chico no va, la familia <b>avisa con el motivo</b>.', 600);
  await tap('content', 'Avisar que no va');
  await wait(600);
  await page.evaluate(() => { const r = [...document.querySelectorAll('#overlay-root .card-row')].find(x => /Mar 17\/11/.test(x.innerText)); const q = r.getBoundingClientRect(); window.__tapAt(q.left + q.width - 50, q.top + q.height / 2); setTimeout(() => r.click(), 350); });
  await wait(1100);
  await page.type('[aria-label="Motivo del Mar 17/11"]', 'turno médico', { delay: 55 });
  await wait(500);
  await tap('overlay-root', '^Guardar$');
  await page.evaluate(() => { setRole('dt'); TID = 1; navTo(0); });
  await wait(500);
  await scrollToText('avisó que no va');
  await cap('El DT ya lo sabe: <b>⚠ 1 avisó que no va</b>.', 3200);
  await cap('', 200);

  // ---- Placa de cierre ----
  await page.evaluate(l => window.__card(l + '<div class="t">SQUADRA</div><div class="s">Convocar, confirmar y llegar completos el domingo</div><div class="k">Probémoslo en marzo con ⚪ Astu Blanco</div>'), logo);
  await wait(3200);

  const video = page.video();
  await ctx.close();
  const webm = await video.path();
  await browser.close();
  if (errs.length) { console.error('Errores de JavaScript durante la grabación:', errs); process.exit(1); }

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  // Recorte del arranque en blanco, MP4 H.264 compatible con celulares y presentaciones
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', '0.6', '-i', webm, '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '24', '-movflags', '+faststart', '-an', OUT]);
  const dur = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', OUT]).toString().trim();
  console.log('✔ Video: ' + OUT + ' (' + Math.round(parseFloat(dur)) + ' s, ' + Math.round(fs.statSync(OUT).size / 1024) + ' KB)');
})();
