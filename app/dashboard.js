const $ = (t, a = {}, ...k) => {
  const e = document.createElement(t);
  for (const n in a) {
    const w = a[n];
    if (n === 'text') e.textContent = w;
    else if (n.startsWith('on')) e[n] = w;
    else if (n === 'class') e.className = w;
    else if (w === true) e.setAttribute(n, '');
    else if (w !== false && w != null) e.setAttribute(n, w);
  }
  e.append(...k.filter((x) => x != null));
  return e;
};
const NAME = { chat: 'Chat', timer: 'Timer' },
  app = document.getElementById('app');
let Z = null,
  seite = 'regie',
  sicht = 'bar',
  teil = 'timer',
  versatz = 0,
  bereit = false,
  zieht = false;
const chat = [];
const meldung = $('div', { id: 'meldung', role: 'status' });
document.body.append(meldung);
let mt;
const sage = (x) => {
  meldung.textContent = x;
  clearTimeout(mt);
  mt = setTimeout(() => (meldung.textContent = ''), 3500);
};
async function tu(was, d = {}) {
  try {
    const r = await fetch('/tun', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ was, ...d, ...(Z && Z.mein ? { obs: 'mein' } : {}) }),
      }),
      j = await r.json();
    if (!r.ok) {
      sage(j.fehler);
      if (r.status === 403 && j.fehler === 'Kein Zugriff.') location.reload();
    }
    return r.ok;
  } catch {
    sage('Keine Verbindung. Probier es gleich nochmal.');
    return false;
  }
}
const knopf = (t, f, c) => $('button', { type: 'button', class: c || null, text: t, onclick: f }),
  feld = (id, l, e) => {
    e.id = id;
    return $('div', { style: 'flex:1 1 130px;min-width:0' }, $('label', { for: id, text: l }), e);
  };

// ---------- Kopf
const lage = $('div', { class: 'lage' }),
  nav = $('nav', { 'aria-label': 'Bereiche' }),
  ich = $('span', { class: 'klein' });
app.append(
  $(
    'header',
    { class: 'kopf' },
    $('span', { class: 'marke', text: 'Toffels Regie' }),
    nav,
    lage,
    ich,
    $('form', { method: 'post', action: '/raus' }, $('button', { class: 'leise', text: 'Abmelden' })),
  ),
);
const S = {
  regie: $('main', { class: 'regie' }),
  bars: $('main', { class: 'regie', hidden: true }),
  zugriff: $('main', { class: 'eng', hidden: true }),
  obs: $('main', { class: 'eng', hidden: true }),
  hoch: $('main', { class: 'hochseite', hidden: true }),
};
app.append(...Object.values(S), $('p', { class: 'fuss' }, $('a', { href: 'https://github.com/TwixPi/toffelregie', target: '_blank', text: 'Code und Szenenwechsler von TwixPi' }))); // Pflicht laut LICENSE
function navi() {
  const l = [['regie', 'Regie']];
  if (Z.ich.chef) l.push(['bars', 'Bars'], ['zugriff', 'Zugriff'], ['obs', 'Einrichten']);
  if (Z.ich.chef && window.hochkant && hochBars().length) l.push(['hoch', 'Hochkant (Beta)']);
  if (!l.some((x) => x[0] === seite)) seite = 'regie';
  const w = Z.ich.chef ? Z.leute.filter((x) => x.stand === 'wartet').length : 0;
  const k = JSON.stringify([l, seite, w]);
  if (nav.dataset.k !== k) {
    nav.dataset.k = k;
    nav.replaceChildren(
      ...l.map(([id, n]) =>
        $('button', {
          type: 'button',
          'aria-current': id === seite ? 'page' : null,
          text: n + (id === 'zugriff' && w ? ` (${w} neu)` : ''),
          onclick: () => {
            seite = id;
            alles();
          },
        }),
      ),
    );
  }
  for (const s in S) S[s].hidden = s !== seite;
}

// ---------- Vorschau mit Anfassern
const buehne = $('div', { id: 'buehne' }),
  rahmen = $('iframe', { title: 'Vorschau der Einblendungen', tabindex: '-1' }),
  griffe = {},
  wahl = $('div', { class: 'wahl' }),
  teile = $('div', { class: 'teile ab' }),
  groesse = $('input', { type: 'range', min: 40, max: 250, step: 1 }),
  gross = $('span'),
  aufbau = $('div', { class: 'ab' }),
  links = $('div', { class: 'spalte' }),
  rechts = $('div', { class: 'spalte' });
buehne.append(rahmen);
for (const n in NAME) {
  const g = $('button', { type: 'button', class: 'griff', 'aria-pressed': 'false' }, $('b', { text: NAME[n] }), $('i'));
  griffe[n] = g;
  buehne.append(g);
  g.onfocus = () => {
    teil = n;
    male();
  };
  g.onpointerdown = (v) => {
    teil = n;
    male();
    if (!Z.ich.chef) return;
    v.preventDefault();
    g.focus();
    g.setPointerCapture(v.pointerId);
    const e = { ...Z.ansichten[sicht][n] },
      f = 1920 / buehne.clientWidth,
      X = v.clientX,
      Y = v.clientY,
      gr = v.target.tagName === 'I',
      [b, h] = Z.masse[n],
      [eb, eh] = mass(n, e);
    let neu = null;
    zieht = true;
    g.onpointermove = (m) => {
      const dx = (m.clientX - X) * f,
        dy = (m.clientY - Y) * f;
      neu = { ...e };
      if (gr && n === 'chat') {
        neu.b = Math.max(140, Math.min(1920 - e.x, e.b + dx));
        neu.h = Math.max(60, Math.min(1080 - e.y, e.h + dy));
      } else if (gr)
        neu.g = Math.max(40, Math.min(250, Math.min((100 * (1920 - e.x)) / b, (100 * (1080 - e.y)) / h, e.g + 100 * Math.max(dx / b, dy / h))));
      else {
        neu.x = Math.max(0, Math.min(1920 - eb, e.x + dx));
        neu.y = Math.max(0, Math.min(1080 - eh, e.y + dy));
      }
      lege(n, neu);
      schick('zieh', { teil: n, ...neu });
    };
    g.onpointerup = g.onpointercancel = () => {
      g.onpointermove = g.onpointerup = g.onpointercancel = null;
      zieht = false;
      if (neu) {
        Object.assign(Z.ansichten[sicht][n], neu);
        schick('zieh', { teil: n, ...neu, ende: true });
        tu('platz', { ansicht: sicht, teil: n, ...neu });
      }
      male();
    };
  };
  g.onkeydown = (v) => {
    const d = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[v.key];
    if (!d || !Z.ich.chef) return;
    v.preventDefault();
    const e = Z.ansichten[sicht][n];
    tu('platz', { ansicht: sicht, teil: n, x: Math.max(0, e.x + d[0]), y: Math.max(0, e.y + d[1]), g: e.g });
  };
}
const mass = (n, e) => (n === 'chat' ? [e.b, e.h] : Z.masse[n].map((v) => (v * e.g) / 100));
const lege = (n, e) => {
  const [b, h] = mass(n, e),
    s = griffe[n].style;
  s.left = e.x / 19.2 + '%';
  s.top = e.y / 10.8 + '%';
  s.width = b / 19.2 + '%';
  s.height = h / 10.8 + '%';
};
const schick = (n, d) => {
  if (bereit) rahmen.contentWindow.postMessage({ n, d }, location.origin);
};
function skala() {
  rahmen.style.transform = `scale(${buehne.clientWidth / 1920})`;
}
new ResizeObserver(skala).observe(buehne);
function lade() {
  bereit = false;
  rahmen.src = '/vorschau/' + sicht;
  window.grundbild && grundbild();
}
addEventListener('message', (e) => {
  if (e.origin !== location.origin || e.source !== rahmen.contentWindow || e.data?.n !== 'bereit') return;
  bereit = true;
  if (Z) {
    schick('stand', Z);
    schick('chatalt', chat);
  }
});
groesse.oninput = () => {
  const e = Z.ansichten[sicht][teil];
  zieht = true;
  gross.textContent = groesse.value + ' %';
  const n = { ...e, g: +groesse.value };
  lege(teil, n);
  schick('zieh', { teil, ...n });
};
groesse.onchange = () => {
  const g = +groesse.value,
    e = Z.ansichten[sicht][teil],
    [b, h] = mass(teil, { ...e, g });
  zieht = false;
  schick('zieh', { teil, ...e, ende: true });
  tu('platz', { ansicht: sicht, teil, g, x: Math.max(0, Math.min(e.x, 1920 - b)), y: Math.max(0, Math.min(e.y, 1080 - h)) });
};
groesse.id = 'groesse';
const glabel = $('label', { for: 'groesse' });
aufbau.append(
  $('div', { class: 'zeile zwischen' }, glabel, gross),
  groesse,
  knopf(
    'Aufbau dieser Ansicht zurücksetzen',
    () => {
      if (confirm('Alle Plätze und Größen dieser Ansicht zurücksetzen?')) tu('zurueck', { ansicht: sicht });
    },
    'leise',
  ),
);
for (const [v, n] of [
  ['bar', 'Bar'],
  ['spiel', 'Gameplay'],
])
  wahl.append(
    $('button', {
      type: 'button',
      'data-v': v,
      text: n,
      onclick: () => {
        sicht = v;
        lade();
        male();
      },
    }),
  );
for (const n in NAME) {
  const c = $('input', {
    type: 'checkbox',
    id: 'an-' + n,
    onchange: () => tu('zeigen', { ansicht: sicht, teil: n, an: c.checked }),
  });
  teile.append($('label', { for: 'an-' + n }, c, NAME[n]));
}
links.append($('section', { class: 'feld' }, $('div', { class: 'zeile zwischen' }, $('h2', { text: 'Ansicht' }), wahl), buehne, teile, aufbau));
function male() {
  if (!Z) return;
  for (const n in NAME) {
    const e = Z.ansichten[sicht][n];
    if (!zieht) lege(n, e);
    griffe[n].setAttribute('aria-pressed', n === teil);
    griffe[n].classList.toggle('aus', !e.an);
    griffe[n].hidden = n === 'chat' && sicht === 'bar' && !!(Z.kulisse && Z.kulisse.chat);
    document.getElementById('an-' + n).checked = e.an;
  }
  buehne.classList.toggle('nurschau', !Z.ich.chef);
  aufbau.hidden = !Z.ich.chef;
  for (const b of wahl.children) b.setAttribute('aria-pressed', b.dataset.v === sicht);
  glabel.textContent = (teil === 'chat' ? 'Schriftgröße: ' : 'Größe: ') + NAME[teil];
  if (!zieht) {
    groesse.value = Z.ansichten[sicht][teil].g;
    gross.textContent = Math.round(groesse.value) + ' %';
  }
  if (window.einblendungenMalen && document.readyState !== 'loading') {
    toffelMalen();
    einblendungenMalen();
  }
}

// ---------- Live-Spalte
const uhr = $('div', { class: 'uhr' }),
  tstart = knopf('Start', () => tu('timer', { tat: Z.timer.laeuft ? 'pause' : 'start', min: +tmin.value || 5 }), 'haupt'),
  tmin = $('input', { type: 'number', min: 1, max: 600, value: 5 }),
  ttitel = $('input', { type: 'text', maxlength: 40 }),
  tzeig = knopf('', () => tu('timer', { tat: 'zeigen', an: !Z.timer.sichtbar }));
ttitel.onchange = () => tu('timer', { tat: 'titel', titel: ttitel.value });
rechts.append(
  $(
    'section',
    { class: 'feld' },
    $('div', { class: 'zeile zwischen' }, $('h2', { text: 'Timer' }), tzeig),
    uhr,
    $(
      'div',
      { class: 'zeile ab' },
      tstart,
      knopf('+1 min', () => tu('timer', { tat: 'plus', min: 1 })),
      knopf('−1 min', () => tu('timer', { tat: 'plus', min: -1 })),
    ),
    $(
      'div',
      { class: 'zeile ab', style: 'align-items:end' },
      feld('tt', 'Text', ttitel),
      $('div', { style: 'width:84px' }, $('label', { for: 'tm', text: 'Minuten' }), Object.assign(tmin, { id: 'tm' })),
      knopf('Stellen', () => tu('timer', { tat: 'setzen', min: +tmin.value || 0 })),
    ),
  ),
);
const chatl = $('ul', { id: 'chat', class: 'liste', tabindex: 0, 'aria-label': 'Chat' });
links.append(
  $(
    'section',
    { class: 'feld' },
    $('h2', { text: 'Chat' }),
    $('p', { class: 'klein', text: 'Im Bild erscheint jede Nachricht 3 Sekunden später. Was Mods bis dahin löschen, ist nie zu sehen.' }),
    chatl,
  ),
);
S.regie.append(links, rechts);
const chatZeile = (m) => {
  const s = $('span');
  chatKopf(s, m);
  s.append(': ');
  chatInhalt(s, m);
  return s;
};
function chatMalen() {
  const unten = chatl.scrollHeight - chatl.scrollTop - chatl.clientHeight < 40;
  chatl.replaceChildren(
    ...(chat.length ? chat.map((m) => $('li', {}, chatZeile(m))) : [$('li', { class: 'klein', text: 'Noch keine Nachrichten.' })]),
  );
  if (unten) chatl.scrollTop = chatl.scrollHeight;
}
const setze = (e, v) => {
    if (document.activeElement !== e) e.value = v;
  },
  zeit = (t) => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
function regie() {
  const t = Z.timer;
  tstart.textContent = t.laeuft ? 'Pause' : 'Start';
  tzeig.textContent = t.sichtbar ? 'Aus dem Bild nehmen' : 'Im Bild zeigen';
  setze(ttitel, t.titel);
  male();
}
setInterval(() => {
  if (!Z) return;
  const t = Z.timer,
    s = Math.ceil((t.laeuft ? Math.max(0, t.ende - Date.now() - versatz) : t.rest) / 1000),
    h = Math.floor(s / 3600);
  uhr.textContent = (h ? h + ':' : '') + [Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, '0')).join(':');
}, 200);

// ---------- Zugriff (nur Chefs)
let gebaut = {};
// Nur Toffel sieht das: eigenes Passwort setzen oder die Passwort-Anmeldung ganz abschalten
function passwortFeld() {
  const p = $('input', { type: 'password', id: 'pwneu', autocomplete: 'new-password', maxlength: 200 });
  const setzen = async () => {
    const r = await fetch('/passwort-neu', { method: 'POST', body: new URLSearchParams({ passwort: p.value }) }).catch(() => null),
      j = r ? await r.json() : { fehler: 'Keine Verbindung.' };
    p.value = '';
    p.blur();
    gebaut.zug = '';
    sage(r && r.ok ? 'Neues Passwort gilt. Alles, was mit dem alten angemeldet war, ist raus.' : j.fehler);
  };
  return $(
    'section',
    { class: 'feld' },
    $('h2', { text: 'Dein Passwort' }),
    $('p', {
      class: 'klein ab',
      text: {
        fremd: 'Dieses Passwort hat dir jemand gemacht, er kennt es also. Setz hier ein eigenes, dann kennst es nur du.',
        selbst:
          'Selbst gesetzt. Hier liegt nur eine Prüfsumme davon, lesen kann es niemand. Es gilt nur für die Regie, nicht für deinen Downloadbereich.',
        aus: 'Abgeschaltet. Du kommst nur mit deinem Twitch-Konto rein. Setzt du ein Passwort, geht beides.',
      }[Z.passwort],
    }),
    $(
      'div',
      { class: 'zeile ab', style: 'align-items:end' },
      feld('pwneu', 'Neues Passwort, mindestens 10 Zeichen', p),
      knopf('Setzen', setzen, 'haupt'),
    ),
    $('p', {
      class: 'klein ab',
      text: 'Alle Anmeldungen, Stream Decks und der KI-Schlüssel, die am alten Passwort hingen, enden sofort. Kannte es jemand Falsches, mach unter „Einrichten“ auch neue OBS-Links.',
    }),
    Z.passwort === 'aus'
      ? null
      : $(
          'div',
          { class: 'ab' },
          knopf(
            'Anmelden mit Passwort abschalten',
            () => {
              if (confirm('Danach kommst du nur noch mit deinem Twitch-Konto rein. Bist du gerade mit Passwort hier, fliegst du raus. Weiter?'))
                tu('pwaus');
            },
            'leise',
          ),
        ),
  );
}
function zugriffSeite() {
  const k = JSON.stringify([Z.leute, Z.protokoll, Z.passwort]);
  if (S.zugriff.contains(document.activeElement) && document.activeElement.matches('input')) return;
  if (gebaut.zug === k) return;
  gebaut.zug = k;
  const T = { wartet: 'wartet auf dich', erlaubt: 'hat Zugriff', gesperrt: 'gesperrt' },
    O = { wartet: 0, erlaubt: 1, gesperrt: 2 },
    z = (id, tat) => tu('zugriff', { id, tat });
  S.zugriff.replaceChildren(
    $(
      'section',
      { class: 'feld' },
      $(
        'div',
        { class: 'zeile zwischen' },
        $('h2', { text: 'Wer darf an die Regie?' }),
        knopf('Mich überall abmelden', () => {
          if (confirm('Alle anderen Geräte und Stream Decks, auf denen du angemeldet bist, fliegen sofort raus. Weiter?'))
            tu('ueberall').then((ok) => ok && sage('Überall abgemeldet, nur hier nicht.'));
        }),
      ),
      $('p', {
        class: 'klein ab',
        text: 'Wer mitmachen will, meldet sich hier mit Twitch an und taucht dann in dieser Liste auf. Rein kommt nur, wen Toffel oder ein Chef freigibt, und wer Toffels Passwort kennt. Sperren wirkt sofort, auch fürs Stream Deck. Helfer wechseln Bars, bedienen den Timer samt Text und blenden Chat und Timer ein und aus. Chefs dürfen auch Plätze, Bars und Zugriff ändern.',
      }),
      $(
        'ul',
        { class: 'liste leute' },
        ...[...Z.leute]
          .sort((a, b) => O[a.stand] - O[b.stand] || a.name.localeCompare(b.name))
          .map((p) => {
            const fest = p.besitzer || p.id === Z.ich.id,
              b = [];
            if (!fest) {
              if (p.stand !== 'erlaubt') b.push(knopf('Erlauben', () => z(p.id, 'erlauben'), p.stand === 'wartet' ? 'haupt' : ''));
              else
                b.push(
                  knopf(p.rolle === 'chef' ? 'Zum Helfer machen' : 'Zum Chef machen', () => {
                    if (p.rolle === 'chef' || confirm(`${p.name} darf dann auch andere freigeben und sperren. Wirklich zum Chef machen?`))
                      z(p.id, p.rolle === 'chef' ? 'helfer' : 'chef');
                  }),
                );
              if (p.stand !== 'gesperrt') b.push(knopf(p.stand === 'wartet' ? 'Ablehnen' : 'Sperren', () => z(p.id, 'sperren')));
              else b.push(knopf('Aus der Liste', () => z(p.id, 'loeschen'), 'leise'));
            }
            return $(
              'li',
              {},
              $(
                'span',
                { class: 'wer' },
                $('b', { text: p.name }),
                $('span', { class: 'stand ' + p.stand, text: T[p.stand] }),
                $('br'),
                $('span', {
                  class: 'klein',
                  text: [p.besitzer ? 'Besitzer' : p.stand === 'erlaubt' ? (p.rolle === 'chef' ? 'Chef' : 'Helfer') : '', p.da ? 'gerade da' : '']
                    .filter(Boolean)
                    .join(', '),
                }),
              ),
              $('span', { class: 'zeile' }, ...b),
            );
          }),
      ),
    ),
    ...(Z.passwort ? [passwortFeld()] : []),
    $(
      'section',
      { class: 'feld' },
      $('h2', { text: 'Wer hat was gemacht' }),
      $('p', {
        class: 'klein ab',
        text: 'Hier steht jeder Befehl, von jedem. Gleiche kurz hintereinander stehen nur einmal. Löschen kann hier niemand etwas. Bei 300 fällt der älteste von dem weg, der die meisten hat.',
      }),
      $(
        'ul',
        { class: 'liste' },
        ...(Z.protokoll.length
          ? Z.protokoll.map((p) =>
              $(
                'li',
                {},
                $('span', {}, $('b', { text: p.name }), ' ' + p.was),
                $('span', {
                  class: 'klein',
                  text: new Date(p.zeit).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }) + ' ' + zeit(p.zeit),
                }),
              ),
            )
          : [$('li', { class: 'klein', text: 'Noch nichts passiert.' })]),
      ),
    ),
  );
}
let lk = '';
function alles() {
  navi();
  if (window.hochkant) hochkant();
  const lz = JSON.stringify([Z.chatda, !!Z.obs.bar, !!Z.obs.spiel, Z.bruecke.da, Z.ich.chef]);
  if (lk !== lz) {
    lk = lz;
    lage.replaceChildren(
      ...[
        ['Chat', Z.chatda],
        ['Bar', Z.obs.bar],
        ['Gameplay', Z.obs.spiel],
        ['OBS-Steuerung', Z.bruecke.da],
      ].map(([n, a]) =>
        n === 'OBS-Steuerung' && !a && Z.ich.chef
          ? $('button', {
              type: 'button',
              class: 'statusknopf',
              title: 'Was ist los?',
              onclick: () => {
                seite = 'obs';
                alles();
                scrollTo(0, 0);
              },
              text: n + ' aus',
            })
          : $('span', { class: a ? 'an' : null, text: n + (a ? '' : ' aus') }),
      ),
    );
  }
  ich.textContent = Z.ich.name;
  regie();
  if (Z.ich.chef) {
    zugriffSeite();
    einrichtenSeite();
    barsSeite();
    linksMalen();
  }
  kameraMalen();
  bereichMalen();
  zusatz();
}
const q = new EventSource('/strom' + (localStorage.getItem('bereich') === 'mein' ? '?obs=mein' : ''));
q.addEventListener('stand', function stand(e) {
  if (document.readyState === 'loading') return addEventListener('DOMContentLoaded', () => stand(e), { once: true });
  const erst = !Z,
    neu = JSON.parse(e.data);
  if (gemischt(neu.fassung)) return;
  if (!erst && neu.fassung !== Z.fassung) return location.reload();
  Z = neu;
  versatz = Z.jetzt - Date.now();
  if (erst) {
    if (location.hash === '#archiv' && Z.ich.chef) {
      seite = 'bars';
      history.replaceState(null, '', '/');
      setTimeout(() => document.getElementById('archiv')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 700);
    }
    lade();
    skala();
    chatMalen();
  }
  alles();
  if (erst) grundbild();
  schick('stand', Z);
});
q.addEventListener('chat', (e) => {
  const m = JSON.parse(e.data);
  chat.push(m);
  if (chat.length > 60) chat.shift();
  chatMalen();
  schick('chat', m);
});
q.addEventListener('chatalt', (e) => {
  chat.splice(0, 99, ...JSON.parse(e.data));
  chatMalen();
  schick('chatalt', chat);
});
q.addEventListener('chatweg', (e) => {
  const d = JSON.parse(e.data),
    i = chat.findIndex((m) => m.id === d.id);
  if (i >= 0) chat.splice(i, 1);
  chatMalen();
  schick('chatweg', d);
});
q.addEventListener('raus', () => {
  q.close();
  location.reload();
});
let weg = 0;
q.onerror = () => {
  if (++weg === 2) sage('Verbindung weg, ich versuche es weiter.');
  if (q.readyState === 2) setTimeout(() => location.reload(), 4000);
};
q.onopen = () => (weg = 0);
