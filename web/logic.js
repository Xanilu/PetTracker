/* PetTracker – Rechenlogik (rein, ohne DOM) */
(function (root) {
  const MS_H = 3600000, MS_D = 86400000;
  const L = {};
  L.MS_H = MS_H; L.MS_D = MS_D;
  L.uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);

  // ---------- Formatierung ----------
  L.locale = 'de-DE';
  L.units = { mio: 'Mio' };
  let nf, nf1, nf2;
  L.setLocale = (loc) => {
    L.locale = loc; L.units.mio = loc.startsWith('de') ? 'Mio' : 'M';
    nf = new Intl.NumberFormat(loc, { maximumFractionDigits: 0 });
    nf1 = new Intl.NumberFormat(loc, { maximumFractionDigits: 1 });
    nf2 = new Intl.NumberFormat(loc, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };
  L.setLocale('de-DE');
  L.num = (n) => nf.format(Math.round(n));
  L.num1 = (n) => nf1.format(n);
  const currencyUnit = (cur) => !cur || String(cur).toLowerCase() === 'bucks' ? '$' : cur;
  L.money = (n, cur) => (n < 0 ? '−' : '') + nf.format(Math.abs(Math.round(n))) + ' ' + currencyUnit(cur);
  L.compact = (n, cur) => {
    const a = Math.abs(n), s = n < 0 ? '−' : '';
    let t;
    if (a >= 1e6) t = nf2.format(a / 1e6).replace(/[.,]00$/, '') + ' ' + L.units.mio;
    else if (a >= 1e4) t = nf.format(a / 1e3) + 'k';
    else if (a >= 1e3) t = nf1.format(a / 1e3) + 'k';
    else t = nf.format(a);
    return s + t + (cur ? ' ' + currencyUnit(cur) : '');
  };
  L.dur = (ms) => {
    if (ms == null || !isFinite(ms)) return '–';
    const m = Math.round(ms / 60000), h = Math.floor(m / 60), mm = m % 60;
    return h > 0 ? `${h}:${String(mm).padStart(2, '0')} h` : `${mm} min`;
  };
  L.pad = (n) => String(n).padStart(2, '0');
  L.dateKey = (ts) => { const d = new Date(ts); return `${d.getFullYear()}-${L.pad(d.getMonth() + 1)}-${L.pad(d.getDate())}`; };
  L.fmtDay = (ts) => new Date(ts).toLocaleDateString(L.locale, { weekday: 'short', day: '2-digit', month: '2-digit' });
  L.fmtDate = (ts) => new Date(ts).toLocaleDateString(L.locale, { day: '2-digit', month: '2-digit', year: 'numeric' });
  L.fmtTime = (ts) => new Date(ts).toLocaleTimeString(L.locale, { hour: '2-digit', minute: '2-digit' });
  L.fmtDT = (ts) => `${L.fmtDate(ts)} ${L.fmtTime(ts)}`;
  L.toInputDT = (ts) => { const d = new Date(ts); return `${d.getFullYear()}-${L.pad(d.getMonth() + 1)}-${L.pad(d.getDate())}T${L.pad(d.getHours())}:${L.pad(d.getMinutes())}`; };
  L.fromInputDT = (s) => new Date(s).getTime();

  // ---------- Zugriffe ----------
  L.profile = (S, id) => S.profiles.find((p) => p.id === (id || S.activeProfile)) || S.profiles[0];
  L.pet = (S, id) => S.pets.find((p) => p.id === id);
  L.box = (S, id) => S.boxes.find((b) => b.id === id);
  L.needOf = (S, P, pet) => (P.needs && P.needs[pet.id] != null ? P.needs[pet.id] : S.settings.target);
  L.have = (P, petId) => {
    let n = (P.stock && P.stock[petId]) || 0;
    for (const p of P.purchases) if (p.item === petId) n += p.qty;
    for (const d of P.drops) if (d.petId === petId) n += d.qty;
    return n;
  };
  L.itemPrice = (S, item) => {
    if (item.startsWith('other:')) return 0;
    if (item.startsWith('box:')) { const b = L.box(S, item.slice(4)); return b ? b.price : 0; }
    if (item.startsWith('event-box:')) {
      const [, eventId, boxId] = item.split(':');
      const event = L.event(S, eventId), box = event && (event.boxes || []).find((x) => x.id === boxId);
      return box ? box.price : 0;
    }
    if (item.startsWith('event:')) {
      const [, eventId, petId] = item.split(':');
      const event = L.event(S, eventId), pet = event && event.pets.find((x) => x.id === petId);
      return pet && pet.price != null ? pet.price : 0;
    }
    const p = L.pet(S, item); return p && p.price != null ? p.price : 0;
  };
  L.itemName = (S, item) => {
    if (item.startsWith('other:')) return item.slice(6) || '?';
    if (item.startsWith('box:')) { const b = L.box(S, item.slice(4)); return b ? b.name : 'Box'; }
    if (item.startsWith('event-box:')) {
      const [, eventId, boxId] = item.split(':');
      const event = L.event(S, eventId), box = event && (event.boxes || []).find((x) => x.id === boxId);
      return box ? box.name : 'Event-Box';
    }
    if (item.startsWith('event:')) {
      const [, eventId, petId] = item.split(':');
      const event = L.event(S, eventId), pet = event && event.pets.find((x) => x.id === petId);
      return pet ? pet.name : item;
    }
    const p = L.pet(S, item); return p ? p.name : item;
  };
  L.itemEmoji = (S, item) => {
    if (item.startsWith('other:')) return '🛍️';
    if (item.startsWith('box:')) return (L.box(S, item.slice(4)) || {}).emoji || '🎁';
    if (item.startsWith('event-box:')) {
      const [, eventId, boxId] = item.split(':');
      const event = L.event(S, eventId), box = event && (event.boxes || []).find((x) => x.id === boxId);
      return box ? box.emoji || '🎁' : '🎁';
    }
    if (item.startsWith('event:')) {
      const [, eventId, petId] = item.split(':');
      const event = L.event(S, eventId), pet = event && event.pets.find((x) => x.id === petId);
      return pet ? pet.emoji : '🐾';
    }
    return (L.pet(S, item) || {}).emoji || '🐾';
  };

  // ---------- Geld (Checkpoint-Modell) ----------
  // Geld jetzt = letzter bekannter Kontostand − alle Käufe danach
  L.normalizeCurrency = (value) => {
    const currency = String(value || 'Bucks').trim().slice(0, 32);
    if (!currency || currency === '$' || currency.toLowerCase() === 'bucks') return 'Bucks';
    if (currency.toLowerCase() === 'gingerbread') return 'Gingerbread';
    return currency;
  };
  const recordCurrency = (record, fallback) => L.normalizeCurrency(record.currency || fallback || 'Bucks');
  L.checkpoints = (P, currency = 'Bucks') => {
    currency = L.normalizeCurrency(currency);
    const cps = [];
    for (const s of P.sessions) {
      const sessionCurrency = recordCurrency(s);
      if (sessionCurrency === currency) {
        cps.push({ ts: s.startTs, money: s.startMoney, kind: 'start', sid: s.id });
        if (s.endMoney != null && s.endTs != null) cps.push({ ts: s.endTs, money: s.endMoney, kind: 'end', sid: s.id });
      }
      for (const pt of s.points || []) {
        if (recordCurrency(pt, sessionCurrency) === currency) cps.push({ ts: pt.ts, money: pt.money, kind: 'update', sid: s.id });
      }
    }
    for (const m of P.manualMoney || []) {
      if (recordCurrency(m) === currency) cps.push({ ts: m.ts, money: m.money, kind: 'manual' });
    }
    if (currency === 'Bucks' && P.startMoney != null) cps.push({ ts: (P.sessions[0] ? P.sessions[0].startTs : 0) - 1, money: P.startMoney, kind: 'base' });
    cps.sort((a, b) => a.ts - b.ts);
    return cps;
  };
  L.lastCheckpoint = (P, currency = 'Bucks') => { const c = L.checkpoints(P, currency); return c.length ? c[c.length - 1] : null; };
  L.currentMoney = (P, currency = 'Bucks') => {
    currency = L.normalizeCurrency(currency);
    const cp = L.lastCheckpoint(P, currency);
    if (!cp) return null;
    let m = cp.money;
    for (const p of P.purchases) if (recordCurrency(p) === currency && p.ts > cp.ts) m -= p.qty * p.unitPrice;
    return m;
  };
  L.activeSession = (P) => P.sessions.find((s) => s.endTs == null) || null;

  // ---------- Sessions ----------
  L.sessionStats = (P, s, now, currency = s.currency || 'Bucks') => {
    currency = L.normalizeCurrency(currency);
    const active = s.endTs == null;
    const end = active ? now : s.endTs;
    const sessionCurrency = recordCurrency(s);
    const ownCurrency = sessionCurrency === currency;
    const pts = (s.points || []).filter((point) => recordCurrency(point, sessionCurrency) === currency).slice().sort((a, b) => a.ts - b.ts);
    const startTs = ownCurrency ? s.startTs : (pts[0] ? pts[0].ts : s.startTs);
    const startMoney = ownCurrency ? s.startMoney : (pts[0] ? pts[0].money : null);
    // Ein Kauf genau zum Start gehört zur Vorgänger-Session, wenn die genau dort endet – sonst zu dieser.
    const touching = ownCurrency && P.sessions.some((o) => o !== s && o.endTs === s.startTs);
    const buys = P.purchases.filter((p) => recordCurrency(p) === currency &&
      (p.ts > startTs || (p.ts === startTs && !touching)) && p.ts <= end);
    const spent = buys.reduce((a, p) => a + p.qty * p.unitPrice, 0);
    let endMoney = ownCurrency && !active ? s.endMoney : null;
    if (pts.length && (active || !ownCurrency)) endMoney = pts[pts.length - 1].money;
    const gain = endMoney != null && startMoney != null ? endMoney - startMoney + spent : null;
    const dur = s.endUnknown && ownCurrency ? null : end - startTs;
    const perHour = gain != null && dur && dur > 60000 ? gain / (dur / MS_H) : null;
    return { active, buys, spent, gain, dur, perHour, endMoney, end, currency };
  };
  L.doneSessions = (P, currency = 'Bucks') => P.sessions.filter((s) => {
    if (s.endTs == null) return false;
    return L.sessionStats(P, s, s.endTs, currency).gain != null;
  }).sort((a, b) => a.startTs - b.startTs);

  L.income = (P, now, currency = 'Bucks') => {
    const ss = L.doneSessions(P, currency).map((s) => ({ s, st: L.sessionStats(P, s, now, currency) }));
    let gain = 0, hours = 0;
    const days = {};
    for (const { s, st } of ss) {
      gain += st.gain;
      const k = L.dateKey(s.startTs);
      days[k] = days[k] || { key: k, ts: s.startTs, gain: 0, hours: 0, n: 0 };
      days[k].gain += st.gain; days[k].n++;
      if (st.dur) { hours += st.dur / MS_H; days[k].hours += st.dur / MS_H; }
    }
    const dayList = Object.values(days).sort((a, b) => a.ts - b.ts);
    const knownGain = ss.filter((x) => x.st.dur).reduce((a, x) => a + x.st.gain, 0);
    const perHour = hours > 0 ? knownGain / hours : 0;
    const activeDays = dayList.length;
    return {
      sessions: ss, gain, hours, perHour, days: dayList, activeDays,
      perActiveDay: activeDays ? gain / activeDays : 0,
      hoursPerActiveDay: activeDays ? hours / activeDays : 0,
    };
  };

  // Durchschnitt Euro/Stunde je Tageszeit (Gewinn gleichmäßig über die Dauer verteilt)
  L.hourOfDay = (P, now, currency = 'Bucks') => {
    const sum = Array(24).fill(0), hrs = Array(24).fill(0);
    for (const s of L.doneSessions(P, currency)) {
      const st = L.sessionStats(P, s, now, currency);
      if (!st.dur || st.dur < 60000 || st.gain == null) continue;
      const rate = st.gain / (st.dur / MS_H);
      let t = s.startTs;
      while (t < s.endTs) {
        const d = new Date(t); const next = Math.min(s.endTs, new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + 1).getTime());
        const h = (next - t) / MS_H;
        sum[d.getHours()] += rate * h; hrs[d.getHours()] += h; t = next;
      }
    }
    return sum.map((v, i) => ({ hour: i, rate: hrs[i] > 0 ? v / hrs[i] : null, hours: hrs[i] }));
  };

  // ---------- Wahrscheinlichkeiten (Boxen) ----------
  function poisSf(k, lam) { // P(X >= k)
    if (k <= 0) return 1;
    if (lam <= 0) return 0;
    let term = Math.exp(-lam), sum = term;
    for (let j = 1; j < k; j++) { term *= lam / j; sum += term; }
    return Math.max(0, Math.min(1, 1 - sum));
  }
  L.poisSf = poisSf;
  // P(Bin(n, p) >= k) – exakt, ohne Näherung
  function binSf(k, n, p) {
    if (k <= 0) return 1;
    if (n < k) return 0;
    if (p >= 1) return 1;
    if (p <= 0) return 0;
    const q = 1 - p, r = p / q;
    let term = Math.exp(n * Math.log1p(-p)), sum = term;
    for (let j = 0; j < k - 1; j++) { term *= ((n - j) / (j + 1)) * r; sum += term; }
    return Math.max(0, Math.min(1, 1 - sum));
  }
  L.binSf = binSf;
  // Chance, mit N Öffnungen alle Ziele zu erreichen (Näherung: die Pets werden einzeln betrachtet)
  L.jointProb = (N, items) => items.reduce((a, it) => a * binSf(it.k, Math.floor(N), it.p), 1);
  // Erwartete Anzahl Öffnungen (exakt über den Poisson-Trick)
  L.expBoxes = (items) => {
    items = items.filter((i) => i.k > 0);
    if (!items.length) return 0;
    const base = Math.max(...items.map((i) => i.k / i.p));
    const T = base * 2 + 12 * Math.sqrt(base) + 60, steps = 3000, h = T / steps;
    let area = 0;
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) * h;
      area += (1 - items.reduce((a, it) => a * poisSf(it.k, it.p * t), 1)) * h;
    }
    return area;
  };
  // Kleinste Anzahl Öffnungen, mit der die Chance mindestens conf beträgt
  L.boxesForConf = (items, conf) => {
    items = items.filter((i) => i.k > 0);
    if (!items.length) return 0;
    let lo = 0, hi = Math.ceil(Math.max(...items.map((i) => i.k / i.p)) * 3 + 100);
    while (L.jointProb(hi, items) < conf) hi *= 2;
    while (hi - lo > 1) { const mid = Math.floor((lo + hi) / 2); if (L.jointProb(mid, items) >= conf) hi = mid; else lo = mid; }
    return hi;
  };
  L.boxesForConfSingle = (k, p, conf) => L.boxesForConf([{ k, p }], conf);

  // ---------- Pets & Kosten ----------
  L.standardPets = (S) => {
    const eventPetIds = new Set();
    for (const event of S.events || []) for (const pet of event.pets || []) eventPetIds.add(pet.id);
    return (S.pets || []).filter((pet) => !eventPetIds.has(pet.id));
  };
  L.petRows = (S, P) => L.standardPets(S).map((pet) => {
    const need = L.needOf(S, P, pet), have = L.have(P, pet.id), missing = Math.max(0, need - have);
    const box = pet.source === 'box' ? L.box(S, pet.boxId) : null;
    const unit = pet.source === 'box' ? (box && pet.chance ? box.price / pet.chance : 0) : pet.price || 0;
    return { pet, need, have, missing, unit, cost: pet.source === 'box' ? null : missing * unit, box };
  });

  L.boxGroups = (S, P) => {
    const out = [];
    for (const b of S.boxes) {
      const rows = L.petRows(S, P).filter((r) => r.pet.source === 'box' && r.pet.boxId === b.id);
      if (!rows.length) continue;
      const items = rows.filter((r) => r.missing > 0 && r.pet.chance > 0).map((r) => ({ k: r.missing, p: r.pet.chance, row: r }));
      const exp = L.expBoxes(items), conf = L.boxesForConf(items, S.settings.confidence);
      const bought = P.purchases.filter((p) => p.item === 'box:' + b.id && recordCurrency(p) === 'Bucks').reduce((a, p) => a + p.qty, 0);
      out.push({ box: b, rows, items, exp, conf, expCost: Math.ceil(exp) * b.price, confCost: conf * b.price, bought });
    }
    return out;
  };

  L.totals = (S, P) => {
    const rows = L.petRows(S, P);
    const shopCost = rows.filter((r) => r.pet.source === 'shop').reduce((a, r) => a + r.cost, 0);
    const groups = L.boxGroups(S, P);
    const boxExp = groups.reduce((a, g) => a + g.expCost, 0), boxConf = groups.reduce((a, g) => a + g.confCost, 0);
    const boxCost = S.settings.risk === 'safe' ? boxConf : boxExp;
    const needTotal = rows.reduce((a, r) => a + r.need, 0);
    const missTotal = rows.reduce((a, r) => a + r.missing, 0);
    const money = L.currentMoney(P);
    const remaining = shopCost + boxCost;
    return { rows, groups, shopCost, boxExp, boxConf, boxCost, remaining, needTotal, missTotal,
      progress: needTotal ? 1 - missTotal / needTotal : 1, money, stillNeeded: Math.max(0, remaining - (money || 0)) };
  };

  // ---------- Event & Planer ----------
  L.event = (S, id) => (S.events || []).find((event) => event.id === id) || null;
  L.activeEvent = (S, id) => {
    const events = S.events || [];
    return events.find((event) => event.id === id && !event.archived) || events.find((event) => !event.archived) || null;
  };
  L.eventEndTsFromDate = (date) => {
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    const [y, m, d] = date.split('-').map(Number);
    const check = new Date(Date.UTC(y, m - 1, d));
    if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return null;
    return new Date(y, m - 1, d, 23, 59, 0).getTime();
  };
  L.eventEndTs = (S, eventId) => {
    const event = L.activeEvent(S, eventId);
    return L.eventEndTsFromDate(event && event.ends);
  };
  L.daysLeft = (S, now, eventId) => { const e = L.eventEndTs(S, eventId); return e == null ? null : Math.max(0, (e - now) / MS_D); };

  L.plan = (S, P, now, hoursPerDay, bonusOn, eventId) => {
    const T = L.totals(S, P), inc = L.income(P, now);
    const bonus = bonusOn ? 1 + (S.settings.bonusPct || 25) / 100 : 1;
    const rate = inc.perHour * bonus;
    const dlRaw = L.daysLeft(S, now, eventId), dl = dlRaw == null ? 0 : dlRaw;
    const money = T.money || 0;
    const future = rate * hoursPerDay * dl;
    const budget = money + future;
    const reqPerDay = dl > 0 ? Math.max(0, T.remaining - money) / dl : Math.max(0, T.remaining - money);
    const reqHours = rate > 0 ? reqPerDay / rate : null;
    // Zuteilung: erst Shop-Pets, dann Boxen
    let rest = Math.max(0, budget - T.shopCost);
    const shopDone = budget >= T.shopCost;
    const boxes = T.groups.map((g) => {
      const n = Math.floor(rest / g.box.price); rest -= n * g.box.price;
      const drops = g.items.map((it) => ({ row: it.row, exp: Math.min(it.k, n * it.p), full: n * it.p >= it.k }));
      return { g, n, drops, prob: g.items.length ? L.jointProb(n, g.items) : 1, shortBy: Math.max(0, g.expCost - n * g.box.price) };
    });
    return { T, inc, rate, dl, noEvent: dlRaw == null, money, future, budget, reqPerDay, reqHours, shopDone, boxes,
      projectedPct: T.remaining > 0 ? Math.min(1, budget / T.remaining) : 1 };
  };

  const EVENT_ID = /^[A-Za-z0-9_-]{1,64}$/;
  const EVENT_CURRENCY = /^[A-Za-z][A-Za-z0-9 -]{0,31}$/;
  const safeText = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max && !/[\u0000-\u001f]/.test(value);
  const validEventDate = (value) => {
    if (value === '') return true;
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split('-').map(Number), date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  };
  L.validateEvent = (event) => {
    const allowed = ['id', 'name', 'currency', 'ends', 'version', 'pets', 'boxes', 'checklist', 'archived', 'presetId', 'official'];
    if (!event || typeof event !== 'object' || Array.isArray(event) || Object.keys(event).some((key) => !allowed.includes(key)) ||
      !safeText(event.id, 64) || !EVENT_ID.test(event.id) || !safeText(event.name, 100) ||
      !safeText(event.currency, 32) || !EVENT_CURRENCY.test(event.currency) ||
      (event.ends != null && typeof event.ends !== 'string') || !validEventDate(event.ends || '') ||
      (event.version != null && (!Number.isSafeInteger(event.version) || event.version < 1)) ||
      !Array.isArray(event.pets) || event.pets.length > 500 ||
      (event.boxes != null && (!Array.isArray(event.boxes) || event.boxes.length > 100)) ||
      (event.checklist != null && (!Array.isArray(event.checklist) || event.checklist.length > 100)) ||
      (event.archived != null && typeof event.archived !== 'boolean') ||
      (event.presetId != null && (!safeText(event.presetId, 64) || !EVENT_ID.test(event.presetId))) ||
      (event.official != null && typeof event.official !== 'boolean')) {
      throw new Error('Ungültiges Event-Format');
    }
    const boxIds = new Set();
    for (const box of event.boxes || []) {
      if (!box || typeof box !== 'object' || Array.isArray(box) ||
        Object.keys(box).some((key) => !['id', 'name', 'emoji', 'price'].includes(key)) ||
        !safeText(box.id, 64) || !EVENT_ID.test(box.id) || boxIds.has(box.id) ||
        !safeText(box.name, 100) || (box.emoji != null && (typeof box.emoji !== 'string' || box.emoji.length > 24)) ||
        !Number.isSafeInteger(box.price) || box.price < 0) {
        throw new Error('Event enthält ungültige Box-Daten');
      }
      boxIds.add(box.id);
    }
    const petIds = new Set();
    for (const pet of event.pets) {
      const petKeys = ['id', 'name', 'emoji', 'price', 'rarity', 'goal', 'source', 'boxId', 'chance'];
      if (!pet || typeof pet !== 'object' || Array.isArray(pet) || Object.keys(pet).some((key) => !petKeys.includes(key)) ||
        !safeText(pet.id, 64) || !EVENT_ID.test(pet.id) || petIds.has(pet.id) ||
        !safeText(pet.name, 100) || (pet.emoji != null && (typeof pet.emoji !== 'string' || pet.emoji.length > 24)) ||
        !Number.isSafeInteger(pet.price) || pet.price < 0 ||
        (pet.rarity != null && (typeof pet.rarity !== 'string' || pet.rarity.length > 32)) ||
        (pet.goal != null && (!Number.isSafeInteger(pet.goal) || pet.goal < 1 || pet.goal > 100000)) ||
        (pet.source != null && pet.source !== 'shop' && pet.source !== 'box') ||
        (pet.source === 'box' && (!boxIds.has(pet.boxId) || !Number.isFinite(pet.chance) || pet.chance <= 0 || pet.chance > 1)) ||
        (pet.source !== 'box' && (pet.boxId != null || pet.chance != null))) {
        throw new Error('Event enthält ungültige Pet-Daten');
      }
      petIds.add(pet.id);
    }
    const checklistIds = new Set();
    for (const item of event.checklist || []) {
      if (!item || typeof item !== 'object' || Array.isArray(item) ||
        Object.keys(item).some((key) => key !== 'id' && key !== 'label') ||
        !safeText(item.id, 64) || !EVENT_ID.test(item.id) || checklistIds.has(item.id) ||
        !safeText(item.label, 120)) {
        throw new Error('Event enthält ungültige Checklisten-Daten');
      }
      checklistIds.add(item.id);
    }
    const validated = JSON.parse(JSON.stringify(event));
    validated.boxes = validated.boxes || [];
    validated.checklist = validated.checklist || [];
    validated.pets = validated.pets.map((pet) => Object.assign({ source: 'shop' }, pet, { source: pet.source || 'shop' }));
    return validated;
  };
  L.newEvent = (name, currency, ends) => ({
    id: L.uid(), name: name.trim(), currency: L.normalizeCurrency(currency), ends: ends || '',
    version: 1, pets: [], boxes: [], checklist: [], archived: false,
  });
  L.mergeEventPreset = (existing, preset) => {
    const next = L.validateEvent(preset);
    if (!existing) return Object.assign(next, { presetId: next.id, official: true, archived: false });
    const oldPets = new Map(existing.pets.map((pet) => [pet.id, pet]));
    const pets = next.pets.map((pet) => {
      const merged = Object.assign({}, oldPets.get(pet.id) || {}, pet);
      if (merged.source !== 'box') { delete merged.boxId; delete merged.chance; }
      return merged;
    });
    for (const pet of existing.pets) if (!pets.some((candidate) => candidate.id === pet.id)) pets.push(Object.assign({}, pet));
    const oldBoxes = new Map((existing.boxes || []).map((box) => [box.id, box]));
    const boxes = (next.boxes || []).map((box) => Object.assign({}, oldBoxes.get(box.id) || {}, box));
    for (const box of existing.boxes || []) if (!boxes.some((candidate) => candidate.id === box.id)) boxes.push(Object.assign({}, box));
    const oldChecklist = new Map((existing.checklist || []).map((item) => [item.id, item]));
    const checklist = next.checklist.map((item) => Object.assign({}, oldChecklist.get(item.id) || {}, item));
    for (const item of existing.checklist || []) if (!checklist.some((candidate) => candidate.id === item.id)) checklist.push(Object.assign({}, item));
    return L.validateEvent(Object.assign({}, existing, next, { pets, boxes, checklist, presetId: next.id, official: true, archived: !!existing.archived }));
  };
  L.eventProgress = (P, eventId) => {
    P.eventProgress = P.eventProgress || {};
    return P.eventProgress[eventId] || (P.eventProgress[eventId] = { goals: {}, stock: {}, checklist: {}, minigames: [] });
  };
  L.eventRows = (event, P) => {
    const progress = L.eventProgress(P, event.id);
    return event.pets.map((pet) => {
      const bought = P.purchases.filter((purchase) => purchase.eventId === event.id && purchase.eventPetId === pet.id)
        .reduce((sum, purchase) => sum + purchase.qty, 0);
      const dropped = P.drops.filter((drop) => drop.eventId === event.id && drop.eventPetId === pet.id)
        .reduce((sum, drop) => sum + drop.qty, 0);
      const need = progress.goals[pet.id] == null ? (pet.goal || 1) : progress.goals[pet.id];
      const have = (progress.stock[pet.id] || 0) + bought + dropped;
      const missing = Math.max(0, need - have), price = pet.price || 0;
      return { pet, need, have, missing, price, unit: pet.source === 'box' ? 0 : price, cost: pet.source === 'box' ? 0 : missing * price, bought, dropped };
    });
  };
  L.eventPlan = (event, P, now, hoursPerDay, settings = {}) => {
    const currency = L.normalizeCurrency(event.currency), rows = L.eventRows(event, P);
    const money = L.currentMoney(P, currency), income = L.income(P, now, currency);
    const rate = income.perHour * (settings.bonus ? 1 + (settings.bonusPct || 25) / 100 : 1), endTs = L.eventEndTsFromDate(event.ends);
    const daysLeft = endTs == null ? null : Math.max(0, (endTs - now) / MS_D);
    const shopCost = rows.reduce((sum, row) => sum + row.cost, 0);
    const groups = (event.boxes || []).map((box) => {
      const boxRows = rows.filter((row) => row.pet.source === 'box' && row.pet.boxId === box.id);
      const items = boxRows.filter((row) => row.missing > 0 && row.pet.chance > 0)
        .map((row) => ({ k: row.missing, p: row.pet.chance, row }));
      const exp = L.expBoxes(items), expected = Math.ceil(exp), conf = L.boxesForConf(items, settings.confidence || 0.9);
      const bought = P.purchases.filter((purchase) => purchase.item === `event-box:${event.id}:${box.id}`)
        .reduce((sum, purchase) => sum + purchase.qty, 0);
      return {
        box, rows: boxRows, items, exp, expected, conf, expCost: expected * box.price, confCost: conf * box.price,
        cost: expected * box.price, bought, eventId: event.id, currency,
      };
    });
    const boxCost = groups.reduce((sum, group) => sum + group.cost, 0);
    const remaining = shopCost + boxCost, current = money || 0;
    const future = rate * hoursPerDay * (daysLeft || 0), budget = current + future;
    const remainingAfterBalance = Math.max(0, remaining - current);
    const needTotal = rows.reduce((sum, row) => sum + row.need, 0), missTotal = rows.reduce((sum, row) => sum + row.missing, 0);
    return {
      rows, groups, shopCost, boxCost, income, inc: income, money, currency, eventId: event.id, rate, endTs, daysLeft, remaining, stillNeeded: remainingAfterBalance,
      needTotal, missTotal, future, budget, requiredHours: rate > 0 ? remainingAfterBalance / rate : null,
      reqPerDay: daysLeft > 0 ? remainingAfterBalance / daysLeft : remainingAfterBalance,
      reqHours: rate > 0 && daysLeft > 0 ? remainingAfterBalance / daysLeft / rate : null,
      progress: needTotal ? 1 - missTotal / needTotal : 1,
    };
  };
  L.addEventDrop = (P, event, petId, qty, ts) => {
    P.drops.push({ id: L.uid(), ts, petId: `event:${event.id}:${petId}`, eventId: event.id, eventPetId: petId, qty });
  };
  L.addMinigameRun = (P, eventId, name, earnings, minutes, ts) => {
    const run = { id: L.uid(), name: name.trim(), earnings, minutes, ts };
    L.eventProgress(P, eventId).minigames.push(run);
    return run;
  };
  L.minigameStats = (P, eventId) => {
    const runs = L.eventProgress(P, eventId).minigames, groups = new Map();
    for (const run of runs) {
      const stat = groups.get(run.name) || { name: run.name, earnings: 0, minutes: 0, rounds: 0 };
      stat.earnings += run.earnings; stat.minutes += run.minutes; stat.rounds++;
      groups.set(run.name, stat);
    }
    return [...groups.values()].map((stat) => Object.assign(stat, { perMinute: stat.minutes ? stat.earnings / stat.minutes : 0 }))
      .sort((a, b) => b.perMinute - a.perMinute);
  };
  L.lastCurrencyDelta = (P, currency) => {
    currency = L.normalizeCurrency(currency);
    let newest = { ts: -Infinity, delta: 0 };
    for (const session of P.sessions) {
      const sessionCurrency = recordCurrency(session), points = [];
      if (sessionCurrency === currency) points.push({ ts: session.startTs, money: session.startMoney });
      points.push(...(session.points || []).filter((point) => recordCurrency(point, sessionCurrency) === currency));
      if (session.endTs != null && session.endMoney != null && sessionCurrency === currency) points.push({ ts: session.endTs, money: session.endMoney });
      points.sort((a, b) => a.ts - b.ts);
      for (let index = 1; index < points.length; index++) {
        const delta = points[index].money - points[index - 1].money;
        if (delta > 0 && points[index].ts >= newest.ts) newest = { ts: points[index].ts, delta };
      }
    }
    return newest.delta;
  };

  // ---------- Inventar ----------
  L.CATS = [['pet', '🐾', 'Pet', 'Pet'], ['egg', '🥚', 'Egg', 'Egg'], ['potion', '🧪', 'Trank', 'Potion'], ['toy', '🧸', 'Spielzeug', 'Toy'], ['vehicle', '🛴', 'Fahrzeug', 'Vehicle'], ['wear', '👒', 'Kleidung', 'Clothing'], ['other', '📦', 'Sonstiges', 'Other']];
  L.catEmoji = (c) => (L.CATS.find((x) => x[0] === c) || L.CATS[6])[1];
  L.invAdd = (P, it) => {
    const key = (x) => [x.cat, x.name.trim().toLowerCase(), x.variant || '', x.rarity || '', x.age || '', x.fly ? 1 : 0, x.ride ? 1 : 0].join('|');
    const ex = P.inventory.find((x) => key(x) === key(it));
    if (ex) { ex.qty += it.qty; return ex; }
    const n = Object.assign({ id: L.uid(), qty: 1, value: null, note: '' }, it); P.inventory.push(n); return n;
  };
  L.invTotals = (P) => {
    const inv = P.inventory || [], sum = (f) => inv.filter(f).reduce((a, x) => a + (x.qty || 0), 0);
    return { items: sum(() => true), pets: sum((x) => x.cat === 'pet'), eggs: sum((x) => x.cat === 'egg'), neon: sum((x) => x.cat === 'pet' && x.variant === 'neon'), mega: sum((x) => x.cat === 'pet' && x.variant === 'mega'),
      value: inv.reduce((a, x) => a + (x.qty || 0) * (x.value || 0), 0), kinds: inv.length };
  };
  // Neon = 4 gleiche (ausgewachsene) Pets, Mega = 4 Neons
  L.fusion = (P) => {
    const by = {};
    for (const x of P.inventory || []) if (x.cat === 'pet') {
      const k = x.name.trim().toLowerCase(); const o = by[k] = by[k] || { name: x.name, emoji: x.emoji, normal: 0, neon: 0, mega: 0 };
      o[x.variant || 'normal'] += x.qty;
    }
    return Object.values(by).map((o) => Object.assign(o, { canNeon: Math.floor(o.normal / 4), canMega: Math.floor(o.neon / 4), toNeon: o.normal % 4 ? 4 - (o.normal % 4) : 0, toMega: o.neon % 4 ? 4 - (o.neon % 4) : 0 })).sort((a, b) => (b.canMega - a.canMega) || (b.canNeon - a.canNeon) || b.normal - a.normal);
  };

  // ---------- Zustand ----------
  L.blankState = (lang) => ({ version: 2, settings: { target: 21, currency: '$', eventEnd: '', bonus: false, bonusPct: 25, confidence: 0.9, risk: 'avg', hoursPerDay: null, theme: 'dark' },
    meta: { onboarded: false, lang: lang || 'de', tutorialDone: false, repo: '', skipVersion: '', lastCheck: 0, pip: true, ocr: { enabled: false, currency: 'bucks', rect: null, sessionId: '', lastMoney: null, lastMoneyTs: null, pendingMoney: null, pendingCount: 0 } }, boxes: [], pets: [], events: [], eventModelVersion: 1, profiles: [], activeProfile: null });
  L.newProfile = (name, color, avatar, features) => ({ id: L.uid(), name, color, avatar: avatar || '🙂', pin: '', features: features || { sessions: true, inventory: true, event: true }, startMoney: null, stock: {}, needs: {}, sessions: [], purchases: [], drops: [], manualMoney: [], eventProgress: {}, ocrAccounts: {}, inventory: [] });
  L.migrate = (S) => {
    const legacy = !S.meta && S.profiles && S.profiles.length;
    S.settings = Object.assign(L.blankState().settings, S.settings || {});
    S.meta = Object.assign(L.blankState().meta, S.meta || {});
    S.meta.ocr = Object.assign(L.blankState().meta.ocr, S.meta.ocr || {});
    if (legacy) { S.meta.onboarded = true; S.meta.legacy = true; }
    S.version = 2; S.pets = S.pets || []; S.profiles = S.profiles || []; S.boxes = S.boxes || [];
    S.events = Array.isArray(S.events) ? S.events : [];
    const legacyCurrency = L.normalizeCurrency(S.settings.currency), hasEventModel = S.eventModelVersion >= 1;
    let legacyEvent = null;
    if (!hasEventModel && !S.events.length && (S.pets.length || S.settings.eventEnd)) {
      const legacyBoxes = S.boxes.map((box) => ({ id: box.id, name: box.name, emoji: box.emoji || '🎁', price: box.price }));
      legacyEvent = {
        id: 'legacy-event', name: 'Mein bisheriges Event', currency: legacyCurrency,
        ends: validEventDate(S.settings.eventEnd || '') ? S.settings.eventEnd : '', version: 1,
        pets: S.pets.map((pet) => {
          const box = legacyBoxes.find((candidate) => candidate.id === pet.boxId);
          const source = pet.source === 'box' && box && Number.isFinite(pet.chance) && pet.chance > 0 && pet.chance <= 1 ? 'box' : 'shop';
          return {
            id: pet.id, name: pet.name, emoji: pet.emoji || '🐾',
            price: Number.isFinite(pet.price) && pet.price >= 0 ? pet.price : (box ? box.price : 0),
            rarity: pet.rarity || 'Common', goal: pet.goal || S.settings.target || 1, source,
            ...(source === 'box' ? { boxId: box.id, chance: pet.chance } : {}),
          };
        }),
        boxes: legacyBoxes,
        checklist: [], archived: false,
      };
      S.events.push(legacyEvent);
    }
    S.eventModelVersion = 1;
    for (const b of S.boxes) { b.kind = b.kind || 'box'; b.emoji = b.emoji || (b.kind === 'egg' ? '🥚' : '🎁'); }
    for (const P of S.profiles) {
      P.stock = P.stock || {}; P.needs = P.needs || {}; P.sessions = P.sessions || []; P.purchases = P.purchases || []; P.drops = P.drops || []; P.manualMoney = P.manualMoney || [];
      P.eventProgress = P.eventProgress || {}; P.ocrAccounts = P.ocrAccounts || {};
      P.inventory = P.inventory || []; P.avatar = P.avatar || '🙂'; P.pin = P.pin || ''; P.features = Object.assign({ sessions: true, inventory: true, event: true }, P.features || {});
      for (const session of P.sessions) {
        session.currency = L.normalizeCurrency(session.currency || legacyCurrency);
        session.points = session.points || [];
        for (const point of session.points) point.currency = L.normalizeCurrency(point.currency || session.currency);
      }
      for (const purchase of P.purchases) {
        purchase.currency = L.normalizeCurrency(purchase.currency || legacyCurrency);
        if (legacyEvent && !purchase.eventId) {
          purchase.eventId = legacyEvent.id;
          if (legacyEvent.pets.some((pet) => pet.id === purchase.item)) purchase.eventPetId = purchase.item;
        }
      }
      for (const drop of P.drops) if (legacyEvent && !drop.eventId) {
        drop.eventId = legacyEvent.id;
        drop.eventPetId = drop.petId;
      }
      for (const record of P.manualMoney) record.currency = L.normalizeCurrency(record.currency || legacyCurrency);
      if (legacyEvent) {
        const progress = L.eventProgress(P, legacyEvent.id);
        progress.goals = Object.assign({}, P.needs, progress.goals || {});
        progress.stock = Object.assign({}, P.stock, progress.stock || {});
      }
      const oldOCR = S.meta.ocr;
      const oldOCRProfile = S.activeProfile || (S.profiles[0] && S.profiles[0].id);
      if (P.id === oldOCRProfile && oldOCR.lastMoney != null && !P.ocrAccounts[legacyCurrency]) {
        const oldCurrency = oldOCR.currency === 'gingerbread' ? 'Gingerbread' : legacyCurrency;
        P.ocrAccounts[oldCurrency] = {
          sessionId: oldOCR.sessionId || '', lastMoney: oldOCR.lastMoney,
          lastMoneyTs: oldOCR.lastMoneyTs || null,
        };
      }
    }
    if (!S.profiles.find((p) => p.id === S.activeProfile)) S.activeProfile = S.profiles[0] ? S.profiles[0].id : null;
    return S;
  };

  // Aktionen --------------------------------------------------------------
  const OCR_RECONCILE_WINDOW = 2 * 60 * 1000;
  L.reconcileOCRPurchase = (P, purchase) => {
    if (!purchase || purchase.item === 'other:OCR-Kauf') return;
    let remaining = purchase.qty * purchase.unitPrice;
    const currency = recordCurrency(purchase);
    const candidates = P.purchases.filter((candidate) => candidate !== purchase &&
      candidate.item === 'other:OCR-Kauf' && recordCurrency(candidate) === currency &&
      Math.abs(candidate.ts - purchase.ts) <= OCR_RECONCILE_WINDOW).sort((a, b) => a.ts - b.ts);
    for (const candidate of candidates) {
      if (remaining <= 0) break;
      const candidateAmount = candidate.qty * candidate.unitPrice;
      const reconciled = Math.min(remaining, candidateAmount);
      const left = candidateAmount - reconciled;
      if (left <= 0) P.purchases.splice(P.purchases.indexOf(candidate), 1);
      else { candidate.qty = 1; candidate.unitPrice = left; }
      remaining -= reconciled;
    }
  };
  L.addPurchase = (P, item, qty, price, ts, currency = 'Bucks', eventId = null) => {
    if (item.startsWith('event:')) {
      const [, itemEventId, eventPetId] = item.split(':');
      eventId = eventId || itemEventId;
      P.purchases.push({ id: L.uid(), ts, item, qty, unitPrice: price, currency: L.normalizeCurrency(currency), eventId, eventPetId });
    } else {
      P.purchases.push({ id: L.uid(), ts, item, qty, unitPrice: price, currency: L.normalizeCurrency(currency), ...(eventId ? { eventId } : {}) });
    }
    const purchase = P.purchases[P.purchases.length - 1];
    L.reconcileOCRPurchase(P, purchase);
    return purchase;
  };
  L.addDrop = (P, petId, qty, ts) => { P.drops.push({ id: L.uid(), ts, petId, qty }); };
  L.addOCRCheckpoint = (P, session, money, previousMoney, ts, previousTs, currency = 'Bucks') => {
    currency = L.normalizeCurrency(currency);
    const delta = money - previousMoney;
    session.points = session.points || [];
    const previousPoint = session.points.reduce((latest, point) =>
      point.money === previousMoney && recordCurrency(point, recordCurrency(session)) === currency &&
      point.ts <= ts && (!latest || point.ts > latest.ts) ? point : latest, null);
    const baselineTs = Number.isFinite(previousTs) ? previousTs : previousPoint ? previousPoint.ts : session.startTs;
    if (!session.points.some((point) => point.money === previousMoney &&
      recordCurrency(point, recordCurrency(session)) === currency && point.ts === baselineTs)) {
      session.points.push({ ts: baselineTs, money: previousMoney, currency });
    }
    const manualSpent = P.purchases.reduce((sum, purchase) =>
      sum + (purchase.item !== 'other:OCR-Kauf' && recordCurrency(purchase) === currency &&
        purchase.ts > baselineTs && purchase.ts >= ts - OCR_RECONCILE_WINDOW && purchase.ts <= ts ?
        purchase.qty * purchase.unitPrice : 0), 0);
    const unrecordedDelta = delta + manualSpent;
    if (unrecordedDelta < 0) L.addPurchase(P, 'other:OCR-Kauf', 1, -unrecordedDelta, ts, currency);
    session.points.push({ ts, money, currency });
    return unrecordedDelta;
  };

  root.Logic = L;
  if (typeof module !== 'undefined') module.exports = L;
})(typeof window !== 'undefined' ? window : globalThis);
