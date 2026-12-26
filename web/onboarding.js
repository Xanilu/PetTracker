/* PetTracker – Einrichtung (Onboarding) & Profilauswahl */
(() => {
  'use strict';
  const T = I18n.T, esc = Charts.esc, L = Logic;
  const AVATARS = ['🙂', '😎', '🦊', '🐱', '🐶', '🐼', '🦄', '🐲', '🐸', '🐵', '🦁', '🐰', '👾', '🤖', '🌟', '🔥'];
  const COLORS = ['#4da3ff', '#5be3a0', '#ff9f43', '#ff6bd6', '#8b6cff', '#35d0ff', '#f5d547', '#ff5d7a'];
  const EXAMPLE = {
    boxes: [{ id: 'snowy', name: 'Snowy Box', kind: 'box', emoji: '🎁', price: 15000 }],
    pets: [
      { id: 'ex-mouse', name: 'Clockwork Mouse', emoji: '🐭', source: 'shop', price: 4500 }, { id: 'ex-teddy', name: 'Teddy Bear Friend', emoji: '🧸', source: 'shop', price: 11000 },
      { id: 'ex-ezo', name: 'Ezo Flying Squirrel', emoji: '🐿️', source: 'shop', price: 70000 }, { id: 'ex-dragon', name: 'Reindeer Dragon', emoji: '🐲', source: 'shop', price: 150000 },
      { id: 'snowy-fox', name: 'Snowy Fox', emoji: '🦊', source: 'box', price: null, boxId: 'snowy', chance: 0.01, rarity: 'Legendary' },
      { id: 'snowy-cookie', name: 'Snowy Cookie', emoji: '🍪', source: 'box', price: null, boxId: 'snowy', chance: 0.05, rarity: 'Legendary' },
      { id: 'snowy-walrus', name: 'Snowy Walrus', emoji: '🦭', source: 'box', price: null, boxId: 'snowy', chance: 0.24, rarity: 'Ultra-Rare' },
      { id: 'snowy-bear', name: 'Snowy Bear', emoji: '🐻‍❄️', source: 'box', price: null, boxId: 'snowy', chance: 0.7, rarity: 'Uncommon' }],
  };
  const hash = (pin) => { let h = 2166136261; for (const c of 'pt:' + pin) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); };
  window.Onb = { hash, EXAMPLE };
  let w = null, root = null;
  let profileIntroPlayed = false;
  let spokenStepHints = new Set();

  function dots(n, i) { return `<div class="onb-dots">${Array.from({ length: n }, (_, k) => `<i class="${k === i ? 'on' : k < i ? 'done' : ''}"></i>`).join('')}</div>`; }
  function stepList() {
    const l = w.add ? ['profile', 'goals'] : ['lang', 'profile', 'goals'];
    if (w.goals.sessions || w.goals.event) l.push('money');
    if (w.goals.event && !w.add) l.push('event');
    l.push('done'); return l;
  }
  function body(id) {
    const g = w.goals;
    if (id === 'lang') return `<h1>👋 Willkommen bei PetTracker</h1><p class="onb-sub">Welcome! Pick your language / Wähle deine S\u200Bprache</p>
      <div class="onb-cards"><button class="onb-card ${w.lang === 'de' ? 'on' : ''}" data-onb="lang" data-v="de"><span>🇩🇪</span><b>Deutsch</b></button><button class="onb-card ${w.lang === 'en' ? 'on' : ''}" data-onb="lang" data-v="en"><span>🇬🇧</span><b>English</b></button></div>`;
    if (id === 'profile') return `<h1>${T('Wie heißt du?', "What's your name?")}</h1><p class="onb-sub">${T('Das ist dein persönliches Profil. Alle Daten bleiben auf deinem Computer.', 'This is your personal profile. All data stays on your computer.')}</p>
      <input class="onb-input" id="onbName" type="text" maxlength="20" placeholder="${T('Dein Name', 'Your name')}" value="${esc(w.name)}">
      <div class="onb-lbl">${T('Dein Avatar', 'Your avatar')}</div><div class="onb-avs">${AVATARS.map((a) => `<button class="${w.avatar === a ? 'on' : ''}" data-onb="av" data-v="${esc(a)}">${esc(a)}</button>`).join('')}</div>
      <div class="onb-lbl">${T('Deine Farbe', 'Your colour')}</div><div class="onb-cols">${COLORS.map((c) => `<button class="${w.color === c ? 'on' : ''}" style="background:${esc(c)}" data-onb="col" data-v="${esc(c)}"></button>`).join('')}</div>`;
    if (id === 'goals') return `<h1>${T('Was möchtest du machen?', 'What do you want to do?')}</h1><p class="onb-sub">${T('Wähle eins oder mehrere – die App zeigt dann nur, was du brauchst. Du kannst es jederzeit ändern.', 'Pick one or more – the app only shows what you need. You can change it anytime.')}</p>
      <div class="onb-goals">
      <button class="onb-goal ${g.sessions ? 'on' : ''}" data-onb="goal" data-v="sessions"><span>📊</span><div><b>${T('Sessions & Geld', 'Sessions & money')}</b><small>${T('Verdienst, Spielzeit, Kurven und Statistiken pro Session', 'Earnings, play time, curves and stats per session')}</small></div></button>
      <button class="onb-goal ${g.inventory ? 'on' : ''}" data-onb="goal" data-v="inventory"><span>🎒</span><div><b>${T('Inventar & Eggs', 'Inventory & eggs')}</b><small>${T('Alles, was du besitzt, verwalten – inklusive Neon- und Mega-Helfer', 'Manage everything you own – with neon & mega helper')}</small></div></button>
      <button class="onb-goal ${g.event ? 'on' : ''}" data-onb="goal" data-v="event"><span>🎯</span><div><b>${T('Ein Event ausreizen', 'Max out an event')}</b><small>${T('Ziele pro Pet, Egg- & Boxen-Rechner, Planer bis Event-Ende', 'Goals per pet, egg & box calculator, planner until event end')}</small></div></button></div>`;
    if (id === 'money') return `<h1>${T('Dein Geld', 'Your money')}</h1><p class="onb-sub">${T('Optional: Wie viel Geld hast du gerade im Spiel? Das ist dein Startpunkt.', 'Optional: how much money do you have in the game right now? This is your starting point.')}</p>
      <div class="onb-row"><div style="flex:1"><div class="onb-lbl">${T('Aktuelles Geld', 'Current money')}</div><input class="onb-input" id="onbMoney" type="number" min="0" placeholder="0" value="${w.money}"></div>
      ${w.add ? '' : `<div style="width:120px"><div class="onb-lbl">${T('Währung', 'Currency')}</div><input class="onb-input" id="onbCur" type="text" maxlength="3" value="${esc(w.currency)}"></div>`}</div>`;
    if (id === 'event') return `<h1>${T('Dein Event', 'Your event')}</h1><p class="onb-sub">${T('Wann endet das Event, und wie viele Stück willst du von jedem Pet?', 'When does the event end, and how many of each pet do you want?')}</p>
      <div class="onb-row"><div style="flex:1"><div class="onb-lbl">${T('Event-Ende (optional)', 'Event end (optional)')}</div><input class="onb-input" id="onbEnd" type="date" value="${w.eventEnd}"></div><div style="width:130px"><div class="onb-lbl">${T('Ziel pro Pet', 'Goal per pet')}</div><input class="onb-input" id="onbTarget" type="number" min="1" value="${w.target}"></div></div>
      <div class="onb-note">💡 ${T('Adopt Me: 21 = 1 Mega (16) + 1 Neon (4) + 1 normales Pet', 'Adopt Me: 21 = 1 mega (16) + 1 neon (4) + 1 normal pet')}</div>
      <button class="onb-goal ${w.example ? 'on' : ''}" data-onb="example" style="margin-top:14px"><span>🧪</span><div><b>${T('Beispiel-Event laden', 'Load example event')}</b><small>${T('Probier die App mit fertigen Beispieldaten aus (Snowy-Box). Du kannst alles später löschen.', 'Try the app with ready-made sample data (Snowy box). You can delete it later.')}</small></div></button>`;
    return `<h1>${T('Alles bereit,', 'All set,')} ${esc(w.name || T('Spieler', 'player'))}! 🎉</h1><p class="onb-sub">${T('Soll Pip dir kurz zeigen, wie alles funktioniert?', 'Shall Pip show you around quickly?')}</p>
      <div class="onb-sum">${w.goals.sessions ? '<span>📊 ' + T('Sessions & Geld', 'Sessions & money') + '</span>' : ''}${w.goals.inventory ? '<span>🎒 ' + T('Inventar & Eggs', 'Inventory & eggs') + '</span>' : ''}${w.goals.event ? '<span>🎯 ' + T('Event', 'Event') + '</span>' : ''}</div>
      <div class="onb-cards"><button class="onb-card on" data-onb="finish" data-v="tour"><span>🎓</span><b>${T('Ja, Tutorial starten', 'Yes, start tutorial')}</b></button><button class="onb-card" data-onb="finish" data-v="skip"><span>🚀</span><b>${T('Direkt loslegen', 'Jump right in')}</b></button></div>`;
  }
  function draw() {
    const list = stepList(); w.i = Math.min(w.i, list.length - 1); const id = list[w.i];
    root.innerHTML = `<div class="onb-bg"></div><div class="onb-box">${dots(list.length, w.i)}<div class="onb-body">${body(id)}</div>
      <div class="onb-nav">${w.i > 0 ? `<button class="btn ghost" data-onb="back">◀ ${T('Zurück', 'Back')}</button>` : (w.add ? `<button class="btn ghost" data-onb="cancel">${T('Abbrechen', 'Cancel')}</button>` : '<span></span>')}${id === 'done' ? '' : `<button class="btn pri big" data-onb="next">${T('Weiter', 'Next')} ▶</button>`}</div></div>`;
    I18n.apply(root);
    const nm = root.querySelector('#onbName'); if (nm) nm.focus();
    const hints = { lang: null, profile: null, goals: [`Keine Sorge, du kannst später alles dazuschalten. Ich bin nicht nachtragend. Nur sehr genau.`, `Don't worry, you can enable more later. I don't hold grudges. Just very precise.`], money: [`Falls du es nicht genau weißt: schätzen reicht. Ich rechne dann mit.`, `If you're not sure: a guess is fine. I'll do the math from there.`], event: [`Die 21 sind übrigens keine Zauberzahl, sondern 16 + 4 + 1. Mathe, aber mit Pets.`, `By the way, 21 is not a magic number, it's 16 + 4 + 1. Math, but with pets.`], done: [`Fertig! Soll ich dir zeigen, wo alles ist? Dauert eine Minute. Ich verspreche, nur wenig zu nerven.`, `Done! Want me to show you where everything is? One minute. I promise to be only a little annoying.`] }[id];
    if (hints && !spokenStepHints.has(id)) {
      spokenStepHints.add(id);
      Pip.say(T(hints[0], hints[1]), { mood: id === 'done' ? 'happy' : 'sassy', wave: id === 'profile', force: true, ms: 6000 });
    } else if (id !== 'profile') Pip.hide();
  }
  function collect() {
    const v = (id) => { const e = root.querySelector(id); return e ? e.value : null; };
    if (v('#onbName') != null) w.name = v('#onbName').trim();
    if (v('#onbMoney') != null) w.money = v('#onbMoney');
    if (v('#onbCur') != null) w.currency = v('#onbCur') || '$';
    if (v('#onbEnd') != null) w.eventEnd = v('#onbEnd');
    if (v('#onbTarget') != null) w.target = Math.max(1, +v('#onbTarget') || 21);
  }
  function finish(tour) {
    const A = window.__app, S = A.S;
    const feats = { sessions: !!w.goals.sessions, inventory: !!w.goals.inventory, event: !!w.goals.event };
    const P = L.newProfile(w.name || T('Spieler', 'Player'), w.color, w.avatar, feats);
    S.profiles.push(P); S.activeProfile = P.id;
    if (!w.add) {
      S.meta.lang = w.lang; S.settings.currency = w.currency || '$'; S.settings.target = w.target || 21; S.settings.eventEnd = feats.event ? w.eventEnd || '' : '';
      if (w.example && feats.event) { for (const b of EXAMPLE.boxes) if (!S.boxes.find((x) => x.id === b.id)) S.boxes.push(JSON.parse(JSON.stringify(b))); for (const p of EXAMPLE.pets) if (!S.pets.find((x) => x.id === p.id)) S.pets.push(JSON.parse(JSON.stringify(p))); }
    }
    if (w.money !== '' && +w.money >= 0 && (feats.sessions || feats.event)) P.manualMoney.push({ ts: Date.now(), money: Math.round(+w.money) });
    if (feats.event && S.pets.length) for (const pet of S.pets) { P.stock[pet.id] = P.stock[pet.id] || 0; }
    S.meta.onboarded = true; root.remove(); root = null; Pip.hide();
    A.save(); window.__render();
    Pip.say(T(`Willkommen, ${P.name}! Schön, dich zu sehen. Ich bin Pip, dein Assistent mit begrenztem Humor.`, `Welcome, ${P.name}! Nice to see you. I'm Pip, your assistant with limited humour.`), { mood: 'happy', wave: true, force: true });
    if (tour) setTimeout(() => Pip.tour(), 2600);
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-onb]'); if (!b || !root) return; const a = b.dataset.onb, v = b.dataset.v;
    collect();
    if (a === 'lang') { w.lang = v; I18n.set(v); window.__app.S.meta.lang = v; }
    else if (a === 'av') {
      w.avatar = v;
      if (!profileIntroPlayed) {
        profileIntroPlayed = true;
        const intro = [`Hallo! Ich bin Pip. Ich helfe dir beim Einrichten – und ich merke mir deinen Namen. Versprochen.`, `Hello! I'm Pip. I'll help you set up – and I'll remember your name. Promise.`];
        Pip.say(T(intro[0], intro[1]), { mood: 'happy', wave: true, force: true, ms: 6000 });
      } else Pip.hide();
    } else if (a === 'col') { w.color = v; document.documentElement.style.setProperty('--accent', v); if (profileIntroPlayed) Pip.hide(); }
    else if (a === 'goal') w.goals[v] = !w.goals[v];
    else if (a === 'example') w.example = !w.example;
    else if (a === 'back') { w.i = Math.max(0, w.i - 1); }
    else if (a === 'cancel') { root.remove(); root = null; Pip.hide(); return; }
    else if (a === 'next') {
      const id = stepList()[w.i];
      if (id === 'profile' && !w.name) { root.querySelector('#onbName').classList.add('shake'); setTimeout(() => root.querySelector('#onbName') && root.querySelector('#onbName').classList.remove('shake'), 500); return; }
      if (id === 'goals' && !(w.goals.sessions || w.goals.inventory || w.goals.event)) { root.querySelector('.onb-goals').classList.add('shake'); setTimeout(() => root.querySelector('.onb-goals') && root.querySelector('.onb-goals').classList.remove('shake'), 500); return; }
      w.i++;
    } else if (a === 'finish') { finish(v === 'tour'); return; }
    draw();
  });
  document.addEventListener('keydown', (e) => { if (root && e.key === 'Enter' && e.target.tagName === 'INPUT') { const n = root.querySelector('[data-onb=next]'); if (n) n.click(); } });
  document.addEventListener('input', (e) => { if (root && e.target.classList.contains('onb-input')) collect(); });

  window.Onb.start = (opts) => {
    opts = opts || {}; const S = window.__app.S;
    profileIntroPlayed = false;
    spokenStepHints = new Set();
    w = { i: 0, add: !!opts.add, lang: S.meta.lang || 'de', name: '', avatar: AVATARS[S.profiles.length % AVATARS.length], color: COLORS[S.profiles.length % COLORS.length], goals: { sessions: true, inventory: false, event: false }, money: '', currency: S.settings.currency || '$', eventEnd: '', target: 21, example: false };
    w.i = +(new URLSearchParams(location.search).get('onbstep') || 0); if (w.i && !w.name) w.name = 'Alex';
    if (root) root.remove(); root = document.createElement('div'); root.id = 'onb'; root.className = 'onb'; document.body.appendChild(root); draw();
  };

  // ---------- Profilauswahl ("Login") ----------
  window.Onb.picker = (done) => {
    const A = window.__app, S = A.S; let el = document.getElementById('picker'); if (el) el.remove();
    el = document.createElement('div'); el.id = 'picker'; el.className = 'onb';
    const paint = (sel) => {
      el.innerHTML = `<div class="onb-bg"></div><div class="onb-box wide"><h1>${T('Wer spielt?', "Who's playing?")}</h1><div class="pick-grid">${S.profiles.map((p) => `<button class="pick" data-pick="${esc(p.id)}" style="--pc:${esc(p.color)}"><span class="pick-av">${esc(p.avatar)}</span><b>${esc(p.name)}</b>${p.pin ? '<small>🔒</small>' : ''}</button>`).join('')}<button class="pick add" data-pick="__new"><span class="pick-av">＋</span><b>${T('Neues Profil', 'New profile')}</b></button></div>
        ${sel ? `<div class="pin-box"><div class="onb-lbl">${T('PIN für', 'PIN for')} ${esc(sel.name)}</div><input id="pinIn" class="onb-input" type="password" inputmode="numeric" maxlength="8" autofocus><div class="hint" id="pinErr" style="color:var(--bad);min-height:18px"></div></div>` : ''}</div>`;
      I18n.apply(el); const pi = el.querySelector('#pinIn'); if (pi) { pi.focus(); pi.addEventListener('keydown', (e) => { if (e.key === 'Enter') { if (hash(pi.value) === sel.pin) enter(sel); else { el.querySelector('#pinErr').textContent = T('Falsche PIN', 'Wrong PIN'); pi.value = ''; } } }); }
    };
    const enter = (p) => { A.S.activeProfile = p.id; A.save(); el.remove(); window.__render(); Pip.say(T(`Willkommen zurück, ${p.name}!`, `Welcome back, ${p.name}!`), { mood: 'happy', wave: true }); if (done) done(); };
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-pick]'); if (!b) return; if (b.dataset.pick === '__new') { el.remove(); Onb.start({ add: true }); return; } const p = S.profiles.find((x) => x.id === b.dataset.pick); if (p.pin) paint(p); else enter(p); });
    document.body.appendChild(el); paint(null);
  };
})();
