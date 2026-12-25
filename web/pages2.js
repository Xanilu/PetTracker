/* PetTracker – Seiten Teil 2, Shell & Events */
(() => {
  'use strict';
  const A = window.__app, L = A.L, C = A.C, esc = C.esc, ui = A.ui, P1 = window.Pages1;
  const S = () => A.S, M = (n) => A.M(n), K = (n) => A.K(n), kpi = P1.kpi;
  let lastRoute = null, animate = true;

  // ---------- Pets ----------
  function pPets() {
    const s = S(), p = A.P(), T = L.totals(s, p);
    if (!s.pets.length) return `<div class="card"><div class="empty"><div class="e">🐾</div>${I18n.T('Noch keine Pets angelegt. Lege die Pets an, die du sammeln willst – mit Preis oder Drop-Chance.', 'No pets yet. Add the pets you want to collect – with price or drop chance.')}<div class="row" style="justify-content:center;margin-top:14px"><button class="btn pri" data-act="addPet">＋ ${I18n.T('Neues Pet', 'New pet')}</button><button class="btn" data-act="loadExample">🧪 ${I18n.T('Beispiel-Event laden', 'Load example event')}</button></div></div></div>`;
    return `<div class="card"><h3>🐾 Alle Pets von ${esc(p.name)} <span class="sp"></span><button class="btn pri sm" data-act="addPet">＋ Neues Pet</button></h3>
      <table><tr><th>Pet</th><th>Woher</th><th class="r">Preis / Chance</th><th class="r">Bestand</th><th class="r">Gekauft</th><th class="r">Bekommen</th><th class="r">Have</th><th class="r">Ziel</th><th class="r">Fehlt</th><th></th></tr>
      ${T.rows.map((r) => {
        const pet = r.pet, bought = p.purchases.filter((x) => x.item === pet.id).reduce((a, x) => a + x.qty, 0), got = p.drops.filter((x) => x.petId === pet.id).reduce((a, x) => a + x.qty, 0);
        return `<tr><td class="nowrap"><span style="font-size:20px">${pet.emoji}</span> <b>${esc(pet.name)}</b></td><td>${pet.source === 'box' ? `<span class="chip" style="color:${A.petColor(pet)}">🎁 ${esc(pet.rarity || 'Box')}</span>` : '<span class="chip">🛒 Shop</span>'}</td>
          <td class="r">${pet.source === 'box' ? Math.round(pet.chance * 1000) / 10 + ' %' : M(pet.price)}</td><td class="r">${p.stock[pet.id] || 0}</td><td class="r">${bought || '–'}</td><td class="r">${got || '–'}</td>
          <td class="r"><b>${r.have}</b></td><td class="r">${r.need}</td><td class="r ${r.missing ? 'warn' : 'pos'}"><b>${r.missing || '✓'}</b></td>
          <td class="r nowrap"><button class="btn sm" data-act="stock" data-id="${pet.id}">Bestand</button> <button class="btn sm ghost" data-act="editPet" data-id="${pet.id}">✏️</button></td></tr>`;
      }).join('')}</table>
      <div class="hint" style="margin-top:12px">Have = Bestand + Käufe + Bekommen. Käufe und Drops trägst du über die Buttons oben ein – die Zahlen hier ändern sich von selbst.</div></div>`;
  }

  // ---------- Boxen ----------
  function boxCurve(g) {
    const max = Math.ceil(g.conf * 1.3 / 10) * 10, pts = [];
    for (let i = 0; i <= 70; i++) { const n = Math.round((max * i) / 70); const pr = L.jointProb(n, g.items) * 100; pts.push([n, pr, `Mit <b>${L.num(n)}</b> Boxen (${M(n * g.box.price)})\nChance fertig: <b>${pr.toFixed(1)}%</b>`]); }
    const xt = C.niceTicks(0, max, 6).filter((v) => v <= max).map((v) => ({ x: v, label: L.num(v) }));
    return C.line({ series: [{ color: '#ff7a1a', area: true, glow: true, pts, width: 3 }], x0: 0, x1: max, y0: 0, y1: 100, xTicks: xt, yFmt: (v) => v + '%',
      vlines: [{ x: Math.ceil(g.exp), color: '#35d0ff', label: 'Ø ' + L.num(Math.ceil(g.exp)) }, { x: g.conf, color: '#ff5d7a', label: Math.round(S().settings.confidence * 100) + '% ' + L.num(g.conf) }], h: 270 });
  }
  function boxOut(g, n) {
    const pr = L.jointProb(n, g.items) * 100;
    return `<div class="row sb"><span class="big-slider">${L.num(n)} <small class="mut" style="font-size:15px">Boxen</small></span><span class="chip vio">${M(n * g.box.price)}</span></div>
      <div class="progress-line" style="margin:10px 0"><span class="mut">Chance, dass alles fertig wird</span><div class="bar"><i style="width:${pr}%"></i></div><b>${pr.toFixed(1)}%</b></div>
      <table>${g.items.map((it) => { const e = n * it.p; return `<tr><td>${it.row.pet.emoji} ${esc(it.row.pet.name)}</td><td class="r">erwartet <b>${e >= 100 ? L.num(e) : L.num1(e)}</b> von ${it.k}</td><td class="r">${e >= it.k ? '<span class="chip good">reicht</span>' : `<span class="chip warn">${Math.round((e / it.k) * 100)}%</span>`}</td></tr>`; }).join('')}</table>`;
  }
  function pBoxen() {
    const s = S(), p = A.P(), T = L.totals(s, p), g = T.groups.find((x) => x.box.id === ui.boxSel) || T.groups[0], TT = I18n.T;
    if (!s.boxes.length) return `<div class="card"><div class="empty"><div class="e">🥚</div>${TT('Noch kein Egg und keine Box angelegt. Lege eins an (Name, Preis) und ordne danach Pets zu, die daraus fallen – ich rechne dir dann aus, wie viele du brauchst.', 'No egg or box yet. Create one (name, price) and assign pets that can drop from it – I will calculate how many you need.')}<div class="row" style="justify-content:center;margin-top:14px"><button class="btn pri" data-act="addContainer">＋ ${TT('Egg / Box anlegen', 'Add egg / box')}</button><button class="btn" data-act="loadExample">🧪 ${TT('Beispiel laden', 'Load example')}</button></div></div></div>`;
    if (!g) return `<div class="card"><h3>${s.boxes.map((b) => b.emoji + ' ' + esc(b.name)).join(' · ')}<span class="sp"></span><button class="btn sm" data-act="addContainer">＋ ${TT('Egg / Box', 'Egg / box')}</button></h3><div class="empty"><div class="e">🎯</div>${TT('Jetzt noch Pets anlegen, die aus dieser Box oder diesem Egg fallen können (Pets → „Nur aus Box / Egg“, mit Chance).', 'Now add pets that can drop from this box or egg (Pets → "Only from box / egg", with chance).')}<div style="margin-top:14px"><button class="btn pri" data-act="addPet">＋ ${TT('Pet hinzufügen', 'Add pet')}</button></div></div></div>`;
    if (ui.boxN == null) ui.boxN = g.conf;
    const rows = g.rows, pull = p.drops, bought = g.bought;
    const worst = g.items.length ? g.items.reduce((a, b) => (b.row.missing / b.p > a.row.missing / a.p ? b : a)) : null;
    const tabs = T.groups.length > 1 ? `<div class="seg" style="margin-bottom:14px">${T.groups.map((x) => `<button class="${x.box.id === g.box.id ? 'on' : ''}" data-act="boxsel" data-id="${x.box.id}">${x.box.emoji} ${esc(x.box.name)}</button>`).join('')}</div>` : '';
    return tabs + `<div class="card" style="margin-bottom:16px;background:linear-gradient(135deg,rgba(255,122,26,.22),var(--card))"><div class="row sb wrap"><div><h3 style="margin:0">${g.box.emoji} ${esc(g.box.name)}</h3><div class="kpi"><div class="v">${M(g.box.price)} <small class="mut" style="font-size:15px">pro Box</small></div></div></div>
        <div class="row"><button class="btn sm" data-act="addContainer">＋ Egg / Box</button><button class="btn sm" data-act="editBox" data-id="${g.box.id}">✏️ Bearbeiten</button><button class="btn pri big" data-act="boxopen" data-id="${g.box.id}">🎁 Box öffnen</button></div></div></div>
      <div class="grid g4">${kpi('Ø Boxen bis alles fertig', L.num(Math.ceil(g.exp)), `Kosten ca. ${K(g.expCost)}`)}${kpi(Math.round(s.settings.confidence * 100) + '% Sicherheit', L.num(g.conf), `Kosten ca. ${K(g.confCost)}`)}${kpi('Engpass', worst ? worst.row.pet.emoji + ' ' + esc(worst.row.pet.name) : '–', worst ? `${Math.round(worst.p * 1000) / 10}% Chance · fehlt ${worst.k}` : 'alles fertig')}${kpi('Schon geöffnet', L.num(bought), `${K(bought * g.box.price)} ausgegeben`)}</div>
      <div class="grid g2"><div class="card"><h3>📊 Wie viele Boxen brauche ich?</h3>${boxCurve(g)}<div class="legend"><span><i style="background:#ff7a1a"></i>Chance, dass alle Pets fertig sind</span></div></div>
        <div class="card"><h3>🎚️ Was bringt mir eine bestimmte Boxenzahl?</h3><input type="range" id="boxN" min="0" max="${Math.ceil(g.conf * 1.5)}" step="1" value="${ui.boxN}"><div id="boxOut" style="margin-top:12px">${boxOut(g, ui.boxN)}</div></div></div>
      <div class="grid g2"><div class="card"><h3>📋 Inhalt der Box</h3><table><tr><th>Pet</th><th class="r">Chance</th><th class="r">Have</th><th class="r">Fehlt</th><th class="r">Ø Boxen allein</th></tr>${rows.map((r) => `<tr><td>${r.pet.emoji} ${esc(r.pet.name)} <span class="chip" style="color:${A.petColor(r.pet)}">${esc(r.pet.rarity || '')}</span></td><td class="r">${Math.round(r.pet.chance * 1000) / 10}%</td><td class="r">${r.have}/${r.need}</td><td class="r">${r.missing || '✓'}</td><td class="r">${r.missing ? L.num(Math.ceil(r.missing / r.pet.chance)) : '–'}</td></tr>`).join('')}</table>
        <div class="hint" style="margin-top:10px">Die Pets fallen gleichzeitig. Die Kosten richten sich nach dem seltensten, die anderen kommen nebenbei mit.</div></div>
        <div class="card"><h3>🍀 Glück-Check</h3>${bought ? `<table><tr><th>Pet</th><th class="r">Bekommen</th><th class="r">Erwartet</th><th></th></tr>${rows.map((r) => { const got = pull.filter((d) => d.petId === r.pet.id).reduce((a, d) => a + d.qty, 0), exp = bought * r.pet.chance, ratio = exp ? got / exp : 0; return `<tr><td>${r.pet.emoji} ${esc(r.pet.name)}</td><td class="r"><b>${got}</b></td><td class="r">${L.num1(exp)}</td><td class="r"><span class="chip ${ratio >= 1.1 ? 'good' : ratio <= 0.9 ? 'bad' : ''}">${ratio >= 1.1 ? '🍀 Glück' : ratio <= 0.9 ? 'Pech' : 'normal'}</span></td></tr>`; }).join('')}</table>` : '<div class="hint">Sobald du Boxen geöffnet hast, siehst du hier, ob du Glück oder Pech hattest.</div>'}</div></div>`;
  }

  // ---------- Planer ----------
  function pPlaner() {
    const s = S(), p = A.P(), now = A.getNow(), inc = L.income(p, now), h = A.hpd(inc);
    const plan = L.plan(s, p, now, h, s.settings.bonus), T = plan.T;
    if (!inc.sessions.length) return `<div class="card"><div class="empty"><div class="e">🎯</div>Für den Planer brauche ich mindestens eine abgeschlossene Session, um dein Tempo zu kennen.</div></div>`;
    const rows = [2, 4, 6, 8, 10, 12, 16].map((hh) => L.plan(s, p, now, hh, s.settings.bonus));
    const money = plan.money, eventEnd = L.eventEndTs(s);
    const hl = []; if (T.shopCost > 0) hl.push({ y: T.shopCost, color: '#38e3a0', label: 'Alle Shop-Pets' }); if (T.remaining > 0) hl.push({ y: T.remaining, color: '#ff5d7a', label: 'Alles (Ø)' });
    const chart = C.line({ h: 270, x0: now, x1: eventEnd, y0: 0, yFmt: (v) => L.compact(v), hlines: hl,
      series: [{ color: '#8b6cff', area: true, glow: true, pts: [[now, money, `Jetzt\n${M(money)}`], [eventEnd, plan.budget, `Event-Ende\n${M(plan.budget)}`]], dots: true, dotR: 5 }] });
    const bx = plan.boxes[0];
    return `<div class="grid g3">
        <div class="card"><h3>⏰ Spielzeit pro Tag <span class="sp"></span><b style="font-size:20px;color:var(--text)" id="hpdv">${h} h</b></h3><input type="range" id="hpd" min="1" max="18" step="0.5" value="${h}"><div class="hint" style="margin-top:6px">Dein Schnitt bisher: ${L.num1(inc.hoursPerActiveDay)} h pro aktivem Tag · ${K(inc.perHour)} pro Stunde</div></div>
        <div class="card"><h3>✨ Event-Bonus</h3><div class="row sb"><span>+${s.settings.bonusPct}% mehr Geld</span><div class="seg"><button class="${s.settings.bonus ? '' : 'on'}" data-act="bonus" data-v="0">Aus</button><button class="${s.settings.bonus ? 'on' : ''}" data-act="bonus" data-v="1">An</button></div></div><div class="hint" style="margin-top:8px">Rechnet deine zukünftige Einnahmen mit Bonus (dein Stunden-Schnitt oben ist noch ohne).</div></div>
        <div class="card"><h3>🎲 Boxen-Rechnung</h3><div class="row sb"><span>Planen mit</span><div class="seg"><button class="${s.settings.risk === 'avg' ? 'on' : ''}" data-act="risk" data-v="avg">Durchschnitt</button><button class="${s.settings.risk === 'safe' ? 'on' : ''}" data-act="risk" data-v="safe">${Math.round(s.settings.confidence * 100)}% sicher</button></div></div></div></div>
      <div class="grid g4">${kpi('Geld bis Event-Ende', K(plan.budget), `jetzt ${money != null ? K(money) : '–'} + ${K(plan.future)} verdient`, 'glow')}${kpi('Nötig pro Tag', K(plan.reqPerDay), `${L.num1(plan.dl)} Tage Rest`)}${kpi('Dafür nötige Spielzeit', plan.reqHours != null ? L.num1(plan.reqHours) + ' h' : '–', plan.reqHours > 24 ? '<span class="neg">mehr als 24 h – nicht komplett machbar</span>' : plan.reqHours > h ? '<span class="warn">mehr als geplant</span>' : '<span class="pos">im Plan</span>')}${kpi('Rest-Kosten gesamt', K(T.remaining), `Shop ${K(T.shopCost)} + Boxen ${K(T.boxCost)}`)}</div>
      <div class="grid g2"><div class="card"><h3>🧮 Was du mit ${h} h/Tag schaffst</h3>
        <div class="list"><div class="it"><span class="em">${plan.shopDone ? '✅' : '⚠️'}</span><div class="tx"><b>Alle Shop-Pets</b><span>${K(T.shopCost)} nötig</span></div><span class="chip ${plan.shopDone ? 'good' : 'bad'}">${plan.shopDone ? 'machbar' : 'fehlt ' + K(T.shopCost - plan.budget)}</span></div>
        ${bx ? `<div class="it"><span class="em">🎁</span><div class="tx"><b>${L.num(bx.n)} Boxen im Budget</b><span>danach übrig für Boxen: ${K(bx.n * bx.g.box.price)}</span></div><span class="chip ${bx.prob > 0.85 ? 'good' : bx.prob > 0.3 ? 'warn' : 'bad'}">${(bx.prob * 100).toFixed(0)}% alles fertig</span></div>` + bx.drops.map((d) => `<div class="it"><span class="em">${d.row.pet.emoji}</span><div class="tx"><b>${esc(d.row.pet.name)}</b><span>erwartet ${L.num1(d.exp)} von ${d.row.missing}</span><div class="bar" style="margin-top:6px;--pc:${A.petColor(d.row.pet)}"><i style="width:${Math.min(100, (d.exp / d.row.missing) * 100)}%"></i></div></div><span class="chip ${d.full ? 'good' : ''}">${Math.round(Math.min(1, d.exp / d.row.missing) * 100)}%</span></div>`).join('') : ''}</div></div>
      <div class="card"><h3>📈 Dein Geld bis zum Event-Ende</h3>${chart}<div class="legend"><span><i style="background:#8b6cff"></i>Geld (Prognose)</span><span><i style="background:#38e3a0"></i>Shop-Pets fertig</span><span><i style="background:#ff5d7a"></i>Alles fertig</span></div></div></div>
      <div class="card"><h3>🔭 Was wäre wenn … ich mehr spiele?</h3><table><tr><th>Spielzeit / Tag</th><th class="r">Geld am Event-Ende</th><th class="r">Boxen</th>${bx ? bx.drops.map((d) => `<th class="r">${d.row.pet.emoji}</th>`).join('') : ''}<th class="r">Alles fertig</th></tr>
        ${rows.map((r, i) => { const hh = [2, 4, 6, 8, 10, 12, 16][i], b = r.boxes[0]; return `<tr><td><b>${hh} h</b></td><td class="r">${K(r.budget)}</td><td class="r">${b ? L.num(b.n) : '–'}</td>${b ? b.drops.map((d) => `<td class="r">${L.num1(d.exp)}/${d.row.missing}</td>`).join('') : ''}<td class="r"><span class="chip ${!r.shopDone ? 'bad' : b && b.prob > 0.85 ? 'good' : b && b.prob > 0.3 ? 'warn' : 'bad'}">${!r.shopDone ? 'Shop fehlt' : b ? (b.prob * 100).toFixed(0) + '%' : '✓'}</span></td></tr>`; }).join('')}</table></div>`;
  }

  // ---------- Statistik ----------
  function pStats() {
    const s = S(), p = A.P(), now = A.getNow(), inc = L.income(p, now), plan = L.plan(s, p, now, A.hpd(inc), s.settings.bonus);
    if (!inc.sessions.length) return '<div class="card"><div class="empty"><div class="e">📈</div>Noch keine Daten – speichere deine erste Session.</div></div>';
    const spentTotal = p.purchases.reduce((a, x) => a + x.qty * x.unitPrice, 0);
    const best = inc.sessions.filter((x) => x.st.perHour != null).sort((a, b) => b.st.perHour - a.st.perHour)[0], bestG = inc.sessions.slice().sort((a, b) => b.st.gain - a.st.gain)[0];
    const hod = L.hourOfDay(p, now), bestH = hod.filter((x) => x.rate != null).sort((a, b) => b.rate - a.rate)[0];
    let cum = 0; const earn = inc.sessions.map((x) => { cum += x.st.gain; return [x.s.endTs, cum, `Verdient insgesamt\n${M(cum)}\n${L.fmtDT(x.s.endTs)}`]; });
    let cs = 0; const spent = p.purchases.slice().sort((a, b) => a.ts - b.ts).map((x) => { cs += x.qty * x.unitPrice; return [x.ts, cs, `Ausgegeben insgesamt\n${M(cs)}`]; });
    return `<div class="grid g4">${kpi('Verdient gesamt', K(inc.gain), `${inc.sessions.length} Sessions · ${inc.activeDays} Tage`, 'glow')}${kpi('Ausgegeben', K(spentTotal), `${p.purchases.length} Käufe`)}${kpi('Spielzeit', L.num1(inc.hours) + ' h', `Ø ${L.num1(inc.hoursPerActiveDay)} h pro aktivem Tag`)}${kpi('Ø pro Stunde', K(inc.perHour), best ? `Bestwert ${K(best.st.perHour)} (${L.fmtDay(best.s.startTs)})` : '')}</div>
      <div class="grid g2"><div class="card"><h3>💵 Gewinn pro Session</h3>${P1.gainChart(p)}<div class="legend"><span><i style="background:${p.color}"></i>Gewinn</span><span><i style="background:#ffbe3d"></i>pro Stunde</span></div></div><div class="card"><h3>📅 Einkommen pro Tag</h3>${P1.dayChart(p, plan)}</div></div>
      <div class="grid g2"><div class="card"><h3>⏰ Beste Tageszeit (Ø pro Stunde)</h3>${C.bars({ h: 250, yFmt: (v) => L.compact(v), colors: ['#8b6cff', '#38e3a0'], bars: hod.map((x) => ({ label: String(x.hour), value: x.rate, color: '#8b6cff', gradient: bestH && x.hour === bestH.hour ? 1 : 0, tip: x.rate != null ? `${x.hour}:00 Uhr\n${M(x.rate)} pro Std\n(${L.num1(x.hours)} h Daten)` : '' })) })}${bestH ? `<div class="hint">Am besten läuft es um <b>${bestH.hour} Uhr</b> (${K(bestH.rate)}/h). Nicht jede Uhrzeit hat Daten.</div>` : ''}</div>
        <div class="card"><h3>🧮 Verdient vs. ausgegeben</h3>${C.line({ h: 250, yFmt: (v) => L.compact(v), series: [{ color: '#4da3ff', area: true, pts: earn, dots: true }, { color: '#ffb33d', step: true, pts: spent, dots: true }].filter((x) => x.pts.length) })}<div class="legend"><span><i style="background:#4da3ff"></i>Verdient (kumuliert)</span><span><i style="background:#ffb33d"></i>Ausgegeben (kumuliert)</span></div></div></div>
      <div class="card"><h3>🏆 Highlights</h3><div class="row wrap" style="gap:12px">${bestG ? `<span class="chip good">Größter Gewinn: ${K(bestG.st.gain)} (${L.fmtDay(bestG.s.startTs)})</span>` : ''}${best ? `<span class="chip vio">Schnellste Session: ${K(best.st.perHour)}/h</span>` : ''}${bestH ? `<span class="chip">Beste Uhrzeit: ${bestH.hour}:00</span>` : ''}<span class="chip">Ø pro Session: ${K(inc.gain / inc.sessions.length)}</span></div></div>`;
  }

  // ---------- Verlauf ----------
  function pHistory() {
    const s = S(), p = A.P(), ev = [];
    for (const x of p.sessions) ev.push({ ts: x.startTs, t: 'session', x });
    for (const x of p.purchases) ev.push({ ts: x.ts, t: 'purchase', x });
    for (const x of p.drops) ev.push({ ts: x.ts, t: 'drop', x });
    for (const x of p.manualMoney) ev.push({ ts: x.ts, t: 'money', x });
    ev.sort((a, b) => b.ts - a.ts);
    const list = ev.filter((e) => ui.histFilter === 'all' || e.t === ui.histFilter);
    const row = (e) => {
      const x = e.x;
      if (e.t === 'session') { const st = L.sessionStats(p, x, A.getNow()); return `<div class="it"><span class="em">⏱️</span><div class="tx"><b>Session ${st.active ? '(läuft)' : ''}</b><span>${L.fmtDT(x.startTs)} · ${L.dur(st.dur)} · Start ${M(x.startMoney)}</span></div><b class="${st.gain >= 0 ? 'pos' : 'neg'}">${st.gain == null ? '' : (st.gain >= 0 ? '+' : '') + M(st.gain)}</b><button class="btn sm" data-act="editSession" data-id="${x.id}">✏️</button></div>`; }
      if (e.t === 'purchase') return `<div class="it"><span class="em">${L.itemEmoji(s, x.item)}</span><div class="tx"><b>${x.qty}× ${esc(L.itemName(s, x.item))}</b><span>${L.fmtDT(x.ts)} · Kauf</span></div><b class="warn">−${M(x.qty * x.unitPrice)}</b><button class="btn sm" data-act="editPurchase" data-id="${x.id}">✏️</button><button class="btn sm bad" data-act="delPurchase" data-id="${x.id}">🗑</button></div>`;
      if (e.t === 'drop') { const pet = L.pet(s, x.petId); return `<div class="it"><span class="em">${pet ? pet.emoji : '🐾'}</span><div class="tx"><b>${x.qty}× ${pet ? esc(pet.name) : '?'} bekommen</b><span>${L.fmtDT(x.ts)} · ohne Kauf</span></div><span class="chip vio">+${x.qty}</span><button class="btn sm" data-act="editDrop" data-id="${x.id}">✏️</button><button class="btn sm bad" data-act="delDrop" data-id="${x.id}">🗑</button></div>`; }
      return `<div class="it"><span class="em">💰</span><div class="tx"><b>Geld gesetzt: ${M(x.money)}</b><span>${L.fmtDT(x.ts)}</span></div><button class="btn sm bad" data-act="delMoney" data-id="${x.ts}">🗑</button></div>`;
    };
    return `<div class="card"><h3>🗂️ Verlauf von ${esc(p.name)} <span class="sp"></span><div class="seg">${[['all', 'Alles'], ['session', 'Sessions'], ['purchase', 'Käufe'], ['drop', 'Bekommen']].map(([k, l]) => `<button class="${ui.histFilter === k ? 'on' : ''}" data-act="hfilter" data-v="${k}">${l}</button>`).join('')}</div></h3><div class="list">${list.length ? list.map(row).join('') : '<div class="empty">Noch nichts eingetragen.</div>'}</div></div>`;
  }

  // ---------- Einstellungen ----------
  function pSettings() {
    const s = S(), p = A.P(), st = s.settings, m = s.meta, f = p.features, info = A.info, srv = A.getMode() === 'server', TT = I18n.T;
    const b = (path) => `data-bind="${path}"`, chk = (path, v, label) => `<label class="row" style="gap:10px;padding:5px 0"><input type="checkbox" ${b(path)} ${v ? 'checked' : ''}> ${label}</label>`;
    const ocr = Object.assign({ enabled: false, rect: null }, m.ocr || {});
    const ocrCard = srv && info.os === 'windows' ? `<div class="card"><h3>🔎 Live-Bucks-Erkennung (optional)</h3>
      <div class="hint">${TT('PetTracker liest ausschließlich den von dir markierten Bildschirmausschnitt lokal mit Windows-OCR. Es gibt keinen Zugriff auf Roblox-Speicher. Eine Garantie zur Vereinbarkeit mit Roblox-Regeln kann nicht gegeben werden.', 'PetTracker reads only the screen area you select, locally with Windows OCR. It does not access Roblox memory. Compatibility with Roblox rules cannot be guaranteed.')}</div>
      <div class="row wrap" style="margin-top:10px"><button class="btn" data-act="ocrCalibrate">▣ ${TT('Bereich durch Ziehen festlegen', 'Select area by dragging')}</button>
      ${ocr.rect ? `<span class="chip">${ocr.rect.width} × ${ocr.rect.height} px</span><button class="btn ${ocr.enabled ? 'bad' : 'good'}" data-act="ocrToggle" data-v="${ocr.enabled ? '0' : '1'}">${ocr.enabled ? TT('OCR deaktivieren', 'Disable OCR') : TT('OCR aktivieren', 'Enable OCR')}</button>` : `<span class="chip">${TT('Noch kein Bereich festgelegt', 'No area selected yet')}</span>`}</div>
      <div class="hint" style="margin-top:8px">${esc(ui.ocrStatus || (ocr.enabled ? TT('Aktiv – wird nur während einer Session abgefragt.', 'Enabled – only polled during a session.') : TT('Deaktiviert', 'Disabled')))}</div></div>` : '';
    const u = ui.upd, uTxt = !u ? '' : u.error ? `<span class="neg">${esc(u.error)}</span>` : u.available ? `<span class="chip good">🚀 v${esc(u.latest)} ${TT('verfügbar', 'available')}</span> <button class="btn pri sm" data-act="showUpdate">${TT('Details & aktualisieren', 'Details & update')}</button>` : `<span class="pos">✓ ${TT('Du hast die neueste Version', 'You have the latest version')}</span>`;
    return `<div class="grid g2"><div class="card"><h3>⚙️ Allgemein</h3>
        <div class="two"><div class="field"><label>Sprache / Language</label><select ${b('meta.lang')}><option value="de" ${m.lang === 'de' ? 'selected' : ''}>🇩🇪 Deutsch</option><option value="en" ${m.lang === 'en' ? 'selected' : ''}>🇬🇧 English</option></select></div>
          <div class="field"><label>Design</label><select ${b('settings.theme')}><option value="dark" ${st.theme === 'dark' ? 'selected' : ''}>Dunkel</option><option value="light" ${st.theme === 'light' ? 'selected' : ''}>Hell</option></select></div></div>
        <div class="two"><div class="field"><label>Ziel pro Pet (Standard)</label><input type="number" ${b('settings.target')} value="${st.target}" min="1"></div><div class="field"><label>Währung</label><input type="text" ${b('settings.currency')} value="${esc(st.currency)}" maxlength="3"></div></div>
        <div class="field"><label>Event-Ende (leer = kein Event)</label><input type="date" ${b('settings.eventEnd')} value="${st.eventEnd || ''}"></div>
        <div class="field"><label>Sicherheit bei Eggs/Boxen: ${Math.round(st.confidence * 100)}%</label><input type="range" ${b('settings.confidence')} min="0.5" max="0.99" step="0.01" value="${st.confidence}"><div class="hint">„${Math.round(st.confidence * 100)}% sicher“ heißt: in ${Math.round(st.confidence * 10)} von 10 Fällen reichen so viele.</div></div>
        <div class="field"><label>Event-Bonus (%)</label><input type="number" ${b('settings.bonusPct')} value="${st.bonusPct}" min="0"></div></div>
      <div class="card"><h3>👤 Profil: ${esc(p.name)}</h3><div class="two"><div class="field"><label>Name</label><input type="text" ${b('@name')} value="${esc(p.name)}"></div><div class="field"><label>Avatar (Emoji)</label><input type="text" ${b('@avatar')} value="${esc(p.avatar)}" maxlength="4"></div></div>
        <div class="two"><div class="field"><label>Farbe</label><input type="color" ${b('@color')} value="${p.color}" style="height:42px;padding:3px"></div><div class="field"><label>PIN</label><button class="btn" data-act="pin">${p.pin ? '🔒 ' + TT('PIN ändern / entfernen', 'Change / remove PIN') : '🔓 ' + TT('PIN festlegen', 'Set PIN')}</button></div></div>
        <div class="field"><label>${TT('Was soll angezeigt werden?', 'What should be shown?')}</label>${chk('@features.sessions', f.sessions, '📊 ' + TT('Sessions & Geld', 'Sessions & money'))}${chk('@features.inventory', f.inventory, '🎒 ' + TT('Inventar & Eggs', 'Inventory & eggs'))}${chk('@features.event', f.event, '🎯 ' + TT('Event ausreizen (Ziele, Eggs/Boxen, Planer)', 'Max out an event (goals, eggs/boxes, planner)'))}</div>
        ${chk('meta.pip', m.pip !== false, '🤖 ' + TT('Pip darf Kommentare und Witze machen', 'Pip may make comments and jokes'))}
        <div class="row wrap" style="margin-top:8px"><button class="btn" data-act="tour">🎓 ${TT('Tutorial nochmal ansehen', 'Replay tutorial')}</button><button class="btn" data-act="newProfile">＋ ${TT('Weiteres Profil', 'Add profile')}</button>${s.profiles.length > 1 ? `<button class="btn bad" data-act="delProfile">${TT('Dieses Profil löschen', 'Delete this profile')}</button>` : ''}</div></div></div>
      ${ocrCard}
      <div class="grid g2"><div class="card" id="updCard"><h3>🚀 Updates</h3><div class="row sb"><span>${TT('Installierte Version', 'Installed version')}</span><b>${info.version === 'dev' ? 'dev' : 'v' + esc(info.version)}</b></div>
        ${srv ? `${info.repo ? `<div class="row sb"><span class="mut">GitHub</span><span>${esc(info.repo)}</span></div>` : `<div class="field" style="margin-top:10px"><label>${TT('GitHub-Repository für Updates (besitzer/name)', 'GitHub repository for updates (owner/name)')}</label><input type="text" ${b('meta.repo')} value="${esc(m.repo)}" placeholder="besitzer/PetTracker"></div>`}
        <div class="row wrap" style="margin-top:10px"><button class="btn pri" data-act="checkUpdate">🔄 ${TT('Nach Updates suchen', 'Check for updates')}</button>${uTxt}</div>
        <div class="hint" style="margin-top:10px">${TT('Wenn bei GitHub eine neue Version liegt, fragt dich die App, ob sie sich aktualisieren soll. Das alte Programm wird ersetzt, deine Daten bleiben erhalten.', 'When a new version appears on GitHub the app asks whether to update. The old program is replaced, your data stays.')}</div>` : `<div class="hint" style="margin-top:8px">${TT('Du nutzt die Browser-Version. Automatische Updates gibt es nur in der Programm-Version (PetTracker.exe). Lade dir neue Versionen bei GitHub herunter.', 'You are using the browser version. Auto-updates only exist in the program version. Download new versions from GitHub.')}</div>`}</div>
      <div class="card"><h3>💾 Daten</h3>${srv ? `<div class="hint" style="word-break:break-all">${TT('Deine Daten liegen hier:', 'Your data is stored here:')}<br><b>${esc(info.dataFile || '')}</b></div><div class="row wrap" style="margin:10px 0"><button class="btn" data-act="openFolder">📂 ${TT('Ordner öffnen', 'Open folder')}</button></div>` : `<div class="hint">${TT('Die Daten liegen im Browser. Mit „Backup speichern“ sicherst du sie.', 'Your data lives in the browser. Use "Save backup" to keep it safe.')}</div>`}
        <div class="row wrap"><button class="btn" data-act="export">⬇ ${TT('Backup speichern', 'Save backup')}</button><button class="btn" data-act="import">⬆ ${TT('Backup laden', 'Load backup')}</button><button class="btn bad" data-act="reset">${TT('Alles zurücksetzen', 'Reset everything')}</button></div>
        <div class="hint" style="margin-top:10px">${srv ? TT('Bei jedem Start legt die App automatisch ein Backup im Ordner „Backups“ an.', 'On every start the app creates a backup in the "Backups" folder.') : ''}</div><input type="file" id="importFile" accept=".json" hidden></div></div>
      <div class="card"><h3>⌨️ ${TT('Tipps', 'Tips')}</h3><div class="hint">${TT('Strg+Z macht die letzte Änderung rückgängig. Klick auf Pip unten rechts für Tipps, Witze oder das Tutorial.', 'Ctrl+Z undoes the last change. Click Pip at the bottom right for tips, jokes or the tutorial.')}</div></div>`;
  }

  // ---------- Shell ----------
  const TITLES = { dashboard: 'Übersicht', sessions: 'Sessions', pets: 'Pets', inventar: 'Inventar', boxen: 'Eggs & Boxen', planer: 'Planer', stats: 'Statistik', history: 'Verlauf', settings: 'Einstellungen' };
  const NAV = [['dashboard', '📊', 'Übersicht', () => true], ['sessions', '⏱️', 'Sessions', (f) => f.sessions], ['pets', '🐾', 'Pets', (f) => f.event], ['inventar', '🎒', 'Inventar', (f) => f.inventory], ['boxen', '🎁', 'Eggs & Boxen', (f) => f.event], ['planer', '🎯', 'Planer', (f) => f.event], ['stats', '📈', 'Statistik', (f) => f.sessions], ['history', '🗂️', 'Verlauf', () => true], ['settings', '⚙️', 'Einstellungen', () => true]];
  const PAGES = { dashboard: P1.pDashboard, sessions: P1.pSessions, pets: pPets, inventar: window.PagesInv.pInventar, boxen: pBoxen, planer: pPlaner, stats: pStats, history: pHistory, settings: pSettings };
  const allowed = (r, f) => { const n = NAV.find((x) => x[0] === r); return !!n && n[3](f); };
  function miniHUD() {
    const p = A.P(), s = S(), active = L.activeSession(p), eggs = s.boxes.filter((box) => box.kind === 'egg');
    const timer = active ? `<span data-timer="${active.startTs}">00:00:00</span>` : `<span>${I18n.T('Keine Session', 'No session')}</span>`;
    const eggOptions = eggs.map((egg) => `<option value="${esc(egg.id)}">${esc(egg.name)} · ${A.M(egg.price)}</option>`).join('');
    return `<div class="mini-hud"><div class="mini-hud-head">🐾 PetTracker HUD <span class="sp"></span><button class="btn sm ghost" data-act="restoreHUD" title="${I18n.T('Normale Ansicht', 'Return to full window')}">↗</button></div>
      <div class="mini-hud-stats"><span>⏱ <b>${timer}</b></span><span class="sp"></span><span>💵 <b data-hud-rate>–</b></span></div>
      <div class="mini-hud-actions">${eggs.length ? `<select id="hudEggSelect" aria-label="${I18n.T('Egg auswählen', 'Select egg')}">${eggOptions}</select>` : ''}
        <button class="btn" data-act="hudEgg" ${eggs.length ? '' : 'disabled'}>＋1 Egg</button>
        <button class="btn" data-act="hudPurchase">＋1 Kauf</button>
        <button class="btn pri" data-act="hudSession">${active ? '⏹ Stop' : '▶ Start'}</button></div></div>`;
  }

  function shell(body) {
    if (ui.hud) return miniHUD();
    const s = S(), route = A.getRoute(), p = A.P(), f = p.features, dl = L.daysLeft(s, A.getNow()), TT = I18n.T;
    const hudButton = A.getMode() === 'server' && A.info.os === 'windows' ? '<button class="btn sm" data-act="miniHUD">▣ Mini HUD</button>' : '';
    const upd = ui.upd && ui.upd.available && s.meta.skipVersion !== ui.upd.latest ? `<div class="upd-banner">🚀 ${TT('Update verfügbar', 'Update available')}: <b>v${esc(ui.upd.latest)}</b><button class="btn sm pri" data-act="showUpdate">${TT('Ansehen', 'View')}</button></div>` : '';
    return `<div class="app"><aside class="side"><div class="logo"><div class="mark">🐾</div><div>PetTracker<small>${TT('Dein Spiel-Tracker', 'Your game tracker')}</small></div></div>
      <div class="who">${s.profiles.map((q) => `<button class="${q.id === p.id ? 'on' : ''}" data-act="profile" data-id="${q.id}" title="${esc(q.name)}"><i style="background:${q.color}"></i>${esc(q.avatar)} ${esc(q.name)}</button>`).join('')}</div>
      <nav class="nav">${NAV.filter((n) => n[3](f)).map(([k, ic, t]) => `<a class="${route === k ? 'on' : ''}" data-act="nav" data-id="${k}"><span class="ic">${ic}</span>${t}</a>`).join('')}</nav><div class="spacer"></div>
      <div class="foot">${f.event && s.settings.eventEnd ? `🗓️ Event noch <b>${L.num1(dl)}</b> Tage<br>` : ''}<a class="link" data-act="switchProfile">🔄 ${TT('Profil wechseln', 'Switch profile')}</a><br><span id="saved">✓ gespeichert</span> · ${A.info.version === 'dev' ? 'dev' : 'v' + esc(A.info.version)}</div></aside>
      <main class="main">${upd}<div class="top"><h1>${TITLES[route]}<small>${esc(p.name)}</small></h1>
        <button class="btn sm ghost" data-act="undo" title="Strg+Z" ${A.undoLen() ? '' : 'disabled'}>↶ Rückgängig</button>
        ${f.event || f.sessions ? '<button class="btn" data-act="buy">🛒 Kauf</button>' : ''}${f.event ? '<button class="btn" data-act="boxopen">🎁 Egg/Box</button>' : ''}${f.inventory && !f.event && !f.sessions ? '<button class="btn pri" id="topAdd" data-act="addItem">＋ Item</button>' : ''}${f.sessions || f.event ? '<button class="btn pri" data-act="money">💰 Geld</button>' : ''}${hudButton}</div>
        <div class="view" id="view">${body}</div></main></div>`;
  }
  const doneSets = {};
  function render() {
    const S_ = S(); if (!S_.profiles.length) { document.getElementById('root').innerHTML = '<div class="onb-bg"></div>'; return; }
    A.setNow(); A.setAccent(); I18n.set(S_.meta.lang);
    document.body.classList.toggle('hud-mode', ui.hud === true);
    if (ui.hud) {
      document.getElementById('root').innerHTML = miniHUD();
      updateTimers();
      return;
    }
    let route = A.getRoute(); const f = A.P().features;
    if (!allowed(route, f)) { route = 'dashboard'; A.setRoute(route); if (location.hash !== '#dashboard') history.replaceState(null, '', '#dashboard'); }
    const old = document.getElementById('view'); const sc = old && lastRoute === route ? old.scrollTop : 0;
    let body; try { body = PAGES[route](); } catch (e) { console.error(e); body = `<div class="card"><div class="empty"><div class="e">⚠️</div>Fehler beim Anzeigen: ${esc(e.message)}</div></div>`; }
    document.getElementById('root').innerHTML = shell(body);
    const root = document.getElementById('root'); I18n.apply(root);
    const v = document.getElementById('view'); v.scrollTop = sc;
    if (lastRoute !== route) animate = true; lastRoute = route;
    countUp(); updateTimers();
    // Pet fertig? → Konfetti
    try {
      const p = A.P(); if (p.features.event && S_.pets.length) {
        const done = new Set(L.totals(S_, p).rows.filter((r) => r.missing === 0 && r.need > 0).map((r) => r.pet.id)), prev = doneSets[p.id];
        if (prev) { const fresh = [...done].filter((x) => !prev.has(x)); if (fresh.length) { const pet = L.pet(S_, fresh[0]); Pip.react('complete', { name: pet ? pet.name : '' }); Pip.confetti(); } }
        doneSets[p.id] = done;
      }
    } catch (e) { /* egal */ }
  }
  window.__render = render;
  function countUp() {
    document.querySelectorAll('[data-count]').forEach((el) => {
      const to = +el.dataset.count; if (!animate) return; const t0 = performance.now();
      const step = (t) => { const f = Math.min(1, (t - t0) / 800), e = 1 - Math.pow(1 - f, 3); el.textContent = M(to * e); if (f < 1) requestAnimationFrame(step); }; requestAnimationFrame(step);
    });
    animate = false;
  }
  function updateTimers() {
    document.querySelectorAll('[data-timer]').forEach((el) => { const d = Date.now() - +el.dataset.timer, s = Math.floor(d / 1000); el.textContent = `${L.pad(Math.floor(s / 3600))}:${L.pad(Math.floor(s / 60) % 60)}:${L.pad(s % 60)}`; });
    const rate = document.querySelector('[data-hud-rate]');
    if (rate) {
      const active = L.activeSession(A.P()), stats = active ? L.sessionStats(A.P(), active, Date.now()) : null;
      rate.textContent = stats && stats.perHour != null ? A.M(stats.perHour) + ' / h' : '–';
    }
  }

  // ---------- Events ----------
  const find = (arr, id) => arr.find((x) => x.id === id);
  const toastError = (error) => A.toast(esc(error && error.message ? error.message : String(error)));
  async function setHUDMode(mini) {
    const response = await fetch(mini ? '/api/window/hud' : '/api/window/restore', { method: 'POST' });
    if (!response.ok) throw new Error((await response.text()) || 'Fenstermodus konnte nicht geändert werden.');
    ui.hud = mini;
    document.body.classList.toggle('hud-mode', mini);
    render();
  }
  async function restoreForHUDAction(action) {
    try { await setHUDMode(false); action(); } catch (error) { toastError(error); }
  }
  async function calibrateOCR() {
    try {
      const response = await fetch('/api/ocr/calibrate', { method: 'POST' });
      if (!response.ok) throw new Error((await response.text()) || 'OCR-Bereich konnte nicht festgelegt werden.');
      const result = await response.json();
      A.act(() => {
        S().meta.ocr = Object.assign({ enabled: false, sessionId: '', lastMoney: null, pendingMoney: null, pendingCount: 0 }, S().meta.ocr || {}, { enabled: false, rect: result.rect, sessionId: '', lastMoney: null, pendingMoney: null, pendingCount: 0 });
      }, 'OCR-Bereich gespeichert');
    } catch (error) { toastError(error); }
  }
  let ocrInFlight = false, lastOCRError = '', ocrPending = { sessionId: '', money: null, count: 0 };
  async function pollOCR() {
    if (ocrInFlight || A.getMode() !== 'server' || A.info.os !== 'windows') return;
    const state = S(), config = Object.assign({ enabled: false, sessionId: '', lastMoney: null }, state.meta.ocr || {}), session = L.activeSession(A.P());
    if (!config || !config.enabled || !session) return;
    ocrInFlight = true;
    try {
      const response = await fetch('/api/ocr/read', { method: 'POST' });
      if (!response.ok) {
        const message = (await response.text()) || 'Live-Bucks-Erkennung fehlgeschlagen.';
        ocrPending = { sessionId: '', money: null, count: 0 };
        ui.ocrStatus = message;
        if (lastOCRError !== message) A.toast(esc(message));
        lastOCRError = message;
        return;
      }
      const result = await response.json();
      if (!Number.isSafeInteger(result.bucks) || result.bucks < 0) throw new Error('OCR lieferte keinen gültigen Bucks-Kontostand.');
      lastOCRError = '';
      ui.ocrStatus = `OCR aktiv · ${result.bucks} Bucks erkannt`;
      if (config.sessionId !== session.id || config.lastMoney == null) {
        ocrPending = { sessionId: session.id, money: null, count: 0 };
        A.act(() => {
          const current = S().meta.ocr;
          current.sessionId = session.id;
          current.lastMoney = result.bucks;
          current.pendingMoney = null;
          current.pendingCount = 0;
        }, `OCR-Ausgangswert: ${result.bucks} Bucks`);
        return;
      }
      if (result.bucks === config.lastMoney) {
        ocrPending = { sessionId: session.id, money: null, count: 0 };
        return;
      }
      if (ocrPending.sessionId !== session.id || ocrPending.money !== result.bucks) {
        ocrPending = { sessionId: session.id, money: result.bucks, count: 1 };
        return;
      }
      ocrPending.count++;
      if (ocrPending.count < 2) return;
      const delta = result.bucks - config.lastMoney, now = Date.now();
      const active = L.activeSession(A.P());
      if (!active || active.id !== session.id) return;
      A.act(() => {
        const current = S().meta.ocr, profile = A.P(), activeSession = L.activeSession(profile);
        if (!activeSession || activeSession.id !== session.id) return;
        L.addOCRCheckpoint(profile, activeSession, result.bucks, config.lastMoney, now);
        current.lastMoney = result.bucks;
        current.pendingMoney = null;
        current.pendingCount = 0;
      }, delta < 0 ? `OCR-Kauf: ${-delta} Bucks` : `OCR: +${delta} Bucks`);
      ocrPending = { sessionId: session.id, money: null, count: 0 };
    } catch (error) {
      const message = error.message || 'Live-Bucks-Erkennung fehlgeschlagen.';
      ocrPending = { sessionId: '', money: null, count: 0 };
      ui.ocrStatus = message;
      if (lastOCRError !== message) A.toast(esc(message));
      lastOCRError = message;
    } finally {
      ocrInFlight = false;
    }
  }
  const ACT = {
    undo: () => A.doUndo(), close: () => { const m = document.getElementById('modal'); if (m) m.remove(); },
    nav: (d) => { location.hash = d.id; }, profile: (d) => A.act(() => { S().activeProfile = d.id; }),
    buy: (d) => A.dlgPurchase(d.id || null), boxopen: (d) => A.dlgBox(d.id), money: () => A.dlgMoney(), startSession: () => A.dlgStartSession(), endSession: () => A.dlgEndSession(),
    addSession: () => A.dlgSession(), editSession: (d) => A.dlgSession(find(A.P().sessions, d.id)), sessionDetail: (d) => A.dlgSessionDetail(d.id),
    addPet: () => A.dlgPet(), editPet: (d) => A.dlgPet(find(S().pets, d.id)), stock: (d) => A.dlgStock(find(S().pets, d.id)), editBox: (d) => A.dlgBoxEdit(find(S().boxes, d.id)),
    drop1: (d) => A.act(() => L.addDrop(A.P(), d.id, 1, Date.now()), '＋1 eingetragen'),
    fc: (d) => { ui.fc = d.v === '1'; render(); }, hfilter: (d) => { ui.histFilter = d.v; render(); },
    bonus: (d) => A.act(() => { S().settings.bonus = d.v === '1'; }), risk: (d) => A.act(() => { S().settings.risk = d.v; }),
    editPurchase: (d) => A.dlgPurchase(null, find(A.P().purchases, d.id)), delPurchase: (d) => A.act(() => { const P = A.P(); P.purchases.splice(P.purchases.indexOf(find(P.purchases, d.id)), 1); }, 'Kauf gelöscht'),
    editDrop: (d) => A.dlgDrop(null, find(A.P().drops, d.id)), delDrop: (d) => A.act(() => { const P = A.P(); P.drops.splice(P.drops.indexOf(find(P.drops, d.id)), 1); }, 'Eintrag gelöscht'),
    delMoney: (d) => A.act(() => { const P = A.P(); P.manualMoney = P.manualMoney.filter((x) => String(x.ts) !== d.id); }, 'Gelöscht'),
    newProfile: () => A.modal({ title: '＋ Neues Profil', body: '<div class="field"><label>Name</label><input type="text" name="name"></div>', onOk: (v) => { if (!v.name.trim()) return false; A.act(() => { const cols = ['#ff9f43', '#ff6bd6', '#35d0ff', '#f5d547']; S().profiles.push({ id: L.uid(), name: v.name.trim(), color: cols[S().profiles.length % cols.length], startMoney: null, stock: {}, needs: {}, sessions: [], purchases: [], drops: [], manualMoney: [] }); S().activeProfile = S().profiles[S().profiles.length - 1].id; }, 'Profil angelegt'); } }),
    delProfile: () => { if (confirm('Profil mit allen Daten löschen?')) A.act(() => { const s = S(); s.profiles = s.profiles.filter((x) => x.id !== A.P().id); s.activeProfile = s.profiles[0].id; }, 'Profil gelöscht'); },
    export: () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(S(), null, 1)], { type: 'application/json' })); a.download = `PetTracker-Backup-${L.dateKey(Date.now())}.json`; a.click(); },
    import: () => document.getElementById('importFile').click(),
    reset: () => { if (confirm('Wirklich ALLES löschen und neu anfangen? Mach vorher ein Backup – das kann nicht rückgängig gemacht werden.')) { A.setS(L.migrate(L.blankState(S().meta.lang))); A.save(); render(); Onb.start(); } },
    addContainer: () => A.dlgContainer(), boxsel: (d) => { ui.boxSel = d.id; ui.boxN = null; render(); }, addItem: () => A.dlgItem(),
    loadExample: () => A.act(() => { const E = Onb.EXAMPLE, s = S(); for (const b of E.boxes) if (!s.boxes.find((x) => x.id === b.id)) s.boxes.push(JSON.parse(JSON.stringify(b))); for (const pt of E.pets) if (!s.pets.find((x) => x.id === pt.id)) s.pets.push(JSON.parse(JSON.stringify(pt))); if (!A.P().features.event) A.P().features.event = true; }, 'Beispiel geladen 🧪'),
    switchProfile: () => Onb.picker(), tour: () => { document.getElementById('modal') && document.getElementById('modal').remove(); location.hash = 'dashboard'; setTimeout(() => Pip.tour(), 150); },
    openFolder: () => fetch('/api/open-folder', { method: 'POST' }), checkUpdate: () => checkUpdate(true), showUpdate: () => ui.upd && showUpdateModal(ui.upd),
    miniHUD: () => setHUDMode(true).catch(toastError), restoreHUD: () => setHUDMode(false).catch(toastError),
    hudEgg: () => {
      const select = document.getElementById('hudEggSelect'), box = S().boxes.find((item) => item.id === (select && select.value));
      if (!box) { A.toast('Kein Egg zum schnellen Eintragen verfügbar.'); return; }
      A.act(() => L.addPurchase(A.P(), 'box:' + box.id, 1, box.price, Date.now()), `1× ${esc(box.name)} eingetragen`);
    },
    hudPurchase: () => restoreForHUDAction(() => A.dlgPurchase()),
    hudSession: () => restoreForHUDAction(() => L.activeSession(A.P()) ? A.dlgEndSession() : A.dlgStartSession()),
    ocrCalibrate: () => calibrateOCR(),
    ocrToggle: (d) => A.act(() => {
      const state = S();
      state.meta.ocr = Object.assign({ rect: null, enabled: false, sessionId: '', lastMoney: null, pendingMoney: null, pendingCount: 0 }, state.meta.ocr || {});
      const ocr = state.meta.ocr;
      ocr.enabled = d.v === '1';
      ocr.sessionId = '';
      ocr.lastMoney = null;
      ocr.pendingMoney = null;
      ocr.pendingCount = 0;
    }, d.v === '1' ? 'Live-Bucks-Erkennung aktiviert' : 'Live-Bucks-Erkennung deaktiviert'),
    pin: () => dlgPin(),
  };
  document.addEventListener('click', (e) => {
    const nb = e.target.closest('[data-act]'); if (!nb) return;
    const f = ACT[nb.dataset.act]; if (f) { e.preventDefault(); f(nb.dataset, e); }
  });
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'hpd') document.getElementById('hpdv').textContent = t.value + ' h';
    if (t.id === 'boxN') { ui.boxN = +t.value; const g = L.totals(S(), A.P()).groups.find((x) => x.box.id === ui.boxSel) || L.totals(S(), A.P()).groups[0]; document.getElementById('boxOut').innerHTML = boxOut(g, ui.boxN); }
  });
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'hpd') { ui.hpd = +t.value; render(); return; }
    if (t.id === 'importFile') { const f = t.files[0]; if (!f) return; f.text().then((txt) => { try { const o = JSON.parse(txt); if (!o.profiles || !o.pets) throw new Error('kein PetTracker-Backup'); A.act(() => { A.setS(o); }, 'Backup geladen'); } catch (err) { alert('Datei konnte nicht gelesen werden: ' + err.message); } }); return; }
    if (t.dataset && t.dataset.bind && !t.closest('#modal')) {
      const v = t.type === 'checkbox' ? t.checked : (t.type === 'number' || t.type === 'range') ? +t.value : t.value, path = t.dataset.bind;
      A.act(() => {
        const k = (path.startsWith('@') ? path.slice(1) : path).split('.'); let o = path.startsWith('@') ? A.P() : S();
        for (let i = 0; i < k.length - 1; i++) o = o[k[i]]; o[k[k.length - 1]] = v;
        if (path === 'meta.lang') { I18n.set(v); } if (path === 'settings.target' || path === 'settings.confidence') ui.boxN = null;
        if (path === 'meta.pip' && !v) Pip.hide();
      });
    }
  });
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); A.doUndo(); }
    if (e.key === 'Escape') ACT.close();
  });
  window.addEventListener('hashchange', () => { const r = location.hash.replace('#', '') || 'dashboard'; if (PAGES[r]) { A.setRoute(r); render(); } });

  // ---------- Updates ----------
  const notesHtml = (t) => { const lines = String(t || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean); return lines.length ? '<ul data-notr style="margin:6px 0 0 18px;padding:0;line-height:1.6">' + lines.map((x) => `<li>${esc(x.replace(/^[-*#\s]+/, ''))}</li>`).join('') + '</ul>' : ''; };
  async function checkUpdate(manual) {
    const repo = A.info.repo || S().meta.repo, TT = I18n.T;
    if (A.getMode() !== 'server') { if (manual) A.toast(TT('Updates gibt es nur in der Programm-Version.', 'Updates only exist in the program version.')); return; }
    if (!repo) { if (manual) A.toast(TT('Trag zuerst dein GitHub-Repository ein (Einstellungen → Updates).', 'Enter your GitHub repository first (Settings → Updates).')); return; }
    if (manual) A.toast(TT('Suche nach Updates …', 'Checking for updates …'));
    const r = await fetch('/api/update/check?repo=' + encodeURIComponent(repo)).then((x) => x.json()).catch(() => ({ error: TT('Keine Verbindung', 'No connection') }));
    S().meta.lastCheck = Date.now(); A.save(); ui.upd = r;
    if (r.error) { if (manual) A.toast(r.error); }
    else if (r.available && (manual || S().meta.skipVersion !== r.latest)) { showUpdateModal(r); Pip.say(TT(`Es gibt ein Update! Version ${r.latest} wartet auf dich. Deine Daten bleiben dabei, versprochen.`, `There's an update! Version ${r.latest} is waiting. Your data stays, promise.`), { mood: 'wow', wave: true, force: true }); }
    else if (manual) A.toast(TT(`Du hast die neueste Version ✓ (v${r.current})`, `You have the latest version ✓ (v${r.current})`));
    render();
  }
  function showUpdateModal(r) {
    const TT = I18n.T;
    A.modal({ title: `🚀 ${TT('Update verfügbar', 'Update available')}`, ok: TT('Jetzt aktualisieren', 'Update now'),
      body: `<div class="row sb"><span class="mut">${TT('Installiert', 'Installed')}</span><b>v${esc(r.current)}</b></div><div class="row sb"><span class="mut">${TT('Neu', 'New')}</span><b class="pos">v${esc(r.latest)}</b></div>${r.notes ? `<div class="sep"></div><b>${TT('Das ist neu:', "What's new:")}</b>${notesHtml(r.notes)}` : ''}
        <div class="banner" style="margin:14px 0 0;background:rgba(56,227,160,.1);border-color:rgba(56,227,160,.3)"><span style="font-size:22px">🛡️</span><div class="hint">${TT('Deine Daten bleiben erhalten. Die App lädt die neue Version, ersetzt die alte, löscht sie danach und startet neu.', 'Your data is kept. The app downloads the new version, replaces the old one, deletes it afterwards and restarts.')}</div></div>
        ${r.assetFound === false ? `<div class="warn" style="margin-top:10px">⚠️ ${TT('Für dein System liegt in diesem Release leider keine Datei.', 'This release has no file for your system.')}</div>` : ''}`,
      extraBtn: `<button class="btn ghost" id="mskip">${TT('Diese Version überspringen', 'Skip this version')}</button>`,
      onOpen: (el) => { el.querySelector('#mskip').onclick = () => { S().meta.skipVersion = r.latest; A.save(); el.remove(); render(); }; },
      onOk: () => { if (r.assetFound === false) return false; applyUpdate(r); } });
  }
  async function applyUpdate(r) {
    const TT = I18n.T, repo = A.info.repo || S().meta.repo;
    const m = A.modal({ title: '⏳ ' + TT('Update läuft …', 'Updating …'), noFooter: true, noFocus: true, body: `<div class="empty"><div class="e" style="animation:pulse 1.4s infinite">🚀</div><div id="updMsg">${TT('Neue Version wird geladen und installiert …', 'Downloading and installing the new version …')}</div><div class="hint" style="margin-top:8px">${TT('Bitte warten – das Fenster aktualisiert sich gleich selbst.', 'Please wait – the window refreshes by itself.')}</div></div>` });
    try {
      const res = await fetch('/api/update/apply', { method: 'POST', body: JSON.stringify({ repo }) }), j = await res.json();
      if (!j.ok) throw new Error(j.error || 'Fehler');
    } catch (e) { m.querySelector('#updMsg').innerHTML = `<span class="neg">${esc(e.message)}</span><div style="margin-top:12px"><button class="btn" data-act="close">${TT('Schließen', 'Close')}</button></div>`; return; }
    const t0 = Date.now();
    const poll = setInterval(async () => {
      try { const i = await (await fetch('/api/info', { cache: 'no-store' })).json(); if (i.version === r.latest) { clearInterval(poll); location.reload(); } } catch (e) { /* Server startet neu */ }
      if (Date.now() - t0 > 60000) { clearInterval(poll); const el = document.getElementById('updMsg'); if (el) el.innerHTML = TT('Das dauert länger als gedacht. Starte PetTracker bitte einmal neu.', 'This takes longer than expected. Please restart PetTracker.'); }
    }, 900);
  }
  function dlgPin() {
    const p = A.P(), TT = I18n.T;
    A.modal({ title: '🔒 PIN', body: `<div class="field"><label>${TT('Neue PIN (4–8 Ziffern, leer = ohne PIN)', 'New PIN (4–8 digits, empty = no PIN)')}</label><input type="password" inputmode="numeric" name="pin" maxlength="8" value=""></div><div class="hint">${TT('Die PIN schützt dein Profil nur vor neugierigen Blicken, sie ist keine echte Verschlüsselung.', 'The PIN only keeps your profile from casual peeking – it is not real encryption.')}</div>`,
      onOk: (v) => { const pin = (v.pin || '').trim(); if (pin && !/^\d{4,8}$/.test(pin)) return alert('Bitte 4–8 Ziffern.') || false; A.act(() => { p.pin = pin ? Onb.hash(pin) : ''; }, pin ? 'PIN gesetzt' : 'PIN entfernt'); } });
  }

  // ---------- Start ----------
  (async () => {
    await A.load(); C.bindTips(); Pip.init();
    const r = location.hash.replace('#', ''); if (PAGES[r]) A.setRoute(r);
    const s0 = S();
    render();
    setInterval(updateTimers, 1000);
    if (A.getMode() === 'server' && A.info.os === 'windows') setInterval(pollOCR, 3000);
    setInterval(() => { if (!document.getElementById('modal') && !document.getElementById('onb') && !Pip.isTouring()) { A.setNow(); render(); } }, 60000);
    if (A.getMode() === 'server') setInterval(() => fetch('/api/ping').catch(() => {}), 3000);
    if (!s0.meta.onboarded) Onb.start();
    else {
      const p = A.P();
      if (s0.profiles.length > 1 || (p && p.pin)) Onb.picker();
      else if (s0.meta.legacy && !s0.meta.tutorialDone) setTimeout(() => Pip.say(I18n.T('Hallo! Es gibt viel Neues: Inventar, Eggs, Updates und mich. Soll ich dir zeigen, was sich verändert hat?', 'Hello! Lots of new stuff: inventory, eggs, updates and me. Want a quick look at what changed?'), { mood: 'happy', wave: true, force: true, stay: true, buttons: [{ label: I18n.T('Ja, zeig mal', 'Yes, show me'), cls: 'pri', fn: () => Pip.tour() }, { label: I18n.T('Nein danke', 'No thanks'), fn: () => { s0.meta.tutorialDone = true; A.save(); Pip.hide(); } }] }), 1200);
      if (A.getMode() === 'server' && Date.now() - (s0.meta.lastCheck || 0) > 6 * 3600 * 1000) setTimeout(() => checkUpdate(false), 3500);
    }
    window.__ready = true;
    const q = new URLSearchParams(location.search).get('demo');
    if (q) { const d = { buy: () => A.dlgPurchase(), box: () => A.dlgBox(), money: () => A.dlgMoney(), start: () => A.dlgStartSession(), detail: () => A.dlgSessionDetail('s7'), detail4: () => A.dlgSessionDetail('s4'), pet: () => A.dlgPet(), onb: () => Onb.start(), picker: () => Onb.picker(), tour: () => Pip.tour(), pip: () => Pip.say('Hi! Ich bin Pip. Dein Inventar sagt „Bitte nicht noch mehr“, ich sage „Wie viele passen noch rein?“', { mood: 'sassy', force: true, stay: true }), item: () => A.dlgItem(), upd: () => showUpdateModal({ current: '1.2.0', latest: '1.3.0', notes: '- Neu: Mini HUD und lokale Bucks-OCR\n- Verbessert: Adopt-Me-Katalog', assetFound: true }) }[q]; if (d) d(); }
  })();
})();
