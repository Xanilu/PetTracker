/* PetTracker – Pip, der Assistent (Sprüche, Tutorial, Konfetti) */
(() => {
  'use strict';
  const T = I18n.T;
  const Pip = {};
  let el, bubble, textEl, btnsEl, menu, typeT = null, hideT = null, lastAuto = 0, tourState = null;

  // ---------- Sprüche ----------
  const JOKES = [
    ['Ich bin kein Taschenrechner. Ich bin ein sehr teurer Taschenrechner. Mit Gefühlen.', "I'm not a calculator. I'm a very expensive calculator. With feelings."],
    ['1 % Chance heißt: im Schnitt 100 Versuche. Im Schnitt. Dein Glück darf trotzdem Urlaub machen.', '1% chance means 100 tries on average. On average. Your luck may still go on vacation.'],
    ['Dein Geldbeutel und ich haben geredet. Er wollte, dass ich „aua“ sage.', 'Your wallet and I had a talk. It wanted me to say "ouch".'],
    ['Ich würde dir ja Glück wünschen, aber ich kenne nur Wahrscheinlichkeiten.', "I'd wish you luck, but I only know probabilities."],
    ['Ich arbeite ohne Pause, ohne Gehalt und ohne Kaffee. Gewerkschaft? Bitte nicht erwähnen.', 'I work without breaks, pay or coffee. Union? Please do not mention it.'],
    ['Backups sind wie Zahnseide: Alle sagen es, kaum einer macht es. Mach ein Backup.', 'Backups are like flossing: everyone says it, hardly anyone does it. Make a backup.'],
    ['Wenn du „nur noch eine Box“ sagst, rechne ich innerlich schon mit 50.', 'When you say "just one more box", I already calculate 50.'],
    ['Ich habe nachgerechnet: Eine Pause würde dir nicht schaden. Das war keine Frage.', 'I did the math: a break would not hurt you. That was not a question.'],
    ['Tipp vom Profi: Wer Käufe sofort einträgt, muss später nicht raten. Ich rate nämlich schlecht. Ich rechne.', 'Pro tip: log purchases right away so you never have to guess. I do not guess. I calculate.'],
    ['Neon braucht vier, Mega braucht vier Neons. Mathe ist manchmal einfach gemein.', 'Neon takes four, mega takes four neons. Math can be mean sometimes.'],
    ['Ich bin zu 100 % aus Pixeln und zu 0 % aus Bargeld. Leider.', 'I am 100% pixels and 0% cash. Sadly.'],
    ['Dein Inventar sagt: „Bitte nicht noch mehr.“ Ich sage: „Wie viele passen noch rein?“', 'Your inventory says "please no more". I say "how many more fit?"'],
  ];
  const TIPS = {
    sessions: [['Starte eine Session, bevor du losspielst – dann rechne ich Käufe automatisch aus deinem Gewinn heraus.', 'Start a session before you play – I will subtract purchases from your profit automatically.'],
      ['Mit „💰 Geld“ kannst du mitten in der Session einen Zwischenstand speichern. Das ergibt eine schönere Kurve.', 'Use "💰 Money" mid-session to save a checkpoint. It makes a nicer curve.']],
    event: [['Im Planer siehst du, wie viele Stunden pro Tag du für dein Ziel brauchst. Spoiler: manchmal ist es viel.', 'The planner shows how many hours per day you need. Spoiler: sometimes it is a lot.'],
      ['Beim Boxen-Chart siehst du, wie wahrscheinlich es ist, mit X Boxen fertig zu werden. Der Schieberegler ist heimlich mein Lieblingsspielzeug.', 'The box chart shows how likely you are to finish with X boxes. The slider is secretly my favourite toy.']],
    inventory: [['Im Inventar kannst du mit einem Klick vier gleiche Pets zu einem Neon verschmelzen – ich rechne mit.', 'In the inventory you can fuse four identical pets into a neon with one click – I keep count.'],
      ['Auch Eggs kannst du im Inventar „ausbrüten“. Ich schau dabei nicht zu. Ehrlich.', 'You can hatch eggs in the inventory too. I am not watching. Honest.']],
    any: [['Strg+Z macht deine letzte Änderung rückgängig. Das ist mein Lieblings-Knopf.', 'Ctrl+Z undoes your last change. My favourite button.']],
  };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  // ---------- DOM ----------
  function build() {
    if (document.getElementById('pip')) return;
    const d = document.createElement('div'); d.id = 'pip'; d.className = 'pip'; d.dataset.mood = 'happy';
    d.innerHTML = `<div class="pip-bubble" id="pipBubble" hidden><div id="pipText"></div><div class="pip-btns" id="pipBtns"></div></div>
      <div class="pip-menu" id="pipMenu" hidden></div>
      <button class="pip-body" id="pipBody" aria-label="Pip"><svg viewBox="0 0 120 132"><defs><linearGradient id="pipG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8b6cff"/><stop offset="1" stop-color="#35d0ff"/></linearGradient><radialGradient id="pipB"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#ffd166"/></radialGradient></defs>
        <ellipse class="pip-shadow" cx="60" cy="124" rx="28" ry="5" fill="rgba(0,0,0,.35)"/>
        <g class="pip-bob"><line x1="60" y1="20" x2="60" y2="36" stroke="#b9b4ff" stroke-width="4" stroke-linecap="round"/><circle class="pip-bulb" cx="60" cy="14" r="8" fill="url(#pipB)"/>
        <ellipse class="pip-arm l" cx="13" cy="80" rx="8" ry="13" fill="url(#pipG)"/><ellipse class="pip-arm r" cx="107" cy="80" rx="8" ry="13" fill="url(#pipG)"/>
        <rect x="16" y="34" width="88" height="76" rx="32" fill="url(#pipG)"/><rect x="26" y="45" width="68" height="46" rx="20" fill="#0d1030"/>
        <g class="pip-eyes"><ellipse class="pip-eye l" cx="46" cy="66" rx="7" ry="9" fill="#7ff0ff"/><ellipse class="pip-eye r" cx="74" cy="66" rx="7" ry="9" fill="#7ff0ff"/></g>
        <path class="pip-mouth smile" d="M50 80 Q60 88 70 80" fill="none" stroke="#7ff0ff" stroke-width="3.5" stroke-linecap="round"/><ellipse class="pip-mouth oh" cx="60" cy="82" rx="5" ry="6" fill="#7ff0ff"/>
        <ellipse cx="38" cy="82" rx="5" ry="3" fill="#ff7ab8" opacity=".55"/><ellipse cx="82" cy="82" rx="5" ry="3" fill="#ff7ab8" opacity=".55"/>
        <rect x="42" y="106" width="12" height="9" rx="4" fill="#6f58e8"/><rect x="66" y="106" width="12" height="9" rx="4" fill="#6f58e8"/></g></svg></button>`;
    document.body.appendChild(d);
    el = d; bubble = d.querySelector('#pipBubble'); textEl = d.querySelector('#pipText'); btnsEl = d.querySelector('#pipBtns'); menu = d.querySelector('#pipMenu');
    d.querySelector('#pipBody').addEventListener('click', toggleMenu);
    bubble.addEventListener('click', (e) => { if (!e.target.closest('button') && !tourState) hide(); });
    const cv = document.createElement('canvas'); cv.id = 'confetti'; document.body.appendChild(cv);
  }
  function toggleMenu() {
    if (tourState) return;
    if (!menu.hidden) { menu.hidden = true; return; }
    const A = window.__app, muted = A.S.meta.pip === false, f = A.features();
    menu.innerHTML = `<button data-pip="tip">💡 ${T('Tipp', 'Tip')}</button><button data-pip="joke">😄 ${T('Witz', 'Joke')}</button><button data-pip="tour">🎓 ${T('Tutorial starten', 'Start tutorial')}</button><button data-pip="mute">${muted ? '🔔 ' + T('Pip darf wieder quatschen', 'Let Pip talk again') : '🔕 ' + T('Pip stumm schalten', 'Mute Pip')}</button>`;
    menu.hidden = false; wave();
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pip]'); if (!b) { if (menu && !e.target.closest('#pip')) menu.hidden = true; return; }
    const A = window.__app; menu.hidden = true;
    if (b.dataset.pip === 'tip') Pip.tip(true); else if (b.dataset.pip === 'joke') Pip.joke(true); else if (b.dataset.pip === 'tour') Pip.tour();
    else if (b.dataset.pip === 'mute') { A.S.meta.pip = A.S.meta.pip === false; A.save(); Pip.say(A.S.meta.pip ? T('Ich bin zurück! Hast du mich vermisst? Ich dich auch nicht.', 'I am back! Did you miss me? Me neither.') : T('Verstanden. Ich schweige. (Innerlich schreie ich.)', 'Understood. I will be quiet. (Screaming internally.)'), { force: true }); if (!A.S.meta.pip) setTimeout(hide, 2500); }
  });

  // ---------- Sprechen ----------
  function mood(m) { if (el) el.dataset.mood = m || 'happy'; }
  function wave() { if (!el) return; el.classList.remove('wave'); void el.offsetWidth; el.classList.add('wave'); setTimeout(() => el && el.classList.remove('wave'), 1600); }
  function hide() { clearTimeout(hideT); clearInterval(typeT); if (bubble) bubble.hidden = true; if (el) el.classList.remove('talking'); }
  Pip.hide = hide;
  Pip.say = (text, o) => {
    o = o || {}; build();
    const A = window.__app; if (!o.force && A.S && A.S.meta.pip === false && !tourState) return;
    clearTimeout(hideT); clearInterval(typeT);
    mood(o.mood); if (o.wave) wave();
    textEl.textContent = ''; btnsEl.innerHTML = ''; bubble.hidden = false; el.classList.add('talking');
    let i = 0; const fast = location.search.includes('noanim'); typeT = setInterval(() => {
      i += fast ? 999 : 2; textEl.textContent = text.slice(0, i);
      if (i >= text.length) {
        clearInterval(typeT); el.classList.remove('talking');
        if (o.buttons) { btnsEl.innerHTML = o.buttons.map((b, k) => `<button class="btn sm ${b.cls || ''}" data-k="${k}">${b.label}</button>`).join(''); btnsEl.querySelectorAll('button').forEach((bt) => bt.onclick = () => o.buttons[+bt.dataset.k].fn()); }
        if (!o.stay) hideT = setTimeout(hide, o.ms || 4500 + text.length * 45);
      }
    }, 22);
  };
  Pip.joke = (force) => { const j = pick(JOKES); Pip.say(T(j[0], j[1]), { mood: 'sassy', force }); };
  Pip.tip = (force) => {
    const f = window.__app.features(), pool = [].concat(TIPS.any, f.sessions ? TIPS.sessions : [], f.event ? TIPS.event : [], f.inventory ? TIPS.inventory : []);
    const t = pick(pool); Pip.say(T(t[0], t[1]), { mood: 'happy', force });
  };
  // Reaktionen auf Ereignisse
  Pip.react = (type, d) => {
    const now = Date.now(); if (now - lastAuto < 6000 && !['legendary', 'complete', 'fuse'].includes(type)) return; lastAuto = now;
    const M = window.__app.M, K = window.__app.K;
    const L = {
      sessionEnd: () => {
        if (d.gain == null) return;
        if (d.avg && d.perHour > d.avg * 1.15) return [[`${K(d.perHour)} pro Stunde – das ist über deinem Schnitt. Ich bin beeindruckt. Und ich bin schwer zu beeindrucken.`, `${K(d.perHour)} per hour – above your average. I'm impressed. And I'm hard to impress.`], 'happy', true];
        if (d.avg && d.perHour < d.avg * 0.85) return [[`${K(d.perHour)} pro Stunde. Naja. Dein Schnitt lacht dich ein bisschen aus. Morgen wieder.`, `${K(d.perHour)} per hour. Meh. Your average is laughing a little. Again tomorrow.`], 'sassy'];
        return [[`Session gespeichert: ${d.gain >= 0 ? '+' : ''}${K(d.gain)}. Solide. Ich nenne es „unauffällig gut“.`, `Session saved: ${d.gain >= 0 ? '+' : ''}${K(d.gain)}. Solid. I call it "quietly good".`], 'happy'];
      },
      purchase: () => (d.total >= 1000000 ? [[`${K(d.total)} auf einmal! Dein Geld hat gerade „tschüss“ gesagt.`, `${K(d.total)} in one go! Your money just said "bye".`], 'wow'] : d.total >= 100000 ? [[`${K(d.total)} ausgegeben. Ich habe es mir notiert, falls du später fragst, wo das Geld ist.`, `${K(d.total)} spent. I noted it down in case you ask later where the money went.`], 'sassy'] : null),
      complete: () => [[`${d.name} ist fertig! 🎉 Ich würde tanzen, aber ich habe nur Pixel-Beine.`, `${d.name} is done! 🎉 I'd dance, but I only have pixel legs.`], 'happy', true],
      legendary: () => [[`LEGENDARY?! Ich hab kurz meine Antenne verschluckt!`, `LEGENDARY?! I almost swallowed my antenna!`], 'wow', true],
      fuse: () => [[d.mega ? `Ein MEGA! Ich glaub, ich muss mich kurz hinsetzen. Ich hab keine Beine. Egal.` : `Neon gelungen! Vier Pets sind jetzt eins – das nenne ich Effizienz.`, d.mega ? `A MEGA! I need to sit down. I have no legs. Whatever.` : `Neon made! Four pets became one – that's what I call efficiency.`], 'wow', true],
      boxes: () => (d.n >= 20 ? [[`${d.n} Boxen auf einmal. Mutig. Ich halte die Daumen. Ich habe keine Daumen.`, `${d.n} boxes at once. Brave. I'm crossing my thumbs. I have no thumbs.`], 'wow'] : null),
    }[type];
    if (!L) return; const r = L(); if (!r) return;
    Pip.say(T(r[0][0], r[0][1]), { mood: r[1] }); if (r[2]) Pip.confetti();
  };

  // ---------- Konfetti ----------
  Pip.confetti = (n) => {
    build(); const cv = document.getElementById('confetti'), ctx = cv.getContext('2d'); cv.width = innerWidth; cv.height = innerHeight; cv.style.display = 'block';
    const cols = ['#8b6cff', '#35d0ff', '#38e3a0', '#ffbe3d', '#ff5d9e', '#ff7a59'], P = [];
    for (let i = 0; i < (n || 140); i++) P.push({ x: innerWidth / 2 + (Math.random() - .5) * 200, y: innerHeight * .75, vx: (Math.random() - .5) * 16, vy: -Math.random() * 18 - 6, r: Math.random() * 6 + 3, c: cols[i % cols.length], a: Math.random() * 6, va: (Math.random() - .5) * .4 });
    let t0 = performance.now();
    const step = (t) => {
      ctx.clearRect(0, 0, cv.width, cv.height); const age = t - t0;
      for (const p of P) { p.vy += .45; p.x += p.vx; p.y += p.vy; p.vx *= .99; p.a += p.va; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c; ctx.globalAlpha = Math.max(0, 1 - age / 3200); ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); ctx.restore(); }
      if (age < 3200) requestAnimationFrame(step); else { ctx.clearRect(0, 0, cv.width, cv.height); cv.style.display = 'none'; }
    };
    requestAnimationFrame(step);
  };

  // ---------- Tutorial ----------
  function steps() {
    const f = window.__app.features(), out = [];
    out.push({ c: true, text: [`Hi! Ich bin Pip, dein Assistent. Ich rechne, sammle und mache gelegentlich schlechte Witze. Ich zeige dir kurz, wie alles funktioniert – dauert nur eine Minute.`, `Hi! I'm Pip, your assistant. I calculate, collect and occasionally make bad jokes. Let me show you around – it only takes a minute.`], mood: 'happy', wave: true });
    out.push({ sel: '.nav', route: 'dashboard', text: [`Links wechselst du zwischen den Bereichen. Es zeigt nur das, was du bei der Einrichtung ausgewählt hast – mehr kannst du jederzeit in den Einstellungen dazuschalten.`, `On the left you switch between sections. It only shows what you picked during setup – you can enable more in the settings anytime.`] });
    out.push({ sel: '.who', text: [`Hier wechselst du das Profil. Jedes Profil hat seine eigenen Daten, mit Namen, Farbe und optionaler PIN.`, `Switch profiles here. Each profile has its own data, name, colour and optional PIN.`] });
    out.push({ sel: '.top .btn.pri', text: [`Die Schnell-Buttons oben rechts: Kauf eintragen, Egg/Box öffnen, Geld aktualisieren. Das reicht fast für den Alltag.`, `The quick buttons at the top right: log a purchase, open an egg/box, update money. That covers almost everything day to day.`] });
    if (f.sessions) {
      out.push({ sel: '#liveCard', route: 'dashboard', text: [`Hier startest du eine Session. Während sie läuft, trägst du Käufe und Zwischenstände ein – ich rechne die Käufe automatisch aus deinem Gewinn heraus. Am Ende nur noch dein Endgeld.`, `Start a session here. While it runs you log purchases and checkpoints – I subtract purchases from your profit automatically. At the end, just enter your final money.`], mood: 'happy' });
      out.push({ sel: '#moneyCard', text: [`Das ist deine Geld-Kurve. Orange Dreiecke sind Käufe. Bewege die Maus über die Punkte für Details.`, `This is your money curve. Orange triangles are purchases. Hover the dots for details.`] });
      out.push({ sel: '.sgrid, #view .card', route: 'sessions', text: [`Unter „Sessions“ hat jede Session ihre eigene Karte. Klick drauf und du bekommst Wasserfall- und Kurven-Chart.`, `Under "Sessions" every session has its own card. Click it for a waterfall and curve chart.`] });
    }
    if (f.event) {
      out.push({ sel: '#petsCard', route: 'dashboard', text: [`Deine Ziele: wie viele Pets du hast, wie viele du noch brauchst und ob du sie dir schon leisten kannst. Mega, Neon, Normal werden mitgezählt.`, `Your goals: how many pets you have, how many you still need and whether you can afford them. Mega, neon, normal are tracked too.`] });
      out.push({ sel: '#view .card', route: 'boxen', text: [`Eggs und Boxen: Ich rechne dir aus, wie viele du im Schnitt brauchst – und wie viele, wenn du dir ziemlich sicher sein willst. Der Schieberegler zeigt dir die Chance.`, `Eggs and boxes: I calculate how many you need on average – and how many to be fairly sure. The slider shows your chances.`], mood: 'wow' });
      out.push({ sel: '#view .grid', route: 'planer', text: [`Der Planer sagt dir ehrlich, was du bis zum Event-Ende schaffst – und wie viele Stunden pro Tag du dafür spielen müsstest. Ich bin ehrlich, nicht nett.`, `The planner tells you honestly what you can reach by the event end – and how many hours per day it takes. I'm honest, not nice.`], mood: 'sassy' });
    }
    if (f.inventory) out.push({ sel: '#view .card', route: 'inventar', text: [`Dein Inventar: Pets, Eggs, Tränke und mehr. Mit + und − änderst du Mengen, vier gleiche Pets verschmilzt du zu einem Neon, vier Neons zu einem Mega.`, `Your inventory: pets, eggs, potions and more. Use + and − to change amounts, fuse four identical pets into a neon, four neons into a mega.`] });
    out.push({ sel: '#updCard', route: 'settings', text: [`In den Einstellungen findest du Sprache, Backup, Datenordner und die Update-Suche. Wenn ein neues Update bei GitHub liegt, sage ich dir Bescheid – deine Daten bleiben dabei erhalten.`, `In the settings you find language, backup, data folder and the update check. When a new update appears on GitHub I will let you know – your data stays untouched.`] });
    out.push({ c: true, route: 'dashboard', text: [`Das war's! Klick mich jederzeit an für Tipps, Witze oder das Tutorial. Und denk an Backups. Ich meine das ernst.`, `That's it! Click me anytime for tips, jokes or the tutorial. And remember backups. I mean it.`], mood: 'happy', wave: true, confetti: true });
    return out;
  }
  function spot(rect) {
    let s = document.getElementById('tourSpot');
    if (!s) { s = document.createElement('div'); s.id = 'tourSpot'; document.body.appendChild(s); }
    if (!rect) { s.style.display = 'none'; return; }
    const p = 8; s.style.display = 'block'; s.style.left = rect.left - p + 'px'; s.style.top = rect.top - p + 'px'; s.style.width = rect.width + 2 * p + 'px'; s.style.height = rect.height + 2 * p + 'px';
  }
  function showStep() {
    const st = tourState; if (!st) return; const s = st.list[st.i], A = window.__app;
    if (s.route && A.getRoute() !== s.route) { location.hash = s.route; }
    setTimeout(() => {
      let target = null; if (s.sel) { for (const q of s.sel.split(',')) { target = document.querySelector(q.trim()); if (target) break; } }
      if (s.sel && !target) { st.i++; if (st.i >= st.list.length) return endTour(); return showStep(); }
      if (target) { target.scrollIntoView({ block: 'center', behavior: 'smooth' }); setTimeout(() => { spot(target.getBoundingClientRect()); placePip(target.getBoundingClientRect()); }, 380); } else { spot(null); placePip(null); }
      const last = st.i === st.list.length - 1, first = st.i === 0;
      Pip.say(T(s.text[0], s.text[1]), { mood: s.mood || 'happy', wave: s.wave, stay: true, force: true,
        buttons: [first ? { label: T('Überspringen', 'Skip'), fn: endTour } : { label: '◀ ' + T('Zurück', 'Back'), fn: () => { st.i = Math.max(0, st.i - 1); showStep(); } },
          { label: last ? '🎉 ' + T('Fertig', 'Done') : T('Weiter', 'Next') + ' ▶', cls: 'pri', fn: () => { if (last) endTour(true); else { st.i++; showStep(); } } }] });
      if (s.confetti) Pip.confetti(100);
    }, s.route ? 260 : 20);
  }
  function placePip(rect) { if (!el) return; const right = rect && rect.right > innerWidth - 420 && rect.bottom > innerHeight - 330; el.classList.toggle('left', !!right); }
  function endTour(done) {
    const A = window.__app; tourState = null; spot(null); const sp = document.getElementById('tourSpot'); if (sp) sp.remove(); if (el) el.classList.remove('left'); hide();
    document.body.classList.remove('touring'); A.S.meta.tutorialDone = true; A.save();
  }
  Pip.tour = () => { build(); hide(); tourState = { list: steps(), i: 0 }; document.body.classList.add('touring'); showStep(); };
  Pip.isTouring = () => !!tourState;

  // ---------- Start ----------
  Pip.init = () => {
    build();
    setInterval(() => {
      const A = window.__app; if (!A.S || !A.S.meta.onboarded || A.S.meta.pip === false || tourState || document.getElementById('modal') || document.getElementById('onb')) return;
      if (Date.now() - lastAuto < 90000) return; lastAuto = Date.now(); Math.random() < .55 ? Pip.tip() : Pip.joke();
    }, 40000);
  };
  window.Pip = Pip;
})();
