/* PetTracker – Seiten Teil 2, Shell & Events */
(() => {
  'use strict';
  const A = window.__app, L = A.L, C = A.C, esc = C.esc, ui = A.ui, P1 = window.Pages1;
  const S = () => A.S, M = (n, currency) => A.M(n, currency), K = (n, currency) => A.K(n, currency), kpi = P1.kpi;
  let lastRoute = null, animate = true;

  // ---------- Boxen ----------
  function boxCurve(g) {
    const max = Math.max(10, Math.ceil(g.conf * 1.3 / 10) * 10), pts = [];
    for (let i = 0; i <= 70; i++) { const n = Math.round((max * i) / 70); const pr = L.jointProb(n, g.items) * 100; pts.push([n, pr, `Mit <b>${L.num(n)}</b> Boxen (${M(n * g.box.price, g.currency)})\nChance fertig: <b>${pr.toFixed(1)}%</b>`]); }
    const xt = C.niceTicks(0, max, 6).filter((v) => v <= max).map((v) => ({ x: v, label: L.num(v) }));
    return C.line({ series: [{ color: '#ff7a1a', area: true, glow: true, pts, width: 3 }], x0: 0, x1: max, y0: 0, y1: 100, xTicks: xt, yFmt: (v) => v + '%',
      vlines: [{ x: Math.ceil(g.exp), color: '#35d0ff', label: 'Ø ' + L.num(Math.ceil(g.exp)) }, { x: g.conf, color: '#ff5d7a', label: Math.round(S().settings.confidence * 100) + '% ' + L.num(g.conf) }], h: 270 });
  }
  function boxOut(g, n) {
    const pr = L.jointProb(n, g.items) * 100;
    return `<div class="row sb"><span class="big-slider">${L.num(n)} <small class="mut" style="font-size:15px">Boxen</small></span><span class="chip vio">${M(n * g.box.price, g.currency)}</span></div>
      <div class="progress-line" style="margin:10px 0"><span class="mut">Chance, dass alles fertig wird</span><div class="bar"><i style="width:${pr}%"></i></div><b>${pr.toFixed(1)}%</b></div>
      <table>${g.items.map((it) => { const e = n * it.p; return `<tr><td>${esc(it.row.pet.emoji)} ${esc(it.row.pet.name)}</td><td class="r">erwartet <b>${e >= 100 ? L.num(e) : L.num1(e)}</b> von ${it.k}</td><td class="r">${e >= it.k ? '<span class="chip good">reicht</span>' : `<span class="chip warn">${Math.round((e / it.k) * 100)}%</span>`}</td></tr>`; }).join('')}</table>`;
  }
  function boxGroups(s = S(), p = A.P()) {
    const totals = L.totals(s, p), groups = totals.groups.map((group) => Object.assign({}, group, { currency: 'Bucks', groupKey: group.box.id }));
    for (const box of s.boxes) if (!groups.some((group) => group.box.id === box.id)) {
      groups.push({ box, rows: [], items: [], exp: 0, conf: 0, expCost: 0, confCost: 0, bought: 0, currency: 'Bucks', groupKey: box.id });
    }
    const event = L.activeEvent(s, ui.eventId);
    const eventPlan = event ? L.eventPlan(event, p, A.getNow(), A.hpd(L.income(p, A.getNow(), event.currency)), s.settings) : null;
    if (eventPlan) for (const group of eventPlan.groups) {
      groups.push(Object.assign({}, group, { groupKey: `event:${event.id}:${group.box.id}` }));
    }
    return groups;
  }
  function pBoxen() {
    const s = S(), p = A.P(), TT = I18n.T, event = L.activeEvent(s, ui.eventId), groups = boxGroups(s, p);
    const g = groups.find((group) => group.groupKey === ui.boxSel) || groups[0];
    if (!g) return `<div class="card"><div class="empty"><div class="e">🥚</div>${TT('Noch kein Egg und keine Box angelegt. Lege ein Egg oder eine Box an und ordne Pets samt Drop-Chance zu.', 'No egg or box yet. Create one and assign pets with their drop chances.')}<div class="row" style="justify-content:center;margin-top:14px"><button class="btn pri" data-act="addContainer">＋ ${TT('Egg / Box anlegen', 'Add egg / box')}</button>${event ? `<button class="btn" data-act="eventBoxAdd" data-id="${esc(event.id)}">＋ ${TT('Event-Box', 'Event box')}</button>` : ''}<button class="btn" data-act="loadExample">🧪 ${TT('Beispiel laden', 'Load example')}</button></div></div></div>`;
    if (ui.boxN == null) ui.boxN = Math.max(1, g.conf);
    const rows = g.rows, pull = p.drops, bought = g.bought;
    const worst = g.items.length ? g.items.reduce((a, b) => (b.row.missing / b.p > a.row.missing / a.p ? b : a)) : null;
    const tabs = groups.length > 1 ? `<div class="seg" style="margin-bottom:14px">${groups.map((x) => `<button class="${x.groupKey === g.groupKey ? 'on' : ''}" data-act="boxsel" data-id="${esc(x.groupKey)}">${esc(x.box.emoji || '🎁')} ${esc(x.box.name)}</button>`).join('')}</div>` : '';
    if (!rows.length) {
      const addPet = g.eventId ? `<button class="btn pri" data-act="eventPetAdd" data-id="${esc(g.eventId)}" data-box-id="${esc(g.box.id)}">＋ ${TT('Pet aus Katalog hinzufügen', 'Add catalog pet')}</button>` : '<button class="btn pri" data-act="addPet">＋ Pet hinzufügen</button>';
      return tabs + `<div class="card"><h3>${esc(g.box.emoji || '🎁')} ${esc(g.box.name)} <span class="sp"></span><span class="chip">${esc(g.currency)}</span></h3>
        <div class="empty"><div class="e">🎯</div>${TT('Für diese Box sind noch keine Pets mit Drop-Chancen hinterlegt.', 'This box has no pets or drop chances yet.')}<div class="row" style="justify-content:center;margin-top:14px">${addPet}</div></div></div>`;
    }
    return tabs + `<div class="card" style="margin-bottom:16px;background:linear-gradient(135deg,rgba(255,122,26,.22),var(--card))"><div class="row sb wrap"><div><h3 style="margin:0">${esc(g.box.emoji)} ${esc(g.box.name)}</h3><div class="kpi"><div class="v">${M(g.box.price, g.currency)} <small class="mut" style="font-size:15px">pro Box</small></div></div></div>
        <div class="row"><button class="btn sm" data-act="${g.eventId ? 'eventBoxAdd' : 'addContainer'}" ${g.eventId ? `data-id="${esc(g.eventId)}"` : ''}>＋ Egg / Box</button><button class="btn sm" data-act="${g.eventId ? 'eventBoxEdit' : 'editBox'}" ${g.eventId ? `data-event-id="${esc(g.eventId)}"` : ''} data-id="${esc(g.box.id)}">✏️ Bearbeiten</button>
          <button class="btn pri big" data-act="${g.eventId ? 'eventBox' : 'boxopen'}" ${g.eventId ? `data-event-id="${esc(g.eventId)}"` : ''} data-id="${esc(g.box.id)}">🎁 Box öffnen</button></div></div></div>
      <div class="grid g4">${kpi('Ø Boxen bis alles fertig', L.num(Math.ceil(g.exp)), `Kosten ca. ${K(g.expCost, g.currency)}`)}${kpi(Math.round(s.settings.confidence * 100) + '% Sicherheit', L.num(g.conf), `Kosten ca. ${K(g.confCost, g.currency)}`)}${kpi('Engpass', worst ? esc(worst.row.pet.emoji) + ' ' + esc(worst.row.pet.name) : '–', worst ? `${Math.round(worst.p * 1000) / 10}% Chance · fehlt ${worst.k}` : 'alles fertig')}${kpi('Schon geöffnet', L.num(bought), `${K(bought * g.box.price, g.currency)} ausgegeben`)}</div>
      <div class="grid g2"><div class="card"><h3>📊 Wie viele Boxen brauche ich?</h3>${boxCurve(g)}<div class="legend"><span><i style="background:#ff7a1a"></i>Chance, dass alle Pets fertig sind</span></div></div>
        <div class="card"><h3>🎚️ Was bringt mir eine bestimmte Boxenzahl?</h3><input type="range" id="boxN" min="0" max="${Math.max(10, Math.ceil(g.conf * 1.5))}" step="1" value="${ui.boxN}"><div id="boxOut" style="margin-top:12px">${boxOut(g, ui.boxN)}</div></div></div>
      <div class="grid g2"><div class="card"><h3>📋 Inhalt der Box</h3><table><tr><th>Pet</th><th class="r">Chance</th><th class="r">Have</th><th class="r">Fehlt</th><th class="r">Ø Boxen allein</th></tr>${rows.map((r) => `<tr><td>${esc(r.pet.emoji)} ${esc(r.pet.name)} <span class="chip" style="color:${esc(A.petColor(r.pet))}">${esc(r.pet.rarity || '')}</span></td><td class="r">${Math.round(r.pet.chance * 1000) / 10}%</td><td class="r">${r.have}/${r.need}</td><td class="r">${r.missing || '✓'}</td><td class="r">${r.missing ? L.num(Math.ceil(r.missing / r.pet.chance)) : '–'}</td></tr>`).join('')}</table>
        <div class="hint" style="margin-top:10px">Die Pets fallen gleichzeitig. Die Kosten richten sich nach dem seltensten, die anderen kommen nebenbei mit.</div></div>
        <div class="card"><h3>🍀 Glück-Check</h3>${bought ? `<table><tr><th>Pet</th><th class="r">Bekommen</th><th class="r">Erwartet</th><th></th></tr>${rows.map((r) => { const got = pull.filter((d) => g.eventId ? d.eventId === g.eventId && d.eventPetId === r.pet.id : d.petId === r.pet.id).reduce((a, d) => a + d.qty, 0), exp = bought * r.pet.chance, ratio = exp ? got / exp : 0; return `<tr><td>${esc(r.pet.emoji)} ${esc(r.pet.name)}</td><td class="r"><b>${got}</b></td><td class="r">${L.num1(exp)}</td><td class="r"><span class="chip ${ratio >= 1.1 ? 'good' : ratio <= 0.9 ? 'bad' : ''}">${ratio >= 1.1 ? '🍀 Glück' : ratio <= 0.9 ? 'Pech' : 'normal'}</span></td></tr>`; }).join('')}</table>` : '<div class="hint">Sobald du Boxen geöffnet hast, siehst du hier, ob du Glück oder Pech hattest.</div>'}</div></div>`;
  }

  // ---------- Planer ----------
  function pPlaner() {
    const s = S(), p = A.P(), event = L.activeEvent(s, ui.eventId);
    const currency = P1.dashboardCurrency(s), eventCurrency = event && L.normalizeCurrency(event.currency);
    const plannerSwitch = `<div class="row wrap" style="justify-content:flex-end;margin-bottom:12px">${P1.dashboardCurrencySwitcher(s)}</div>`;
    if (event && currency === eventCurrency) return eventPlanner(s, p, event);
    const now = A.getNow(), inc = L.income(p, now), h = A.hpd(inc);
    const plan = L.plan(s, p, now, h, s.settings.bonus, ui.eventId), T = plan.T;
    if (!inc.sessions.length) return plannerSwitch + (event ? `<div class="card"><div class="hint">${I18n.T('Bucks und Event-Währung werden getrennt berechnet. Wähle die Event-Währung, um die Event-Ziele und deren Farmzeit zu sehen.', 'Bucks and event currency are calculated separately. Select the event currency to see its goals and farm time.')}</div></div>` : '') + `<div class="card"><div class="empty"><div class="e">🎯</div>Für den Planer brauche ich mindestens eine abgeschlossene Session, um dein Tempo zu kennen.</div></div>`;
    const rows = [2, 4, 6, 8, 10, 12, 16].map((hh) => L.plan(s, p, now, hh, s.settings.bonus, ui.eventId));
    const money = plan.money, eventEnd = L.eventEndTs(s, ui.eventId);
    const hl = []; if (T.shopCost > 0) hl.push({ y: T.shopCost, color: '#38e3a0', label: 'Alle Shop-Pets' }); if (T.remaining > 0) hl.push({ y: T.remaining, color: '#ff5d7a', label: 'Alles (Ø)' });
    const chart = eventEnd == null ? `<div class="empty">${I18n.T('Wähle ein aktives Event mit Enddatum, um die Prognose zu sehen.', 'Select an active event with an end date to see the projection.')}</div>` :
      C.line({ h: 270, x0: now, x1: eventEnd, y0: 0, yFmt: (v) => L.compact(v), hlines: hl,
        series: [{ color: '#8b6cff', area: true, glow: true, pts: [[now, money, `Jetzt\n${M(money)}`], [eventEnd, plan.budget, `Event-Ende\n${M(plan.budget)}`]], dots: true, dotR: 5 }] });
    const bx = plan.boxes[0];
    return plannerSwitch + (event ? `<div class="card"><div class="hint">${I18n.T('Bucks-Planung. Event-Ziele und Event-Währung werden separat berechnet; wähle die Event-Währung, um den Event-Planer zu öffnen.', 'Bucks plan. Event goals and currency are calculated separately; select the event currency to open the event planner.')}</div></div>` : '') + `<div class="grid g3">
        <div class="card"><h3>⏰ Spielzeit pro Tag <span class="sp"></span><b style="font-size:20px;color:var(--text)" id="hpdv">${h} h</b></h3><input type="range" id="hpd" min="1" max="18" step="0.5" value="${h}"><div class="hint" style="margin-top:6px">Dein Schnitt bisher: ${L.num1(inc.hoursPerActiveDay)} h pro aktivem Tag · ${K(inc.perHour)} pro Stunde</div></div>
        <div class="card"><h3>✨ Event-Bonus</h3><div class="row sb"><span>+${s.settings.bonusPct}% mehr Geld</span><div class="seg"><button class="${s.settings.bonus ? '' : 'on'}" data-act="bonus" data-v="0">Aus</button><button class="${s.settings.bonus ? 'on' : ''}" data-act="bonus" data-v="1">An</button></div></div><div class="hint" style="margin-top:8px">Rechnet deine zukünftige Einnahmen mit Bonus (dein Stunden-Schnitt oben ist noch ohne).</div></div>
        <div class="card"><h3>🎲 Boxen-Rechnung</h3><div class="row sb"><span>Planen mit</span><div class="seg"><button class="${s.settings.risk === 'avg' ? 'on' : ''}" data-act="risk" data-v="avg">Durchschnitt</button><button class="${s.settings.risk === 'safe' ? 'on' : ''}" data-act="risk" data-v="safe">${Math.round(s.settings.confidence * 100)}% sicher</button></div></div></div></div>
      <div class="grid g4">${kpi('Geld bis Event-Ende', K(plan.budget), `jetzt ${money != null ? K(money) : '–'} + ${K(plan.future)} verdient`, 'glow')}${kpi('Nötig pro Tag', K(plan.reqPerDay), `${L.num1(plan.dl)} Tage Rest`)}${kpi('Dafür nötige Spielzeit', plan.reqHours != null ? L.num1(plan.reqHours) + ' h' : '–', plan.reqHours > 24 ? '<span class="neg">mehr als 24 h – nicht komplett machbar</span>' : plan.reqHours > h ? '<span class="warn">mehr als geplant</span>' : '<span class="pos">im Plan</span>')}${kpi('Rest-Kosten gesamt', K(T.remaining), `Shop ${K(T.shopCost)} + Boxen ${K(T.boxCost)}`)}</div>
      <div class="grid g2"><div class="card"><h3>🧮 Was du mit ${h} h/Tag schaffst</h3>
        <div class="list"><div class="it"><span class="em">${plan.shopDone ? '✅' : '⚠️'}</span><div class="tx"><b>Alle Shop-Pets</b><span>${K(T.shopCost)} nötig</span></div><span class="chip ${plan.shopDone ? 'good' : 'bad'}">${plan.shopDone ? 'machbar' : 'fehlt ' + K(T.shopCost - plan.budget)}</span></div>
        ${bx ? `<div class="it"><span class="em">🎁</span><div class="tx"><b>${L.num(bx.n)} Boxen im Budget</b><span>danach übrig für Boxen: ${K(bx.n * bx.g.box.price)}</span></div><span class="chip ${bx.prob > 0.85 ? 'good' : bx.prob > 0.3 ? 'warn' : 'bad'}">${(bx.prob * 100).toFixed(0)}% alles fertig</span></div>` + bx.drops.map((d) => `<div class="it"><span class="em">${esc(d.row.pet.emoji)}</span><div class="tx"><b>${esc(d.row.pet.name)}</b><span>erwartet ${L.num1(d.exp)} von ${d.row.missing}</span><div class="bar" style="margin-top:6px;--pc:${esc(A.petColor(d.row.pet))}"><i style="width:${Math.min(100, (d.exp / d.row.missing) * 100)}%"></i></div></div><span class="chip ${d.full ? 'good' : ''}">${Math.round(Math.min(1, d.exp / d.row.missing) * 100)}%</span></div>`).join('') : ''}</div></div>
      <div class="card"><h3>📈 Dein Geld bis zum Event-Ende</h3>${chart}<div class="legend"><span><i style="background:#8b6cff"></i>Geld (Prognose)</span><span><i style="background:#38e3a0"></i>Shop-Pets fertig</span><span><i style="background:#ff5d7a"></i>Alles fertig</span></div></div></div>
      <div class="card"><h3>🔭 Was wäre wenn … ich mehr spiele?</h3><table><tr><th>Spielzeit / Tag</th><th class="r">Geld am Event-Ende</th><th class="r">Boxen</th>${bx ? bx.drops.map((d) => `<th class="r">${esc(d.row.pet.emoji)}</th>`).join('') : ''}<th class="r">Alles fertig</th></tr>
        ${rows.map((r, i) => { const hh = [2, 4, 6, 8, 10, 12, 16][i], b = r.boxes[0]; return `<tr><td><b>${hh} h</b></td><td class="r">${K(r.budget)}</td><td class="r">${b ? L.num(b.n) : '–'}</td>${b ? b.drops.map((d) => `<td class="r">${L.num1(d.exp)}/${d.row.missing}</td>`).join('') : ''}<td class="r"><span class="chip ${!r.shopDone ? 'bad' : b && b.prob > 0.85 ? 'good' : b && b.prob > 0.3 ? 'warn' : 'bad'}">${!r.shopDone ? 'Shop fehlt' : b ? (b.prob * 100).toFixed(0) + '%' : '✓'}</span></td></tr>`; }).join('')}</table></div>`;
  }
  function eventPlanner(s, p, event) {
    const now = A.getNow(), currency = L.normalizeCurrency(event.currency), TT = I18n.T;
    const inc = L.income(p, now, currency), h = A.hpd(inc), settings = s.settings;
    const project = (hours) => {
      const result = L.eventPlan(event, p, now, hours, settings), budget = result.budget;
      let rest = Math.max(0, budget - result.shopCost);
      const boxes = result.groups.map((group) => {
        const n = group.box.price > 0 ? Math.floor(rest / group.box.price) : 0;
        rest -= n * group.box.price;
        const drops = group.items.map((item) => ({ row: item.row, exp: Math.min(item.k, n * item.p), full: n * item.p >= item.k }));
        return { group, n, drops, prob: group.items.length ? L.jointProb(n, group.items) : 1 };
      });
      return Object.assign(result, { boxes, shopDone: budget >= result.shopCost });
    };
    const plan = project(h), scenarios = [2, 4, 6, 8, 10, 12, 16].map((hours) => ({ hours, plan: project(hours) }));
    const money = plan.money == null ? 0 : plan.money;
    const marks = [];
    if (plan.shopCost > 0) marks.push({ y: plan.shopCost, color: '#38e3a0', label: `${TT('Shop-Ziele', 'Shop goals')} (${currency})` });
    if (plan.remaining > 0) marks.push({ y: plan.remaining, color: '#ff5d7a', label: `${TT('Alle Ziele', 'All goals')} (${currency})` });
    const chart = plan.endTs == null ? `<div class="empty">${TT('Für die Prognose bitte ein Enddatum beim Event setzen.', 'Set an event end date to see a projection.')}</div>` :
      C.line({ h: 270, x0: now, x1: plan.endTs, y0: 0, yFmt: (value) => L.compact(value, currency), hlines: marks,
        series: [{ color: '#8b6cff', area: true, glow: true, pts: [[now, money, `Jetzt\n${M(money, currency)}`], [plan.endTs, plan.budget, `Event-Ende\n${M(plan.budget, currency)}`]], dots: true, dotR: 5 }] });
    const goalRows = plan.rows.map((row) => {
      const box = row.pet.source === 'box' && (event.boxes || []).find((candidate) => candidate.id === row.pet.boxId);
      const source = box ? `${Math.round(row.pet.chance * 1000) / 10}% · ${esc(box.name)}` : M(row.pet.price, currency);
      return `<div class="it"><span class="em">${esc(row.pet.emoji || '🐾')}</span><div class="tx"><b>${esc(row.pet.name)}</b><span>${row.have}/${row.need} · ${row.missing ? `${row.missing} ${TT('fehlen', 'missing')}` : TT('Ziel erreicht', 'goal reached')} · ${source}</span></div><b>${M(row.cost, currency)}</b></div>`;
    }).join('');
    const scenarioHeaders = plan.groups.map((group) => `<th class="r">${esc(group.box.name)}</th>`).join('');
    const scenarioRows = scenarios.map(({ hours, plan: scenario }) => {
      const complete = scenario.shopDone && scenario.boxes.every((box) => box.prob >= settings.confidence);
      return `<tr><td><b>${hours} h</b></td><td class="r">${M(scenario.budget, currency)}</td>${scenario.boxes.map((box) => `<td class="r">${L.num(box.n)} · ${(box.prob * 100).toFixed(0)}%</td>`).join('')}<td class="r"><span class="chip ${complete ? 'good' : 'warn'}">${complete ? TT('machbar', 'feasible') : TT('offen', 'remaining')}</span></td></tr>`;
    }).join('');
    return `<div class="row wrap" style="justify-content:flex-end;margin-bottom:12px">${P1.dashboardCurrencySwitcher(s)}</div>
      <div class="card"><h3>🎯 ${TT('Event-Planer', 'Event planner')}: ${esc(event.name)}</h3><div class="hint">${esc(currency)} · ${TT('Ziele und Fortschritt werden direkt aus diesem Event übernommen.', 'Goals and progress are taken directly from this event.')}${!inc.sessions.length ? ` ${TT('Für diese Währung gibt es noch keine abgeschlossenen Sessions; die Farmzeit wird berechnet, sobald Daten vorliegen.', 'There are no completed sessions in this currency yet; farm time will be estimated once data is available.')}` : ''}</div></div>
      <div class="grid g4">${kpi(`${TT('Kontostand', 'Balance')} (${esc(currency)})`, plan.money == null ? '–' : M(plan.money, currency), `${K(plan.rate, currency)} / ${TT('Std.', 'hr')}`, 'glow')}
        ${kpi(TT('Prognose zum Event-Ende', 'Projected at event end'), M(plan.budget, currency), `${M(plan.future, currency)} ${TT('voraussichtlicher Verdienst', 'projected earnings')}`)}
        ${kpi(TT('Benötigte Farmzeit', 'Farm time needed'), plan.requiredHours == null ? '–' : `${L.num1(plan.requiredHours)} h`, `${K(plan.remaining, currency)} ${TT('Restkosten', 'remaining cost')}`)}
        ${kpi(TT('Benötigt pro Tag', 'Needed per day'), M(plan.reqPerDay, currency), plan.daysLeft == null ? TT('Kein Enddatum gesetzt', 'No end date set') : `${L.num1(plan.daysLeft)} ${TT('Tage verbleibend', 'days remaining')}`)}</div>
      <div class="grid g2"><div class="card"><h3>⏰ ${TT('Spielzeit pro Tag', 'Play time per day')} <span class="sp"></span><b style="font-size:20px;color:var(--text)" id="hpdv">${h} h</b></h3><input type="range" id="hpd" min="1" max="18" step="0.5" value="${h}"><div class="hint" style="margin-top:6px">${TT('Dein bisheriger Schnitt:', 'Your current average:')} ${L.num1(inc.hoursPerActiveDay)} h · ${K(inc.perHour, currency)} / h</div></div>
        <div class="card"><h3>📈 ${TT('Währungsprognose', 'Currency projection')} · ${esc(currency)}</h3>${chart}<div class="legend"><span><i style="background:#8b6cff"></i>${esc(currency)} (${TT('Prognose', 'projection')})</span><span><i style="background:#38e3a0"></i>${TT('Shop-Ziele', 'Shop goals')}</span><span><i style="background:#ff5d7a"></i>${TT('Alle Ziele', 'All goals')}</span></div></div></div>
      <div class="grid g2"><div class="card"><h3>🐾 ${TT('Aktive Event-Ziele', 'Active event goals')}</h3><div class="list">${goalRows || `<div class="hint">${TT('Für dieses Event sind noch keine Pet-Ziele angelegt.', 'No pet goals have been set for this event yet.')}</div>`}</div></div>
        <div class="card"><h3>🧮 ${TT('Was du mit', 'What you can achieve with')} ${h} h/${TT('Tag', 'day')}</h3><div class="list">
          <div class="it"><span class="em">${plan.shopDone ? '✅' : '⚠️'}</span><div class="tx"><b>${TT('Direkte Pet-Ziele', 'Direct pet goals')}</b><span>${M(plan.shopCost, currency)} ${TT('benötigt', 'needed')}</span></div><span class="chip ${plan.shopDone ? 'good' : 'warn'}">${plan.shopDone ? TT('machbar', 'feasible') : `${M(Math.max(0, plan.shopCost - plan.budget), currency)} ${TT('fehlen', 'short')}`}</span></div>
          ${plan.boxes.map((box) => `<div class="it"><span class="em">${esc(box.group.box.emoji || '🎁')}</span><div class="tx"><b>${L.num(box.n)}× ${esc(box.group.box.name)}</b><span>${TT('Wahrscheinlichkeit alle Box-Ziele zu erreichen', 'Chance to complete box goals')}</span></div><span class="chip ${box.prob >= settings.confidence ? 'good' : 'warn'}">${(box.prob * 100).toFixed(1)}%</span></div>`).join('')}</div></div></div>
      <div class="card"><h3>🔭 ${TT('Was wäre wenn du mehr spielst?', 'What if you play more?')}</h3><div style="overflow-x:auto"><table><tr><th>${TT('Spielzeit / Tag', 'Play time / day')}</th><th class="r">${esc(currency)} ${TT('am Event-Ende', 'at event end')}</th>${scenarioHeaders}<th class="r">${TT('Ziele', 'Goals')}</th></tr>${scenarioRows}</table></div></div>`;
  }

  // ---------- Multi-Event-Planer ----------
  function eventById(id) { return L.event(S(), id); }
  function eventBoxById(event, id) { return event && (event.boxes || []).find((box) => box.id === id); }
  function eventItemId(event, pet) { return `event:${event.id}:${pet.id}`; }
  function eventBoxItemId(event, box) { return `event-box:${event.id}:${box.id}`; }

  async function loadEventPresets() {
    if (A.getMode() !== 'server') {
      ui.eventPresetError = I18n.T('Die Preset-Synchronisierung benötigt die Desktop-App.', 'Preset sync requires the desktop app.');
      render();
      return;
    }
    ui.eventPresetLoading = true;
    ui.eventPresetError = '';
    render();
    try {
      const response = await fetch('/api/events/presets', { cache: 'no-store' });
      if (!response.ok) throw new Error((await response.text()) || 'Event-Presets konnten nicht geladen werden.');
      const index = await response.json();
      if (!index || index.version !== 1 || !Array.isArray(index.presets) || index.presets.length > 100 ||
        index.presets.some((preset) => !preset || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(preset.id) ||
          typeof preset.name !== 'string' || !preset.name.trim() || preset.name.length > 100 ||
          !Number.isSafeInteger(preset.version) || preset.version < 1 || preset.file !== `${preset.id}.json`)) {
        throw new Error('Ungültiger Event-Preset-Index.');
      }
      ui.eventPresets = index.presets;
      ui.eventPresetError = '';
    } catch (error) {
      ui.eventPresetError = error.message || String(error);
    } finally {
      ui.eventPresetLoading = false;
      render();
    }
  }

  async function applyEventPreset(id) {
    try {
      if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(id)) throw new Error('Ungültige Event-Preset-ID.');
      const response = await fetch(`/api/events/presets?id=${encodeURIComponent(id)}`, { cache: 'no-store' });
      if (!response.ok) throw new Error((await response.text()) || 'Event-Preset konnte nicht geladen werden.');
      const preset = L.validateEvent(await response.json());
      if (preset.id !== id) throw new Error('Event-Preset-ID stimmt nicht überein.');
      const existing = S().events.find((candidate) => candidate.presetId === id || (candidate.official && candidate.id === id));
      if (!existing && S().events.some((candidate) => candidate.id === id)) {
        throw new Error('Es gibt bereits ein eigenes Event mit dieser ID. Bitte exportiere es und benenne die ID vor dem Laden des Presets um.');
      }
      A.act(() => {
        if (existing) {
          const position = S().events.indexOf(existing);
          S().events[position] = L.mergeEventPreset(existing, preset);
        } else S().events.push(L.mergeEventPreset(null, preset));
        ui.eventId = id;
      }, existing ? I18n.T('Event-Preset aktualisiert; Fortschritt und Käufe bleiben erhalten.', 'Event preset updated; progress and purchases were kept.') : I18n.T('Event-Preset geladen', 'Event preset loaded'));
    } catch (error) { A.toast(esc(error.message || String(error))); }
  }

  async function importEventFile(file) {
    try {
      const imported = L.validateEvent(JSON.parse(await file.text()));
      const wasOfficial = imported.official || imported.presetId;
      delete imported.official;
      delete imported.presetId;
      if (wasOfficial) { imported.id = L.uid(); imported.version = 1; }
      if (S().events.some((event) => event.id === imported.id)) throw new Error('Ein Event mit dieser ID existiert bereits.');
      imported.archived = false;
      A.act(() => {
        S().events.push(imported);
        ui.eventId = imported.id;
      }, I18n.T('Event importiert', 'Event imported'));
    } catch (error) { A.toast(`${I18n.T('Event konnte nicht importiert werden:', 'Event could not be imported:')} ${esc(error.message || String(error))}`); }
  }

  function exportEvent(event) {
    const blob = new Blob([JSON.stringify(L.validateEvent(event), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob), link = document.createElement('a');
    link.href = url;
    link.download = `PetTracker-Event-${event.id}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function dlgEvent(existing) {
    const event = existing || { name: '', currency: 'Gingerbread', ends: '' };
    A.modal({
      title: existing ? I18n.T('Event bearbeiten', 'Edit event') : I18n.T('Event erstellen', 'Create event'),
      body: `<div class="field"><label>${I18n.T('Name', 'Name')}</label><input type="text" name="name" maxlength="100" value="${esc(event.name)}"></div>
        <div class="two"><div class="field"><label>${I18n.T('Währung', 'Currency')}</label><input type="text" name="currency" maxlength="32" value="${esc(event.currency)}"></div>
        <div class="field"><label>${I18n.T('Enddatum', 'End date')}</label><input type="date" name="ends" value="${esc(event.ends || '')}"></div></div>`,
      onOk: (v) => {
        if (!v.name.trim() || !v.currency.trim()) return false;
        const values = { name: v.name.trim(), currency: L.normalizeCurrency(v.currency), ends: v.ends };
        const candidate = existing ? Object.assign({}, existing, values) : L.newEvent(values.name, values.currency, values.ends);
        try { L.validateEvent(candidate); } catch (error) { A.toast(esc(error.message)); return false; }
        A.act(() => {
          if (existing) Object.assign(existing, values);
          else {
            const created = candidate;
            S().events.push(created);
            ui.eventId = created.id;
          }
        }, existing ? I18n.T('Event gespeichert', 'Event saved') : I18n.T('Event erstellt', 'Event created'));
      },
    });
  }

  function dlgEventBoxEdit(event, existing) {
    const box = existing || { name: '', emoji: '🎁', price: 1000 };
    A.modal({
      title: existing ? I18n.T('Event-Box bearbeiten', 'Edit event box') : I18n.T('Event-Box hinzufügen', 'Add event box'),
      body: `<div class="two"><div class="field"><label>${I18n.T('Name', 'Name')}</label><input type="text" name="name" maxlength="100" value="${esc(box.name)}"></div>
        <div class="field"><label>${I18n.T('Emoji', 'Emoji')}</label><input type="text" name="emoji" maxlength="24" value="${esc(box.emoji || '🎁')}"></div></div>
        <div class="field"><label>${I18n.T('Preis pro Box', 'Price per box')} (${esc(event.currency)})</label><input type="number" name="price" min="0" step="1" value="${Number(box.price) || 0}"></div>`,
      onOk: (v) => {
        if (!v.name.trim()) return false;
        const updated = { id: existing ? existing.id : L.uid(), name: v.name.trim(), emoji: v.emoji || '🎁', price: Math.max(0, Math.round(+v.price || 0)) };
        const next = Object.assign({}, event, { boxes: existing ? event.boxes.map((candidate) => candidate.id === existing.id ? updated : candidate) : event.boxes.concat(updated) });
        try { L.validateEvent(next); } catch (error) { A.toast(esc(error.message)); return false; }
        A.act(() => { event.boxes = next.boxes; }, I18n.T('Event-Box gespeichert', 'Event box saved'));
      },
    });
  }

  function dlgEventPet(event, existing, defaultBox) {
    const pet = existing || {
      name: '', emoji: '🐾', price: defaultBox ? defaultBox.price : 1000, rarity: 'Common', goal: 1,
      source: defaultBox ? 'box' : 'shop', boxId: defaultBox && defaultBox.id, chance: 0.1,
    };
    const catalogPets = (window.PET_CATALOG || []).filter((item) => item.kind === 'pet');
    const catalogList = `<datalist id="eventPetCatalog">${catalogPets.map((item) => `<option value="${esc(item.name)}">`).join('')}</datalist>`;
    const boxOptions = (event.boxes || []).map((box) => `<option value="${esc(box.id)}" ${pet.boxId === box.id ? 'selected' : ''}>${esc(box.name)} · ${M(box.price, event.currency)}</option>`).join('');
    A.modal({
      title: existing ? I18n.T('Event-Pet bearbeiten', 'Edit event pet') : I18n.T('Event-Pet hinzufügen', 'Add event pet'),
      body: `<div class="two"><div class="field"><label>${I18n.T('Name / Katalog', 'Name / catalogue')}</label><input type="text" name="name" list="eventPetCatalog" maxlength="100" value="${esc(pet.name)}" placeholder="${I18n.T('Pet aus dem Katalog auswählen', 'Choose a catalog pet')}">${catalogList}</div>
        <div class="field"><label>${I18n.T('Emoji', 'Emoji')}</label><input type="text" name="emoji" maxlength="24" value="${esc(pet.emoji || '')}"></div></div>
        <div class="field"><label>${I18n.T('Quelle', 'Source')}</label><select name="source"><option value="shop" ${pet.source !== 'box' ? 'selected' : ''}>${I18n.T('Direkter Kauf', 'Direct purchase')}</option>${boxOptions ? `<option value="box" ${pet.source === 'box' ? 'selected' : ''}>${I18n.T('Aus Event-Box', 'From event box')}</option>` : ''}</select></div>
        <div id="eventPetShop" class="two"><div class="field"><label>${I18n.T('Preis', 'Price')} (${esc(event.currency)})</label><input type="number" name="price" min="0" step="1" value="${Number(pet.price) || 0}"></div>
        <div class="field"><label>${I18n.T('Seltenheit', 'Rarity')}</label><input type="text" name="rarity" maxlength="32" value="${esc(pet.rarity || '')}"></div></div>
        ${boxOptions ? `<div id="eventPetBox" style="display:none"><div class="two"><div class="field"><label>${I18n.T('Event-Box', 'Event box')}</label><select name="boxId">${boxOptions}</select></div>
        <div class="field"><label>${I18n.T('Drop-Chance (%)', 'Drop chance (%)')}</label><input type="number" name="chance" min="0.01" max="100" step="0.01" value="${Math.max(0.01, Number(pet.chance || 0.1) * 100)}"></div></div></div>` : ''}
        <div class="field"><label>${I18n.T('Ziel pro Profil', 'Goal per profile')}</label><input type="number" name="goal" min="1" max="100000" step="1" value="${Number(pet.goal) || 1}"></div>`,
      onInput: (v, el) => {
        el.querySelector('#eventPetShop').style.display = v.source === 'shop' ? '' : 'none';
        const box = el.querySelector('#eventPetBox'); if (box) box.style.display = v.source === 'box' ? '' : 'none';
      },
      onOk: (v) => {
        if (!v.name.trim()) return false;
        const selectedBox = v.source === 'box' && eventBoxById(event, v.boxId);
        const updated = {
          id: existing ? existing.id : L.uid(), name: v.name.trim(), emoji: v.emoji || '🐾',
          price: selectedBox ? selectedBox.price : Math.max(0, Math.round(+v.price || 0)),
          rarity: v.rarity.trim() || 'Common', goal: Math.max(1, Math.round(+v.goal || 1)),
          ...(selectedBox ? { source: 'box', boxId: selectedBox.id, chance: Math.max(0.0001, Math.min(1, (+v.chance || 0) / 100)) } : { source: 'shop' }),
        };
        const next = Object.assign({}, event, { pets: existing ? event.pets.map((candidate) => candidate.id === existing.id ? updated : candidate) : event.pets.concat(updated) });
        try { L.validateEvent(next); } catch (error) { A.toast(esc(error.message)); return false; }
        A.act(() => { event.pets = next.pets; if (!existing) L.eventProgress(A.P(), event.id).goals[updated.id] = updated.goal; }, I18n.T('Event-Pet gespeichert', 'Event pet saved'));
      },
    });
  }

  function dlgEventDrop(event, pet) {
    A.modal({
      title: `${I18n.T('Pet bekommen', 'Pet received')}: ${esc(pet.name)}`,
      body: `<div class="field"><label>${I18n.T('Anzahl', 'Quantity')}</label><input type="number" name="qty" min="1" step="1" value="1"></div>`,
      onOk: (v) => {
        const qty = Math.max(1, Math.round(+v.qty || 0));
        if (!qty) return false;
        A.act(() => L.addEventDrop(A.P(), event, pet.id, qty, Date.now()), I18n.T('Event-Fortschritt gespeichert', 'Event progress saved'));
      },
    });
  }

  function dlgEventBox(event, box) {
    const pets = event.pets.filter((pet) => pet.source === 'box' && pet.boxId === box.id);
    A.modal({
      title: `${esc(box.emoji || '🎁')} ${esc(box.name)} ${I18n.T('öffnen', 'open')}`,
      body: `<div class="two"><div class="field"><label>${I18n.T('Anzahl Boxen', 'Number of boxes')}</label><input type="number" name="boxes" min="0" step="1" value="1"></div>
        <label class="row"><input type="checkbox" name="pay" checked> ${I18n.T('Kosten abziehen', 'Deduct cost')}</label></div>
        ${pets.map((pet) => `<div class="field"><label>${esc(pet.emoji || '🐾')} ${esc(pet.name)} (${(pet.chance * 100).toFixed(1)}%)</label><input type="number" name="drop_${esc(pet.id)}" min="0" step="1" value="0"></div>`).join('')}`,
      onOk: (v) => {
        const quantity = Math.max(0, Math.round(+v.boxes || 0));
        A.act(() => {
          if (quantity && v.pay) L.addPurchase(A.P(), eventBoxItemId(event, box), quantity, box.price, Date.now(), event.currency, event.id);
          for (const pet of pets) {
            const dropped = Math.max(0, Math.round(+v[`drop_${pet.id}`] || 0));
            if (dropped) L.addEventDrop(A.P(), event, pet.id, dropped, Date.now());
          }
        }, I18n.T('Event-Boxen gespeichert', 'Event boxes saved'));
      },
    });
  }

  function dlgEventMinigame(event) {
    const delta = L.lastCurrencyDelta(A.P(), event.currency);
    A.modal({
      title: I18n.T('Minigame-Runde eintragen', 'Log minigame round'),
      body: `<div class="field"><label>${I18n.T('Minigame', 'Minigame')}</label><input type="text" name="name" maxlength="80" placeholder="${I18n.T('z. B. Mistletoe Mimics', 'e.g. Mistletoe Mimics')}"></div>
        <div class="two"><div class="field"><label>${I18n.T('Verdient', 'Earned')} (${esc(event.currency)})</label><input type="number" name="earnings" min="0" step="1" value="${delta}"></div>
        <div class="field"><label>${I18n.T('Dauer (Minuten)', 'Duration (minutes)')}</label><input type="number" name="minutes" min="0.1" step="0.1" value="3"></div></div>
        <div class="hint">${I18n.T('Der letzte positive Kontostand-/OCR-Delta:', 'Last positive balance/OCR delta:')} <b>${M(delta, event.currency)}</b> <button type="button" class="btn sm" data-act="eventUseDelta" data-id="${esc(event.id)}">${I18n.T('Delta übernehmen', 'Use delta')}</button></div>`,
      onOk: (v) => {
        const name = v.name.trim(), earnings = Math.round(+v.earnings), minutes = +v.minutes;
        if (!name || !Number.isSafeInteger(earnings) || earnings < 0 || !Number.isFinite(minutes) || minutes <= 0) return false;
        A.act(() => L.addMinigameRun(A.P(), event.id, name, earnings, minutes, Date.now()), I18n.T('Minigame-Runde gespeichert', 'Minigame round saved'));
      },
    });
  }

  function pEvents() {
    const state = S(), profile = A.P(), events = state.events || [];
    const active = events.filter((event) => !event.archived), archived = events.filter((event) => event.archived);
    let event = events.find((candidate) => candidate.id === ui.eventId);
    if (!event) event = active[0] || archived[0] || null;
    if (event) ui.eventId = event.id;
    const TT = I18n.T, presets = ui.eventPresets || [];
    const presetList = `<div class="card"><div class="row sb wrap"><div><h3>${TT('Offizielle Dev-Presets', 'Official dev presets')}</h3><div class="hint">${TT('Presets werden direkt aus dem PetTracker-GitHub-Repository synchronisiert; die zuletzt geladenen Dateien funktionieren auch offline.', 'Presets sync from the PetTracker GitHub repository; the last downloaded files also work offline.')}</div></div><button class="btn" data-act="eventPresets" ${ui.eventPresetLoading ? 'disabled' : ''}>${ui.eventPresetLoading ? TT('Lädt …', 'Loading …') : TT('Presets aktualisieren', 'Refresh presets')}</button></div>
      ${ui.eventPresetError ? `<div class="neg" style="margin-top:8px">${esc(ui.eventPresetError)}</div>` : ''}
      ${presets.length ? `<div class="list">${presets.map((preset) => {
        const installed = events.find((candidate) => candidate.presetId === preset.id || (candidate.official && candidate.id === preset.id));
        const newerPreset = installed && preset.version > (installed.version || 1);
        return `<div class="it"><span class="em">🌟</span><div class="tx"><b>${esc(preset.name)}</b><span>v${preset.version}${installed ? ` · ${newerPreset ? TT('Update verfügbar', 'Update available') : TT('installiert', 'installed')} (v${installed.version || 1})` : ''}</span></div>
          <button class="btn sm ${newerPreset ? 'pri' : ''}" data-act="eventApplyPreset" data-id="${esc(preset.id)}">${installed ? newerPreset ? TT('Aktualisieren', 'Update') : TT('Neu laden', 'Reload') : TT('Laden', 'Load')}</button></div>`;
      }).join('')}</div>` : `<div class="hint" style="margin-top:10px">${TT('Noch keine Presets geladen.', 'No presets loaded yet.')}${A.getMode() !== 'server' ? ' ' + TT('Die GitHub-Synchronisierung benötigt die Desktop-App.', 'GitHub sync requires the desktop app.') : ''}</div>`}</div>`;
    if (!event) return `${presetList}<div class="card"><div class="empty"><div class="e">🎉</div>${TT('Lege ein eigenes Event an oder lade ein offizielles Preset.', 'Create your own event or load an official preset.')}
      <div class="row" style="justify-content:center;margin-top:14px"><button class="btn pri" data-act="eventNew">＋ ${TT('Event erstellen', 'Create event')}</button><button class="btn" data-act="eventImport">${TT('Event-JSON importieren', 'Import event JSON')}</button></div></div></div>
      <input type="file" id="eventImportFile" accept=".json,application/json" hidden>`;
    const plan = L.eventPlan(event, profile, A.getNow(), A.hpd(L.income(profile, A.getNow(), event.currency)));
    const progress = L.eventProgress(profile, event.id), days = plan.daysLeft == null ? null : Math.ceil(plan.daysLeft);
    const expired = plan.endTs != null && plan.endTs < A.getNow();
    const rows = plan.rows, totalNeed = rows.reduce((sum, row) => sum + row.need, 0), totalHave = rows.reduce((sum, row) => sum + row.have, 0);
    const affordable = rows.filter((row) => row.pet.source !== 'box' && row.pet.price > 0 && row.missing > 0 && Math.floor((plan.money || 0) / row.pet.price) > 0)
      .sort((a, b) => b.pet.price - a.pet.price)[0];
    const expiryTip = days != null && days <= 7 && !expired && affordable ?
      `${TT('Noch', 'Only')} ${days} ${TT('Tage bis Event-Ende – deine', 'days until the event ends – your')} ${L.num(plan.money || 0)} ${esc(event.currency)} ${TT('reichen noch für', 'are still enough for')} ${Math.min(affordable.missing, Math.floor((plan.money || 0) / affordable.pet.price))}× ${esc(affordable.pet.name)} (${M(affordable.pet.price, event.currency)}).` : '';
    const petRows = rows.map((row) => {
      const pet = row.pet, box = pet.source === 'box' ? eventBoxById(event, pet.boxId) : null;
      const priceText = box ? `${Math.round(pet.chance * 1000) / 10}% · ${esc(box.name)} · ${M(box.price, event.currency)}` : pet.price === 0 ? TT('Kostenlos', 'Free') : M(pet.price, event.currency);
      return `<tr><td class="event-pet-name"><span class="em">${esc(pet.emoji || '🐾')}</span> <b>${esc(pet.name)}</b><div class="mut">${esc(pet.rarity || '')}</div></td><td>${priceText}</td>
        <td class="r"><input class="event-number" type="number" min="1" max="100000" step="1" value="${row.need}" data-event-goal="${esc(event.id)}" data-event-pet="${esc(pet.id)}" aria-label="${TT('Ziel', 'Goal')} ${esc(pet.name)}"></td>
        <td class="r"><input class="event-number" type="number" min="0" step="1" value="${progress.stock[pet.id] || 0}" data-event-stock="${esc(event.id)}" data-event-pet="${esc(pet.id)}" aria-label="${TT('Bestand', 'Stock')} ${esc(pet.name)}"></td>
        <td class="r"><b>${row.have}/${row.need}</b></td><td class="r">${row.missing || '✓'}</td>
        <td class="nowrap">${box ? '' : `<button class="btn sm" data-act="eventBuy" data-event-id="${esc(event.id)}" data-id="${esc(pet.id)}">🛒</button>`}
          <button class="btn sm ghost" data-act="eventDrop" data-event-id="${esc(event.id)}" data-id="${esc(pet.id)}">＋</button>
          <button class="btn sm ghost" data-act="eventPetEdit" data-event-id="${esc(event.id)}" data-id="${esc(pet.id)}">✏️</button></td></tr>`;
    }).join('');
    const checklist = (event.checklist || []).map((item) => `<label class="row" style="gap:10px;padding:7px 0"><input type="checkbox" data-event-check="${esc(event.id)}" data-id="${esc(item.id)}" ${progress.checklist[item.id] ? 'checked' : ''}><span>${esc(item.label)}</span></label>`).join('');
    const miniStats = L.minigameStats(profile, event.id);
    const boxCards = (plan.groups || []).map((group) => `<div class="it"><span class="em">${esc(group.box.emoji || '🎁')}</span><div class="tx"><b>${esc(group.box.name)}</b><span>${TT('Erwartet', 'Expected')}: ${L.num(group.expected)} · ${M(group.cost, event.currency)}</span></div><button class="btn sm ghost" data-act="eventBoxEdit" data-event-id="${esc(event.id)}" data-id="${esc(group.box.id)}">✏️</button><button class="btn sm" data-act="eventBox" data-event-id="${esc(event.id)}" data-id="${esc(group.box.id)}">${TT('Öffnen / loggen', 'Open / log')}</button></div>`).join('');
    return `${presetList}
      <div class="card event-header"><div class="event-header-top"><div class="event-heading"><h2>${esc(event.name)}${event.archived ? ` <span class="chip">${TT('Archiviert', 'Archived')}</span>` : ''}</h2>
        <div class="hint">${esc(event.currency)} · ${event.ends ? `${TT('Endet am', 'Ends')} ${esc(event.ends)}` : TT('Ohne Enddatum', 'No end date')}${event.presetId ? ` · v${event.version || 1}` : ''}</div></div>
        <div class="event-actions"><button class="btn" data-act="eventEdit" data-id="${esc(event.id)}">✏️</button><button class="btn" data-act="eventExport" data-id="${esc(event.id)}">${TT('Exportieren', 'Export')}</button>
          <button class="btn ${event.archived ? 'good' : 'ghost'}" data-act="eventArchive" data-id="${esc(event.id)}" data-v="${event.archived ? '0' : '1'}">${event.archived ? TT('Reaktivieren', 'Restore') : TT('Ins Archiv', 'Archive')}</button></div></div>
        <div class="event-header-stats"><div class="chip vio">${TT('Kontostand', 'Balance')}: ${plan.money == null ? '–' : M(plan.money, event.currency)}</div><button class="btn sm" data-act="eventMoney" data-id="${esc(event.id)}">💰 ${TT('Kontostand setzen', 'Set balance')}</button>
          <span class="chip">${TT('Ø pro Stunde', 'Avg per hour')}: ${M(plan.rate, event.currency)}</span><span class="chip">${TT('Pet-Ziele', 'Pet goals')}: ${totalHave}/${totalNeed}</span></div>
        ${event.ends && days != null ? `<div class="banner" style="margin-top:12px"><span style="font-size:24px">${expired || days <= 3 ? '⚠️' : '🗓️'}</span><div><b>${expired ? TT('Event abgelaufen', 'Event ended') : `${TT('Noch', 'Time left')}: ${days} ${TT('Tage', 'days')}`}</b><div class="hint">${expiryTip || `${TT('Offene Event-Kosten', 'Remaining event cost')}: ${M(plan.remaining, event.currency)} · ${TT('Prognose zum Ende', 'Projected at end')}: ${M(plan.budget, event.currency)}`}</div></div></div>` : ''}
      </div>
      <div class="grid g2 event-overview-grid"><div class="card"><h3 class="event-goals-header"><span>🐾 ${TT('Ziele und Fortschritt', 'Goals and progress')}</span><span class="sp"></span>
          <div class="seg event-goal-presets" role="group" aria-label="${TT('Ziel-Presets für alle Event-Pets', 'Goal presets for all event pets')}">
            ${[[1, '1× Normal'], [4, '4× Neon'], [16, '16× Mega'], [21, '21× Full Set']].map(([goal, label]) => `<button type="button" data-act="eventGoalPreset" data-id="${esc(event.id)}" data-v="${goal}">${label}</button>`).join('')}
          </div><button class="btn sm" data-act="eventPetAdd" data-id="${esc(event.id)}">＋ ${TT('Pet', 'Pet')}</button></h3>
        ${rows.length ? `<div class="event-pets-scroll"><table class="event-pets-table"><tr><th>${TT('Pet', 'Pet')}</th><th>${TT('Preis / Quelle', 'Price / source')}</th><th class="r">${TT('Ziel', 'Goal')}</th><th class="r">${TT('Bestand', 'Stock')}</th><th class="r">${TT('Hast du', 'Have')}</th><th class="r">${TT('Fehlt', 'Missing')}</th><th></th></tr>${petRows}</table></div>` : `<div class="empty">${TT('Noch keine Pets. Füge ein Ziel hinzu oder importiere ein Event-Preset.', 'No pets yet. Add a goal or import an event preset.')}</div>`}</div>
        <div class="card"><h3>📈 ${TT('Event-Planung', 'Event planning')} <span class="sp"></span><button class="btn sm" data-act="eventBoxAdd" data-id="${esc(event.id)}">＋ ${TT('Box', 'Box')}</button></h3><div class="row sb"><span>${TT('Verbleibende Kosten', 'Remaining cost')}</span><b>${M(plan.remaining, event.currency)}</b></div>
          <div class="row sb"><span>${TT('Kontostand', 'Balance')}</span><b>${plan.money == null ? '–' : M(plan.money, event.currency)}</b></div>
          <div class="row sb"><span>${TT('Bis Event-Ende prognostiziert', 'Projected by event end')}</span><b>${M(plan.budget, event.currency)}</b></div>
          <div class="row sb"><span>${TT('Benötigt pro Tag', 'Needed per day')}</span><b>${M(plan.reqPerDay, event.currency)}</b></div>
          ${boxCards ? `<div class="sep"></div><h4>${TT('Event-Boxen', 'Event boxes')}</h4><div class="list">${boxCards}</div>` : ''}</div></div>
      <div class="grid g2"><div class="card"><h3>✅ ${TT('Event-Checkliste', 'Event checklist')} <span class="sp"></span><button class="btn sm" data-act="eventChecklistAdd" data-id="${esc(event.id)}">＋ ${TT('Punkt', 'Item')}</button></h3>
        ${checklist || `<div class="hint">${TT('Noch keine einmaligen Belohnungen eingetragen.', 'No one-time rewards added yet.')}</div>`}</div>
        <div class="card"><h3>🎮 ${TT('Minigame-Effizienz', 'Minigame efficiency')} <span class="sp"></span><button class="btn sm" data-act="eventMinigame" data-id="${esc(event.id)}">＋ ${TT('Runde', 'Round')}</button></h3>
          ${miniStats.length ? `<table><tr><th>${TT('Minigame', 'Minigame')}</th><th class="r">${TT('Runden', 'Rounds')}</th><th class="r">${TT('Verdient', 'Earned')}</th><th class="r">${TT('pro Minute', 'per minute')}</th></tr>${miniStats.map((stat) => `<tr><td>${esc(stat.name)}</td><td class="r">${stat.rounds}</td><td class="r">${M(stat.earnings, event.currency)}</td><td class="r"><b>${M(stat.perMinute, event.currency)}</b></td></tr>`).join('')}</table>` : `<div class="hint">${TT('Trage Rundenverdienste oder positive OCR-Deltas mit der Dauer ein, um Minigames zu vergleichen.', 'Log round earnings or positive OCR deltas with their duration to compare minigames.')}</div>`}
        </div></div>
      <div class="card"><h3>${TT('Alle verwalteten Events', 'All managed events')} <span class="sp"></span><button class="btn sm pri" data-act="eventNew">＋ ${TT('Event erstellen', 'Create event')}</button><button class="btn sm" data-act="eventImport">${TT('Event-JSON importieren', 'Import event JSON')}</button></h3>
        ${active.length ? `<div class="list">${active.map((candidate) => `<div class="it"><span class="em">🎉</span><div class="tx"><b>${esc(candidate.name)}</b><span>${esc(candidate.currency)}${candidate.ends ? ` · ${esc(candidate.ends)}` : ''} · v${candidate.version || 1}</span></div><button class="btn sm ${candidate.id === event.id ? 'pri' : ''}" data-act="eventSelect" data-id="${esc(candidate.id)}">${TT('Öffnen', 'Open')}</button></div>`).join('')}</div>` : ''}
        ${archived.length ? `<details style="margin-top:10px"><summary>${TT('Archivierte Events', 'Archived events')} (${archived.length})</summary><div class="list" style="margin-top:8px">${archived.map((candidate) => `<div class="it"><span class="em">📦</span><div class="tx"><b>${esc(candidate.name)}</b><span>${esc(candidate.currency)} · ${esc(candidate.ends || '')}</span></div><button class="btn sm" data-act="eventSelect" data-id="${esc(candidate.id)}">${TT('Öffnen', 'Open')}</button></div>`).join('')}</div></details>` : ''}</div>
      <input type="file" id="eventImportFile" accept=".json,application/json" hidden>`;
  }

  // ---------- Statistik ----------
  function pStats() {
    const s = S(), p = A.P(), now = A.getNow(), inc = L.income(p, now), plan = L.plan(s, p, now, A.hpd(inc), s.settings.bonus, ui.eventId);
    if (!inc.sessions.length) return '<div class="card"><div class="empty"><div class="e">📈</div>Noch keine Daten – speichere deine erste Session.</div></div>';
    const spentTotal = p.purchases.reduce((a, x) => a + x.qty * x.unitPrice, 0);
    const best = inc.sessions.filter((x) => x.st.perHour != null).sort((a, b) => b.st.perHour - a.st.perHour)[0], bestG = inc.sessions.slice().sort((a, b) => b.st.gain - a.st.gain)[0];
    const hod = L.hourOfDay(p, now), bestH = hod.filter((x) => x.rate != null).sort((a, b) => b.rate - a.rate)[0];
    let cum = 0; const earn = inc.sessions.map((x) => { cum += x.st.gain; return [x.s.endTs, cum, `Verdient insgesamt\n${M(cum)}\n${L.fmtDT(x.s.endTs)}`]; });
    let cs = 0; const spent = p.purchases.slice().sort((a, b) => a.ts - b.ts).map((x) => { cs += x.qty * x.unitPrice; return [x.ts, cs, `Ausgegeben insgesamt\n${M(cs)}`]; });
    return `<div class="grid g4">${kpi('Verdient gesamt', K(inc.gain), `${inc.sessions.length} Sessions · ${inc.activeDays} Tage`, 'glow')}${kpi('Ausgegeben', K(spentTotal), `${p.purchases.length} Käufe`)}${kpi('Spielzeit', L.num1(inc.hours) + ' h', `Ø ${L.num1(inc.hoursPerActiveDay)} h pro aktivem Tag`)}${kpi('Ø pro Stunde', K(inc.perHour), best ? `Bestwert ${K(best.st.perHour)} (${L.fmtDay(best.s.startTs)})` : '')}</div>
      <div class="grid g2"><div class="card"><h3>💵 Gewinn pro Session</h3>${P1.gainChart(p)}<div class="legend"><span><i style="background:${esc(p.color)}"></i>Gewinn</span><span><i style="background:#ffbe3d"></i>pro Stunde</span></div></div><div class="card"><h3>📅 Einkommen pro Tag</h3>${P1.dayChart(p, plan)}</div></div>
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
      if (e.t === 'session') { const currency = L.normalizeCurrency(x.currency), st = L.sessionStats(p, x, A.getNow(), currency); return `<div class="it"><span class="em">⏱️</span><div class="tx"><b>Session ${st.active ? '(läuft)' : ''}</b><span>${L.fmtDT(x.startTs)} · ${L.dur(st.dur)} · Start ${M(x.startMoney, currency)}</span></div><b class="${st.gain >= 0 ? 'pos' : 'neg'}">${st.gain == null ? '' : (st.gain >= 0 ? '+' : '') + M(st.gain, currency)}</b><button class="btn sm" data-act="editSession" data-id="${esc(x.id)}">✏️</button></div>`; }
      if (e.t === 'purchase') return `<div class="it"><span class="em">${esc(L.itemEmoji(s, x.item))}</span><div class="tx"><b>${x.qty}× ${esc(L.itemName(s, x.item))}</b><span>${L.fmtDT(x.ts)} · ${esc(L.normalizeCurrency(x.currency))}</span></div><b class="warn">−${M(x.qty * x.unitPrice, x.currency)}</b><button class="btn sm" data-act="editPurchase" data-id="${esc(x.id)}">✏️</button><button class="btn sm bad" data-act="delPurchase" data-id="${esc(x.id)}">🗑</button></div>`;
      if (e.t === 'drop') {
        const event = x.eventId && L.event(s, x.eventId), eventPet = event && event.pets.find((pet) => pet.id === x.eventPetId), pet = eventPet || L.pet(s, x.petId);
        return `<div class="it"><span class="em">${esc(pet ? pet.emoji : '🐾')}</span><div class="tx"><b>${x.qty}× ${pet ? esc(pet.name) : '?'} bekommen</b><span>${L.fmtDT(x.ts)} · ${event ? `${esc(event.name)} · ` : ''}${I18n.T('ohne Kauf', 'no purchase')}</span></div><span class="chip vio">+${x.qty}</span>${event ? '' : `<button class="btn sm" data-act="editDrop" data-id="${esc(x.id)}">✏️</button>`}<button class="btn sm bad" data-act="delDrop" data-id="${esc(x.id)}">🗑</button></div>`;
      }
      return `<div class="it"><span class="em">💰</span><div class="tx"><b>Geld gesetzt: ${M(x.money, x.currency)}</b><span>${L.fmtDT(x.ts)} · ${esc(L.normalizeCurrency(x.currency))}</span></div><button class="btn sm bad" data-act="delMoney" data-id="${x.ts}">🗑</button></div>`;
    };
    return `<div class="card"><h3>🗂️ Verlauf von ${esc(p.name)} <span class="sp"></span><div class="seg">${[['all', 'Alles'], ['session', 'Sessions'], ['purchase', 'Käufe'], ['drop', 'Bekommen']].map(([k, l]) => `<button class="${ui.histFilter === k ? 'on' : ''}" data-act="hfilter" data-v="${k}">${l}</button>`).join('')}</div></h3><div class="list">${list.length ? list.map(row).join('') : '<div class="empty">Noch nichts eingetragen.</div>'}</div></div>`;
  }

  // ---------- Einstellungen ----------
  function pSettings() {
    const s = S(), p = A.P(), st = s.settings, m = s.meta, f = p.features, info = A.info, srv = A.getMode() === 'server', TT = I18n.T;
    const b = (path) => `data-bind="${path}"`, chk = (path, v, label) => `<label class="row" style="gap:10px;padding:5px 0"><input type="checkbox" ${b(path)} ${v ? 'checked' : ''}> ${label}</label>`;
    const ocr = Object.assign({ enabled: false, rect: null, currency: 'bucks' }, m.ocr || {});
    const ocrCurrency = L.normalizeCurrency(ocr.currency);
    const ocrCurrencies = [...new Set(['Bucks', 'Gingerbread'].concat((s.events || []).map((event) => L.normalizeCurrency(event.currency))))];
    const ocrCard = srv && info.os === 'windows' ? `<div class="card"><h3>🔎 ${TT('Live-Währungserkennung (optional)', 'Live currency recognition (optional)')}</h3>
      <div class="hint">${TT('PetTracker liest ausschließlich den von dir markierten Bucks- oder Gingerbread-Bildausschnitt lokal mit Windows-OCR. Es gibt keinen Zugriff auf Roblox-Speicher. Eine Garantie zur Vereinbarkeit mit Roblox-Regeln kann nicht gegeben werden.', 'PetTracker reads only the Bucks or Gingerbread screen area you select, locally with Windows OCR. It does not access Roblox memory. Compatibility with Roblox rules cannot be guaranteed.')}</div>
      <div class="field ocr-currency"><label>${TT('Abgelesene Währung', 'Currency to read')}</label><select data-bind="meta.ocr.currency">${ocrCurrencies.map((currency) => `<option value="${esc(currency)}" ${ocrCurrency === currency ? 'selected' : ''}>${esc(currency)}</option>`).join('')}</select></div>
      <div class="row wrap" style="margin-top:10px"><button class="btn" data-act="ocrCalibrate">▣ ${TT('Bucks-/Gingerbread-Bereich durch Ziehen festlegen', 'Select Bucks/Gingerbread area by dragging')}</button>
      ${ocr.rect ? `<span class="chip">${ocr.rect.width} × ${ocr.rect.height} px</span><button class="btn ${ocr.enabled ? 'bad' : 'good'}" data-act="ocrToggle" data-v="${ocr.enabled ? '0' : '1'}">${ocr.enabled ? TT('OCR deaktivieren', 'Disable OCR') : TT('OCR aktivieren', 'Enable OCR')}</button>` : `<span class="chip">${TT('Noch kein Bereich festgelegt', 'No area selected yet')}</span>`}</div>
      <div class="ocr-preview" role="status" aria-live="polite"><span>${TT('Live-Vorschau', 'Live preview')}</span><div class="ocr-preview-content">
        <b data-ocr-preview>${esc(ui.ocrStatus || (ocr.rect ? TT('Zahl wird gelesen …', 'Reading number …') : TT('Noch kein Bereich gewählt.', 'No area selected.')))}</b>
        <img class="ocr-preview-image" data-ocr-preview-image alt="${TT('Aufgenommener Bildausschnitt', 'Captured screenshot crop')}" ${ui.ocrPreviewImage ? `src="data:image/png;base64,${ui.ocrPreviewImage}"` : 'hidden'}></div></div></div>` : '';
    const u = ui.upd, uTxt = !u ? '' : u.error ? `<span class="neg">${esc(u.error)}</span>` : u.available ? `<span class="chip good">🚀 v${esc(u.latest)} ${TT('verfügbar', 'available')}</span> <button class="btn pri sm" data-act="showUpdate">${TT('Details & aktualisieren', 'Details & update')}</button>` : `<span class="pos">✓ ${TT('Du hast die neueste Version', 'You have the latest version')}</span>`;
    return `<div class="grid g2"><div class="card"><h3>⚙️ Allgemein</h3>
        <div class="two"><div class="field"><label>Sprache / Language</label><select ${b('meta.lang')}><option value="de" ${m.lang === 'de' ? 'selected' : ''}>🇩🇪 Deutsch</option><option value="en" ${m.lang === 'en' ? 'selected' : ''}>🇬🇧 English</option></select></div>
          <div class="field"><label>Design</label><select ${b('settings.theme')}><option value="dark" ${st.theme === 'dark' ? 'selected' : ''}>Dunkel</option><option value="light" ${st.theme === 'light' ? 'selected' : ''}>Hell</option></select></div></div>
        <div class="two"><div class="field"><label>Ziel pro Pet (Standard)</label><input type="number" ${b('settings.target')} value="${st.target}" min="1"></div><div class="field"><label>Währung</label><input type="text" ${b('settings.currency')} value="${esc(st.currency)}" maxlength="3"></div></div>
        <div class="field"><label>Sicherheit bei Eggs/Boxen: ${Math.round(st.confidence * 100)}%</label><input type="range" ${b('settings.confidence')} min="0.5" max="0.99" step="0.01" value="${st.confidence}"><div class="hint">„${Math.round(st.confidence * 100)}% sicher“ heißt: in ${Math.round(st.confidence * 10)} von 10 Fällen reichen so viele.</div></div>
        <div class="field"><label>Event-Bonus (%)</label><input type="number" ${b('settings.bonusPct')} value="${st.bonusPct}" min="0"></div></div>
      <div class="card"><h3>👤 Profil: ${esc(p.name)}</h3><div class="two"><div class="field"><label>Name</label><input type="text" ${b('@name')} value="${esc(p.name)}"></div><div class="field"><label>Avatar (Emoji)</label><input type="text" ${b('@avatar')} value="${esc(p.avatar)}" maxlength="4"></div></div>
        <div class="two"><div class="field"><label>Farbe</label><input type="color" ${b('@color')} value="${esc(p.color)}" style="height:42px;padding:3px"></div><div class="field"><label>PIN</label><button class="btn" data-act="pin">${p.pin ? '🔒 ' + TT('PIN ändern / entfernen', 'Change / remove PIN') : '🔓 ' + TT('PIN festlegen', 'Set PIN')}</button></div></div>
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
  const TITLES = { dashboard: 'Übersicht', sessions: 'Sessions', inventar: 'Inventar', boxen: 'Eggs & Boxen', planer: 'Planer', events: 'Events', stats: 'Statistik', history: 'Verlauf', settings: 'Einstellungen' };
  const NAV = [['dashboard', '📊', 'Übersicht', () => true], ['sessions', '⏱️', 'Sessions', (f) => f.sessions], ['inventar', '🎒', 'Inventar', (f) => f.inventory], ['boxen', '🎁', 'Eggs & Boxen', (f) => f.event], ['planer', '🎯', 'Planer', (f) => f.event], ['events', '🎉', 'Events', (f) => f.event], ['stats', '📈', 'Statistik', (f) => f.sessions], ['history', '🗂️', 'Verlauf', () => true], ['settings', '⚙️', 'Einstellungen', () => true]];
  const PAGES = { dashboard: P1.pDashboard, sessions: P1.pSessions, inventar: window.PagesInv.pInventar, boxen: pBoxen, planer: pPlaner, events: pEvents, stats: pStats, history: pHistory, settings: pSettings };
  const allowed = (r, f) => { const n = NAV.find((x) => x[0] === r); return !!n && n[3](f); };
  function miniHUD() {
    const p = A.P(), s = S(), active = L.activeSession(p), eggs = s.boxes.filter((box) => box.kind === 'egg');
    const timer = active ? `<span data-timer="${active.startTs}">00:00:00</span>` : `<span>${I18n.T('Keine Session', 'No session')}</span>`;
    const eggOptions = eggs.map((egg) => `<option value="${esc(egg.id)}">${esc(egg.name)} · ${A.M(egg.price)}</option>`).join('');
    return `<div class="mini-hud"><div class="mini-hud-head"><span class="mini-hud-drag" data-hud-drag>🐾 PetTracker HUD</span><span class="sp"></span><button class="btn sm pri" data-act="restoreHUD">${I18n.T('Vergrößern', 'Expand')}</button></div>
      <div class="mini-hud-stats"><span>⏱ <b>${timer}</b></span><span class="sp"></span><span>💵 <b data-hud-rate>–</b></span></div>
      <div class="mini-hud-actions">${eggs.length ? `<select id="hudEggSelect" aria-label="${I18n.T('Egg auswählen', 'Select egg')}">${eggOptions}</select>` : ''}
        <button class="btn" data-act="hudEgg" ${eggs.length ? '' : 'disabled'}>＋1 Egg</button>
        <button class="btn" data-act="hudPurchase">＋1 Kauf</button>
        <button class="btn pri" data-act="hudSession">${active ? '⏹ Stop' : '▶ Start'}</button></div></div>`;
  }

  function shell(body) {
    if (ui.hud) return miniHUD();
    const s = S(), route = A.getRoute(), p = A.P(), f = p.features, dl = L.daysLeft(s, A.getNow(), ui.eventId), TT = I18n.T;
    const activeEvent = L.activeEvent(s, ui.eventId);
    const currency = P1.dashboardCurrency(s), currencySwitch = P1.dashboardCurrencySwitcher(s);
    const hudButton = A.getMode() === 'server' && A.info.os === 'windows' ? '<button class="btn sm" data-act="miniHUD">▣ Mini HUD</button>' : '';
    const upd = ui.upd && ui.upd.available && s.meta.skipVersion !== ui.upd.latest ? `<div class="upd-banner">🚀 ${TT('Update verfügbar', 'Update available')}: <b>v${esc(ui.upd.latest)}</b><button class="btn sm pri" data-act="showUpdate">${TT('Ansehen', 'View')}</button></div>` : '';
    return `<div class="app"><aside class="side"><div class="logo"><div class="mark">🐾</div><div>PetTracker<small>${TT('Dein Spiel-Tracker', 'Your game tracker')}</small></div></div>
      <div class="who">${s.profiles.map((q) => `<button class="${q.id === p.id ? 'on' : ''}" data-act="profile" data-id="${esc(q.id)}" title="${esc(q.name)}"><i style="background:${esc(q.color)}"></i>${esc(q.avatar)} ${esc(q.name)}</button>`).join('')}</div>
      <nav class="nav">${NAV.filter((n) => n[3](f)).map(([k, ic, t]) => `<a class="${route === k ? 'on' : ''}" data-act="nav" data-id="${k}"><span class="ic">${ic}</span>${t}</a>`).join('')}</nav><div class="spacer"></div>
      <div class="foot">${f.event && activeEvent && dl != null ? `🗓️ Event noch <b>${L.num1(dl)}</b> Tage<br>` : ''}<a class="link" data-act="switchProfile">🔄 ${TT('Profil wechseln', 'Switch profile')}</a><br><span id="saved">✓ gespeichert</span> · ${A.info.version === 'dev' ? 'dev' : 'v' + esc(A.info.version)}</div></aside>
      <main class="main">${upd}<div class="top"><h1>${TITLES[route]}<small>${esc(p.name)}</small></h1>
        <button class="btn sm ghost" data-act="undo" title="Strg+Z" ${A.undoLen() ? '' : 'disabled'}>↶ Rückgängig</button>
        ${f.event || f.sessions ? currencySwitch : ''}${f.event || f.sessions ? `<button class="btn" data-act="buy" data-currency="${esc(currency)}">🛒 Kauf</button>` : ''}${f.event && currency === 'Bucks' ? '<button class="btn" data-act="boxopen">🎁 Egg/Box</button>' : ''}${f.inventory && !f.event && !f.sessions ? '<button class="btn pri" id="topAdd" data-act="addItem">＋ Item</button>' : ''}${f.sessions || f.event ? `<button class="btn pri" data-act="money" data-currency="${esc(currency)}">${currency === 'Bucks' ? '💰 Geld' : '＋ ' + esc(currency)}</button>` : ''}${hudButton}</div>
        <div class="view" id="view">${body}</div></main></div>`;
  }
  const doneSets = {};
  async function restoreBackup() {
    const button = document.querySelector('[data-act="restoreBackup"]');
    const status = document.getElementById('dataRecoveryStatus');
    button.disabled = true;
    status.textContent = I18n.T('Wiederherstellung läuft …', 'Restoring backup …');
    try {
      const response = await fetch('/api/state/restore', { method: 'POST' });
      if (!response.ok) throw new Error((await response.text()) || 'Backup konnte nicht wiederhergestellt werden.');
      location.reload();
    } catch (error) {
      status.textContent = error.message || String(error);
      button.disabled = false;
    }
  }
  function render() {
    const root = document.getElementById('root');
    if (A.getRecoveryError()) {
      root.innerHTML = `<div class="onb"><div class="onb-bg"></div><div class="onb-box"><h1>⚠️ ${I18n.T('Datendatei beschädigt', 'Data file is damaged')}</h1>
        <p class="onb-sub">${I18n.T('Die Daten wurden nicht in einen lokalen Dummy-Modus geladen, damit keine Backups überschrieben werden.', 'The data was not loaded into a local fallback mode, so backups will not be overwritten.')}</p>
        <p id="dataRecoveryError" class="hint"></p><button class="btn pri big" data-act="restoreBackup">${I18n.T('Letztes Backup wiederherstellen', 'Restore latest backup')}</button>
        <p id="dataRecoveryStatus" class="hint" role="status" aria-live="polite"></p></div></div>`;
      document.getElementById('dataRecoveryError').textContent = A.getRecoveryError();
      return;
    }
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
    I18n.apply(root);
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
  const setOCRStatus = (status, previewImage) => {
    ui.ocrStatus = status;
    ui.ocrPreviewImage = previewImage || '';
    const preview = document.querySelector('[data-ocr-preview]');
    if (preview) preview.textContent = status;
    const image = document.querySelector('[data-ocr-preview-image]');
    if (image) {
      image.hidden = !ui.ocrPreviewImage;
      if (ui.ocrPreviewImage) image.src = `data:image/png;base64,${ui.ocrPreviewImage}`;
      else image.removeAttribute('src');
    }
  };
  const ocrPreviewImage = (result) => {
    const image = result && result.preview;
    if (typeof image !== 'string' || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(image) || !image) {
      throw new Error('OCR lieferte kein gültiges Vorschaubild.');
    }
    return image;
  };
  async function calibrateOCR() {
    try {
      const response = await fetch('/api/ocr/calibrate', { method: 'POST' });
      if (!response.ok) throw new Error((await response.text()) || 'OCR-Bereich konnte nicht festgelegt werden.');
      const result = await response.json();
      setOCRStatus(I18n.T('Vorschau wird gestartet …', 'Starting preview …'));
      A.act(() => {
        S().meta.ocr = Object.assign({ enabled: false, currency: 'bucks', sessionId: '', lastMoney: null, lastMoneyTs: null, pendingMoney: null, pendingCount: 0 }, S().meta.ocr || {}, { enabled: false, rect: result.rect, sessionId: '', lastMoney: null, lastMoneyTs: null, pendingMoney: null, pendingCount: 0 });
      }, 'OCR-Bereich gespeichert');
      setTimeout(pollOCR, 0);
    } catch (error) { toastError(error); }
  }
  let ocrInFlight = false, lastOCRError = '', ocrPending = { sessionId: '', currency: '', money: null, count: 0 };
  async function pollOCR() {
    if (ocrInFlight || A.getMode() !== 'server' || A.info.os !== 'windows') return;
    const state = S(), config = Object.assign({ enabled: false, currency: 'Bucks', rect: null }, state.meta.ocr || {});
    const currency = L.normalizeCurrency(config.currency), profile = A.P(), session = L.activeSession(profile);
    const account = Object.assign({ sessionId: '', lastMoney: null, lastMoneyTs: null }, profile.ocrAccounts && profile.ocrAccounts[currency] || {});
    const previewOnly = !config.enabled || !session;
    if (!config.rect || (previewOnly && A.getRoute() !== 'settings')) return;
    ocrInFlight = true;
    try {
      const response = await fetch(previewOnly ? '/api/ocr/preview' : '/api/ocr/read', {
        method: 'POST',
        ...(previewOnly ? { body: JSON.stringify({ rect: config.rect }) } : {}),
      });
      if (response.status === 429) return;
      if (!response.ok) {
        const message = (await response.text()) || 'Live-Währungserkennung fehlgeschlagen.';
        ocrPending = { sessionId: '', currency: '', money: null, count: 0 };
        setOCRStatus(message);
        if (lastOCRError !== message) A.toast(esc(message));
        lastOCRError = message;
        return;
      }
      const result = await response.json();
      if (A.P().id !== profile.id || L.normalizeCurrency(S().meta.ocr.currency) !== currency) {
        ocrPending = { sessionId: '', currency: '', money: null, count: 0 };
        return;
      }
      if (previewOnly) {
        if (!Number.isSafeInteger(result.value) || result.value < 0) throw new Error('OCR lieferte keinen gültigen Zahlenwert.');
        lastOCRError = '';
        setOCRStatus(`${I18n.T('Erkannt', 'Recognized')}: ${L.num(result.value)} ${currency}`, ocrPreviewImage(result));
        return;
      }
      if (!Number.isSafeInteger(result.bucks) || result.bucks < 0) throw new Error(`OCR lieferte keinen gültigen ${currency}-Kontostand.`);
      lastOCRError = '';
      setOCRStatus(`OCR aktiv · ${L.num(result.bucks)} ${currency} erkannt`, ocrPreviewImage(result));
      if (account.sessionId !== session.id || account.lastMoney == null) {
        const currentProfile = A.P(), currentSession = L.activeSession(currentProfile);
        if (currentProfile.id !== profile.id || !currentSession || currentSession.id !== session.id) return;
        ocrPending = { sessionId: session.id, currency, money: null, count: 0 };
        A.act(() => {
          currentProfile.ocrAccounts = currentProfile.ocrAccounts || {};
          currentProfile.ocrAccounts[currency] = { sessionId: session.id, lastMoney: result.bucks, lastMoneyTs: Date.now() };
        }, `OCR-Ausgangswert: ${L.num(result.bucks)} ${currency}`);
        return;
      }
      if (result.bucks === account.lastMoney) {
        ocrPending = { sessionId: session.id, currency, money: null, count: 0 };
        return;
      }
      if (ocrPending.sessionId !== session.id || ocrPending.currency !== currency || ocrPending.money !== result.bucks) {
        ocrPending = { sessionId: session.id, currency, money: result.bucks, count: 1 };
        return;
      }
      ocrPending.count++;
      if (ocrPending.count < 2) return;
      const delta = result.bucks - account.lastMoney, now = Date.now();
      const active = L.activeSession(A.P());
      if (A.P().id !== profile.id || !active || active.id !== session.id) return;
      let accountedDelta = delta;
      A.act(() => {
        const currentProfile = A.P(), activeSession = L.activeSession(currentProfile);
        if (currentProfile.id !== profile.id || !activeSession || activeSession.id !== session.id) return;
        accountedDelta = L.addOCRCheckpoint(currentProfile, activeSession, result.bucks, account.lastMoney, now, account.lastMoneyTs, currency);
        currentProfile.ocrAccounts = currentProfile.ocrAccounts || {};
        currentProfile.ocrAccounts[currency] = { sessionId: session.id, lastMoney: result.bucks, lastMoneyTs: now };
      });
      A.toast(accountedDelta < 0 ? `OCR-Kauf: ${L.num(-accountedDelta)} ${currency}` : `OCR: +${L.num(accountedDelta)} ${currency}`, true);
      ocrPending = { sessionId: session.id, currency, money: null, count: 0 };
    } catch (error) {
      const message = error.message || 'Live-Währungserkennung fehlgeschlagen.';
      ocrPending = { sessionId: '', currency: '', money: null, count: 0 };
      setOCRStatus(message);
      if (lastOCRError !== message) A.toast(esc(message));
      lastOCRError = message;
    } finally {
      ocrInFlight = false;
    }
  }
  const ACT = {
    undo: () => A.doUndo(), close: () => { const m = document.getElementById('modal'); if (m) m.remove(); },
    nav: (d) => { location.hash = d.id; }, profile: (d) => A.act(() => { S().activeProfile = d.id; }),
    buy: (d) => {
      const currency = d.currency || P1.dashboardCurrency(), event = currency !== 'Bucks' && L.activeEvent(S(), ui.eventId);
      A.dlgPurchase(d.id || null, null, { currency, eventId: event && event.id });
    }, boxopen: (d) => A.dlgBox(d.id), money: (d) => A.dlgMoney(d.currency || P1.dashboardCurrency()), startSession: (d) => A.dlgStartSession(d.currency || P1.dashboardCurrency()), endSession: () => A.dlgEndSession(),
    addSession: () => A.dlgSession(), editSession: (d) => A.dlgSession(find(A.P().sessions, d.id)), sessionDetail: (d) => A.dlgSessionDetail(d.id),
    addPet: () => A.dlgPet(), editPet: (d) => A.dlgPet(find(S().pets, d.id)), stock: (d) => A.dlgStock(find(S().pets, d.id)), editBox: (d) => A.dlgBoxEdit(find(S().boxes, d.id)),
    drop1: (d) => A.act(() => L.addDrop(A.P(), d.id, 1, Date.now()), '＋1 eingetragen'),
    fc: (d) => { ui.fc = d.v === '1'; render(); }, hfilter: (d) => { ui.histFilter = d.v; render(); },
    dashboardCurrency: (d) => { ui.dashboardCurrency = L.normalizeCurrency(d.v); render(); },
    bonus: (d) => A.act(() => { S().settings.bonus = d.v === '1'; }), risk: (d) => A.act(() => { S().settings.risk = d.v; }),
    editPurchase: (d) => A.dlgPurchase(null, find(A.P().purchases, d.id)), delPurchase: (d) => A.act(() => { const P = A.P(); P.purchases.splice(P.purchases.indexOf(find(P.purchases, d.id)), 1); }, 'Kauf gelöscht'),
    editDrop: (d) => A.dlgDrop(null, find(A.P().drops, d.id)), delDrop: (d) => A.act(() => { const P = A.P(); P.drops.splice(P.drops.indexOf(find(P.drops, d.id)), 1); }, 'Eintrag gelöscht'),
    delMoney: (d) => A.act(() => { const P = A.P(); P.manualMoney = P.manualMoney.filter((x) => String(x.ts) !== d.id); }, 'Gelöscht'),
    newProfile: () => A.modal({ title: '＋ Neues Profil', body: '<div class="field"><label>Name</label><input type="text" name="name"></div>', onOk: (v) => { if (!v.name.trim()) return false; A.act(() => { const cols = ['#ff9f43', '#ff6bd6', '#35d0ff', '#f5d547']; S().profiles.push({ id: L.uid(), name: v.name.trim(), color: cols[S().profiles.length % cols.length], startMoney: null, stock: {}, needs: {}, sessions: [], purchases: [], drops: [], manualMoney: [] }); S().activeProfile = S().profiles[S().profiles.length - 1].id; }, 'Profil angelegt'); } }),
    delProfile: () => { if (confirm('Profil mit allen Daten löschen?')) A.act(() => { const s = S(); s.profiles = s.profiles.filter((x) => x.id !== A.P().id); s.activeProfile = s.profiles[0].id; }, 'Profil gelöscht'); },
    export: () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(S(), null, 1)], { type: 'application/json' })); a.download = `PetTracker-Backup-${L.dateKey(Date.now())}.json`; a.click(); },
    import: () => document.getElementById('importFile').click(),
    reset: () => { if (confirm('Wirklich ALLES löschen und neu anfangen? Mach vorher ein Backup – das kann nicht rückgängig gemacht werden.')) { A.setS(L.migrate(L.blankState(S().meta.lang))); A.save(); render(); Onb.start(); } },
    restoreBackup: () => restoreBackup(),
    addContainer: () => A.dlgContainer(), boxsel: (d) => { ui.boxSel = d.id; ui.boxN = null; render(); }, addItem: () => A.dlgItem(),
    loadExample: () => A.act(() => { const E = Onb.EXAMPLE, s = S(); for (const b of E.boxes) if (!s.boxes.find((x) => x.id === b.id)) s.boxes.push(JSON.parse(JSON.stringify(b))); for (const pt of E.pets) if (!s.pets.find((x) => x.id === pt.id)) s.pets.push(JSON.parse(JSON.stringify(pt))); if (!A.P().features.event) A.P().features.event = true; }, 'Beispiel geladen 🧪'),
    switchProfile: () => Onb.picker(), tour: () => { document.getElementById('modal') && document.getElementById('modal').remove(); location.hash = 'dashboard'; setTimeout(() => Pip.tour(), 150); },
    openFolder: () => fetch('/api/open-folder', { method: 'POST' }), checkUpdate: () => checkUpdate(true), showUpdate: () => ui.upd && showUpdateModal(ui.upd),
    miniHUD: () => setHUDMode(true).catch(toastError), restoreHUD: () => setHUDMode(false).catch(toastError),
    eventNew: () => dlgEvent(null),
    eventEdit: (d) => { const event = eventById(d.id); if (event) dlgEvent(event); },
    eventSelect: (d) => { ui.eventId = d.id; render(); },
    eventGoalPreset: (d) => {
      const event = eventById(d.id), goal = Number(d.v);
      if (!event || ![1, 4, 16, 21].includes(goal)) return;
      A.act(() => {
        const goals = L.eventProgress(A.P(), event.id).goals;
        for (const pet of event.pets) goals[pet.id] = goal;
      }, I18n.T('Ziele für alle Event-Pets aktualisiert', 'Updated goals for all event pets'));
    },
    eventArchive: (d) => {
      const event = eventById(d.id);
      if (event) A.act(() => { event.archived = d.v === '1'; }, event.archived ? I18n.T('Event reaktiviert', 'Event restored') : I18n.T('Event archiviert', 'Event archived'));
    },
    eventPetAdd: (d) => { const event = eventById(d.id), box = event && eventBoxById(event, d.boxId); if (event) dlgEventPet(event, null, box); },
    eventPetEdit: (d) => { const event = eventById(d.eventId), pet = event && event.pets.find((candidate) => candidate.id === d.id); if (event && pet) dlgEventPet(event, pet); },
    eventBoxAdd: (d) => { const event = eventById(d.id); if (event) dlgEventBoxEdit(event); },
    eventBoxEdit: (d) => { const event = eventById(d.eventId), box = eventBoxById(event, d.id); if (event && box) dlgEventBoxEdit(event, box); },
    eventBuy: (d) => {
      const event = eventById(d.eventId), pet = event && event.pets.find((candidate) => candidate.id === d.id);
      if (event && pet) A.dlgPurchase(eventItemId(event, pet), null, { eventId: event.id, currency: event.currency });
    },
    eventDrop: (d) => {
      const event = eventById(d.eventId), pet = event && event.pets.find((candidate) => candidate.id === d.id);
      if (event && pet) dlgEventDrop(event, pet);
    },
    eventBox: (d) => { const event = eventById(d.eventId), box = eventBoxById(event, d.id); if (event && box) dlgEventBox(event, box); },
    eventMoney: (d) => { const event = eventById(d.id); if (event) A.dlgMoney(event.currency); },
    eventMinigame: (d) => { const event = eventById(d.id); if (event) dlgEventMinigame(event); },
    eventUseDelta: (d) => {
      const event = eventById(d.id), input = document.querySelector('#modal [name="earnings"]');
      if (event && input) input.value = L.lastCurrencyDelta(A.P(), event.currency);
    },
    eventChecklistAdd: (d) => {
      const event = eventById(d.id);
      if (!event) return;
      A.modal({ title: I18n.T('Checklistenpunkt hinzufügen', 'Add checklist item'), body: `<div class="field"><label>${I18n.T('Belohnung / Aufgabe', 'Reward / task')}</label><input type="text" name="label" maxlength="120"></div>`,
        onOk: (v) => {
          const label = v.label.trim();
          if (!label) return false;
          const next = Object.assign({}, event, { checklist: (event.checklist || []).concat({ id: L.uid(), label }) });
          try { L.validateEvent(next); } catch (error) { A.toast(esc(error.message)); return false; }
          A.act(() => { event.checklist = next.checklist; }, I18n.T('Checklistenpunkt gespeichert', 'Checklist item saved'));
        } });
    },
    eventPresets: () => loadEventPresets(),
    eventApplyPreset: (d) => applyEventPreset(d.id),
    eventImport: () => document.getElementById('eventImportFile').click(),
    eventExport: (d) => { const event = eventById(d.id); if (event) exportEvent(event); },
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
      state.meta.ocr = Object.assign({ rect: null, enabled: false, currency: 'bucks', sessionId: '', lastMoney: null, lastMoneyTs: null, pendingMoney: null, pendingCount: 0 }, state.meta.ocr || {});
      const ocr = state.meta.ocr;
      ocr.enabled = d.v === '1';
      ocr.sessionId = '';
      ocr.lastMoney = null;
      ocr.lastMoneyTs = null;
      ocr.pendingMoney = null;
      ocr.pendingCount = 0;
    }, d.v === '1' ? 'Live-Währungserkennung aktiviert' : 'Live-Währungserkennung deaktiviert'),
    pin: () => dlgPin(),
  };
  document.addEventListener('click', (e) => {
    const nb = e.target.closest('[data-act]'); if (!nb) return;
    const f = ACT[nb.dataset.act]; if (f) { e.preventDefault(); f(nb.dataset, e); }
  });
  document.addEventListener('mousedown', (e) => {
    const target = e.target instanceof Element ? e.target : null;
    if (!ui.hud || e.button !== 0 || !target || !target.closest('[data-hud-drag]') || target.closest('button, input, select, textarea, a')) return;
    fetch('/api/window/drag', { method: 'POST' }).then(async (response) => {
      if (!response.ok) throw new Error((await response.text()) || 'Mini-HUD konnte nicht verschoben werden.');
    }).catch(toastError);
  });
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'hpd') document.getElementById('hpdv').textContent = t.value + ' h';
    if (t.id === 'boxN') { ui.boxN = +t.value; const groups = boxGroups(), g = groups.find((x) => x.groupKey === ui.boxSel) || groups[0]; if (g) document.getElementById('boxOut').innerHTML = boxOut(g, ui.boxN); }
  });
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'hpd') { ui.hpd = +t.value; render(); return; }
    if (t.id === 'importFile') { const f = t.files[0]; if (!f) return; f.text().then((txt) => { try { const o = A.validateImport(JSON.parse(txt)); A.act(() => { A.setS(o); }, 'Backup geladen'); } catch (err) { alert('Datei konnte nicht gelesen werden: ' + err.message); } }); return; }
    if (t.id === 'eventImportFile') {
      const file = t.files[0];
      if (file) importEventFile(file);
      t.value = '';
      return;
    }
    if (t.dataset.eventGoal || t.dataset.eventStock) {
      const event = eventById(t.dataset.eventGoal || t.dataset.eventStock), petId = t.dataset.eventPet, value = Number(t.value);
      const valid = Number.isSafeInteger(value) && (t.dataset.eventGoal ? value >= 1 && value <= 100000 : value >= 0);
      if (!event || !valid || !event.pets.some((pet) => pet.id === petId)) { render(); return; }
      A.act(() => {
        const progress = L.eventProgress(A.P(), event.id);
        if (t.dataset.eventGoal) progress.goals[petId] = value;
        else progress.stock[petId] = value;
      });
      return;
    }
    if (t.dataset.eventCheck) {
      const event = eventById(t.dataset.eventCheck), itemId = t.dataset.id;
      if (!event || !(event.checklist || []).some((item) => item.id === itemId)) { render(); return; }
      A.act(() => { L.eventProgress(A.P(), event.id).checklist[itemId] = t.checked; });
      return;
    }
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
  window.addEventListener('hashchange', () => {
    const r = location.hash.replace('#', '') || 'dashboard';
    if (!PAGES[r]) { A.setRoute('dashboard'); history.replaceState(null, '', '#dashboard'); render(); return; }
    A.setRoute(r); render();
    if (r === 'events' && ui.eventPresets == null && !ui.eventPresetLoading) loadEventPresets();
  });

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
    if (A.getRecoveryError()) {
      render();
      window.__ready = true;
      return;
    }
    const r = location.hash.replace('#', '');
    if (PAGES[r]) A.setRoute(r);
    else if (location.hash) history.replaceState(null, '', '#dashboard');
    const s0 = S();
    render();
    if (A.getRoute() === 'events' && ui.eventPresets == null) loadEventPresets();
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
