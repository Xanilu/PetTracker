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
  L.money = (n, cur) => (n < 0 ? '−' : '') + nf.format(Math.abs(Math.round(n))) + ' ' + (cur || '$');
  L.compact = (n, cur) => {
    const a = Math.abs(n), s = n < 0 ? '−' : '';
    let t;
    if (a >= 1e6) t = nf2.format(a / 1e6).replace(/[.,]00$/, '') + ' ' + L.units.mio;
    else if (a >= 1e4) t = nf.format(a / 1e3) + 'k';
    else if (a >= 1e3) t = nf1.format(a / 1e3) + 'k';
    else t = nf.format(a);
    return s + t + (cur ? ' ' + cur : '');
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
    const p = L.pet(S, item); return p && p.price != null ? p.price : 0;
  };
  L.itemName = (S, item) => {
    if (item.startsWith('other:')) return item.slice(6) || '?';
    if (item.startsWith('box:')) { const b = L.box(S, item.slice(4)); return b ? b.name : 'Box'; }
    const p = L.pet(S, item); return p ? p.name : item;
  };
  L.itemEmoji = (S, item) => (item.startsWith('other:') ? '🛍️' : item.startsWith('box:') ? ((L.box(S, item.slice(4)) || {}).emoji || '🎁') : (L.pet(S, item) || {}).emoji || '🐾');

  // ---------- Geld (Checkpoint-Modell) ----------
  // Geld jetzt = letzter bekannter Kontostand − alle Käufe danach
  L.checkpoints = (P) => {
    const cps = [];
    for (const s of P.sessions) {
      cps.push({ ts: s.startTs, money: s.startMoney, kind: 'start', sid: s.id });
      for (const pt of s.points || []) cps.push({ ts: pt.ts, money: pt.money, kind: 'update', sid: s.id });
      if (s.endMoney != null && s.endTs != null) cps.push({ ts: s.endTs, money: s.endMoney, kind: 'end', sid: s.id });
    }
    for (const m of P.manualMoney || []) cps.push({ ts: m.ts, money: m.money, kind: 'manual' });
    if (P.startMoney != null) cps.push({ ts: (P.sessions[0] ? P.sessions[0].startTs : 0) - 1, money: P.startMoney, kind: 'base' });
    cps.sort((a, b) => a.ts - b.ts);
    return cps;
  };
  L.lastCheckpoint = (P) => { const c = L.checkpoints(P); return c.length ? c[c.length - 1] : null; };
  L.currentMoney = (P) => {
    const cp = L.lastCheckpoint(P);
    if (!cp) return null;
    let m = cp.money;
    for (const p of P.purchases) if (p.ts > cp.ts) m -= p.qty * p.unitPrice;
    return m;
  };
  L.activeSession = (P) => P.sessions.find((s) => s.endTs == null) || null;

  // ---------- Sessions ----------
  L.sessionStats = (P, s, now) => {
    const active = s.endTs == null;
    const end = active ? now : s.endTs;
    // Ein Kauf genau zum Start gehört zur Vorgänger-Session, wenn die genau dort endet – sonst zu dieser
    const touching = P.sessions.some((o) => o !== s && o.endTs === s.startTs);
    const buys = P.purchases.filter((p) => (p.ts > s.startTs || (p.ts === s.startTs && !touching)) && p.ts <= end);
    const spent = buys.reduce((a, p) => a + p.qty * p.unitPrice, 0);
    let endMoney = s.endMoney;
    if (active) {
      const pts = (s.points || []).slice().sort((a, b) => a.ts - b.ts);
      endMoney = pts.length ? pts[pts.length - 1].money : null;
    }
    const gain = endMoney != null ? endMoney - s.startMoney + spent : null;
    const dur = s.endUnknown ? null : end - s.startTs;
    const perHour = gain != null && dur && dur > 60000 ? gain / (dur / MS_H) : null;
    return { active, buys, spent, gain, dur, perHour, endMoney, end };
  };
  L.doneSessions = (P) => P.sessions.filter((s) => s.endTs != null && s.endMoney != null).sort((a, b) => a.startTs - b.startTs);

  L.income = (P, now) => {
    const ss = L.doneSessions(P).map((s) => ({ s, st: L.sessionStats(P, s, now) }));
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
  L.hourOfDay = (P, now) => {
    const sum = Array(24).fill(0), hrs = Array(24).fill(0);
    for (const s of L.doneSessions(P)) {
      const st = L.sessionStats(P, s, now);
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
  L.petRows = (S, P) => S.pets.map((pet) => {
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
      const bought = P.purchases.filter((p) => p.item === 'box:' + b.id).reduce((a, p) => a + p.qty, 0);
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
  L.eventEndTs = (S) => { if (!S.settings.eventEnd) return null; const [y, m, d] = S.settings.eventEnd.split('-').map(Number); return new Date(y, m - 1, d, 23, 59, 0).getTime(); };
  L.daysLeft = (S, now) => { const e = L.eventEndTs(S); return e == null ? null : Math.max(0, (e - now) / MS_D); };

  L.plan = (S, P, now, hoursPerDay, bonusOn) => {
    const T = L.totals(S, P), inc = L.income(P, now);
    const bonus = bonusOn ? 1 + (S.settings.bonusPct || 25) / 100 : 1;
    const rate = inc.perHour * bonus;
    const dlRaw = L.daysLeft(S, now), dl = dlRaw == null ? 0 : dlRaw;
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
    meta: { onboarded: false, lang: lang || 'de', tutorialDone: false, repo: '', skipVersion: '', lastCheck: 0, pip: true, ocr: { enabled: false, rect: null, sessionId: '', lastMoney: null, pendingMoney: null, pendingCount: 0 } }, boxes: [], pets: [], profiles: [], activeProfile: null });
  L.newProfile = (name, color, avatar, features) => ({ id: L.uid(), name, color, avatar: avatar || '🙂', pin: '', features: features || { sessions: true, inventory: true, event: true }, startMoney: null, stock: {}, needs: {}, sessions: [], purchases: [], drops: [], manualMoney: [], inventory: [] });
  L.migrate = (S) => {
    const legacy = !S.meta && S.profiles && S.profiles.length;
    S.settings = Object.assign(L.blankState().settings, S.settings || {});
    S.meta = Object.assign(L.blankState().meta, S.meta || {});
    if (legacy) { S.meta.onboarded = true; S.meta.legacy = true; }
    S.version = 2; S.pets = S.pets || []; S.profiles = S.profiles || []; S.boxes = S.boxes || [];
    for (const b of S.boxes) { b.kind = b.kind || 'box'; b.emoji = b.emoji || (b.kind === 'egg' ? '🥚' : '🎁'); }
    for (const P of S.profiles) {
      P.stock = P.stock || {}; P.needs = P.needs || {}; P.sessions = P.sessions || []; P.purchases = P.purchases || []; P.drops = P.drops || []; P.manualMoney = P.manualMoney || [];
      P.inventory = P.inventory || []; P.avatar = P.avatar || '🙂'; P.pin = P.pin || ''; P.features = Object.assign({ sessions: true, inventory: true, event: true }, P.features || {});
    }
    if (!S.profiles.find((p) => p.id === S.activeProfile)) S.activeProfile = S.profiles[0] ? S.profiles[0].id : null;
    return S;
  };

  // Aktionen --------------------------------------------------------------
  L.addPurchase = (P, item, qty, price, ts) => { P.purchases.push({ id: L.uid(), ts, item, qty, unitPrice: price }); };
  L.addDrop = (P, petId, qty, ts) => { P.drops.push({ id: L.uid(), ts, petId, qty }); };
  L.addOCRCheckpoint = (P, session, money, previousMoney, ts) => {
    const delta = money - previousMoney;
    if (delta < 0) L.addPurchase(P, 'other:OCR-Kauf', 1, -delta, ts);
    session.points = session.points || [];
    session.points.push({ ts, money });
    return delta;
  };

  root.Logic = L;
  if (typeof module !== 'undefined') module.exports = L;
})(typeof window !== 'undefined' ? window : globalThis);
