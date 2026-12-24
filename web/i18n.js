/* PetTracker – Sprachen (Deutsch ist die Quelle, Englisch wird per Wörterbuch ergänzt) */
(function (root) {
  let lang = 'de', list = null;
  const I = {};
  I.set = (l) => { lang = l === 'en' ? 'en' : 'de'; if (root.Logic) root.Logic.setLocale(lang === 'en' ? 'en-US' : 'de-DE'); document.documentElement.lang = lang; };
  I.get = () => lang;
  I.T = (de, en) => (lang === 'en' && en != null ? en : de);
  I.dict = {};
  const build = () => { list = Object.keys(I.dict).sort((a, b) => b.length - a.length).map((k) => [k, I.dict[k]]); };
  I.add = (o) => { Object.assign(I.dict, o); list = null; };
  I.tr = (s) => {
    if (lang !== 'en' || !s) return s;
    if (!list) build();
    for (const [d, e] of list) if (s.indexOf(d) >= 0) s = s.split(d).join(e);
    return s;
  };
  const ATTRS = ['placeholder', 'title', 'data-tip', 'aria-label'];
  I.apply = (el) => {
    if (lang !== 'en' || !el) return;
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
    let n; const nodes = [];
    while ((n = w.nextNode())) { const pn = n.parentNode, p = pn && pn.nodeName; if (p !== 'SCRIPT' && p !== 'STYLE' && n.nodeValue.trim() && !(pn.closest && pn.closest('[data-notr]'))) nodes.push(n); }
    for (const t of nodes) { const v = I.tr(t.nodeValue); if (v !== t.nodeValue) t.nodeValue = v; }
    const els = el.querySelectorAll ? el.querySelectorAll('[placeholder],[title],[data-tip],[aria-label]') : [];
    for (const e of els) for (const a of ATTRS) if (e.hasAttribute(a)) { const v = I.tr(e.getAttribute(a)); if (v !== e.getAttribute(a)) e.setAttribute(a, v); }
  };
  root.I18n = I;
})(window);
