/* PetTracker – kleine SVG-Chart-Bibliothek */
(function (root) {
  const C = {}; let gid = 0;
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  C.esc = esc;

  function niceTicks(min, max, n) {
    if (min === max) { max = min + 1; }
    const span = max - min, step0 = span / Math.max(1, n);
    const mag = Math.pow(10, Math.floor(Math.log10(step0)));
    const norm = step0 / mag;
    const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
    const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step, out = [];
    for (let v = lo; v <= hi + step / 2; v += step) out.push(+v.toFixed(6));
    return out;
  }
  C.niceTicks = niceTicks;

  function timeTicks(t0, t1) {
    const span = t1 - t0, out = [], day = 86400000;
    if (span <= 36 * 3600000) {
      const step = span <= 8 * 3600000 ? 3600000 : 3 * 3600000;
      let t = Math.ceil(t0 / step) * step;
      for (; t <= t1; t += step) out.push({ x: t, label: new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) });
      return out;
    }
    const d0 = new Date(t0); d0.setHours(24, 0, 0, 0);
    const days = Math.ceil(span / day), every = days > 40 ? 7 : days > 16 ? 2 : 1;
    let i = 0;
    for (let t = d0.getTime(); t <= t1; i++) {
      if (i % every === 0) out.push({ x: t, label: new Date(t).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }) });
      const d = new Date(t); d.setDate(d.getDate() + 1); d.setHours(0, 0, 0, 0); t = d.getTime();
    }
    return out;
  }
  C.timeTicks = timeTicks;

  function frame(w, h, inner, cls) {
    return `<svg class="chart ${cls || ''}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" role="img">${inner}</svg>`;
  }

  // ---------- Linien-/Flächendiagramm ----------
  C.line = (o) => {
    const w = o.w || 760, h = o.h || 280, pad = Object.assign({ l: 58, r: 16, t: 14, b: 30 }, o.pad || {});
    const iw = w - pad.l - pad.r, ih = h - pad.t - pad.b, id = 'g' + ++gid;
    const all = o.series.flatMap((s) => s.pts);
    if (!all.length) return frame(w, h, `<text x="${w / 2}" y="${h / 2}" class="c-empty" text-anchor="middle">Noch keine Daten</text>`);
    let x0 = o.x0 != null ? o.x0 : Math.min(...all.map((p) => p[0])), x1 = o.x1 != null ? o.x1 : Math.max(...all.map((p) => p[0]));
    if (x0 === x1) { x0 -= 3600000; x1 += 3600000; }
    let ys = all.map((p) => p[1]).concat((o.hlines || []).map((l) => l.y));
    let y0 = o.y0 != null ? o.y0 : Math.min(0, ...ys), y1 = o.y1 != null ? o.y1 : Math.max(...ys);
    const yt = niceTicks(y0, y1, 5); y0 = yt[0]; y1 = yt[yt.length - 1];
    const X = (v) => pad.l + ((v - x0) / (x1 - x0)) * iw, Y = (v) => pad.t + ih - ((v - y0) / (y1 - y0)) * ih;
    let s = '<defs>' + o.series.map((se, i) => `<linearGradient id="${id}a${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${esc(se.color)}" stop-opacity=".38"/><stop offset="100%" stop-color="${esc(se.color)}" stop-opacity="0"/></linearGradient>`).join('') + '</defs>';
    for (const v of yt) s += `<line class="c-grid" x1="${pad.l}" x2="${w - pad.r}" y1="${Y(v)}" y2="${Y(v)}"/><text class="c-ax" x="${pad.l - 8}" y="${Y(v) + 4}" text-anchor="end">${esc(o.yFmt ? o.yFmt(v) : v)}</text>`;
    const xt = o.xTicks || timeTicks(x0, x1);
    for (const t of xt) if (t.x >= x0 && t.x <= x1) s += `<line class="c-grid v" x1="${X(t.x)}" x2="${X(t.x)}" y1="${pad.t}" y2="${pad.t + ih}"/><text class="c-ax" x="${X(t.x)}" y="${h - 9}" text-anchor="middle">${esc(t.label)}</text>`;
    for (const l of o.hlines || []) s += `<line x1="${pad.l}" x2="${w - pad.r}" y1="${Y(l.y)}" y2="${Y(l.y)}" stroke="${esc(l.color)}" stroke-width="1.5" stroke-dasharray="6 5" opacity=".85"/><text class="c-lbl" x="${w - pad.r - 4}" y="${Y(l.y) - 6}" text-anchor="end" fill="${esc(l.color)}">${esc(l.label)}</text>`;
    for (const l of o.vlines || []) s += `<line x1="${X(l.x)}" x2="${X(l.x)}" y1="${pad.t}" y2="${pad.t + ih}" stroke="${esc(l.color)}" stroke-width="1.5" stroke-dasharray="4 4" opacity=".8"/><text class="c-lbl" x="${X(l.x) - 5}" y="${pad.t + 12}" text-anchor="end" fill="${esc(l.color)}">${esc(l.label)}</text>`;
    o.series.forEach((se, i) => {
      const pts = se.pts.map((p) => [X(p[0]), Y(p[1])]);
      if (!pts.length) return;
      const d = se.step ? pts.map((p, j) => (j ? `H${p[0]}V${p[1]}` : `M${p[0]},${p[1]}`)).join('') : pts.map((p, j) => (j ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('');
      if (se.area) s += `<path d="${d}L${pts[pts.length - 1][0]},${pad.t + ih}L${pts[0][0]},${pad.t + ih}Z" fill="url(#${id}a${i})"/>`;
      s += `<path d="${d}" fill="none" stroke="${esc(se.color)}" stroke-width="${se.width || 2.6}" stroke-linejoin="round" stroke-linecap="round" ${se.dash ? `stroke-dasharray="${se.dash}"` : ''} ${se.glow ? 'class="c-glow"' : ''}/>`;
      if (se.dots) se.pts.forEach((p, j) => { if (p[2]) s += `<circle class="c-dot" data-tip="${esc(p[2])}" cx="${pts[j][0]}" cy="${pts[j][1]}" r="${se.dotR || 4.5}" fill="${esc(se.color)}"/>`; });
    });
    for (const m of o.markers || []) s += `<g data-tip="${esc(m.tip)}" class="c-mk"><path d="M${X(m.x)},${Y(m.y) + 3}l-6,11h12z" fill="${esc(m.color)}"/><circle cx="${X(m.x)}" cy="${Y(m.y)}" r="${m.r || 3}" fill="${esc(m.color)}"/></g>`;
    return frame(w, h, s);
  };

  // ---------- Balken ----------
  C.bars = (o) => {
    const w = o.w || 760, h = o.h || 260, pad = Object.assign({ l: 58, r: 14, t: 14, b: 34 }, o.pad || {});
    const iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
    const bs = o.bars;
    if (!bs.length) return frame(w, h, `<text x="${w / 2}" y="${h / 2}" class="c-empty" text-anchor="middle">Noch keine Daten</text>`);
    const vals = bs.map((b) => b.value).filter((v) => v != null);
    let y0 = Math.min(0, ...vals), y1 = Math.max(0, ...vals, o.hline ? o.hline.y : 0);
    const yt = niceTicks(y0, y1, 5); y0 = yt[0]; y1 = yt[yt.length - 1];
    const Y = (v) => pad.t + ih - ((v - y0) / (y1 - y0)) * ih;
    const bw = iw / bs.length, gap = Math.min(14, bw * 0.28), id = 'b' + ++gid;
    let s = '<defs>' + (o.colors || []).map((c, i) => `<linearGradient id="${id}${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${esc(c)}"/><stop offset="1" stop-color="${esc(c)}" stop-opacity=".55"/></linearGradient>`).join('') + '</defs>';
    for (const v of yt) s += `<line class="c-grid" x1="${pad.l}" x2="${w - pad.r}" y1="${Y(v)}" y2="${Y(v)}"/><text class="c-ax" x="${pad.l - 8}" y="${Y(v) + 4}" text-anchor="end">${esc(o.yFmt ? o.yFmt(v) : v)}</text>`;
    bs.forEach((b, i) => {
      const x = pad.l + i * bw + gap / 2, bwid = bw - gap;
      if (b.value != null) {
        const yv = Y(b.value), yz = Y(0), top = Math.min(yv, yz), hh = Math.max(1.5, Math.abs(yz - yv));
        const fillc = b.color ? (b.gradient != null ? `url(#${id}${b.gradient})` : b.color) : 'var(--accent)';
        s += `<rect class="c-bar" data-tip="${esc(b.tip || '')}" x="${x}" y="${top}" width="${bwid}" height="${hh}" rx="${Math.min(7, bwid / 3)}" fill="${esc(fillc)}"/>`;
        if (o.valueLabels && bwid > 26) s += `<text class="c-val" x="${x + bwid / 2}" y="${top - 5}" text-anchor="middle">${esc(o.valueLabels(b.value))}</text>`;
      }
      if (b.label != null && (bs.length <= 16 || i % Math.ceil(bs.length / 16) === 0)) s += `<text class="c-ax" x="${x + bwid / 2}" y="${h - 12}" text-anchor="middle">${esc(b.label)}</text>`;
    });
    if (o.hline) s += `<line x1="${pad.l}" x2="${w - pad.r}" y1="${Y(o.hline.y)}" y2="${Y(o.hline.y)}" stroke="${esc(o.hline.color)}" stroke-width="1.6" stroke-dasharray="6 5"/><text class="c-lbl" x="${w - pad.r - 4}" y="${Y(o.hline.y) - 6}" text-anchor="end" fill="${esc(o.hline.color)}">${esc(o.hline.label)}</text>`;
    if (o.line) { // zweite Linie auf eigener Achse
      const lv = o.line.pts.filter((p) => p != null), ly1 = Math.max(...lv) * 1.15 || 1;
      const LY = (v) => pad.t + ih - (v / ly1) * ih;
      const d = o.line.pts.map((v, i) => (v == null ? null : [pad.l + i * bw + bw / 2, LY(v), v])).filter(Boolean);
      s += `<path d="${d.map((p, j) => (j ? 'L' : 'M') + p[0] + ',' + p[1]).join('')}" fill="none" stroke="${esc(o.line.color)}" stroke-width="2.4"/>`;
      d.forEach((p) => { s += `<circle class="c-dot" data-tip="${esc(o.line.tip(p[2]))}" cx="${p[0]}" cy="${p[1]}" r="4" fill="${esc(o.line.color)}"/>`; });
    }
    return frame(w, h, s);
  };

  // ---------- Ring ----------
  C.ring = (frac, o) => {
    o = o || {}; const size = o.size || 150, sw = o.stroke || 14, r = (size - sw) / 2, c = 2 * Math.PI * r, id = 'r' + ++gid;
    frac = Math.max(0, Math.min(1, frac));
    return `<svg class="ring" viewBox="0 0 ${size} ${size}"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${esc(o.c1 || '#7c5cff')}"/><stop offset="1" stop-color="${esc(o.c2 || '#35d0ff')}"/></linearGradient></defs>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--track)" stroke-width="${sw}"/>
      <circle class="ring-v" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="url(#${id})" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - frac)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
      <text x="50%" y="${o.sub ? size / 2 - 4 : size / 2}" text-anchor="middle" dominant-baseline="central" class="ring-t">${esc(o.text != null ? o.text : Math.round(frac * 100) + '%')}</text>${o.sub ? `<text x="50%" y="${size / 2 + 24}" text-anchor="middle" class="ring-s">${esc(o.sub)}</text>` : ''}</svg>`;
  };

  // ---------- Donut ----------
  C.donut = (parts, o) => {
    o = o || {}; const size = o.size || 200, sw = o.stroke || 34, r = (size - sw) / 2, c = 2 * Math.PI * r;
    const total = parts.reduce((a, p) => a + p.value, 0);
    if (total <= 0) return `<svg class="donut" viewBox="0 0 ${size} ${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--track)" stroke-width="${sw}"/><text x="50%" y="50%" text-anchor="middle" dominant-baseline="central" class="ring-t">fertig 🎉</text></svg>`;
    let off = 0, s = `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--track)" stroke-width="${sw}"/>`;
    for (const p of parts) {
      const len = (p.value / total) * c;
      s += `<circle class="c-seg" data-tip="${esc(p.tip || p.label)}" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${esc(p.color)}" stroke-width="${sw}" stroke-dasharray="${Math.max(0, len - 2)} ${c - Math.max(0, len - 2)}" stroke-dashoffset="${-off}" transform="rotate(-90 ${size / 2} ${size / 2})"/>`;
      off += len;
    }
    return `<svg class="donut" viewBox="0 0 ${size} ${size}">${s}<text x="50%" y="46%" text-anchor="middle" class="ring-s">${esc(o.top || '')}</text><text x="50%" y="58%" text-anchor="middle" class="ring-t sm">${esc(o.center || '')}</text></svg>`;
  };

  // ---------- Wasserfall (Session) ----------
  C.waterfall = (steps, o) => {
    o = o || {}; const w = o.w || 520, h = o.h || 230, pad = { l: 12, r: 12, t: 28, b: 38 };
    const iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
    let run = 0, bars = [];
    steps.forEach((st, i) => {
      if (st.total) { bars.push({ from: 0, to: st.value, st, i }); run = st.value; }
      else { bars.push({ from: run, to: run + st.value, st, i }); run += st.value; }
    });
    const hi = Math.max(1, ...bars.map((b) => Math.max(b.from, b.to))), lo = Math.min(0, ...bars.map((b) => Math.min(b.from, b.to)));
    const Y = (v) => pad.t + ih - ((v - lo) / (hi - lo)) * ih, bw = iw / bars.length, g = bw * 0.26;
    let s = `<line class="c-grid" x1="${pad.l}" x2="${w - pad.r}" y1="${Y(0)}" y2="${Y(0)}"/>`;
    bars.forEach((b, i) => {
      const x = pad.l + i * bw + g / 2, top = Y(Math.max(b.from, b.to)), hh = Math.max(2, Math.abs(Y(b.from) - Y(b.to)));
      s += `<rect class="c-bar" data-tip="${esc(b.st.tip || b.st.label)}" x="${x}" y="${top}" width="${bw - g}" height="${hh}" rx="8" fill="${esc(b.st.color)}"/>
        <text class="c-val" x="${x + (bw - g) / 2}" y="${top - 7}" text-anchor="middle">${esc(b.st.text)}</text>
        <text class="c-ax" x="${x + (bw - g) / 2}" y="${h - 14}" text-anchor="middle">${esc(b.st.label)}</text>`;
      if (i < bars.length - 1) s += `<line x1="${x + bw - g}" x2="${x + bw}" y1="${Y(b.to)}" y2="${Y(b.to)}" stroke="var(--muted)" stroke-dasharray="3 3"/>`;
    });
    return frame(w, h, s);
  };

  // ---------- Sparkline ----------
  C.spark = (vals, color, o) => {
    o = o || {}; const w = o.w || 160, h = o.h || 44, id = 'sp' + ++gid;
    if (vals.length < 2) return `<svg class="spark" viewBox="0 0 ${w} ${h}"><line x1="4" x2="${w - 4}" y1="${h / 2}" y2="${h / 2}" stroke="${esc(color)}" stroke-width="2.5" stroke-linecap="round" opacity=".55"/><circle cx="${w - 6}" cy="${h / 2}" r="4" fill="${esc(color)}"/></svg>`;
    const mn = Math.min(...vals), mx = Math.max(...vals), rg = mx - mn || 1;
    const pts = vals.map((v, i) => [4 + (i / (vals.length - 1)) * (w - 8), h - 5 - ((v - mn) / rg) * (h - 12)]);
    const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('');
    return `<svg class="spark" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${esc(color)}" stop-opacity=".35"/><stop offset="1" stop-color="${esc(color)}" stop-opacity="0"/></linearGradient></defs><path d="${d}L${pts[pts.length - 1][0]},${h}L${pts[0][0]},${h}Z" fill="url(#${id})"/><path d="${d}" fill="none" stroke="${esc(color)}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${pts[pts.length - 1][0]}" cy="${pts[pts.length - 1][1]}" r="3.6" fill="${esc(color)}"/></svg>`;
  };

  // ---------- Tooltip ----------
  C.bindTips = () => {
    let tip = document.getElementById('tip');
    if (!tip) { tip = document.createElement('div'); tip.id = 'tip'; document.body.appendChild(tip); }
    const move = (e) => { tip.style.left = Math.min(window.innerWidth - tip.offsetWidth - 10, e.clientX + 14) + 'px'; tip.style.top = Math.max(8, e.clientY - tip.offsetHeight - 12) + 'px'; };
    document.addEventListener('mouseover', (e) => { const t = e.target.closest && e.target.closest('[data-tip]'); if (t && t.dataset.tip) { tip.innerHTML = t.dataset.tip.replace(/\n/g, '<br>'); tip.classList.add('on'); move(e); } });
    document.addEventListener('mousemove', (e) => { if (tip.classList.contains('on')) move(e); });
    document.addEventListener('mouseout', (e) => { const t = e.target.closest && e.target.closest('[data-tip]'); if (t) tip.classList.remove('on'); });
  };

  root.Charts = C;
})(window);
