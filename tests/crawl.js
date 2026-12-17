// Recorre los 3 roles y sus 4 pestañas en un celular (390x844) con localStorage limpio y sin red,
// toca cada botón (y los botones dentro de los modales que abre) sobre un estado fresco,
// y falla si aparece algún error de JavaScript o texto "undefined"/"NaN" en pantalla.
// Uso: node tests/crawl.js [--verbose]
const { chromium } = require('playwright');
const path = require('path');

const FILE = 'file://' + path.resolve(__dirname, '..', 'squadra_v22.html');
const VERBOSE = process.argv.includes('--verbose');
const ROLES = ['coord', 'dt', 'padre'];
const SEL = '[onclick],button,a,[role=button]';

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.route(/^https?:/, r => r.abort()); // sin red, como un celular offline
  const page = await ctx.newPage();
  let errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept().catch(() => {}));

  async function fresh(role, nav) {
    await page.goto(FILE);
    await page.evaluate(() => localStorage.clear());
    await page.goto(FILE);
    await page.waitForTimeout(100);
    errs = [];
    await page.evaluate(([r, n]) => { setRole(r); navTo(n); }, [role, nav]);
    await page.waitForTimeout(40);
  }
  const badText = () => page.evaluate(() => (document.body.innerText.match(/\bundefined\b|\bNaN\b|\[object Object\]/g) || []));
  const count = (root) => page.evaluate(([root, sel]) => document.getElementById(root).querySelectorAll(sel).length, [root, SEL]);
  const clickAt = (root, i) => page.evaluate(([root, sel, i]) => {
    const el = document.getElementById(root).querySelectorAll(sel)[i];
    if (!el || /INPUT|SELECT|TEXTAREA/.test(el.tagName)) return false;
    el.dispatchEvent(new MouseEvent('click', { bubbles: true })); return true;
  }, [root, SEL, i]);
  const label = (root, i) => page.evaluate(([root, sel, i]) => {
    const el = document.getElementById(root).querySelectorAll(sel)[i];
    return el ? ((el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 30) + ' {' + (el.getAttribute('onclick') || '').slice(0, 50) + '}') : '?';
  }, [root, SEL, i]);

  const fails = [];
  let clicks = 0;
  for (const role of ROLES) {
    for (let nav = 0; nav < 4; nav++) {
      await fresh(role, nav);
      const where = role + '/pestaña ' + nav;
      if (errs.length) fails.push(where + ' al abrir: ' + errs.join(' | '));
      const bt = await badText(); if (bt.length) fails.push(where + ' texto raro: ' + bt.join(','));
      const n = await count('content');
      for (let i = 0; i < n; i++) {
        await fresh(role, nav);
        const lb = await label('content', i);
        if (!(await clickAt('content', i))) continue;
        clicks++;
        await page.waitForTimeout(30);
        if (errs.length) fails.push(where + ' → ' + lb + ': ' + errs.join(' | '));
        const bt2 = await badText(); if (bt2.length) fails.push(where + ' → ' + lb + ' texto raro: ' + bt2.join(','));
        // Botones dentro de un modal o asistente que se haya abierto
        for (const root of ['overlay-root', 'wiz-root']) {
          const m = await count(root);
          for (let k = 0; k < m; k++) {
            await fresh(role, nav); await clickAt('content', i); await page.waitForTimeout(30);
            errs = [];
            const lb2 = await label(root, k);
            if (!(await clickAt(root, k))) continue;
            clicks++;
            await page.waitForTimeout(30);
            if (errs.length) fails.push(where + ' → ' + lb + ' → ' + lb2 + ': ' + errs.join(' | '));
          }
        }
      }
      if (VERBOSE) console.log(where + ': ' + n + ' botones');
    }
  }
  await browser.close();
  console.log((fails.length ? '✘' : '✔') + ' Crawler: ' + clicks + ' toques, ' + fails.length + ' problemas');
  fails.slice(0, 30).forEach(f => console.log('  - ' + f));
  process.exit(fails.length ? 1 : 0);
})();
