// Fertig zusammengesetzte Bar mit Spielfläche und Beispielen, damit die KI (und jeder mit dem Link) sieht, wie sie wirkt
module.exports = ({ k, v, t, al, linien, esc }) => {
  const s = k.bildschirm,
    f = k.fenster || [],
    ecken = f.length ? 'M' + f.map((p) => p.join(' ')).join('L') + 'Z' : '',
    form = k.umriss || ecken,
    ab = Math.min(al.b, al.h / 0.42),
    platz = (x, y, b, h) => `left:${x}px;top:${y}px;width:${b}px;height:${h}px`,
    maske = encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080"><path d="${form}" stroke="#000" stroke-width="14" stroke-linejoin="round"/></svg>`,
    ),
    seit = Math.floor(Date.now() / 6e4) * 6e4 - 6e4,
    rahmen = (ebene, stil) =>
      `<iframe sandbox="allow-scripts" src="${esc(k.url)}?ebene=${ebene}&amp;stumm=1&amp;seit=${seit}" style="${stil}"></iframe>`,
    loch = s ? `M${s.x} ${s.y}h${s.b}v${s.h}h${-s.b}Z${k.davor || ''}` : '',
    strich = (r, farbe) => `<rect x="${r.x}" y="${r.y}" width="${r.b}" height="${r.h}" stroke="${farbe}"/>`;
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>${esc(k.name)}</title><style>
html,body{margin:0;background:#000;overflow:hidden}
#b{position:relative;width:1920px;height:1080px;overflow:hidden}#b>*{position:absolute;left:0;top:0}
iframe{width:1920px;height:1080px;border:0}
.s{background:linear-gradient(135deg,#26324a,#4a2a55);color:#fff;font:600 44px system-ui,sans-serif;display:grid;place-items:center}
.t{box-sizing:border-box;display:grid;place-items:center;text-align:center;border:4px solid #ff8d6b;border-radius:40px;color:#fff;font:700 24px/1.25 system-ui,sans-serif;background:repeating-linear-gradient(135deg,#7a3b28 0 16px,#5c2a1b 16px 32px)}
.c{box-sizing:border-box;padding:4px 8px;display:flex;flex-direction:column;justify-content:flex-end;overflow:hidden;color:#fff;font:600 20px/1.34 system-ui,sans-serif;text-shadow:0 1px 2px #000}.c p{margin:4px 0}
.a{display:grid;place-content:center;text-align:center;border-radius:18px;background:rgba(20,16,30,.82);color:#fff;font:700 ${Math.round(ab * 0.075)}px/1.25 system-ui,sans-serif}
</style></head><body><div id="b">
${s ? `<div class="s" style="${platz(s.x, s.y, s.b, s.h)}">Hier läuft das Spiel</div>` : ''}
${form ? rahmen('hinten', `-webkit-mask:url(&quot;data:image/svg+xml,${maske}&quot;) 0 0/1920px 1080px no-repeat`) : ''}
<div class="t" style="${platz(v.x, v.y, v.b, Math.round(v.b * 1.6))}">Toffels<br>Avatar</div>
${rahmen('vorne', `clip-path:path(evenodd,'M0 0H1920V1080H0Z${loch}${form}')`)}
${k.chat ? '' : `<div class="c" style="${platz(t.x, t.y, t.b, t.h)}"><p><b style="color:#8d84ff">zuschauer_1</b>: So sieht der Chat hier aus.</p><p><b style="color:#4fd6a8">zuschauer_2</b>: Passt die Schrift auf die Tafel?</p></div>`}
<div class="a" style="${platz(al.x + (al.b - ab) / 2, al.y + (al.h - ab * 0.42) / 2, ab, ab * 0.42)}">Hier erscheinen Alerts<br><span style="color:#ffd24a">zuschauer_3 folgt jetzt</span></div>
${linien ? `<svg width="1920" height="1080" fill="none" stroke-width="4" stroke-dasharray="12 8"><path d="${ecken}" stroke="#ffd24a"/>${s ? strich(s, '#4fd6a8') : ''}${strich({ ...v, h: Math.round(v.b * 1.6) }, '#ff8d6b')}${strich(t, '#fff')}${strich(al, '#d58bff')}</svg>` : ''}
</div></body></html>`;
};
