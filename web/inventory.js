/* PetTracker – Inventar (Pets, Eggs, Items), Neon/Mega-Helfer */
(() => {
  'use strict';
  const A = window.__app, L = A.L, T = I18n.T, esc = A.C.esc, ui = A.ui;
  ui.invQ = ''; ui.invCat = 'all';
  const S = () => A.S, P = () => A.P();
  const RARITIES = ['Common', 'Uncommon', 'Rare', 'Ultra-Rare', 'Legendary'];
  const AGES = ['Newborn', 'Junior', 'Pre-Teen', 'Teen', 'Post-Teen', 'Full Grown'];
  const rarityClass = (value) => {
    const rarity = RARITIES.find((item) => item === value);
    return rarity ? 'rarity-' + rarity.toLowerCase().replace(/[^a-z]+/g, '-') : '';
  };
  const imageSrc = (url) => url && A.getMode() === 'server' ? '/api/img-cache?url=' + encodeURIComponent(url) : url;
  const catName = (c) => { const x = L.CATS.find((q) => q[0] === c) || L.CATS[6]; return T(x[2], x[3]); };
  const field = (l, i) => `<div class="field"><label>${l}</label>${i}</div>`;
  const VAR = { normal: ['Normal', 'Normal', ''], neon: ['✨ Neon', '✨ Neon', 'var(--good)'], mega: ['🌈 Mega', '🌈 Mega', 'var(--violet)'] };

  document.addEventListener('error', (event) => {
    const img = event.target;
    if (!(img instanceof HTMLImageElement) || !img.hasAttribute('data-image-fallback')) return;
    img.hidden = true;
    if (img.nextElementSibling) img.nextElementSibling.hidden = false;
  }, true);

  function card(x) {
    const v = VAR[x.variant || 'normal'];
    const emoji = x.emoji || (x.cat === 'egg' ? '🥚' : L.catEmoji(x.cat));
    return `<div class="inv ${x.variant || ''} ${x.cat === 'pet' ? rarityClass(x.rarity) : ''}"><div class="inv-em">${x.image ? `<img data-image-fallback src="${esc(imageSrc(x.image))}" alt="" loading="lazy"><span class="inv-image-fallback" hidden>${esc(emoji)}</span>` : esc(emoji)}</div><div class="inv-nm">${esc(x.name)}</div>
      <div class="inv-sub"><span class="chip">${catName(x.cat)}</span>${x.cat === 'pet' && x.variant !== 'normal' ? `<span class="chip vio">${T(v[0], v[1])}</span>` : ''}${x.cat === 'pet' && x.rarity ? `<span class="chip">${esc(x.rarity)}</span>` : ''}${x.cat === 'pet' && x.age ? `<span class="chip">${esc(x.age)}</span>` : ''}${x.fly ? '<span class="chip">F</span>' : ''}${x.ride ? '<span class="chip">R</span>' : ''}${x.value ? `<span class="chip">${A.K(x.value)}</span>` : ''}</div>
      ${x.note ? `<div class="hint" style="margin-top:6px">${esc(x.note)}</div>` : ''}
      <div class="inv-qty"><button data-inv="dec" data-id="${esc(x.id)}">−</button><b>${x.qty}</b><button data-inv="inc" data-id="${esc(x.id)}">+</button><span style="flex:1"></span><button class="btn sm ghost" data-inv="edit" data-id="${esc(x.id)}">✏️</button></div></div>`;
  }
  function filtered() {
    const q = ui.invQ.trim().toLowerCase();
    return P().inventory.filter((x) => (ui.invCat === 'all' || x.cat === ui.invCat) && (!q || x.name.toLowerCase().includes(q))).sort((a, b) => a.cat.localeCompare(b.cat) || a.name.localeCompare(b.name));
  }
  function grid() {
    const list = filtered();
    if (!P().inventory.length) return `<div class="empty"><div class="e">🎒</div>${T('Dein Inventar ist noch leer. Trag dein erstes Item ein!', 'Your inventory is empty. Add your first item!')}<div style="margin-top:14px"><button class="btn pri" data-inv="add">＋ ${T('Item hinzufügen', 'Add item')}</button></div></div>`;
    if (!list.length) return `<div class="empty"><div class="e">🔎</div>${T('Nichts gefunden.', 'Nothing found.')}</div>`;
    return `<div class="invgrid">${list.map(card).join('')}</div>`;
  }
  function fusionCard() {
    const f = L.fusion(P()).filter((x) => x.normal >= 1 || x.neon >= 1);
    return `<div class="card"><h3>✨ ${T('Neon- & Mega-Helfer', 'Neon & mega helper')}</h3>${f.length ? `<div class="list fus">${f.slice(0, 8).map((x) => `<div class="it"><span class="em">${esc(x.emoji || '🐾')}</span><div class="tx"><b>${esc(x.name)}</b><span>${x.normal}× Normal · ${x.neon}× Neon · ${x.mega}× Mega</span></div>
      ${x.canNeon ? `<button class="btn sm good" data-inv="neon" data-name="${esc(x.name)}">✨ ${T('Neon machen', 'Make neon')}</button>` : `<span class="chip">${T('noch', 'need')} ${x.toNeon || 4} ${T('für Neon', 'for neon')}</span>`}
      ${x.canMega ? `<button class="btn sm good" data-inv="mega" data-name="${esc(x.name)}">🌈 ${T('Mega machen', 'Make mega')}</button>` : x.neon ? `<span class="chip">${T('noch', 'need')} ${x.toMega} ${T('Neon', 'neon')}</span>` : ''}</div>`).join('')}</div>` : `<div class="hint">${T('Sobald du Pets im Inventar hast, siehst du hier, wie weit du von Neon und Mega entfernt bist.', 'Once you have pets in your inventory, you will see how close you are to neon and mega.')}</div>`}
      <div class="hint" style="margin-top:8px">${T('Regel: 4 gleiche, ausgewachsene Pets → 1 Neon · 4 Neons → 1 Mega.', 'Rule: 4 identical fully-grown pets → 1 neon · 4 neons → 1 mega.')}</div></div>`;
  }
  function pInventar() {
    const t = L.invTotals(P());
    const cats = [['all', '🗂️', T('Alle', 'All')]].concat(L.CATS.map((c) => [c[0], c[1], T(c[2], c[3])]));
    return `<div class="grid g4">${A.kpi ? '' : ''}<div class="card kpi glow"><h3>🎒 ${T('Items gesamt', 'Total items')}</h3><div class="v">${L.num(t.items)}</div><div class="s">${t.kinds} ${T('verschiedene', 'different')}</div></div>
      <div class="card kpi"><h3>🐾 Pets</h3><div class="v">${L.num(t.pets)}</div><div class="s">✨ ${t.neon} Neon · 🌈 ${t.mega} Mega</div></div>
      <div class="card kpi"><h3>🥚 Eggs</h3><div class="v">${L.num(t.eggs)}</div><div class="s">${T('bereit zum Ausbrüten', 'ready to hatch')}</div></div>
      <div class="card kpi"><h3>💎 ${T('Geschätzter Wert', 'Estimated value')}</h3><div class="v">${t.value ? A.K(t.value) : '–'}</div><div class="s">${T('aus deinen Wertangaben', 'from the values you entered')}</div></div></div>
      <div class="grid g21"><div class="card" id="invCard"><h3>🎒 ${T('Dein Inventar', 'Your inventory')}<span class="sp"></span><button class="btn sm" data-inv="hatch">🥚 ${T('Egg ausbrüten', 'Hatch egg')}</button><button class="btn pri sm" data-inv="add">＋ ${T('Item', 'Item')}</button></h3>
        <div class="row wrap" style="margin-bottom:12px"><input type="text" id="invQ" placeholder="🔎 ${T('Suchen…', 'Search…')}" value="${esc(ui.invQ)}" style="max-width:240px"><div class="seg">${cats.map((c) => `<button class="${ui.invCat === c[0] ? 'on' : ''}" data-inv="cat" data-v="${c[0]}">${c[1]} ${c[2]}</button>`).join('')}</div></div>
        <div id="invGrid">${grid()}</div></div>${fusionCard()}</div>`;
  }
  window.PagesInv = { pInventar };

  // ---------- Dialoge ----------
  function dlgItem(edit, pre) {
    const x = edit || Object.assign({ cat: 'pet', name: '', emoji: '', variant: 'normal', rarity: '', age: '', fly: false, ride: false, qty: 1, value: '', note: '' }, pre || {});
    let catalogOpen = !edit, catalogQuery = '', catalogFilter = x.cat === 'egg' ? 'egg' : 'all', catalogCategory = x.cat;
    const catalogMarkup = (cat) => {
      const q = catalogQuery.trim().toLocaleLowerCase();
      const catalog = window.PET_CATALOG || [];
      const pets = catalog.filter((item) => item.kind === 'pet').length, eggs = catalog.filter((item) => item.kind === 'egg').length;
      const all = catalog.map((item, index) => ({ item, index })).filter(({ item }) => (catalogFilter === 'all' || item.kind === catalogFilter) && (!q || item.name.toLocaleLowerCase().includes(q)));
      return `<div class="seg pet-catalog-tabs">${[['all', T('Alle', 'All')], ['pet', `Pets (${pets})`], ['egg', `Eggs (${eggs})`]].map(([key, label]) => `<button type="button" class="${catalogFilter === key ? 'on' : ''}" data-catalog-filter="${key}">${label}</button>`).join('')}</div>
        <div class="pet-catalog-grid">${all.map(({ item, index }) => `<button type="button" class="pet-catalog-item" data-catalog-item="${index}" title="${esc(item.name)}">${item.image ? `<img data-image-fallback src="${esc(imageSrc(item.image))}" alt="" loading="lazy"><span class="pet-image-fallback" hidden>${item.kind === 'egg' ? '🥚' : '🐾'}</span>` : `<span class="pet-image-fallback">${item.kind === 'egg' ? '🥚' : '🐾'}</span>`}<span>${esc(item.name)}</span></button>`).join('') || `<div class="hint">${T('Keine Treffer.', 'No matches.')}</div>`}</div><div class="hint">${all.length} ${T('Treffer', 'matches')}</div>`;
    };
    A.modal({
      title: edit ? T('Item bearbeiten', 'Edit item') : '＋ ' + T('Neues Item', 'New item'),
      body: `<div class="two">${field(T('Kategorie', 'Category'), `<select name="cat">${L.CATS.map((c) => `<option value="${c[0]}" ${x.cat === c[0] ? 'selected' : ''}>${c[1]} ${T(c[2], c[3])}</option>`).join('')}</select>`)}${field(T('Menge', 'Quantity'), `<input type="number" name="qty" value="${x.qty}" min="0" step="1">`)}</div>
        <div class="two">${field('Name', `<input type="text" name="name" value="${esc(x.name)}" placeholder="${T('z. B. Shadow Dragon', 'e.g. Shadow Dragon')}" list="invNames">`)}${field('Emoji', `<input type="text" name="emoji" value="${esc(x.emoji)}" placeholder="${L.catEmoji(x.cat)}">`)}</div>
        <input type="hidden" name="image" value="${esc(x.image || '')}">
        <div id="catalogTools" class="catalog-tools" style="${x.cat === 'pet' || x.cat === 'egg' ? '' : 'display:none'}"><button type="button" class="btn sm" id="catalogToggle">🐾 ${T('Adopt Me! Pet- & Egg-Katalog', 'Adopt Me! pet & egg catalogue')}</button><div id="catalogPanel" ${catalogOpen ? '' : 'hidden'}><input type="search" id="catalogSearch" name="catalogSearch" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="🔎 ${T('Name suchen…', 'Search names…')}" value="${esc(catalogQuery)}"><div id="catalogResults">${catalogMarkup(x.cat)}</div><div class="hint">${T('Namen und Vorschaubilder: Adopt Me Wiki / Fandom.', 'Names and previews: Adopt Me Wiki / Fandom.')}</div></div></div>
        <datalist id="invNames">${[...new Set(P().inventory.map((i) => i.name))].map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
        <div id="f_pet" style="${x.cat === 'pet' ? '' : 'display:none'}"><div class="two">${field(T('Stufe', 'Stage'), `<select name="variant"><option value="normal" ${x.variant === 'normal' ? 'selected' : ''}>Normal</option><option value="neon" ${x.variant === 'neon' ? 'selected' : ''}>✨ Neon</option><option value="mega" ${x.variant === 'mega' ? 'selected' : ''}>🌈 Mega</option></select>`)}
          <div class="field"><label>${T('Eigenschaften', 'Properties')}</label><div class="row" style="gap:18px;height:42px"><label class="row" style="gap:6px"><input type="checkbox" name="fly" ${x.fly ? 'checked' : ''}> Fly</label><label class="row" style="gap:6px"><input type="checkbox" name="ride" ${x.ride ? 'checked' : ''}> Ride</label></div></div></div></div>
        <div id="f_pet_meta" style="${x.cat === 'pet' ? '' : 'display:none'}"><div class="two">${field(T('Seltenheit', 'Rarity'), `<select name="rarity"><option value="">${T('Nicht festgelegt', 'Not set')}</option>${RARITIES.map((rarity) => `<option value="${rarity}" ${x.rarity === rarity ? 'selected' : ''}>${rarity}</option>`).join('')}</select>`)}
          ${field(T('Wachstums-Alter', 'Growth age'), `<select name="age"><option value="">${T('Nicht festgelegt', 'Not set')}</option>${AGES.map((age) => `<option value="${age}" ${x.age === age ? 'selected' : ''}>${age}</option>`).join('')}</select>`)}</div></div>
        <div class="two">${field(T('Wert pro Stück (optional)', 'Value each (optional)'), `<input type="number" name="value" value="${x.value || ''}" min="0">`)}${field(T('Notiz (optional)', 'Note (optional)'), `<input type="text" name="note" value="${esc(x.note || '')}">`)}</div>`,
      extraBtn: edit ? `<button class="btn bad" id="mdel">${T('Löschen', 'Delete')}</button>` : '',
      onInput: (v, el) => {
        el.querySelector('#f_pet').style.display = v.cat === 'pet' ? '' : 'none';
        el.querySelector('#f_pet_meta').style.display = v.cat === 'pet' ? '' : 'none';
        el.querySelector('#catalogTools').style.display = (v.cat === 'pet' || v.cat === 'egg') ? '' : 'none';
        if (v.cat !== catalogCategory) {
          catalogCategory = v.cat;
          catalogFilter = v.cat === 'egg' ? 'egg' : 'pet';
          const results = el.querySelector('#catalogResults');
          if (results && catalogOpen) results.innerHTML = catalogMarkup(v.cat);
        }
      },
      onOpen: (el) => {
        el.querySelector('#catalogToggle').onclick = () => { catalogOpen = !catalogOpen; el.querySelector('#catalogPanel').hidden = !catalogOpen; if (catalogOpen) el.querySelector('#catalogSearch').focus(); };
        el.querySelector('#catalogSearch').oninput = (e) => { catalogQuery = e.target.value; el.querySelector('#catalogResults').innerHTML = catalogMarkup(el.querySelector('[name=cat]').value); };
        el.querySelector('#catalogResults').onclick = (e) => {
          const tab = e.target.closest('[data-catalog-filter]');
          if (tab) {
            catalogFilter = tab.dataset.catalogFilter;
            el.querySelector('#catalogResults').innerHTML = catalogMarkup(el.querySelector('[name=cat]').value);
            I18n.apply(el.querySelector('#catalogResults'));
            return;
          }
          const b = e.target.closest('[data-catalog-item]'); if (!b) return;
          const chosen = (window.PET_CATALOG || [])[+b.dataset.catalogItem]; if (!chosen) return;
          catalogFilter = chosen.kind;
          el.querySelector('[name=cat]').value = chosen.kind;
          el.querySelector('[name=name]').value = chosen.name;
          el.querySelector('[name=emoji]').value = chosen.kind === 'egg' ? '🥚' : '🐾';
          el.querySelector('[name=image]').value = chosen.image || '';
          el.querySelector('[name=cat]').dispatchEvent(new Event('input', { bubbles: true }));
        };
        const d = el.querySelector('#mdel'); if (d) d.onclick = () => { if (confirm('Item wirklich löschen?')) { A.act(() => { P().inventory.splice(P().inventory.indexOf(edit), 1); }, T('Item gelöscht', 'Item deleted')); document.getElementById('modal').remove(); } };
      },
      onOk: (v) => {
        if (!v.name.trim()) return false;
        const o = { cat: v.cat, name: v.name.trim(), emoji: v.emoji.trim(), image: v.image || '', qty: Math.max(0, Math.round(+v.qty || 0)), value: +v.value || null, note: v.note, variant: v.cat === 'pet' ? v.variant : '', rarity: v.cat === 'pet' ? v.rarity : '', age: v.cat === 'pet' ? v.age : '', fly: v.cat === 'pet' && !!v.fly, ride: v.cat === 'pet' && !!v.ride };
        A.act(() => {
          if (edit) Object.assign(edit, o);
          else {
            const added = L.invAdd(P(), o);
            if (o.image) added.image = o.image;
          }
        }, T('Gespeichert', 'Saved'));
      },
    });
  }
  function dlgHatch() {
    const eggs = P().inventory.filter((x) => x.cat === 'egg' && x.qty > 0);
    if (!eggs.length) { A.toast(T('Du hast keine Eggs im Inventar. Füge zuerst eins hinzu.', 'You have no eggs in your inventory. Add one first.')); return; }
    const row = (i) => `<div class="two" style="margin-bottom:8px"><input type="text" name="n${i}" placeholder="${T('Pet-Name', 'Pet name')} ${i + 1}" list="invNames"><input type="number" name="q${i}" value="${i === 0 ? 1 : ''}" min="0" placeholder="${T('Anzahl', 'Qty')}"></div>`;
    A.modal({
      title: '🥚 ' + T('Egg ausbrüten', 'Hatch egg'),
      body: field('Egg', `<select name="egg">${eggs.map((e) => `<option value="${esc(e.id)}">${esc(e.emoji || '🥚')} ${esc(e.name)} (${e.qty}×)</option>`).join('')}</select>`) + field(T('Wie viele ausgebrütet?', 'How many hatched?'), `<input type="number" name="cnt" value="1" min="1">`) +
        `<div class="field"><label>${T('Was ist geschlüpft?', 'What hatched?')}</label>${[0, 1, 2, 3].map(row).join('')}</div><datalist id="invNames">${[...new Set(P().inventory.filter((i) => i.cat === 'pet').map((i) => i.name))].map((n) => `<option value="${esc(n)}">`).join('')}</datalist>`,
      onOk: (v) => {
        const egg = P().inventory.find((x) => x.id === v.egg), cnt = Math.max(1, Math.round(+v.cnt || 1));
        A.act(() => { egg.qty = Math.max(0, egg.qty - cnt); for (let i = 0; i < 4; i++) { const n = (v['n' + i] || '').trim(), q = Math.round(+v['q' + i] || 0); if (n && q > 0) L.invAdd(P(), { cat: 'pet', name: n, variant: 'normal', qty: q }); } P().inventory = P().inventory.filter((x) => x.qty > 0 || x.cat !== 'egg'); }, '🥚 ' + T('Ausgebrütet', 'Hatched'));
      },
    });
  }
  function fuse(name, kind) {
    A.act(() => {
      const inv = P().inventory, from = kind === 'neon' ? 'normal' : 'neon', to = kind === 'neon' ? 'neon' : 'mega';
      let need = 4; for (const x of inv.filter((q) => q.cat === 'pet' && q.name.toLowerCase() === name.toLowerCase() && (q.variant || 'normal') === from)) { const t = Math.min(need, x.qty); x.qty -= t; need -= t; }
      const base = inv.find((q) => q.cat === 'pet' && q.name.toLowerCase() === name.toLowerCase()) || {};
      P().inventory = inv.filter((x) => x.qty > 0); L.invAdd(P(), { cat: 'pet', name, emoji: base.emoji, variant: to, qty: 1, fly: false, ride: false });
    }, kind === 'neon' ? '✨ Neon!' : '🌈 Mega!');
    Pip.react('fuse', { mega: kind === 'mega' }); if (kind === 'mega') Pip.confetti(160);
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-inv]'); if (!b) return; const a = b.dataset.inv, item = P().inventory.find((x) => x.id === b.dataset.id);
    if (a === 'add') dlgItem(); else if (a === 'hatch') dlgHatch(); else if (a === 'edit') dlgItem(item);
    else if (a === 'inc') A.act(() => { item.qty++; }); else if (a === 'dec') A.act(() => { item.qty = Math.max(0, item.qty - 1); if (!item.qty && item.cat !== 'egg') P().inventory.splice(P().inventory.indexOf(item), 1); });
    else if (a === 'cat') { ui.invCat = b.dataset.v; window.__render(); }
    else if (a === 'neon' || a === 'mega') fuse(b.dataset.name, a);
  });
  document.addEventListener('input', (e) => { if (e.target.id === 'invQ') { ui.invQ = e.target.value; const g = document.getElementById('invGrid'); if (g) { g.innerHTML = grid(); I18n.apply(g); } } });
  A.dlgItem = dlgItem;
})();
