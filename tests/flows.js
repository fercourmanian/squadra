// Flujos clave de la demo, con verificaciones. Falla (exit 1) si algo no da lo esperado.
// Uso: node tests/flows.js
const { chromium } = require('playwright');
const path = require('path');

const FILE = 'file://' + path.resolve(__dirname, '..', 'squadra_v22.html');
let failed = 0, passed = 0;
function check(name, cond, detail) {
  if (cond) { passed++; console.log('  ✔ ' + name); }
  else { failed++; console.log('  ✘ ' + name + (detail !== undefined ? ' → ' + JSON.stringify(detail) : '')); }
}

(async () => {
  const browser = await chromium.launch();
  // SQ_TZ permite correr todo con otra zona horaria (ej: America/Argentina/Buenos_Aires)
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, process.env.SQ_TZ ? { timezoneId: process.env.SQ_TZ } : {}));
  await ctx.route(/^https?:/, r => r.abort());
  const page = await ctx.newPage();
  let errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept().catch(() => {}));
  const E = (fn, arg) => page.evaluate(fn, arg);
  const txt = () => E(() => document.getElementById('content').innerText.replace(/\s+/g, ' '));
  async function fresh() {
    await page.goto(FILE); await E(() => localStorage.clear()); await page.goto(FILE); await page.waitForTimeout(150); errs = [];
  }
  const clickText = (root, re, filter) => E(([root, re, filter]) => {
    const els = [...document.querySelectorAll('#' + root + ' button, #' + root + ' [onclick]')]
      .filter(x => new RegExp(re).test(x.innerText) && (!filter || new RegExp(filter).test(x.getAttribute('onclick') || '')));
    const el = els[els.length - 1]; if (!el) return false; el.click(); return true;
  }, [root, re, filter]);

  console.log('Arranque');
  await fresh();
  check('abre directo en la demo, sin login', await E(() => getComputedStyle(document.getElementById('auth-screen')).display === 'none'));
  check('sq_version actual', await E(() => localStorage.getItem('sq_version')) !== null);

  console.log('Guion del DT (7 de 9 → 9 de 9)');
  await E(() => { setRole('dt'); });
  check('DT entra directo a Astu Blanco', await E(() => T().name.indexOf('Astu Blanco') !== -1 && window._dtTeamSelected));
  check('Inicio: 7/9 · Faltan 2', /7\/9[\s\S]*Faltan 2/.test(await txt()), (await txt()).slice(0, 200));
  await E(() => navTo(1));
  check('Convocatoria: 7 de 9 · Faltan 2', /7 de 9 ⚠ Faltan 2/.test(await txt()));
  check('pendientes agrupados primero', /Sin responder \(3\)[\s\S]*No pueden \(1\)[\s\S]*Confirmados \(7\)/.test(await txt()));
  const wa = await E(() => waText(fCV(1, 1), T()));
  check('mensaje WhatsApp con formato del DT', /^ASTU BLANCO ⚪ 🆚 Deportivo La Loma\n\n📅 Domingo 15\/11\n⏰ 09:45 citados \(partido 10:00\)\n🏟️ Cancha 1/.test(wa), wa.split('\n').slice(0, 5));
  const rem = await E(() => { let u = ''; const o = window.open; window.open = x => { u = x; }; remindPend(1); window.open = o; return decodeURIComponent(u.split('text=')[1] || ''); });
  check('Recordar por WhatsApp lista los 3 pendientes', /Faltan confirmar:\n• Mateo Paz\n• Simón Aguirre\n• Facundo Luna/.test(rem), rem);

  console.log('Préstamo');
  await E(() => openAddToConv(1));
  check('Sumar jugador muestra a Astu Azul', /Préstamo · 🔵 Astu Azul/i.test(await E(() => document.getElementById('overlay-root').innerText)));
  await E(() => addToConv(1, gid(2, 5)));
  await E(() => closeOverlay());
  check('Gael Ortiz queda convocado como préstamo', await E(() => fCV(1, 1).jug.indexOf(-2005) !== -1 && fJ(1, -2005).prest === 2));
  check('aviso al DT de Azul', await E(() => /convocó a Gael Ortiz \(de 🔵 Astu Azul\).*aviso a Pablo Rinaldi/.test(ALERTS[0].msg)));
  check('badge préstamo en la lista', /Gael Ortiz Mediocampo🔵 préstamo/.test(await txt()));

  console.log('Padres');
  await E(() => setRole('padre'));
  check('Florencia ve a Mateo pendiente', /Mateo Paz[\s\S]*Deportivo La Loma[\s\S]*Pendiente/.test(await txt()));
  await clickText('content', 'Sí asiste', '^qRsvp\\(1');
  check('Mateo confirmado en la convocatoria correcta', await E(() => fCV(1, 1).resp[7] === 'si'));
  await E(() => { ACCT_ID = 3; CID = 2; navTo(0); });
  check('Carolina ve la tarjeta de préstamo', /Astu Blanco convocó a Gael · préstamo/.test(await txt()));
  await clickText('content', 'Sí asiste', '^loanRsvp');
  check('respuesta del préstamo guardada', await E(() => fCV(1, 1).resp[-2005] === 'si'));
  check('su propia convocatoria (Azul) no cambió por el préstamo', await E(() => fCV(2, 1).resp[5] === 'si'));
  await E(() => { setRole('dt'); TID = 1; navTo(1); });
  check('DT: 9 de 9 ✅ Listo', /9 de 9 ✅ Listo/.test(await txt()));

  console.log('Match Day y Guardar resultado');
  await E(() => { navTo(2); window._dtMDTab = 'partido'; render(); });
  await E(() => { addGoal(true); addGoal(false); saveEv('gol', 9); });
  check('goles registrados como eventos', await E(() => T().md.ev.length === 3 && T().md.us === 2 && T().md.them === 1));
  await E(() => { const e = T().md.ev.find(x => x.desc === 'Gol nuestro'); delEv(e.id); });
  check('borrar gol sin autor descuenta del lado correcto', await E(() => T().md.us === 1 && T().md.them === 1));
  await E(() => { const n = document.getElementById('nota-match'); if (n) n.value = 'Nota de prueba'; closeNormalMatch(); });
  const h = await E(() => HIST[1][0]);
  check('queda en Anteriores con rival, marcador y nota', h.rival === 'vs. Deportivo La Loma' && h.res.us === 1 && h.res.gc === 1 && h.nota === 'Nota de prueba', h);
  check('eventos con nombre', await E(() => HIST[1][0].ev.map(e => e.desc).join('|')) === 'Gol del rival|Francisco Ibarra');
  check('partido cerrado sale de la convocatoria activa', await E(() => fCV(1, 1).cerrado === true && matchCV(1) === null));
  check('suma a estadísticas (PJ 14)', await E(() => gT(1).stats.pj === 14));
  await page.waitForTimeout(800);
  await page.goto(FILE); await page.waitForTimeout(150);
  check('persiste al recargar', await E(() => fCV(1, 1).cerrado === true && HIST[1][0].nota === 'Nota de prueba'));

  console.log('Citación y mínimo');
  await fresh();
  check('citación por defecto 15 min antes', await E(() => citDef('10:00') === '09:45' && citDef('00:10') === '23:55'));
  await E(() => { setRole('dt'); openSettings(); document.getElementById('cfg-min').value = '7'; saveSettings(); });
  check('mínimo editable: 7 → Listo', await E(() => teamStatus(T()) === 'listo'));
  await E(() => { openSettings(); document.getElementById('cfg-min').value = ''; saveSettings(); });
  check('mínimo vacío → formato (8)', await E(() => faltanTxt(T()) === '7/8 · faltan 1'));

  console.log('Asistencia con préstamos');
  await fresh();
  const att = await E(() => {
    // Gael (Azul, jugador 5) jugó a préstamo en un partido pasado de Blanco
    const c = gT(1).cv.find(x => x.tipo === 'partido' && x.fecha < TODAY);
    c.jug.push(gid(2, 5)); c.resp[gid(2, 5)] = 'si';
    const a = getAttDots(2, 5); return { totalP: a.totalP, okP: a.okP };
  });
  const base = await E(() => { const a = getAttDots(2, 4); return { totalP: a.totalP }; });
  check('el partido a préstamo se suma a su asistencia', att.totalP === base.totalP + 1, { att, base });

  console.log('Coordinador crea el partido, el DT convoca');
  await fresh();
  await E(() => setRole('coord'));
  check('Calendario: botón "+ Crear partido" y sin "Invitar"', await E(() => { navTo(2); const t = document.getElementById('content').innerText; return /\+ Crear partido/.test(t) && !/Invitar/.test(t); }));
  await E(() => { TID = 1; openWz(null, null, true); });
  check('coordinador solo puede crear partido o gira', await E(() => { const t = document.getElementById('wiz-root').innerText; return /Partido/.test(t) && /Gira/.test(t) && !/Entrenamiento/.test(t); }));
  await E(() => { wzNext(); _WZ.data.rival = 'vs. Club Coordinado'; _WZ.data.fecha = '2026-11-22'; });
  check('el asistente no tiene paso Jugadores (2 pasos)', await E(() => wzSteps().join(',') === '1,2' && /Crear partido/.test(document.querySelector('.wiz-next').innerText)));
  await E(() => wzNext());
  const pc = await E(() => { const c = gT(1).cv.find(x => x.rival === 'vs. Club Coordinado'); return c ? { jug: c.jug.length, por: c.porConvocar, alerta: ALERTS[0].msg } : null; });
  check('se crea sin jugadores y "falta convocar"', pc && pc.jug === 0 && pc.por === true, pc);
  check('aviso al DT del equipo', pc && /creó el partido vs\. Club Coordinado.*falta convocar · aviso a Gustavo Ferrari/.test(pc.alerta), pc && pc.alerta);
  await E(() => { const c = gT(1).cv.find(x => x.rival === 'vs. Club Coordinado'); fCV(1, 1).cerrado = true; });
  check('Club: el equipo figura "Falta convocar"', await E(() => faltanTxt(gT(1)) === '📋 Falta convocar' && teamStatus(gT(1)) === 'por_convocar'));
  await E(() => { setRole('dt'); TID = 1; window._dtTeamSelected = true; navTo(0); });
  check('Inicio del DT muestra "Falta convocar" con botón', /Falta convocar[\s\S]*Club Coordinado[\s\S]*Convocar jugadores/.test(await txt()));
  await E(() => navTo(1));
  check('Convocatorias del DT muestra "Falta convocar"', /Falta convocar[\s\S]*Convocar jugadores/.test(await txt()));
  await E(() => { const c = gT(1).cv.find(x => x.rival === 'vs. Club Coordinado'); openConvocar(c.id); });
  check('"Convocar jugadores" abre directo en Jugadores', await E(() => _WZ.step === 3 && /Seleccionar todos/.test(document.getElementById('wiz-root').innerText)));
  await E(() => { wzSelAll(); wzNext(); });
  const dc = await E(() => { const c = gT(1).cv.find(x => x.rival === 'vs. Club Coordinado'); return { jug: c.jug.length, por: !!c.porConvocar }; });
  check('al guardar queda convocado (12 jugadores) y deja de faltar', dc.jug === 12 && dc.por === false, dc);
  check('pasa a "0 de 9 · faltan 9"', /0 de 9 ⚠ Faltan 9/.test(await txt()));
  await E(() => { setRole('padre'); ACCT_ID = 1; CID = 1; navTo(0); });
  check('el padre ve la convocatoria recién convocada', /Club Coordinado/.test(await txt()));

  console.log('Motivo del "No puede" en partidos');
  await fresh();
  await E(() => { setRole('padre'); ACCT_ID = 1; CID = 1; navTo(0); });
  check('sin responder no hay campo de motivo', await E(() => !document.querySelector('#content [aria-label="Motivo de la ausencia"]')));
  await clickText('content', 'No puede', '^qRsvp\\(1');
  check('al tocar "No puede" aparece el motivo opcional', await E(() => !!document.querySelector('#content [aria-label="Motivo de la ausencia"]')));
  await E(() => { const i = document.querySelector('#content [aria-label="Motivo de la ausencia"]'); i.value = 'turno médico'; i.dispatchEvent(new Event('change')); });
  check('el motivo queda guardado y llega al DT', await E(() => fCV(1, 1).mot[7] === 'turno médico' && /Florencia: Mateo no puede ir a vs\. Deportivo La Loma · turno médico/.test(ALERTS[0].msg)), await E(() => ALERTS[0].msg));
  await E(() => { navTo(1); });
  check('en Convocatoria el padre ve su motivo', await E(() => document.querySelector('#content [aria-label="Motivo de la ausencia"]').value === 'turno médico'));
  await E(() => { setRole('dt'); TID = 1; navTo(1); });
  check('el DT ve el motivo en "No pueden"', /Mateo Paz Mediocampo turno médico ✗ NO/.test(await txt()), (await txt()).match(/No pueden[\s\S]{0,140}/));
  await E(() => { setRole('padre'); ACCT_ID = 1; CID = 1; navTo(0); });
  await clickText('content', 'Sí asiste', '^qRsvp\\(1');
  check('si cambia a "Sí asiste" el motivo se borra', await E(() => !(fCV(1, 1).mot && fCV(1, 1).mot[7])));

  console.log('Falta convocar con otra convocatoria antes');
  await fresh();
  await E(() => { setRole('coord'); TID = 1; openWz(null, null, true); });
  check('el asistente propone la fecha según el "hoy" de la app (+7 días)', await E(() => _WZ.data.fecha === dAdd(TODAY, 7) && _WZ.data.lim === dAdd(TODAY, 5)));
  await E(() => { wzNext(); _WZ.data.rival = 'vs. Unión Saavedra'; wzNext(); });
  await E(() => { setRole('dt'); TID = 1; navTo(0); });
  const ini = await txt();
  check('Inicio del DT: aviso "Falta convocar" aunque haya otra convocatoria antes', /Falta convocar vs\. Unión Saavedra 20 Nov[\s\S]*Convocar[\s\S]*PRÓXIMA CONVOCATORIA vs\. Deportivo La Loma/i.test(ini), ini.slice(0, 260));
  await E(() => navTo(1));
  const cvs = await txt();
  check('Convocatorias: aviso arriba y la lista ordenada por fecha con botón Convocar', /Falta convocar vs\. Unión Saavedra/.test(cvs) && /PRÓXIMAS Partido vs\. Deportivo La Loma[\s\S]*Partido vs\. Unión Saavedra[\s\S]*📋 Convocar/i.test(cvs), cvs.match(/PRÓXIMAS[\s\S]{0,200}/i));

  console.log('Entrenamientos fijos con lista');
  await fresh();
  await E(() => { setRole('dt'); });
  check('el asistente ya no ofrece Entrenamiento', await E(() => { openWz(null, null); const t = document.getElementById('wiz-root').innerText; closeWiz(); return /Partido/.test(t) && !/Entrenamiento/.test(t); }));
  check('Inicio del DT: horario fijo y lista del último entrenamiento', /Entrenamientos · van todos[\s\S]*Mar y Jue 18:00 · Cancha 2[\s\S]*Próximo: Mar 17\/11[\s\S]*Lista del Jue 12\/11: 11\/12 presentes/i.test(await txt()), (await txt()).match(/Entrenamientos[\s\S]{0,160}/));
  const asisAntes = await E(() => getAttDots(1, 3).okE);
  await E(() => { openLista('2026-11-12'); });
  check('la lista arranca con la que ya estaba (1 ausente)', /11\/12 presentes/.test(await E(() => document.getElementById('overlay-root').innerText)));
  await E(() => { togLista(3); saveLista(); });
  check('marcar a Valentino como ausente guarda la lista', await E(() => entLista(T(), '2026-11-12').resp[3] === 'no'));
  check('la asistencia del chico baja', await E(() => getAttDots(1, 3).okE) === asisAntes - 1);
  check('los entrenamientos no aparecen como convocatoria activa', await E(() => { const c = actCV(1); return !c || c.tipo !== 'entrenamiento'; }));
  // Editar horario: agregar el viernes
  await E(() => { openEntEditor(); window._entEd.push({ dia: 5, hora: '19:00', lugar: 'Cancha 1' }); saveEnt(); });
  check('editar horario: agrega Vie 19:00', await E(() => entTxt(T())) === 'Mar 18:00 (Cancha 2) · Jue 18:00 (Cancha 2) · Vie 19:00 (Cancha 1)');
  check('hoy (viernes) falta tomar la lista', /Falta la lista[\s\S]*entrenamiento de hoy[\s\S]*Tomar lista/.test(await txt()));
  await E(() => { setRole('coord'); navTo(2); });
  check('Calendario: entrenamiento del horario con "Van todos", sin "conf."', await E(() => { const t = document.getElementById('content').innerText; return /Entrenamiento[\s\S]{0,80}Van todos/.test(t); }));
  check('Calendario: entrenamiento con lista muestra presentes', /presentes/.test(await txt()));
  await E(() => { setRole('padre'); ACCT_ID = 1; CID = 1; navTo(0); });
  check('el padre ve el horario de entrenamientos', /Entrenamientos: Mar 18:00 \(Cancha 2\) · Jue 18:00 \(Cancha 2\) · Vie 19:00 \(Cancha 1\) · van todos/.test(await txt()));
  check('el padre no tiene SÍ/NO para entrenamientos', await E(() => !/Entrenamiento[\s\S]{0,60}Sí asiste/.test(document.getElementById('content').innerText)));

  console.log('Aviso de ausencia a entrenamientos');
  await fresh();
  await E(() => { setRole('padre'); ACCT_ID = 1; CID = 1; navTo(0); });
  check('el padre ve "Avisar que no va"', /Avisar que no va/.test(await txt()));
  await clickText('content', 'Avisar que no va');
  const modal = await E(() => document.getElementById('overlay-root').innerText.replace(/\s+/g, ' '));
  check('el modal lista los entrenamientos de 2 semanas', /Mar 17\/11[\s\S]*Jue 19\/11[\s\S]*Mar 24\/11[\s\S]*Jue 26\/11/.test(modal), modal.slice(0, 200));
  await E(() => { window._eav.no['2026-11-17'] = true; openEntAviso(1); });
  check('al marcar "No va" aparece el motivo de ese día', /Motivo del Mar 17\/11/.test(await E(() => document.getElementById('overlay-root').innerHTML)));
  await E(() => { window._eav.mot['2026-11-17'] = 'turno médico'; window._eav.no['2026-11-24'] = true; window._eav.mot['2026-11-24'] = 'viaje'; saveEntAviso(); });
  check('cada día guarda su propio motivo', await E(() => entAviso(gT(1), '2026-11-24', 7).motivo === 'viaje'));
  await E(() => { openEntAviso(1); window._eav.no['2026-11-24'] = false; saveEntAviso(); });
  check('el aviso queda guardado con motivo', await E(() => { const a = entAviso(gT(1), '2026-11-17', 7); return a && a.motivo === 'turno médico' && a.name === 'Florencia Paz'; }));
  check('alerta al DT (una por día, con su motivo)', await E(() => ALERTS.some(x => /Florencia avisó que Mateo no va al entrenamiento del Mar 17\/11 · turno médico · aviso a Gustavo Ferrari/.test(x.msg)) && ALERTS.some(x => /Mar 24\/11 · viaje/.test(x.msg))));
  check('el padre ve "No va: Mar 17/11"', /No va: Mar 17\/11[\s\S]*Cambiar/.test(await txt()));
  await E(() => { setRole('dt'); TID = 1; navTo(0); });
  check('la tarjeta del DT muestra el aviso', /1 avisó que no va: Mateo \(turno médico\)/.test(await txt()), (await txt()).match(/Entrenamientos[\s\S]{0,220}/i));
  await E(() => { setRole('padre'); ACCT_ID = 1; CID = 1; navTo(0); openEntAviso(1); window._eav.no['2026-11-17'] = false; saveEntAviso(); });
  check('deshacer el aviso lo borra', await E(() => entAviso(gT(1), '2026-11-17', 7) === null));
  // Lista de un día con aviso: arranca como "avisó" y no baja el porcentaje
  await E(() => { setEntAviso(gT(1), '2026-11-17', 7, 'viaje', gAcct(1)); setEntAviso(gT(1), '2026-11-17', 10, '', gAcct(1)); });
  // Llega el martes 17: el DT toma lista
  await E(() => { TODAY = '2026-11-17'; setRole('dt'); TID = 1; navTo(0); openLista('2026-11-17'); });
  const lst = await E(() => document.getElementById('overlay-root').innerText.replace(/\s+/g, ' '));
  check('en la lista, los que avisaron arrancan "Faltó · avisó"', /Mateo Paz Avisó Florencia · viaje ✗ Faltó · avisó/.test(lst) && /Simón Aguirre Avisó Florencia ✗ Faltó · avisó/.test(lst), lst.slice(0, 400));
  const pctAntes = await E(() => ({ m: getAttDots(1, 7), s: getAttDots(1, 2) }));
  await E(() => { togLista(2); saveLista(); });
  const pctDesp = await E(() => ({ m: getAttDots(1, 7), s: getAttDots(1, 2), r7: entLista(T(), '2026-11-17').resp[7], r2: entLista(T(), '2026-11-17').resp[2] }));
  check('al guardar, la falta avisada queda como justificada', pctDesp.r7 === 'jus' && pctDesp.r2 === 'no', pctDesp);
  check('la falta avisada no baja el porcentaje', pctDesp.m.pctE >= pctAntes.m.pctE && pctDesp.m.totalE === pctAntes.m.totalE, { antes: pctAntes.m, despues: pctDesp.m });
  check('la falta sin aviso sí lo baja', pctDesp.s.pctE < pctAntes.s.pctE, { antes: pctAntes.s.pctE, despues: pctDesp.s.pctE });
  check('la falta avisada se dibuja distinta ("jus")', await E(() => /att-d jus/.test(renderAttDots(1, 7))));

  console.log('Zona horaria de Buenos Aires');
  {
    const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/Argentina/Buenos_Aires' });
    await ctx2.route(/^https?:/, r => r.abort());
    const p2 = await ctx2.newPage();
    await p2.goto(FILE); await p2.evaluate(() => localStorage.clear()); await p2.goto(FILE); await p2.waitForTimeout(150);
    const r = await p2.evaluate(() => { setRole('coord'); navTo(2); const t = document.getElementById('content').innerText; return { mar: /Mar 10 Nov[\s\S]{0,200}Entrenamiento/.test(t), jue: /Jue 12 Nov[\s\S]{0,200}Entrenamiento/.test(t), next: nextEnt(gT(1)).fecha }; });
    check('entrenamientos en Mar y Jue también con hora argentina', r.mar && r.jue && r.next === '2026-11-17', r);
    await ctx2.close();
  }

  console.log('Padre: sub-pestaña');
  await fresh();
  await E(() => { setRole('padre'); CID = 1; navTo(1); _pTabCid[1] = 'myhijo'; render(); navTo(0); });
  await clickText('content', 'Ver detalles', 'CID=1');
  check('volver a Convocatoria abre la convocatoria, no la última sub-pestaña', /PARTIDO vs\. Deportivo La Loma/.test(await txt()), (await txt()).slice(0, 120));

  console.log('Reiniciar demo');
  await E(() => clearState()); await page.waitForTimeout(600);
  check('vuelve a los datos de ejemplo', await E(() => HIST[1].length === 3 && !fCV(1, 1).cerrado));

  check('sin errores de JavaScript', errs.length === 0, errs);
  await browser.close();
  console.log((failed ? '✘' : '✔') + ' Flujos: ' + passed + ' OK, ' + failed + ' fallidos');
  process.exit(failed ? 1 : 0);
})();
