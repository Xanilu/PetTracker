/* PetTracker – Seiten */
(() => {
  'use strict';
  const A = window.__app, L = A.L, C = A.C, esc = C.esc, ui = A.ui;
  const S = () => A.S, M = (n, currency) => A.M(n, currency), K = (n, currency) => A.K(n, currency);
  const ROUTES = [['dashboard', '📊', 'Übersicht'], ['sessions', '⏱️', 'Sessions'], ['boxen', '🎁', 'Boxen'], ['planer', '🎯', 'Planer'], ['stats', '📈', 'Statistik'], ['history', '🗂️', 'Verlauf'], ['settings', '⚙️', 'Einstellungen']];
  let lastRoute = null, animate = true;
  function dashboardCurrency(s = S()) {
    const event = L.activeEvent(s, ui.eventId), eventCurrency = event && L.normalizeCurrency(event.currency);
    const selected = L.normalizeCurrency(ui.dashboardCurrency || 'Bucks');
    return eventCurrency && eventCurrency !== 'Bucks' && selected === eventCurrency ? eventCurrency : 'Bucks';
  }
  function dashboardCurrencySwitcher(s = S()) {
    const event = L.activeEvent(s, ui.eventId), eventCurrency = event && L.normalizeCurrency(event.currency);
    if (!eventCurrency || eventCurrency === 'Bucks') return '';
    const selected = dashboardCurrency(s);
    return `<div class="seg currency-switcher" role="group" aria-label="${I18n.T('Übersichtswährung', 'Overview currency')}">
      <button type="button" class="${selected === 'Bucks' ? 'on' : ''}" aria-pressed="${selected === 'Bucks'}" data-act="dashboardCurrency" data-v="Bucks">💰 Bucks ($)</button>
      <button type="button" class="${selected === eventCurrency ? 'on' : ''}" aria-pressed="${selected === eventCurrency}" data-act="dashboardCurrency" data-v="${esc(eventCurrency)}">🍪 ${esc(eventCurrency)}</button></div>`;
  }

  // ---------- Bausteine ----------
  const kpi = (title, val, sub, cls) => `<div class="card kpi ${cls || ''}"><h3>${title}</h3><div class="v">${val}</div><div class="s">${sub || ''}</div></div>`;
  const chipStatus = (r, money) => {
    if (r.missing === 0) return '<span class="chip good">🏁 fertig</span>';
    if (r.pet.source === 'box') return `<span class="chip vio">🎁 nur aus Box</span>`;
    if (money == null) return '';
    const n = Math.min(r.missing, Math.floor(money / r.unit));
    return n >= r.missing ? '<span class="chip good">✅ alles kaufbar</span>' : n > 0 ? `<span class="chip warn">🟡 ${n}× kaufbar</span>` : '<span class="chip bad">❌ zu teuer</span>';
  };
  function petCard(r, money, currency = 'Bucks', eventId = '') {
    const pet = r.pet, col = A.petColor(pet), pct = r.need ? Math.min(100, (r.have / r.need) * 100) : 100;
    const mnm = r.need === 21 ? `<div class="mnm"><span class="${r.have >= 16 ? 'ok' : ''}">Mega</span><span class="${r.have >= 20 ? 'ok' : ''}">Neon</span><span class="${r.have >= 21 ? 'ok' : ''}">Normal</span></div>` : '';
    const sub = pet.source === 'box' ? `${esc(pet.rarity || '')} · ${Math.round(pet.chance * 1000) / 10}% pro Box` : `${M(pet.price, currency)} pro Stück`;
    return `<div class="pet ${r.missing === 0 ? 'done' : ''}" style="--pc:${esc(col)}"><div class="hd"><div class="em">${esc(pet.emoji)}</div><div><div class="nm">${esc(pet.name)}</div><div class="sub">${sub}</div></div></div>
      <div class="num">${r.have}<small>/ ${r.need}</small><span style="flex:1"></span>${r.missing ? `<small>fehlt ${r.missing}</small>` : ''}</div><div class="bar"><i style="width:${pct}%"></i></div>${mnm}
      <div class="ft">${chipStatus(r, money)}${r.cost ? `<span class="chip">${K(r.cost, currency)}</span>` : ''}</div>
      <div class="ft" style="margin-top:8px">${eventId ? (pet.source === 'shop' ? `<button class="btn sm" data-act="eventBuy" data-event-id="${esc(eventId)}" data-id="${esc(pet.id)}">🛒 Kaufen</button>` : `<button class="btn sm" data-act="eventDrop" data-event-id="${esc(eventId)}" data-id="${esc(pet.id)}">＋1 bekommen</button>`) : (pet.source === 'shop' ? `<button class="btn sm" data-act="buy" data-currency="Bucks" data-id="${esc(pet.id)}">🛒 Kaufen</button>` : `<button class="btn sm" data-act="drop1" data-id="${esc(pet.id)}">＋1 bekommen</button>`)}${eventId ? `<button class="btn sm ghost" data-act="eventPetEdit" data-event-id="${esc(eventId)}" data-id="${esc(pet.id)}">✏️</button>` : `<button class="btn sm ghost" data-act="stock" data-id="${esc(pet.id)}">✏️</button>`}</div></div>`;
  }

  // ---------- Geld-Verlauf ----------
  function moneyChart(p, plan, T, currency = 'Bucks') {
    const now = A.getNow(), cps = L.checkpoints(p, currency), pts = [];
    const kindTxt = { start: 'Session-Start', end: 'Session-Ende', update: 'Zwischenstand', manual: 'Geld gesetzt', base: 'Startgeld' };
    for (const c of cps) pts.push([c.ts, c.money, `${kindTxt[c.kind]}\n${M(c.money, currency)}\n${L.fmtDT(c.ts)}`]);
    const cur = L.currentMoney(p, currency);
    if (cps.length && p.purchases.some((x) => L.normalizeCurrency(x.currency) === currency && x.ts > cps[cps.length - 1].ts)) {
      pts.push([now, cur, `Jetzt\n${M(cur, currency)}`]);
    }
    if (!pts.length) return `<div class="empty"><div class="e">📈</div>${I18n.T(`Sobald du eine ${currency}-Session speicherst, siehst du hier den Verlauf.`, `Save a ${currency} session to see its history here.`)}</div>`;
    const series = [{ color: p.color, area: true, glow: true, pts, dots: true }];
    const lastX = pts[pts.length - 1][0], lastY = pts[pts.length - 1][1];
    const eventEnd = L.eventEndTs(S(), ui.eventId);
    let x1 = Math.max(lastX, now) + L.MS_H;
    if (ui.fc && plan.rate > 0 && eventEnd != null) {
      const endV = Math.max(0, cur != null ? cur : lastY) + plan.future;
      series.push({ color: '#8b6cff', width: 2.4, dash: '7 6', pts: [[Math.max(lastX, now), cur != null ? cur : lastY], [eventEnd, endV, `Prognose zum Event-Ende\n${M(endV, currency)}\n(${L.num1(plan.rate)} ${currency}/Std × ${L.num1(A.hpd(plan.inc))} h/Tag)`]], dots: true, dotR: 5 });
      x1 = eventEnd;
    }
    const markers = p.purchases.filter((b) => L.normalizeCurrency(b.currency) === currency)
      .map((b) => ({ x: b.ts, y: A.interp(pts, b.ts), color: '#ffb33d', tip: `${L.itemEmoji(S(), b.item)} ${b.qty}× ${esc(L.itemName(S(), b.item))}\n−${M(b.qty * b.unitPrice, currency)}\n${L.fmtDT(b.ts)}` }));
    const maxY = Math.max(...series.flatMap((s) => s.pts.map((q) => q[1])));
    const hl = [];
    if (T.shopCost > 0 && T.shopCost <= maxY * 1.25 && T.shopCost > (cur || 0)) {
      hl.push({ y: T.shopCost, color: '#38e3a0', label: `Alle Shop-Pets (${currency})` });
    }
    return C.line({ series, markers, hlines: hl, x0: pts[0][0] - 2 * L.MS_H, x1,
      yFmt: (v) => L.compact(v, currency), vlines: ui.fc && eventEnd != null ? [{ x: eventEnd, color: '#ff5d7a', label: 'Event-Ende' }] : [] });
  }

  function gainChart(p, h, currency = 'Bucks') {
    const done = L.doneSessions(p, currency).map((s) => ({ s, st: L.sessionStats(p, s, A.getNow(), currency) }));
    return C.bars({
      h: h || 250, yFmt: (v) => L.compact(v, currency), valueLabels: (v) => L.compact(v, currency),
      bars: done.map((d) => ({ label: new Date(d.s.startTs).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }), value: d.st.gain, color: d.st.gain >= 0 ? '#4da3ff' : '#ff5d7a', gradient: d.st.gain >= 0 ? 0 : 1, tip: `<b>${L.fmtDay(d.s.startTs)}</b> ${L.fmtTime(d.s.startTs)}\nVerdient: ${M(d.st.gain, currency)}\nDauer: ${L.dur(d.st.dur)}\n${d.st.perHour != null ? 'Pro Std: ' + M(d.st.perHour, currency) : ''}${d.st.spent ? '\nKäufe: −' + M(d.st.spent, currency) : ''}` })),
      colors: [p.color, '#ff5d7a'],
      line: { color: '#ffbe3d', pts: done.map((d) => d.st.perHour), tip: (v) => `Pro Stunde: ${M(v, currency)}` },
    });
  }
  function dayChart(p, plan, currency = 'Bucks') {
    const inc = plan.inc;
    const max = Math.max(...inc.days.map((d) => d.gain), 1);
    return C.bars({
      h: 250, yFmt: (v) => L.compact(v, currency), valueLabels: (v) => L.compact(v, currency), colors: ['#35d0ff'],
      bars: inc.days.map((d) => ({ label: new Date(d.ts).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }), value: d.gain, color: '#35d0ff', gradient: 0, tip: `<b>${L.fmtDay(d.ts)}</b>\nVerdient: ${M(d.gain, currency)}\nSpielzeit: ${L.dur(d.hours * L.MS_H)}\nSessions: ${d.n}` })),
      hline: plan.reqPerDay > 0 && plan.reqPerDay <= max * 3.6 ? { y: plan.reqPerDay, color: '#ff5d7a', label: 'Nötig pro Tag: ' + L.compact(plan.reqPerDay, currency) } : null,
    });
  }

  // ---------- Live-Session ----------
  function liveCard(p, currency = 'Bucks', event = null) {
    const as = L.activeSession(p), now = A.getNow(), money = L.currentMoney(p, currency);
    if (!as) {
      const last = L.doneSessions(p, currency).slice(-1)[0], ls = last && L.sessionStats(p, last, now, currency);
      return `<div class="card" id="liveCard"><h3>⏱️ Session</h3><div class="stack"><div class="hint">Starte eine Session – Käufe, Boxen und Geld trägst du während des Spielens mit einem Klick ein, die Rechnung macht die App.</div>
        <button class="btn pri big" data-act="startSession" data-currency="${esc(currency)}">▶ Session starten (${esc(currency)})</button>
        ${last ? `<div class="sep"></div><div class="row sb"><span class="mut">Letzte ${esc(currency)}-Session</span><b class="${ls.gain >= 0 ? 'pos' : 'neg'}">${ls.gain >= 0 ? '+' : ''}${K(ls.gain, currency)}</b></div><div class="row sb"><span class="mut">${L.fmtDay(last.startTs)} · ${L.dur(ls.dur)}</span><span>${ls.perHour != null ? K(ls.perHour, currency) + ' / h' : ''}</span></div>` : ''}
        <button class="btn sm ghost" data-act="addSession">＋ Session nachtragen</button></div></div>`;
    }
    const st = L.sessionStats(p, as, now, currency);
    const eventBox = event && event.boxes && event.boxes[0];
    return `<div class="card live" id="liveCard"><h3><span class="pulse"></span> Session läuft<span class="sp"></span><span class="chip">seit ${L.fmtTime(as.startTs)}</span></h3>
      <div class="timer" data-timer="${as.startTs}">${L.dur(now - as.startTs)}</div>${now - as.startTs > 10 * L.MS_H ? '<div class="chip warn" style="margin-top:6px">⚠️ läuft schon über 10 Std – Session vergessen zu beenden?</div>' : ''}
      <div class="row sb" style="margin:6px 0 12px"><span class="mut">Start (${esc(currency)}): ${M(as.startMoney, L.normalizeCurrency(as.currency) === currency ? currency : as.currency)}</span><span>${st.endMoney != null ? `Zuletzt: <b>${M(st.endMoney, currency)}</b>` : ''}</span></div>
      ${st.gain != null ? `<div class="chip ${st.gain >= 0 ? 'good' : 'bad'}" style="margin-bottom:10px">Bisher ${st.gain >= 0 ? '+' : ''}${K(st.gain, currency)}${st.perHour != null ? ' · ' + K(st.perHour, currency) + ' / h' : ''}</div>` : ''}
      ${st.spent ? `<div class="hint" style="margin-bottom:10px">Käufe in der Session: <b class="warn">−${K(st.spent, currency)}</b> (werden herausgerechnet)</div>` : ''}
      <div class="row wrap"><button class="btn" data-act="buy" data-currency="${esc(currency)}">🛒 Kauf</button>
        ${eventBox ? `<button class="btn" data-act="eventBox" data-event-id="${esc(event.id)}" data-id="${esc(eventBox.id)}">🎁 ${esc(eventBox.name)}</button>` : currency === 'Bucks' ? '<button class="btn" data-act="boxopen">🎁 Box</button>' : ''}
        <button class="btn" data-act="money" data-currency="${esc(currency)}">＋ ${esc(currency)}</button></div>
      <button class="btn good big" style="margin-top:14px;width:100%;justify-content:center" data-act="endSession">⏹ Session beenden</button></div>`;
  }

  // ---------- Dashboard ----------
  function pDashboard() {
    const s = S(), p = A.P(), f = p.features, TT = I18n.T, now = A.getNow(), currency = dashboardCurrency(s);
    const activeEvent = L.activeEvent(s, ui.eventId);
    const eventCurrency = activeEvent && L.normalizeCurrency(activeEvent.currency);
    const eventCurrencySelected = !!activeEvent && currency !== 'Bucks' && currency === eventCurrency;
    const inc = L.income(p, now, currency), h = A.hpd(inc);
    const eventPlan = activeEvent ? L.eventPlan(activeEvent, p, now, A.hpd(L.income(p, now, activeEvent.currency)), s.settings) : null;
    const plan = eventCurrencySelected ? eventPlan : L.plan(s, p, now, h, s.settings.bonus, ui.eventId);
    const T = eventCurrencySelected ? eventPlan : plan.T, money = L.currentMoney(p, currency), hasGoals = T.rows.length > 0;
    const showMoney = f.sessions || f.event;
    let out = '';
    const switcher = dashboardCurrencySwitcher(s);
    if (switcher) out += `<div class="row wrap" style="justify-content:flex-end;margin-bottom:12px">${switcher}</div>`;
    if (showMoney && money == null) out += `<div class="banner"><span style="font-size:28px">💡</span><div style="flex:1"><b>${esc(p.name)}: ${TT('Dein', 'Your')} ${esc(currency)}-Kontostand ${TT('ist noch nicht gesetzt.', 'balance has not been set yet.')}</b><div class="hint">${TT('Trag einmal ein, wie viel du gerade hast – dann rechnet die App alles Weitere.', 'Enter your current balance once and the app will calculate the rest.')}</div></div><button class="btn pri" data-act="money" data-currency="${esc(currency)}">＋ ${esc(currency)} ${TT('setzen', 'set')}</button></div>`;
    const cards = [];
    if (showMoney) cards.push(kpi(`💰 ${esc(currency)}`, money == null ? '–' : currency === 'Bucks' ? `<span data-count="${Math.round(money)}">${M(money, currency)}</span>` : M(money, currency),
      inc.sessions.length ? `Ø ${K(inc.perHour, currency)} pro Stunde` : `noch keine ${esc(currency)}-Session`, 'glow'));
    if (f.event && hasGoals) {
      cards.push(kpi(`🧾 Noch nötig (${esc(currency)})`, currency === 'Bucks' ? `<span data-count="${Math.round(T.stillNeeded)}">${M(T.stillNeeded, currency)}</span>` : M(T.stillNeeded, currency),
        `Rest-Kosten ${K(T.remaining, currency)} · davon Boxen ${K(T.boxCost, currency)}`));
      cards.push(`<div class="card"><h3>🐾 Fortschritt</h3><div class="ring-wrap">${C.ring(T.progress, { c1: p.color, c2: '#8b6cff', sub: `${T.needTotal - T.missTotal}/${T.needTotal}` })}<div class="hint">${T.rows.filter((r) => r.missing === 0).length} von ${T.rows.length} Pets fertig</div></div></div>`);
    }
    if (f.event) {
      if (activeEvent) {
        const days = eventPlan.daysLeft == null ? null : Math.ceil(eventPlan.daysLeft);
        const expired = eventPlan.endTs != null && eventPlan.endTs < now;
        const eventEndText = eventPlan.endTs == null ? TT('Kein Enddatum gesetzt', 'No end date set') :
          `${expired ? TT('Abgelaufen', 'Ended') : `${TT('Noch', 'In')} ${days} ${TT('Tage', 'days')}`} · ${TT(expired ? 'Endete am' : 'Endet am', expired ? 'Ended on' : 'Ends on')} ${L.fmtDate(eventPlan.endTs)}`;
        cards.push(`<button type="button" class="card" data-act="nav" data-id="events" style="cursor:pointer;text-align:left;width:100%"><h3>🗓️ Event-Ende</h3>
          ${days != null && !expired ? `<div class="kpi"><div class="v">${L.num(days)}<small class="mut" style="font-size:14px"> Tage</small></div></div>` : ''}
          <div class="hint"><b>${esc(activeEvent.name)}</b><br>${eventEndText}</div></button>`);
      } else cards.push(`<div class="card"><h3>🗓️ Event-Ende</h3><div class="hint">${TT('Kein aktives Event ausgewählt.', 'No active event selected.')}</div><button class="btn sm" style="margin-top:10px" data-act="nav" data-id="events">${TT('Event auswählen', 'Select event')}</button></div>`);
    }
    if (f.sessions && !f.event) {
      cards.push(kpi('💵 Verdient gesamt', K(inc.gain), `${inc.sessions.length} Sessions · ${inc.activeDays} Tage`));
      cards.push(kpi('⏱️ Spielzeit', L.num1(inc.hours) + ' h', `Ø ${L.num1(inc.hoursPerActiveDay)} h pro aktivem Tag`));
    }
    if (f.inventory) {
      const t = L.invTotals(p);
      cards.push(kpi('🎒 Inventar', L.num(t.items), `🐾 ${t.pets} Pets · 🥚 ${t.eggs} Eggs`, f.sessions || f.event ? '' : 'glow'));
      cards.push(kpi('✨ Neon / Mega', `${t.neon} / ${t.mega}`, t.value ? 'Wert ' + K(t.value) : 'aus deinem Inventar'));
    }
    out += `<div class="grid" id="kpiRow" style="grid-template-columns:repeat(auto-fit,minmax(235px,1fr))">${cards.join('')}</div>`;
    if (showMoney) out += `<div class="grid g21"><div class="card" id="moneyCard"><h3>📈 ${esc(currency)}-Verlauf <span class="sp"></span>${f.event && eventPlan && eventPlan.endTs != null ? `<div class="seg"><button class="${ui.fc ? '' : 'on'}" data-act="fc" data-v="0">Verlauf</button><button class="${ui.fc ? 'on' : ''}" data-act="fc" data-v="1">+ Prognose</button></div>` : ''}</h3>${moneyChart(p, plan, T, currency)}
        <div class="legend"><span><i style="background:${esc(p.color)}"></i>${esc(currency)}</span><span><i style="background:#ffb33d"></i>Käufe (${esc(currency)})</span>${ui.fc && eventPlan && eventPlan.endTs != null ? '<span><i style="background:#8b6cff"></i>Prognose bis Event-Ende</span>' : ''}</div></div>${liveCard(p, currency, eventCurrencySelected ? activeEvent : null)}</div>`;
    if (f.event && hasGoals) out += `<div class="grid g2"><div class="card"><h3>🛍️ ${TT('Was kann ich mir jetzt kaufen?', 'What can I buy now?')} (${esc(currency)})</h3>${buyList(T, money, currency)}</div><div class="card"><h3>🥧 ${TT('Wohin geht das Geld?', 'Where does the money go?')} (${esc(currency)})</h3>${costDonut(T, currency)}</div></div>`;
    if (f.event) out += `<div class="card" id="petsCard" style="margin-bottom:16px"><h3>🐾 ${eventCurrencySelected ? esc(activeEvent.name) + ' · ' : ''}Deine Pets (Ziele) <span class="sp"></span>${eventCurrencySelected ? `<button class="btn sm" data-act="eventPetAdd" data-id="${esc(activeEvent.id)}">＋ Pet</button>` : '<button class="btn sm" data-act="addPet">＋ Pet</button>'}</h3>${hasGoals ? `<div class="pets">${T.rows.map((r) => petCard(r, money, currency, eventCurrencySelected ? activeEvent.id : '')).join('')}</div>` : `<div class="empty"><div class="e">🎯</div>${TT('Noch keine Ziele angelegt. Füge Pets hinzu, die du sammeln willst – oder probier das Beispiel-Event aus.', 'No goals yet. Add the pets you want to collect – or try the example event.')}<div class="row" style="justify-content:center;margin-top:14px"><button class="btn pri" data-act="${eventCurrencySelected ? 'eventPetAdd' : 'addPet'}" ${eventCurrencySelected ? `data-id="${esc(activeEvent.id)}"` : ''}>＋ ${TT('Pet hinzufügen', 'Add pet')}</button><button class="btn" data-act="loadExample">🧪 ${TT('Beispiel-Event laden', 'Load example event')}</button></div></div>`}</div>`;
    if (f.inventory) {
      const top = p.inventory.slice().sort((a, b) => b.qty - a.qty).slice(0, 8);
      out += `<div class="card" style="margin-bottom:16px"><h3>🎒 Inventar-Vorschau <span class="sp"></span><button class="btn sm" data-act="nav" data-id="inventar">Alles ansehen</button></h3>${top.length ? `<div class="invgrid">${top.map((x) => `<div class="inv ${x.variant || ''}"><div class="inv-em">${esc(x.emoji || L.catEmoji(x.cat))}</div><div class="inv-nm">${esc(x.name)}</div><div class="inv-qty"><b>${x.qty}×</b></div></div>`).join('')}</div>` : `<div class="empty"><div class="e">🎒</div>${TT('Dein Inventar ist noch leer.', 'Your inventory is still empty.')}<div style="margin-top:12px"><button class="btn pri" data-act="nav" data-id="inventar">＋ ${TT('Items eintragen', 'Add items')}</button></div></div>`}</div>`;
    }
    if (f.sessions) out += `<div class="grid g2"><div class="card"><h3>💵 ${esc(currency)} ${TT('pro Session', 'per session')} <span class="sp"></span><span class="legend" style="margin:0"><span><i style="background:#ffbe3d"></i>pro Std</span></span></h3>${gainChart(p, 250, currency)}</div><div class="card"><h3>📅 ${esc(currency)} ${TT('pro Tag', 'per day')}</h3>${dayChart(p, plan, currency)}</div></div>`;
    return out;
  }
  function buyList(T, money, currency = 'Bucks') {
    const rows = T.rows.filter((r) => r.pet.source === 'shop' && r.missing > 0).sort((a, b) => a.unit - b.unit);
    if (money == null) return '<div class="empty">Setz zuerst dein Geld 💰</div>';
    let h = '<div class="list">';
    for (const r of rows.slice(0, 7)) {
      const n = Math.min(r.missing, Math.floor(money / r.unit));
      h += `<div class="it"><span class="em">${esc(r.pet.emoji)}</span><div class="tx"><b>${esc(r.pet.name)}</b><span>${r.missing} fehlen · ${M(r.unit, currency)} pro Stück</span></div>${n >= r.missing ? '<span class="chip good">alles kaufbar</span>' : n > 0 ? `<span class="chip warn">${n}× kaufbar</span>` : `<span class="chip bad">noch ${K(r.unit - money, currency)}</span>`}<button class="btn sm" data-act="${T.eventId ? 'eventBuy' : 'buy'}" ${T.eventId ? `data-event-id="${esc(T.eventId)}"` : 'data-currency="Bucks"'} data-id="${esc(r.pet.id)}">🛒</button></div>`;
    }
    for (const g of T.groups) {
      const n = Math.floor(money / g.box.price), isEventBox = !!g.eventId;
      h += `<div class="it"><span class="em">${esc(g.box.emoji || '🎁')}</span><div class="tx"><b>${esc(g.box.name)}</b><span>Ø ${L.num(Math.ceil(g.exp))} Boxen für alles · ${M(g.box.price, currency)} pro Box</span></div><span class="chip vio">${L.num(n)}× kaufbar</span><button class="btn sm" data-act="${isEventBox ? 'eventBox' : 'boxopen'}" ${isEventBox ? `data-event-id="${esc(g.eventId)}"` : ''} data-id="${esc(g.box.id)}">🎁</button></div>`;
    }
    return h + (rows.length || T.groups.length ? '' : '<div class="empty"><div class="e">🎉</div>Alles geschafft!</div>') + '</div>';
  }
  function costDonut(T, currency = 'Bucks') {
    const parts = T.rows.filter((r) => r.pet.source === 'shop' && r.cost > 0).map((r) => ({ label: r.pet.name, value: r.cost, color: A.petColor(r.pet), tip: `${esc(r.pet.emoji)} ${esc(r.pet.name)}\n${r.missing}× · ${M(r.cost, currency)}` }));
    for (const g of T.groups) if (g.expCost > 0) parts.push({ label: g.box.name, value: g.expCost, color: '#ff7a1a', tip: `🎁 ${esc(g.box.name)}\nØ ${L.num(Math.ceil(g.exp))} Boxen · ${M(g.expCost, currency)}` });
    const tot = parts.reduce((a, q) => a + q.value, 0);
    return `<div class="row wrap" style="gap:22px">${C.donut(parts, { top: 'Rest-Kosten', center: L.compact(tot, currency) })}<div class="stack" style="flex:1;min-width:180px">${parts.sort((a, b) => b.value - a.value).slice(0, 7).map((q) => `<div class="row sb" style="gap:8px"><span><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${esc(q.color)};margin-right:8px"></i>${esc(q.label)}</span><b>${L.compact(q.value, currency)}</b></div>`).join('') || '<span class="mut">Nichts mehr offen 🎉</span>'}</div></div>`;
  }

  // ---------- Sessions ----------
  function pSessions() {
    const s = S(), p = A.P(), now = A.getNow(), inc = L.income(p, now), plan = L.plan(s, p, now, A.hpd(inc), s.settings.bonus, ui.eventId);
    const all = p.sessions.slice().sort((a, b) => b.startTs - a.startTs);
    const stats = all.map((x) => ({ x, st: L.sessionStats(p, x, now) }));
    const best = Math.max(1, ...stats.map((q) => (q.st.gain != null ? q.st.gain : 0)));
    return `<div class="grid g21"><div class="card"><h3>💵 Gewinn pro Session <span class="sp"></span><span class="hint">Klick auf eine Karte unten für den Chart der Session</span></h3>${gainChart(p, 270)}</div>${liveCard(p)}</div>
      <div class="card" style="margin-bottom:16px"><h3>🗂️ Alle Sessions (${all.length}) <span class="sp"></span><button class="btn sm" data-act="addSession">＋ Nachtragen</button></h3>
      ${all.length ? `<div class="sgrid">${stats.map(({ x, st }) => {
        const pts = [x.startMoney].concat((x.points || []).map((q) => q.money)); if (st.endMoney != null && !x.endUnknown) pts.push(st.endMoney);
        return `<div class="card sess" data-act="sessionDetail" data-id="${esc(x.id)}"><div class="t"><b>${L.fmtDay(x.startTs)}</b><span class="mut">${L.fmtTime(x.startTs)}${x.endTs != null && !x.endUnknown ? '–' + L.fmtTime(x.endTs) : ''}</span></div>
          <div class="g ${st.gain == null ? '' : st.gain >= 0 ? 'pos' : 'neg'}">${st.active ? '<span class="pulse"></span> läuft' : st.gain == null ? '–' : (st.gain >= 0 ? '+' : '') + K(st.gain)}</div>
          ${C.spark(pts, st.gain != null && st.gain < 0 ? '#ff5d7a' : p.color)}
          <div class="bar" style="margin:8px 0"><i style="width:${st.gain > 0 ? Math.min(100, (st.gain / best) * 100) : 0}%"></i></div>
          <div class="row wrap" style="gap:6px"><span class="chip">⏱ ${L.dur(st.dur)}</span>${st.perHour != null ? `<span class="chip vio">${K(st.perHour)}/h</span>` : ''}${st.spent ? `<span class="chip warn">🛒 −${K(st.spent)}</span>` : ''}</div></div>`;
      }).join('')}</div>` : '<div class="empty"><div class="e">⏱️</div>Noch keine Session. Starte deine erste!</div>'}</div>`;
  }

  window.Pages1 = { pDashboard, pSessions, petCard, gainChart, dayChart, moneyChart, liveCard, kpi, ROUTES, dashboardCurrency, dashboardCurrencySwitcher };
})();
