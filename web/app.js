/* PetTracker – Oberfläche */
(() => {
  'use strict';
  const L = Logic, C = Charts, esc = C.esc, T = I18n.T;
  const confirm = (m) => window.confirm(I18n.tr(m)), alert = (m) => window.alert(I18n.tr(m));
  let info = { version: 'dev', repo: '', os: '', dataDir: '' };
  let S = null, mode = 'local', now = Date.now(), route = 'dashboard', recoveryError = '';
  const undo = [];
  const render = () => window.__render();
  const ui = { fc: false, boxN: null, hpd: null, sessOpen: null, histFilter: 'all', rangeSeg: 'all' };
  const PALETTE = ['#ff7a59', '#ffb33d', '#35d0ff', '#8b6cff', '#38e3a0', '#ff5d9e', '#4da3ff', '#f5d547', '#9be15d', '#ff8fab'];
  const RARITY = { Legendary: '#ff7a1a', 'Ultra-Rare': '#8b3dff', Uncommon: '#3cc200', Rare: '#2d8cff', Common: '#9aa0c7' };

  // ---------- Speicher ----------
  async function load() {
    recoveryError = '';
    I18n.set((navigator.language || 'de').startsWith('de') ? 'de' : 'en');
    let response = null;
    if (location.protocol !== 'file:') {
      try { response = await fetch('/api/state', { cache: 'no-store' }); } catch (e) { /* kein Server → lokaler Modus */ }
    }
    if (response && response.status !== 404) {
      mode = 'server';
      if (!response.ok) {
        recoveryError = (await response.text()) || 'Die Datendatei konnte nicht geladen werden.';
        return;
      }
      try { S = await response.json(); } catch (e) {
        recoveryError = 'Die Datendatei ist beschädigt und konnte nicht gelesen werden.';
        return;
      }
      try {
        const ri = await fetch('/api/info', { cache: 'no-store' });
        if (ri.ok) info = await ri.json();
      } catch (e) { /* Die Daten bleiben verfügbar, auch wenn nur die Info-Anfrage fehlschlägt. */ }
    }
    if (!S) {
      const ls = localStorage.getItem('pettracker-state');
      S = ls ? JSON.parse(ls) : {};
    }
    if (!S || !S.profiles) S = L.blankState(((navigator.language || 'de').startsWith('de')) ? 'de' : 'en');
    try { L.migrate(S); } catch (error) {
      if (mode !== 'server') throw error;
      S = null;
      recoveryError = 'Die Datendatei enthält ungültige PetTracker-Daten und konnte nicht geladen werden.';
      return;
    }
    I18n.set(S.meta.lang);
  }
  function validateImport(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data) ||
      !Array.isArray(data.profiles) || !Array.isArray(data.pets) ||
      (data.boxes != null && !Array.isArray(data.boxes)) ||
      (data.events != null && !Array.isArray(data.events))) {
      throw new Error('kein gültiges PetTracker-Backup');
    }
    const records = [...data.profiles, ...data.pets, ...(data.boxes || [])];
    if (records.some((record) => !record || typeof record !== 'object' || Array.isArray(record))) {
      throw new Error('Backup enthält ungültige Einträge');
    }
    for (const profile of data.profiles) {
      for (const field of ['sessions', 'purchases', 'drops', 'manualMoney', 'inventory']) {
        if (profile[field] != null && !Array.isArray(profile[field])) {
          throw new Error(`Backup enthält eine ungültige Liste: ${field}`);
        }
      }
    }
    const events = (data.events || []).map((event) => L.validateEvent(event));
    if (new Set(events.map((event) => event.id)).size !== events.length) {
      throw new Error('Backup enthält doppelte Event-IDs');
    }
    return L.migrate(Object.assign({}, data, { events }));
  }
  let saveT = null;
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      const json = JSON.stringify(S);
      try { localStorage.setItem('pettracker-state', json); } catch (e) { /* voll */ }
      if (mode === 'server') fetch('/api/state', { method: 'PUT', body: json }).then((r) => { setSaved(r.ok); }).catch(() => setSaved(false));
      else setSaved(true);
    }, 200);
  }
  function setSaved(ok) { const el = document.getElementById('saved'); if (el) { el.textContent = I18n.tr(ok ? '✓ gespeichert' : '⚠ Speichern fehlgeschlagen'); el.style.color = ok ? '' : 'var(--bad)'; } }
  function act(fn, msg) {
    const snap = JSON.stringify(S);
    fn();
    undo.push(snap); if (undo.length > 40) undo.shift();
    save(); render();
    if (msg) toast(msg, true);
  }
  function doUndo() { if (!undo.length) return; S = JSON.parse(undo.pop()); save(); render(); toast('Rückgängig gemacht'); }
  let toastT = null;
  function toast(msg, withUndo) {
    document.querySelectorAll('.toast').forEach((t) => t.remove());
    const t = document.createElement('div'); t.className = 'toast';
    t.innerHTML = `<span>${msg}</span>${withUndo ? '<button data-act="undo">Rückgängig</button>' : ''}`;
    document.body.appendChild(t); I18n.apply(t); clearTimeout(toastT); toastT = setTimeout(() => t.remove(), 6000);
  }

  // ---------- Helpers ----------
  const P = () => L.profile(S);
  const cur = () => S.settings.currency;
  const M = (n, currency) => L.money(n, currency || cur());
  const K = (n, currency) => L.compact(n, currency || cur());
  const currencies = () => [...new Set(['Bucks'].concat((S.events || []).map((event) => L.normalizeCurrency(event.currency))))];
  const currencyOptions = (selected) => currencies().map((currency) =>
    `<option value="${esc(currency)}" ${currency === L.normalizeCurrency(selected) ? 'selected' : ''}>${esc(currency)}</option>`).join('');
  const petColor = (pet) => {
    if (pet.source === 'box') return RARITY[pet.rarity] || '#8b6cff';
    const shop = S.pets.filter((p) => p.source === 'shop');
    return PALETTE[shop.indexOf(pet) % PALETTE.length];
  };
  const setAccent = () => { document.documentElement.style.setProperty('--accent', P().color || '#4da3ff'); document.documentElement.dataset.theme = S.settings.theme; };
  const hpd = (inc) => ui.hpd != null ? ui.hpd : (S.settings.hoursPerDay != null ? S.settings.hoursPerDay : Math.max(1, Math.round((inc.hoursPerActiveDay || 4) * 2) / 2));
  const field = (label, inner, hint) => `<div class="field"><label>${label}</label>${inner}${hint ? `<div class="hint">${hint}</div>` : ''}</div>`;
  const num = (name, val, extra) => `<input type="number" name="${name}" value="${val ?? ''}" step="any" ${extra || ''}>`;
  const dtl = (name, ts) => `<input type="datetime-local" name="${name}" value="${L.toInputDT(ts)}">`;

  // Zeit aus dem Feld (nur Minuten) – unverändert heißt: exakt jetzt
  const tsFrom = (v) => (v === L.toInputDT(now) ? Date.now() : L.fromInputDT(v));

  // ---------- Modal ----------
  function modal(o) {
    closeModal();
    const el = document.createElement('div'); el.className = 'ovl'; el.id = 'modal';
    el.innerHTML = `<div class="modal ${o.wide ? 'wide' : ''}"><div class="modal-h"><h2>${o.title}</h2><button class="x" data-act="close">✕</button></div>
      <div class="modal-b">${o.body}</div>${o.noFooter ? '' : `<div class="modal-f"><button class="btn ghost" data-act="close">Abbrechen</button>${o.extraBtn || ''}<button class="btn pri" id="mok">${o.ok || 'Speichern'}</button></div>`}</div>`;
    document.body.appendChild(el); I18n.apply(el);
    const get = () => { const v = {}; el.querySelectorAll('[name]').forEach((i) => { v[i.name] = i.type === 'checkbox' ? i.checked : i.value; }); return v; };
    const live = () => { if (o.onInput) { o.onInput(get(), el); I18n.apply(el); } };
    el.addEventListener('input', live); el.addEventListener('change', live);
    el.addEventListener('mousedown', (e) => { if (e.target === el) closeModal(); });
    const ok = el.querySelector('#mok');
    if (ok) ok.onclick = () => { if (o.onOk(get(), el) !== false) closeModal(); };
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && ok) { ok.click(); } });
    if (o.onOpen) o.onOpen(el); live();
    const first = el.querySelector('input:not([type=hidden]),select'); if (first && !o.noFocus) first.focus();
    return el;
  }
  function closeModal() { const m = document.getElementById('modal'); if (m) m.remove(); }

  // ---------- Aktionen (Dialoge) ----------
  function itemOptions(sel) {
    const shop = S.pets.filter((p) => p.source === 'shop');
    const eventItems = (S.events || []).flatMap((event) => event.pets.filter((pet) => pet.source !== 'box').map((pet) =>
      `<option value="event:${esc(event.id)}:${esc(pet.id)}" ${sel === `event:${event.id}:${pet.id}` ? 'selected' : ''}>${esc(pet.emoji || '🐾')} ${esc(pet.name)} – ${M(pet.price, event.currency)} (${esc(event.name)})</option>`));
    return `<optgroup label="${T('Pets', 'Pets')}">${shop.map((p) => `<option value="${esc(p.id)}" ${sel === p.id ? 'selected' : ''}>${esc(p.emoji)} ${esc(p.name)} – ${M(p.price)}</option>`).join('')}</optgroup>` +
      `<optgroup label="Eggs & Boxen">${S.boxes.map((b) => `<option value="box:${esc(b.id)}" ${sel === 'box:' + b.id ? 'selected' : ''}>${esc(b.emoji)} ${esc(b.name)} – ${M(b.price)}</option>`).join('')}</optgroup>` +
      `<optgroup label="${T('Event-Pets', 'Event pets')}">${eventItems.join('')}</optgroup>` +
      `<optgroup label="Sonstiges"><option value="other" ${sel && sel.startsWith('other') ? 'selected' : ''}>✏️ Etwas anderes (frei eintragen)</option></optgroup>`;
  }
  function dlgPurchase(item, edit, options = {}) {
    const p = P(), event = options.eventId && L.event(S, options.eventId);
    const eventShopPet = event && event.pets.find((pet) => pet.source === 'shop');
    const it = item || (event ? (eventShopPet ? `event:${event.id}:${eventShopPet.id}` : 'other') : (S.pets.find((x) => x.source === 'shop') || {}).id || 'other');
    const price0 = edit ? edit.unitPrice : L.itemPrice(S, it);
    const editOther = edit && edit.item.startsWith('other:');
    const initialEventId = (edit && edit.eventId) || (it.startsWith('event:') ? it.split(':')[1] : null) || (event && event.id);
    const initialEvent = initialEventId && L.event(S, initialEventId);
    const initialCurrency = L.normalizeCurrency((initialEvent && initialEvent.currency) || (edit && edit.currency) || options.currency || 'Bucks');
    modal({
      title: edit ? 'Kauf bearbeiten' : '🛒 Kauf eintragen',
      body: field('Was hast du gekauft?', `<select name="item">${itemOptions(edit ? (editOther ? 'other' : edit.item) : it)}</select>`) +
        `<div id="f_other" style="display:none">${field('Name', `<input type="text" name="label" value="${esc(editOther ? edit.item.slice(6) : '')}" placeholder="${T('z. B. Skateboard', 'e.g. Skateboard')}">`)}</div>` +
        field('Währung', `<select name="currency">${currencyOptions(initialCurrency)}</select>`) +
        `<div class="two">${field('Anzahl', num('qty', edit ? edit.qty : 1, 'min="1" step="1"'))}${field('Preis pro Stück', num('price', price0, 'min="0"'))}</div>` +
        field('Zeitpunkt', dtl('ts', edit ? edit.ts : now), 'Während einer laufenden Session wird der Kauf automatisch dieser Session zugeordnet.') +
        `<div class="chip vio" id="ptotal"></div>`,
      onInput: (v, el) => {
        const inp = el.querySelector('[name=price]');
        el.querySelector('#f_other').style.display = v.item === 'other' ? '' : 'none';
        if (document.activeElement && document.activeElement.name === 'item') inp.value = L.itemPrice(S, v.item);
        const eventId = v.item.startsWith('event:') ? v.item.split(':')[1] : null, event = eventId && L.event(S, eventId);
        if (event) el.querySelector('[name=currency]').value = event.currency;
        el.querySelector('#ptotal').textContent = 'Summe: ' + M((+v.qty || 0) * (+inp.value || 0), event ? event.currency : v.currency);
      },
      onOk: (v) => {
        const qty = Math.max(1, Math.round(+v.qty)), price = +v.price, ts = edit ? L.fromInputDT(v.ts) : tsFrom(v.ts);
        let item = v.item;
        if (item === 'other') { if (!(v.label || '').trim()) return false; item = 'other:' + v.label.trim(); }
        const eventId = item.startsWith('event:') ? item.split(':')[1] : null, event = eventId && L.event(S, eventId);
        const currency = L.normalizeCurrency((event && event.currency) || v.currency || initialCurrency);
        act(() => {
          if (edit) {
            Object.assign(edit, { item, qty, unitPrice: price, ts, currency, eventId, eventPetId: eventId ? item.split(':')[2] : undefined });
            L.reconcileOCRPurchase(p, edit);
          } else L.addPurchase(p, item, qty, price, ts, currency, eventId);
        }, edit ? 'Kauf gespeichert' : `${qty}× ${esc(L.itemName(S, item))} ${T('eingetragen', 'logged')}`);
        if (!edit && window.Pip) Pip.react('purchase', { total: qty * price });
      },
    });
  }
  function dlgBox(boxId) {
    if (!S.boxes.length) { dlgContainer(); return; }
    const p = P(), box = L.box(S, boxId || S.boxes[0].id);
    const bp = S.pets.filter((x) => x.source === 'box' && x.boxId === box.id);
    modal({
      title: `${esc(box.emoji)} ${esc(box.name)} ${T('öffnen', 'open')}`, wide: false,
      body: `<div class="two">${field(box.kind === 'egg' ? 'Anzahl Eggs' : 'Anzahl Boxen', num('boxes', 1, 'min="0" step="1"'), `${M(box.price)} ${T('pro Stück', 'each')}`)}${field('Zeitpunkt', dtl('ts', now))}</div>
        <div class="field"><label>Was ist rausgekommen?</label>${bp.map((x) => `<div class="counter"><span class="em">${esc(x.emoji)}</span><div class="nm">${esc(x.name)}<span>${esc(x.rarity || '')} · ${Math.round(x.chance * 1000) / 10}%</span></div>
          <button type="button" data-step="-1" data-for="d_${esc(x.id)}">−</button><input type="number" name="d_${esc(x.id)}" value="0" min="0" step="1"><button type="button" data-step="1" data-for="d_${esc(x.id)}">+</button></div>`).join('')}</div>
        <label class="row" style="gap:8px;font-weight:600"><input type="checkbox" name="pay" checked> ${box.kind === 'egg' ? 'Eggs' : 'Boxen'} vom Geld abziehen</label>
        <div class="hint" id="bsum" style="margin-top:8px"></div>`,
      onInput: (v, el) => {
        const n = bp.reduce((a, x) => a + (+v['d_' + x.id] || 0), 0), b = +v.boxes || 0;
        el.querySelector('#bsum').innerHTML = `Boxen: <b>${b}</b> = ${M(b * box.price)} · Pets bekommen: <b>${n}</b> ${n !== b ? '<span class="warn">(passt nicht zur Boxenzahl – ist das gewollt?)</span>' : '<span class="pos">✓</span>'}`;
      },
      onOpen: (el) => { el.addEventListener('click', (e) => { const b = e.target.closest('[data-step]'); if (b) { const i = el.querySelector(`[name="${b.dataset.for}"]`); i.value = Math.max(0, (+i.value || 0) + +b.dataset.step); i.dispatchEvent(new Event('input', { bubbles: true })); } }); },
      onOk: (v) => {
        const ts = tsFrom(v.ts), n = Math.round(+v.boxes || 0);
        act(() => {
          if (n > 0 && v.pay) L.addPurchase(p, 'box:' + box.id, n, box.price, ts);
          for (const x of bp) { const q = Math.round(+v['d_' + x.id] || 0); if (q > 0) L.addDrop(p, x.id, q, ts); }
        }, `${n} ${box.kind === 'egg' ? 'Egg' : 'Box'}${n === 1 ? '' : (box.kind === 'egg' ? 's' : 'en')} ${T('eingetragen', 'logged')}`);
        if (window.Pip) { Pip.react('boxes', { n }); if (bp.some((x) => (Math.round(+v['d_' + x.id] || 0) > 0) && x.rarity === 'Legendary')) Pip.react('legendary', {}); }
      },
    });
  }
  function dlgDrop(petId, edit) {
    const p = P();
    modal({
      title: edit ? 'Eintrag bearbeiten' : '➕ Pet bekommen (ohne Kauf)',
      body: field('Pet', `<select name="pet">${S.pets.map((x) => `<option value="${esc(x.id)}" ${(edit ? edit.petId : petId) === x.id ? 'selected' : ''}>${esc(x.emoji)} ${esc(x.name)}</option>`).join('')}</select>`) +
        `<div class="two">${field('Anzahl', num('qty', edit ? edit.qty : 1, 'min="1" step="1"'))}${field('Zeitpunkt', dtl('ts', edit ? edit.ts : now))}</div>
        <div class="hint">Für Pets aus Boxen, Geschenke oder Trades. Es wird kein Geld abgezogen.</div>`,
      onOk: (v) => act(() => { const o = { petId: v.pet, qty: Math.max(1, Math.round(+v.qty)), ts: edit ? L.fromInputDT(v.ts) : tsFrom(v.ts) }; if (edit) Object.assign(edit, o); else p.drops.push({ id: L.uid(), ...o }); }, 'Gespeichert'),
    });
  }
  function dlgMoney(currency = 'Bucks') {
    const p = P(), as = L.activeSession(p), initialCurrency = L.normalizeCurrency(currency), curM = L.currentMoney(p, initialCurrency);
    modal({
      title: '💰 Geld aktualisieren',
      body: field('Währung', `<select name="currency">${currencyOptions(initialCurrency)}</select>`) +
        field('Wie viel Geld hast du jetzt?', num('money', curM != null ? Math.round(curM) : '', 'min="0" autofocus'),
        as ? 'Wird als Zwischenstand in deiner laufenden Session gespeichert – das gibt dir eine genauere Kurve.' : 'Setzt deinen aktuellen Kontostand. Frühere Käufe werden danach nicht mehr abgezogen.'),
      onInput: (v, el) => {
        if (document.activeElement && document.activeElement.name === 'currency') {
          const money = L.currentMoney(p, v.currency);
          el.querySelector('[name=money]').value = money == null ? '' : Math.round(money);
        }
      },
      onOk: (v) => {
        if (v.money === '') return false;
        const money = Math.round(+v.money), selectedCurrency = L.normalizeCurrency(v.currency);
        act(() => {
          if (as) { as.points = as.points || []; as.points.push({ ts: Date.now(), money, currency: selectedCurrency }); }
          else p.manualMoney.push({ ts: Date.now(), money, currency: selectedCurrency });
        }, 'Geld gesetzt: ' + M(money, selectedCurrency));
      },
    });
  }
  function dlgStartSession(currency = 'Bucks') {
    const p = P(), initialCurrency = L.normalizeCurrency(currency), curM = L.currentMoney(p, initialCurrency);
    modal({
      title: '▶ Session starten', ok: 'Los geht’s',
      body: field('Währung', `<select name="currency">${currencyOptions(initialCurrency)}</select>`) +
        field('Geld zum Start', num('money', curM != null ? Math.round(curM) : '', 'min="0"'), curM != null ? 'Vorausgefüllt mit deinem aktuellen Geld – anpassen, falls es nicht stimmt.' : 'Trag ein, wie viel Geld du im Spiel hast.') +
        field('Startzeit', dtl('ts', now)),
      onInput: (v, el) => {
        if (document.activeElement && document.activeElement.name === 'currency') {
          const money = L.currentMoney(p, v.currency);
          el.querySelector('[name=money]').value = money == null ? '' : Math.round(money);
        }
      },
      onOk: (v) => {
        if (v.money === '') return false;
        const currency = L.normalizeCurrency(v.currency);
        act(() => { p.sessions.push({ id: L.uid(), startTs: tsFrom(v.ts), endTs: null, startMoney: Math.round(+v.money), endMoney: null, points: [], note: '', currency }); }, 'Session läuft ▶');
      },
    });
  }
  function dlgEndSession() {
    const p = P(), as = L.activeSession(p); if (!as) return;
    const currency = L.normalizeCurrency(as.currency), st = L.sessionStats(p, as, now, currency), guess = st.endMoney != null ? st.endMoney : L.currentMoney(p, currency);
    modal({
      title: '⏹ Session beenden', ok: 'Session speichern',
      body: field('Geld am Ende', num('money', guess != null ? Math.round(guess) : '', 'min="0"')) + field('Endzeit', dtl('ts', now)) +
        `<div class="card" style="padding:14px;margin-top:6px"><div class="row sb"><span class="mut">Verdient in dieser Session</span><b id="pg" style="font-size:22px"></b></div><div class="row sb"><span class="mut">Käufe darin (bereits herausgerechnet)</span><span id="pb"></span></div><div class="row sb"><span class="mut">Pro Stunde</span><span id="ph"></span></div></div>`,
      onInput: (v, el) => {
        const end = L.fromInputDT(v.ts); const spent = p.purchases.filter((x) => L.normalizeCurrency(x.currency) === currency && x.ts > as.startTs && x.ts <= end).reduce((a, x) => a + x.qty * x.unitPrice, 0);
        const gain = (+v.money || 0) - as.startMoney + spent, hrs = (end - as.startTs) / L.MS_H;
        el.querySelector('#pg').innerHTML = `<span class="${gain >= 0 ? 'pos' : 'neg'}">${gain >= 0 ? '+' : ''}${M(gain, currency)}</span>`;
        el.querySelector('#pb').textContent = spent ? '−' + M(spent, currency) : '–';
        el.querySelector('#ph').textContent = hrs > 0.01 ? M(gain / hrs, currency) + ' / h' : '–';
      },
      onOk: (v) => {
        if (v.money === '') return false;
        act(() => { as.endTs = Math.max(as.startTs + 1000, tsFrom(v.ts)); as.endMoney = Math.round(+v.money); }, 'Session gespeichert ✓');
        const st2 = L.sessionStats(p, as, Date.now(), currency), oth = L.doneSessions(p, currency).filter((x) => x !== as).map((x) => L.sessionStats(p, x, Date.now(), currency)).filter((x) => x.perHour != null);
        if (window.Pip) Pip.react('sessionEnd', { gain: st2.gain, perHour: st2.perHour, avg: oth.length ? oth.reduce((q, x) => q + x.perHour, 0) / oth.length : null });
      },
    });
  }
  function dlgSession(edit) {
    const p = P(), s = edit || { startTs: now - 3600000, endTs: now, startMoney: L.currentMoney(p) || 0, endMoney: '' };
    modal({
      title: edit ? 'Session bearbeiten' : '＋ Session nachtragen',
      body: field('Währung', `<select name="currency">${currencyOptions(s.currency || 'Bucks')}</select>`) +
        `<div class="two">${field('Start', dtl('st', s.startTs))}${field('Ende', s.endTs != null ? dtl('en', s.endTs) : '<div class="hint">läuft noch</div>')}</div>
        <div class="two">${field('Geld am Start', num('sm', s.startMoney))}${field('Geld am Ende', s.endTs != null || !edit ? num('em', s.endMoney) : '<div class="hint">–</div>')}</div>
        ${field('Notiz', `<input type="text" name="note" value="${esc(s.note || '')}" placeholder="optional">`)}
        ${edit && s.endUnknown ? '<div class="hint">Die Endzeit war unbekannt – trag sie ein, dann zählt die Session auch bei „Pro Stunde“.</div>' : ''}`,
      extraBtn: edit ? '<button class="btn bad" id="mdel">Löschen</button>' : '',
      onOpen: (el) => { const d = el.querySelector('#mdel'); if (d) d.onclick = () => { if (confirm('Session wirklich löschen?')) { act(() => { p.sessions.splice(p.sessions.indexOf(edit), 1); }, 'Session gelöscht'); closeModal(); } }; },
      onOk: (v) => {
        const st = L.fromInputDT(v.st);
        const o = { startTs: st, startMoney: Math.round(+v.sm || 0), note: v.note, currency: L.normalizeCurrency(v.currency) };
        if (v.en !== undefined) { let en = L.fromInputDT(v.en); if (en <= st) en += L.MS_D; o.endTs = en; o.endMoney = v.em === '' ? null : Math.round(+v.em); if (edit) o.endUnknown = false; }
        if (!edit && o.endMoney == null) return alert('Bitte Geld am Ende eintragen (oder „Session starten“ benutzen).') || false;
        act(() => { if (edit) Object.assign(edit, o); else p.sessions.push({ id: L.uid(), points: [], ...o }); }, 'Session gespeichert');
      },
    });
  }
  function dlgPet(edit) {
    const pet = edit || { name: '', emoji: '🐾', source: 'shop', price: 10000, boxId: S.boxes[0] && S.boxes[0].id, chance: 0.05, rarity: 'Uncommon' };
    const catalogPets = (window.PET_CATALOG || []).filter((item) => item.kind === 'pet');
    modal({
      title: edit ? 'Pet bearbeiten' : '＋ Neues Pet',
      body: `<div class="two">${field('Name / Katalog', `<input type="text" name="name" list="targetPetCatalog" value="${esc(pet.name)}"><datalist id="targetPetCatalog">${catalogPets.map((item) => `<option value="${esc(item.name)}">`).join('')}</datalist>`)}${field('Emoji', `<input type="text" name="emoji" value="${esc(pet.emoji)}">`)}</div>
        ${field('Woher?', `<select name="source"><option value="shop" ${pet.source === 'shop' ? 'selected' : ''}>Kaufbar mit Geld</option>${S.boxes.length ? `<option value="box" ${pet.source === 'box' ? 'selected' : ''}>Nur aus Box / Egg</option>` : ''}</select>`)}
        <div id="f_shop">${field('Preis', num('price', pet.price || ''))}</div>
        <div id="f_box">${field('Box', `<select name="boxId">${S.boxes.map((b) => `<option value="${esc(b.id)}" ${pet.boxId === b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select>`)}
          <div class="two">${field('Chance (%)', num('chance', Math.round((pet.chance || 0) * 1000) / 10, 'step="0.1"'))}${field('Seltenheit', `<select name="rarity">${Object.keys(RARITY).map((r) => `<option ${pet.rarity === r ? 'selected' : ''}>${r}</option>`).join('')}</select>`)}</div></div>`,
      extraBtn: edit ? '<button class="btn bad" id="mdel">Löschen</button>' : '',
      onInput: (v, el) => { el.querySelector('#f_shop').style.display = v.source === 'shop' ? '' : 'none'; el.querySelector('#f_box').style.display = v.source === 'box' ? '' : 'none'; },
      onOpen: (el) => { const d = el.querySelector('#mdel'); if (d) d.onclick = () => { if (confirm('Pet für alle Profile löschen?')) { act(() => { S.pets.splice(S.pets.indexOf(edit), 1); }, 'Pet gelöscht'); closeModal(); } }; },
      onOk: (v) => {
        if (!v.name.trim()) return false;
        const o = { name: v.name.trim(), emoji: v.emoji || '🐾', source: v.source };
        if (v.source === 'shop') Object.assign(o, { price: +v.price || 0, boxId: null, chance: null, rarity: null });
        else Object.assign(o, { price: null, boxId: v.boxId, chance: (+v.chance || 0) / 100, rarity: v.rarity });
        act(() => { if (edit) Object.assign(edit, o); else S.pets.push({ id: L.uid(), ...o }); }, 'Pet gespeichert');
      },
    });
  }
  function dlgStock(pet) {
    const p = P(), need = L.needOf(S, p, pet);
    modal({
      title: `${esc(pet.emoji)} ${esc(pet.name)}`,
      body: `<div class="two">${field('Bestand (ohne Käufe)', num('stock', p.stock[pet.id] || 0, 'min="0" step="1"'), 'Pets, die du schon vor dem Tracking hattest.')}${field('Ziel (Stück)', num('need', need, 'min="0" step="1"'), 'Standard: ' + S.settings.target)}</div>
        <div class="hint">Insgesamt hast du: <b>${L.have(p, pet.id)}</b> (Bestand + Käufe + Drops).</div>`,
      onOk: (v) => act(() => { p.stock[pet.id] = Math.max(0, Math.round(+v.stock || 0)); p.needs[pet.id] = Math.max(0, Math.round(+v.need)); }, 'Gespeichert'),
    });
  }
  function dlgContainer(edit) {
    const b = edit || { name: '', kind: 'egg', price: 1000, emoji: '🥚' };
    modal({
      title: edit ? 'Egg / Box bearbeiten' : '＋ Neues Egg oder neue Box',
      body: `<div class="two">${field('Name', `<input type="text" name="name" value="${esc(b.name)}" placeholder="z. B. Royal Egg">`)}${field('Art', `<select name="kind"><option value="egg" ${b.kind === 'egg' ? 'selected' : ''}>🥚 Egg</option><option value="box" ${b.kind === 'box' ? 'selected' : ''}>🎁 Box</option></select>`)}</div>
        <div class="two">${field('Preis pro Stück', num('price', b.price, 'min="0"'))}${field('Emoji', `<input type="text" name="emoji" value="${esc(b.emoji)}">`)}</div>
        <div class="hint">${T('Welche Pets drin stecken und mit welcher Chance, legst du beim jeweiligen Pet fest („Nur aus Box/Egg“).', 'Which pets can come out and with what chance is set on each pet („Only from box/egg“).')}</div>`,
      extraBtn: edit ? '<button class="btn bad" id="mdel">Löschen</button>' : '',
      onOpen: (el) => { const d = el.querySelector('#mdel'); if (d) d.onclick = () => { if (confirm('Dieses Egg / diese Box löschen? Zugehörige Pets werden zu normalen Pets.')) { act(() => { S.boxes.splice(S.boxes.indexOf(edit), 1); for (const pt of S.pets) if (pt.boxId === edit.id) { pt.source = 'shop'; pt.boxId = null; pt.price = pt.price || 0; } }, 'Gelöscht'); closeModal(); } }; },
      onOk: (v) => {
        if (!v.name.trim()) return false;
        const o = { name: v.name.trim(), kind: v.kind, price: +v.price || 0, emoji: v.emoji || (v.kind === 'egg' ? '🥚' : '🎁') };
        act(() => { if (edit) Object.assign(edit, o); else S.boxes.push({ id: L.uid(), ...o }); }, 'Gespeichert');
      },
    });
  }
  function dlgBoxEdit(box) { dlgContainer(box); }
  function dlgBoxEditOld(box) {
    modal({
      title: '🎁 Box bearbeiten',
      body: field('Name', `<input type="text" name="name" value="${esc(box.name)}">`) + field('Preis pro Box', num('price', box.price, 'min="0"')),
      onOk: (v) => act(() => { box.name = v.name || box.name; box.price = +v.price || 0; for (const P_ of S.profiles) for (const pu of P_.purchases) if (pu.item === 'box:' + box.id && false) pu.unitPrice = box.price; }, 'Box gespeichert'),
    });
  }
  function dlgSessionDetail(sid) {
    const p = P(), s = p.sessions.find((x) => x.id === sid); if (!s) return;
    const currency = L.normalizeCurrency(s.currency), st = L.sessionStats(p, s, now, currency), done = L.doneSessions(p, currency).map((x) => L.sessionStats(p, x, now, currency));
    const rank = st.perHour != null ? done.filter((d) => d.perHour != null && d.perHour > st.perHour).length + 1 : null;
    const sessionPoints = (s.points || []).filter((point) => L.normalizeCurrency(point.currency || s.currency) === currency);
    const steps = st.gain != null ? [
      { label: 'Start', value: s.startMoney, total: true, text: K(s.startMoney, currency), color: '#6f7bb8', tip: 'Start: ' + M(s.startMoney, currency) },
      { label: 'Verdient', value: st.gain, text: (st.gain >= 0 ? '+' : '') + K(st.gain, currency), color: st.gain >= 0 ? '#38e3a0' : '#ff5d7a', tip: 'Verdient: ' + M(st.gain, currency) },
      { label: 'Käufe', value: -st.spent, text: st.spent ? '−' + K(st.spent, currency) : '–', color: '#ffb33d', tip: 'Käufe: ' + M(st.spent, currency) },
      { label: 'Ende', value: st.endMoney, total: true, text: K(st.endMoney, currency), color: '#4da3ff', tip: 'Ende: ' + M(st.endMoney, currency) }] : null;
    const pts = (currency === L.normalizeCurrency(s.currency) ? [[s.startTs, s.startMoney, 'Start: ' + M(s.startMoney, currency)]] : [])
      .concat(sessionPoints.map((x) => [x.ts, x.money, `${L.fmtTime(x.ts)}: ${M(x.money, currency)}`]));
    if (currency === L.normalizeCurrency(s.currency) && s.endTs != null && s.endMoney != null && !s.endUnknown) pts.push([s.endTs, s.endMoney, `Ende: ${M(s.endMoney, currency)}`]);
    const marks = st.buys.map((b) => { const y = interp(pts, b.ts); return { x: b.ts, y, color: '#ffb33d', tip: `${esc(L.itemEmoji(S, b.item))} ${b.qty}× ${esc(L.itemName(S, b.item))}\n−${M(b.qty * b.unitPrice, currency)} · ${L.fmtTime(b.ts)}` }; });
    modal({
      title: `Session ${L.fmtDay(s.startTs)}`, wide: true, noFooter: true,
      body: `<div class="row wrap" style="gap:8px;margin-bottom:10px"><span class="chip">${L.fmtTime(s.startTs)} – ${s.endTs != null && !s.endUnknown ? L.fmtTime(s.endTs) : '?'}</span><span class="chip">⏱ ${L.dur(st.dur)}</span>${rank ? `<span class="chip vio">#${rank} von ${done.filter((d) => d.perHour != null).length} bei € pro Stunde</span>` : ''}${s.endUnknown ? '<span class="chip warn">Endzeit fehlt</span>' : ''}</div>
        <div class="grid g3" style="margin-bottom:12px"><div class="card kpi"><h3>Verdient</h3><div class="v ${st.gain >= 0 ? 'pos' : 'neg'}">${st.gain == null ? '–' : (st.gain >= 0 ? '+' : '') + M(st.gain, currency)}</div></div>
          <div class="card kpi"><h3>Pro Stunde</h3><div class="v">${st.perHour != null ? K(st.perHour, currency) : '–'}</div></div><div class="card kpi"><h3>Käufe</h3><div class="v warn">${st.spent ? '−' + K(st.spent, currency) : '–'}</div></div></div>
        ${steps ? `<div class="grid g2" style="margin-bottom:0"><div class="card"><h3>Wasserfall</h3>${C.waterfall(steps, { w: 520, h: 230 })}</div>
        <div class="card"><h3>Geld-Kurve</h3>${C.line({ w: 520, h: 230, pad: { l: 54 }, series: [{ color: p.color, area: true, glow: true, pts, dots: true }], markers: marks, yFmt: (v) => L.compact(v), x0: s.startTs, x1: Math.max(s.endTs || now, s.startTs + 600000), y0: Math.max(0, Math.min(...pts.map((x) => x[1])) * 0.9) })}${(s.points || []).length ? '' : '<div class="hint">Tipp: Mit „Geld aktualisieren“ während der Session bekommst du hier eine genauere Kurve.</div>'}</div></div>` : '<div class="empty">Session läuft noch…</div>'}
        <div class="card" style="margin-top:14px"><h3>Käufe in dieser Session (${esc(currency)})</h3>${st.buys.length ? `<div class="list">${st.buys.map((b) => `<div class="it"><span class="em">${esc(L.itemEmoji(S, b.item))}</span><div class="tx"><b>${b.qty}× ${esc(L.itemName(S, b.item))}</b><span>${L.fmtTime(b.ts)}</span></div><b class="warn">−${M(b.qty * b.unitPrice, currency)}</b></div>`).join('')}</div>` : '<div class="hint">Keine Käufe in dieser Session.</div>'}</div>
        <div class="row" style="margin-top:14px;justify-content:flex-end"><button class="btn" data-act="editSession" data-id="${esc(s.id)}">✏️ Bearbeiten</button></div>`,
    });
  }
  function interp(pts, t) {
    if (!pts.length) return 0; if (t <= pts[0][0]) return pts[0][1]; const last = pts[pts.length - 1]; if (t >= last[0]) return last[1];
    for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) { const a = pts[i - 1], b = pts[i]; return a[1] + ((t - a[0]) / (b[0] - a[0] || 1)) * (b[1] - a[1]); }
    return last[1];
  }

  window.__app = { get S() { return S; }, get info() { return info; }, T, dlgContainer, features: () => P().features || {}, L, C, act, modal, dlgPurchase, dlgBox, dlgMoney, dlgStartSession, dlgEndSession, dlgSession, dlgPet, dlgStock, dlgBoxEdit, dlgSessionDetail, dlgDrop, doUndo, toast, ui, petColor, M, K, P, cur, hpd, interp, load, save, setAccent, RARITY, setRoute: (r) => { route = r; }, getRoute: () => route, setNow: () => { now = Date.now(); }, getNow: () => now, getMode: () => mode, getRecoveryError: () => recoveryError, clearRecoveryError: () => { recoveryError = ''; }, validateImport, setS: (s) => { S = s; }, undoLen: () => undo.length };
})();
