// In jeder Datei steht hinten ihre Fassung. Passt eine nicht zum Server, wird neu geladen (höchstens alle 5 s)
const gemischt = (f) => {
  if (!(window.FASSUNGEN || []).some((x) => x !== f)) return false;
  let t = 0;
  try {
    t = +sessionStorage.getItem('gemischt') || 0;
    sessionStorage.setItem('gemischt', Date.now());
  } catch {}
  setTimeout(() => location.reload(), Math.max(0, 5000 - (Date.now() - t)));
  return true;
};
// Zeigt eine Chat-Nachricht mit Abzeichen und Emotes. Genutzt von Einblendung und Dashboard.
function chatInhalt(ziel, m) {
  const stueck = (t) => {
    for (const w of t.split(/( )/)) {
      const u = m.mehr && Object.hasOwn(m.mehr, w) && m.mehr[w];
      if (u) ziel.append(emoteBild(u, w));
      else if (ziel.lastChild && ziel.lastChild.nodeType === 3) ziel.lastChild.data += w;
      else ziel.append(w);
    }
  };
  const z = Array.from(m.text),
    o = [];
  (m.emotes || '')
    .split('/')
    .filter(Boolean)
    .forEach((e) => {
      const [id, p] = e.split(':');
      if (p)
        p.split(',').forEach((s) => {
          const [a, b] = s.split('-').map(Number);
          if (b >= a) o.push({ id, a, b });
        });
    });
  o.sort((a, b) => a.a - b.a);
  let i = 0;
  for (const e of o) {
    if (e.a < i) continue;
    if (e.a > i) stueck(z.slice(i, e.a).join(''));
    ziel.append(
      emoteBild(
        `https://static-cdn.jtvnw.net/emoticons/v2/${encodeURIComponent(e.id)}/default/dark/2.0`,
        z.slice(e.a, e.b + 1).join(''),
      ),
    );
    i = e.b + 1;
  }
  stueck(z.slice(i).join(''));
}
function emoteBild(u, alt) {
  const g = new Image();
  g.className = 'emo';
  g.alt = alt;
  g.title = alt;
  g.src = u;
  return g;
}
function chatKopf(ziel, m) {
  for (const u of Array.isArray(m.abz) ? m.abz : []) {
    const g = new Image();
    g.className = 'abz';
    g.alt = '';
    g.src = u;
    ziel.append(g);
  }
  const n = document.createElement('span');
  n.className = 'wer';
  n.textContent = m.name;
  n.style.color = chatFarbe(m.farbe);
  ziel.append(n);
  return n;
}
function chatFarbe(f) {
  if (!/^#[0-9a-f]{6}$/i.test(f || '')) return '#ffd27a';
  let c = [1, 3, 5].map((i) => parseInt(f.substr(i, 2), 16));
  for (let i = 0; i < 16 && 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2] < 175; i++) c = c.map((v) => v + (255 - v) * 0.25);
  return `rgb(${c.map((v) => v | 0)})`;
}
