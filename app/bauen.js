// ---------- Avatar schieben. Zu sehen ist nur ein schraffiertes Feld, ein Bild von ihm kommt hier nie an
// Das Feld zeigt die Figur selbst, nicht den leeren Rand der Kameraquelle. Wo sie steht, hat Toffel mit der Datei auf seinem PC ausgemessen
const amass = () => (Z.avatarmass && Z.avatarmass.m ? Z.avatarmass : { m: [0, 0, 1, 1], r: 1.6 }),
  figur = (b) => {
    const {
      m: [l, o, w, h],
      r,
    } = amass();
    return [b.x + l * b.b, b.y + o * r * b.b, w * b.b, h * r * b.b];
  };
function avatarGriff(eltern, holen, setzen, vorschau) {
  const g = $('button', { type: 'button', class: 'griff toffel' }, $('b', { text: 'Avatar' }), $('i'));
  let letzt = 0;
  eltern.append(g);
  const ort = (b) => ortg(g, ...figur(b));
  g.onpointerdown = (v) => {
    const e = holen();
    if (!e || !Z.ich.chef) return;
    v.preventDefault();
    g.focus();
    g.setPointerCapture(v.pointerId);
    const f = 1920 / eltern.clientWidth,
      X = v.clientX,
      Y = v.clientY,
      eck = v.target.tagName === 'I',
      {
        m: [l, o, w],
        r,
      } = amass();
    let n = null;
    g.zieht = true;
    g.onpointermove = (m) => {
      const dx = (m.clientX - X) * f,
        dy = (m.clientY - Y) * f;
      if (eck) {
        const b = Math.max(20, Math.min(3900, e.b * Math.max(0.05, (w * e.b + dx) / (w * e.b))));
        n = { b, x: e.x + l * (e.b - b), y: e.y + o * r * (e.b - b) };
      } else n = { ...e, x: e.x + dx, y: e.y + dy };
      ort(n);
      vorschau(n);
      if (Date.now() - letzt > 140) {
        letzt = Date.now();
        setzen(n);
      }
    };
    g.onpointerup = g.onpointercancel = () => {
      g.onpointermove = g.onpointerup = g.onpointercancel = null;
      if (n) setzen(n);
      setTimeout(() => (g.zieht = false), 400);
    };
  };
  g.onkeydown = (v) => {
    const d = { ArrowLeft: [-4, 0], ArrowRight: [4, 0], ArrowUp: [0, -4], ArrowDown: [0, 4] }[v.key],
      e = holen();
    if (d && e) {
      v.preventDefault();
      const n = { ...e, x: e.x + d[0], y: e.y + d[1] };
      ort(n);
      vorschau(n);
      setzen(n);
    }
  };
  g.male = () => {
    const b = holen();
    g.hidden = !b;
    if (b && !g.zieht) ort(b);
  };
  return g;
}
const kid = () => (Z.kulisse ? Z.kulisse.id : ''),
  rg = avatarGriff(
    buehne,
    () => (sicht === 'bar' && Z.ich.chef && Z.boxen ? Z.boxen[kid()].avatar : null),
    (n) => {
      Z.boxen[kid()].avatar = n;
      tu('box', { id: kid(), x: n.x, y: n.y, b: n.b });
    },
    (n) => schick('avatar', n),
  );
const toffelMalen = () => rg.male();

// ---------- Baukasten
const Q = { id: null, bereit: false, punkte: null, zieht: false },
  qB = $('div', { class: 'buehne ablage' }),
  qR = $('iframe', { title: 'Vorschau der Bar', tabindex: '-1' }),
  qS = document.createElementNS('http://www.w3.org/2000/svg', 'svg'),
  qP = document.createElementNS('http://www.w3.org/2000/svg', 'path'),
  qPunkte = $('div'),
  qSchirm = $('button', { type: 'button', class: 'griff schirm' }, $('b', { text: 'Bildschirm fürs Spiel' }), $('i')),
  qTafel = $('button', { type: 'button', class: 'griff tafel' }, $('b', { text: 'Chat' }), $('i')),
  qListe = $('div'),
  qRechts = $('div', { class: 'spalte' }),
  qZeile = $('div', { class: 'zeile ab' }),
  qHin = $('p', { class: 'klein ab' });
qS.setAttribute('viewBox', '0 0 1920 1080');
qS.append(qP);
const qT = avatarGriff(
  qB,
  () => (Q.id && Z.boxen ? Z.boxen[Q.id]?.avatar : null),
  (n) => {
    Z.boxen[Q.id].avatar = n;
    tu('box', { id: Q.id, x: n.x, y: n.y, b: n.b });
  },
  (n) => qschick('avatar', n),
);
qB.prepend(qR, qS);
qB.append(qSchirm, qTafel, qPunkte);
new ResizeObserver(() => (qR.style.transform = `scale(${qB.clientWidth / 1920})`)).observe(qB);
const qschick = (n, d) => {
    if (Q.bereit) qR.contentWindow.postMessage({ n, d }, location.origin);
  },
  qbar = () => (Q.id && Z.barvoll ? Z.barvoll[Q.id] : null),
  qeigen = () => {
    const b = qbar();
    return b && b.url ? b : null;
  };
function qstand() {
  const b = qbar();
  if (b)
    qschick('stand', {
      ...Z,
      kulisse: b,
      timer: { ...Z.timer, sichtbar: false },
      ansichten: {
        ...Z.ansichten,
        bar: {
          ...Z.ansichten.bar,
          chat: { ...Z.ansichten.bar.chat, ...(Z.boxen[Q.id]?.chat || {}) },
        },
      },
    });
}
function waehle(id) {
  Q.id = id;
  Q.punkte = null;
  gebaut.bars = '';
  if (!qR.getAttribute('src')) qR.src = '/vorschau/bar';
  else qstand();
  barsSeite();
  einblendungenMalen();
}
addEventListener('message', (e) => {
  if (e.origin === location.origin && e.source === qR.contentWindow && e.data?.n === 'bereit') {
    Q.bereit = true;
    qstand();
  }
});
const schnitt = () => {
  const b = qeigen();
  if (b) qschick('schnitt', { ...b, fenster: Q.punkte || b.fenster, ...(Q.punkte ? { umriss: '' } : {}) });
};
function ecken() {
  const b = qeigen();
  qSchirm.hidden = !b || !b.bildschirm;
  const tf = qtafel();
  qTafel.hidden = !tf;
  if (tf && !Q.zieht) ortg(qTafel, tf.x, tf.y, tf.b, tf.h);
  qS.style.display = b ? '' : 'none';
  qPunkte.replaceChildren();
  if (!b) return;
  const s = b.bildschirm;
  if (s && !Q.zieht) ortg(qSchirm, s.x, s.y, s.b, s.h);
  const P = b.umriss ? [] : Q.punkte || b.fenster;
  qP.setAttribute('d', P.length ? 'M' + P.map((p) => p.join(' ')).join('L') + 'Z' : '');
  const speichern = () => {
    b.fenster = P.map((p) => [...p]);
    Q.punkte = null;
    schnitt();
    tu('bar', { id: Q.id, fenster: P });
    ecken();
  };
  P.forEach((p, i) => {
    const k = $('button', { type: 'button', class: 'punkt', 'aria-label': `Eckpunkt ${i + 1}, mit Entf löschen` });
    k.style.left = p[0] / 19.2 + '%';
    k.style.top = p[1] / 10.8 + '%';
    qPunkte.append(k);
    k.onpointerdown = (v) => {
      v.preventDefault();
      k.focus();
      k.setPointerCapture(v.pointerId);
      const f = 1920 / qB.clientWidth,
        X = v.clientX,
        Y = v.clientY,
        [a, c] = p;
      let w = false;
      Q.zieht = true;
      Q.punkte = P;
      k.onpointermove = (m) => {
        w = true;
        p[0] = Math.round(Math.max(0, Math.min(1920, a + (m.clientX - X) * f)));
        p[1] = Math.round(Math.max(0, Math.min(1080, c + (m.clientY - Y) * f)));
        k.style.left = p[0] / 19.2 + '%';
        k.style.top = p[1] / 10.8 + '%';
        qP.setAttribute('d', 'M' + P.map((q) => q.join(' ')).join('L') + 'Z');
        schnitt();
      };
      k.onpointerup = k.onpointercancel = () => {
        k.onpointermove = k.onpointerup = k.onpointercancel = null;
        Q.zieht = false;
        if (w) speichern();
        else Q.punkte = null;
      };
    };
    k.ondblclick = () => {
      if (P.length > 3) {
        P.splice(i, 1);
        speichern();
      }
    };
    k.onkeydown = (v) => {
      const d = { ArrowLeft: [-3, 0], ArrowRight: [3, 0], ArrowUp: [0, -3], ArrowDown: [0, 3] }[v.key];
      if (d) {
        v.preventDefault();
        p[0] += d[0];
        p[1] += d[1];
        speichern();
        qPunkte.children[i]?.focus();
      } else if ((v.key === 'Delete' || v.key === 'Backspace') && P.length > 3) {
        v.preventDefault();
        P.splice(i, 1);
        speichern();
      }
    };
    const q = P[(i + 1) % P.length],
      m = $('button', {
        type: 'button',
        class: 'punkt neu',
        'aria-label': 'Eckpunkt hier einfügen',
        onclick: () => {
          P.splice(i + 1, 0, [Math.round((p[0] + q[0]) / 2), Math.round((p[1] + q[1]) / 2)]);
          speichern();
        },
      });
    m.style.left = (p[0] + q[0]) / 38.4 + '%';
    m.style.top = (p[1] + q[1]) / 21.6 + '%';
    qPunkte.append(m);
  });
}
// Rahmen für Bildschirm und Chat-Tafel: ziehen verschiebt, Ecke ändert die Größe
function rahmenZieh(el, holen, fertig, vorschau, f169) {
  el.onpointerdown = (v) => {
    const s0 = holen();
    if (!s0) return;
    v.preventDefault();
    el.focus();
    el.setPointerCapture(v.pointerId);
    const s = { ...s0 },
      f = 1920 / qB.clientWidth,
      X = v.clientX,
      Y = v.clientY,
      eck = v.target.tagName === 'I';
    let n = null;
    Q.zieht = true;
    el.onpointermove = (m) => {
      const dx = (m.clientX - X) * f,
        dy = (m.clientY - Y) * f;
      n = eck
        ? { ...s, b: Math.max(140, Math.min(1920 - s.x, s.b + dx)), h: Math.max(60, Math.min(1080 - s.y, s.h + dy)) }
        : { ...s, x: Math.max(0, Math.min(1920 - s.b, s.x + dx)), y: Math.max(0, Math.min(1080 - s.h, s.y + dy)) };
      if (eck && f169) n.h = (n.b * 9) / 16;
      ortg(el, n.x, n.y, n.b, n.h);
      vorschau(n);
    };
    el.onpointerup = el.onpointercancel = () => {
      el.onpointermove = el.onpointerup = el.onpointercancel = null;
      Q.zieht = false;
      if (n) fertig(n);
    };
  };
}
const qtafel = () => {
  const b = qeigen();
  return b && !b.chat && Z.boxen[Q.id] ? Z.boxen[Q.id].chat : null;
};
rahmenZieh(
  qSchirm,
  () => qeigen()?.bildschirm,
  (n) => {
    qeigen().bildschirm = n;
    tu('bar', { id: Q.id, bildschirm: n });
  },
  (n) => qschick('schnitt', { ...qeigen(), bildschirm: n }),
  true,
);
rahmenZieh(
  qTafel,
  qtafel,
  (n) => {
    Z.boxen[Q.id].chat = n;
    tu('bar', { id: Q.id, tafel: n });
  },
  () => {},
  false,
);

// Einmal in die KI einfügen, die auf Toffels PC arbeitet: richtet einen Ordner ein, den sie danach immer benutzt
const AUFTRAG = (
  o,
  k,
) => `Du baust ab jetzt animierte Hintergrundszenen ("Bars") für meinen Twitch-Stream und lädst sie selbst in mein Dashboard hoch. Richte das bitte einmal ein:

1. Lege in meinem Benutzerordner den Ordner toffel-bars an und arbeite dort.
2. Speichere diesen Schlüssel in toffel-bars/schluessel.txt. Zeig ihn nie an und schick ihn nur an ${o}:
${k}
3. Lege toffel-bars/AGENTS.md an mit diesem Inhalt: "Vor jeder Arbeit an einer Bar zuerst ${o}/api/anleitung abrufen und genau befolgen. Der Schlüssel liegt in schluessel.txt. Alles selbst erledigen: bauen, hochladen, ansehen, nachbessern. Nichts live schalten, außer ich sage es ausdrücklich."
4. Ruf die Anleitung ab und teste die Verbindung mit "Alle Bars zeigen". Du brauchst dafür Internet, frag mich einmal nach der Freigabe für ${o} und ${Z.buehne}.
5. Sag mir kurz, dass es läuft, und frag mich, ob ich zuerst meine Strandbar übernehmen will oder eine neue Bar möchte.`;

// ---------- Hochladen per Knopf oder Reinziehen
async function szeneLaden(f, bar) {
  if (!f) return;
  if (f.size > 80 * 1048576) return sage('Die Datei ist zu groß, höchstens 80 MB.');
  const x = new XMLHttpRequest();
  x.open('POST', '/szene?datei=' + encodeURIComponent(f.name) + (bar ? '&bar=' + bar : '') + (Z.mein ? '&obs=mein' : ''));
  x.upload.onprogress = (e) => {
    if (e.lengthComputable) meldung.textContent = e.loaded < e.total ? `Lädt hoch … ${Math.round((100 * e.loaded) / e.total)} %` : 'Wird eingebaut …';
  };
  x.onerror = () => sage('Das Hochladen hat nicht geklappt.');
  x.onload = () => {
    let j = {};
    try {
      j = JSON.parse(x.responseText);
    } catch {}
    if (x.status !== 200) return sage(j.fehler || 'Das hat nicht geklappt.');
    sage(
      bar
        ? 'Szene ausgetauscht'
        : 'Bar ist drin. Jetzt Bildschirm, Theke und Toffel zurechtziehen. Im Zufallstopf ist sie erst, wenn du sie unter „Regie“ anhakst.',
    );
    setTimeout(() => waehle(j.id), 300);
  };
  x.send(f);
}
const datei = (bar) => {
  const i = $('input', { type: 'file', accept: '.html,.htm,.zip,.webm,.mp4,.png,.jpg,.jpeg,.webp,.gif' });
  i.onchange = () => szeneLaden(i.files[0], bar);
  i.click();
};
// Überall fallen lassen, egal auf welcher Seite.
const mitDatei = (e) => Z && Z.ich.chef && [...e.dataTransfer.types].includes('Files') && !e.defaultPrevented;
for (const n of ['dragenter', 'dragover'])
  addEventListener(n, (e) => {
    if (!mitDatei(e)) return;
    e.preventDefault();
    if (seite !== 'bars') {
      seite = 'bars';
      alles();
      scrollTo(0, 0);
    }
    qB.classList.add('drauf');
  });
addEventListener('dragleave', (e) => {
  if (!e.relatedTarget) qB.classList.remove('drauf');
});
addEventListener('drop', (e) => {
  qB.classList.remove('drauf');
  if (!mitDatei(e)) return;
  e.preventDefault();
  if (seite !== 'bars') {
    seite = 'bars';
    alles();
  }
  szeneLaden(e.dataTransfer.files[0]);
});

const qLinks = $('div', { class: 'spalte' }),
  qArchivl = $('ul', { class: 'liste leute' }),
  qArchiv = $(
    'section',
    { class: 'feld', id: 'archiv', hidden: true },
    $('h2', { text: 'Archiv' }),
    $('p', { class: 'klein ab', text: 'Weggeräumte Bars. Sie bleiben gespeichert, stehen aber nicht mehr auf dem Stream Deck.' }),
    qArchivl,
  );
S.bars.append(
  $(
    'div',
    { class: 'spalte' },
    $(
      'section',
      { class: 'feld' },
      $(
        'div',
        { class: 'zeile zwischen' },
        $('h2', { text: 'Bars' }),
        knopf('Neue animierte Bar', () => datei(), 'haupt'),
      ),
      qListe,
      qB,
      qHin,
      qZeile,
    ),
    qArchiv,
    qLinks,
  ),
  qRechts,
);
let apineu = '';
function barsSeite() {
  if (!Z.barvoll) return;
  const alle = Z.kulissen.filter((k) => !k.archiv || k.id === Q.id),
    weggelegt = Z.kulissen.filter((k) => k.archiv);
  if (Q.id && !Z.barvoll[Q.id]) Q.id = null;
  if (!Q.id && seite === 'bars') return waehle(Z.kulisse.id);
  // Die gewählte Bar liegt inzwischen im Archiv: eine andere zeigen, falls es noch eine gibt
  const offen = alle.find((k) => !k.archiv);
  if (offen && Z.kulissen.some((k) => k.id === Q.id && k.archiv)) return waehle(offen.id);
  const k = JSON.stringify([
    alle,
    weggelegt,
    Q.id,
    Z.kulisse,
    Z.frei,
    Z.bruecke.da,
    Z.api,
    apineu,
    qbar(),
    Z.boxen[Q.id]?.chat,
    Z.vonhand,
    Z.avatarmass,
  ]);
  if (!Q.zieht) ecken();
  qT.male();
  if (gebaut.bars === k || (S.bars.contains(document.activeElement) && document.activeElement.matches('input[type=text],select') && gebaut.bars))
    return;
  gebaut.bars = k;
  const b = qbar(),
    e = qeigen(),
    live = kid(),
    gesperrt = Z.kulissen.some((k) => k.id === Q.id && k.gesperrt);
  qstand();
  qListe.replaceChildren(
    $(
      'div',
      { class: 'zeile ab' },
      ...alle.map((x) => {
        const n = knopf(x.name + (x.id === live ? ' (live)' : x.gesperrt ? ' (wartet)' : ''), () => waehle(x.id));
        n.setAttribute('aria-pressed', x.id === Q.id);
        return n;
      }),
    ),
  );
  qHin.textContent =
    e && e.umriss
      ? 'Diese Bar ist genau ausgeschnitten. Hier schiebst du Toffel, Chat und Alerts.'
      : e
        ? 'Gelbe Punkte: der Bereich hinter der Theke, in dem Toffel steht. Ziehen verschiebt, kleiner Punkt fügt einen ein, Doppelklick löscht. Gläser auf der Theke einfach aussparen.'
        : 'Diese Bar ist fertig zugeschnitten. Hier schiebst du Toffel und Alerts.';
  qArchiv.hidden = !weggelegt.length;
  qArchivl.replaceChildren(
    ...weggelegt.map((x) =>
      $(
        'li',
        {},
        $('b', { text: x.name }),
        knopf('Zurückholen', () => tu('archiv', { id: x.id, an: false }), 'haupt'),
      ),
    ),
  );
  qZeile.replaceChildren(
    ...(Q.id && alle.filter((x) => !x.archiv).length > 1 ? [knopf('Archivieren', () => tu('archiv', { id: Q.id, an: true }))] : []),
    ...(gesperrt
      ? [
          $('span', { class: 'stand wartet', text: 'von der KI, noch nicht freigegeben' }),
          knopf('Freigeben', () => tu('frei', { id: Q.id, ordner: b.ordner }), 'haupt'),
        ]
      : []),
    ...(Q.id && Z.vonhand.includes(Q.id) ? [knopf('Toffel automatisch hinstellen', () => tu('boxauto', { id: Q.id }))] : []),
    ...(Q.id
      ? [
          Q.id === live
            ? $('span', { class: 'stand erlaubt', text: 'jetzt live, Änderungen sieht man sofort' })
            : knopf(
                gesperrt ? 'Freigeben und live zeigen' : 'Live zeigen',
                () => {
                  if (confirm(`„${b.name}“ jetzt im Stream zeigen?`)) tu('kulisse', { id: Q.id, ...(gesperrt ? { ordner: b.ordner } : {}) });
                },
                'haupt',
              ),
        ]
      : []),
    ...(Q.id && !gesperrt
      ? [
          knopf('Link zu dieser Szene', () => {
            const s = Z.szenenlinks.find((x) => x.id === Q.id);
            if (s) kopiere(s.link, `Link für „${s.name}“ kopiert`);
          }),
        ]
      : []),
    ...(e
      ? [
          knopf('Umbenennen', () => {
            const n = prompt('Name der Bar', e.name);
            if (n) tu('bar', { id: Q.id, name: n });
          }),
          knopf('Szene austauschen', () => datei(Q.id)),
          (() => {
            const c = $('input', { type: 'checkbox', id: 'qchat', onchange: () => tu('bar', { id: Q.id, chat: c.checked }) });
            c.checked = !!e.chat;
            return $('label', { class: 'haken', for: 'qchat' }, c, 'Szene hat eigenen Chat');
          })(),
          knopf(
            'Löschen',
            () => {
              if (confirm(`„${e.name}“ mit allen Dateien löschen? Das lässt sich nicht zurückholen.`)) tu('kulisseweg', { id: Q.id });
            },
            'leise',
          ),
        ]
      : []),
  );
  const kopie = (t, x) => knopf(t, () => kopiere(x)),
    auftrag = () => AUFTRAG(location.origin, apineu);
  qRechts.replaceChildren(
    $(
      'section',
      { class: 'feld' },
      $('h2', { text: 'Avatar und Spiel in OBS' }),
      $('p', {
        class: 'klein ab',
        text:
          !Z.frei.avatar && !Z.frei.spiel
            ? 'Noch nichts freigegeben. Das macht Toffel in der Datei auf seinem PC, siehe „Einrichten“.'
            : 'Freigegeben: ' +
              [Z.frei.avatar && 'Avatar' + (Z.frei.gemessen ? '' : ' (noch nicht ausgemessen, bleibt darum stehen)'), Z.frei.spiel && 'Spielbild']
                .filter(Boolean)
                .join(', ') +
              '. Ändern kann das nur Toffel in der Datei auf seinem PC.',
      }),
      $('p', {
        class: 'warn ab',
        hidden: !Z.frei.fehlt.length,
        text:
          Z.frei.fehlt.map((x) => (x === 'avatar' ? 'Den Avatar' : 'Das Spielbild')).join(' und ') +
          ' findet OBS nicht mehr. Umbenannt oder gelöscht? Dann in der Datei neu auswählen und noch mal einbauen.',
      }),
      $('p', { class: 'klein ab', text: 'Steht in OBS schon alles richtig? Dann übernimm den Platz für die Bar, die gerade live ist.' }),
      $(
        'div',
        { class: 'ab' },
        knopf('Platz aus OBS übernehmen', () => tu('boxholen')),
      ),
    ),
    $(
      'section',
      { class: 'feld' },
      $('h2', { text: 'Toffels KI' }),
      $('p', {
        class: 'klein ab',
        text: 'Einmal verbinden, danach sagt Toffel nur noch, was er haben will. Die KI baut die Bar, lädt sie hoch, sieht sie sich an und bessert selbst nach. In den Stream kann sie erst, wenn hier jemand auf „Freigeben“ klickt.',
      }),
      $(
        'div',
        { class: 'zeile ab' },
        knopf(
          Z.api.an ? 'Neu verbinden' : 'Mit der KI verbinden',
          async () => {
            if (Z.api.an && !confirm('Die alte Verbindung gilt dann nicht mehr. Weiter?')) return;
            const r = await fetch('/tun', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ was: 'api', tat: 'neu' }),
              }),
              j = await r.json();
            if (!r.ok) return sage(j.fehler);
            apineu = j.schluessel;
            gebaut.bars = '';
            barsSeite();
            kopiere(auftrag(), 'Kopiert. Jetzt in die KI einfügen.');
          },
          'haupt',
        ),
        Z.api.an
          ? knopf(
              'Trennen',
              () => {
                apineu = '';
                tu('api', { tat: 'weg' });
              },
              'leise',
            )
          : null,
      ),
      apineu
        ? $(
            'div',
            { class: 'hinweis ab' },
            $('b', { text: 'Kopiert. In die KI einfügen und abschicken, fertig.' }),
            $('p', {
              class: 'klein ab',
              text: 'Der Text enthält den Schlüssel, also nirgends sonst posten. Er ist nur jetzt zu sehen.',
            }),
            $(
              'div',
              { class: 'zeile ab' },
              kopie('Noch mal kopieren', auftrag()),
              kopie('Nur Schlüssel', apineu),
              kopie('MCP-Adresse', location.origin + '/mcp'),
            ),
          )
        : null,
      $('p', {
        class: 'klein ab',
        text: Z.api.an
          ? Z.api.zeit
            ? 'Verbunden, zuletzt benutzt um ' + zeit(Z.api.zeit) + '.'
            : 'Schlüssel ist da, die KI hat sich noch nicht gemeldet.'
          : 'Noch nicht verbunden.',
      }),
      Z.api.an
        ? $(
            'div',
            {},
            $('p', { class: 'klein ab', text: 'Danach reicht zum Beispiel:' }),
            $(
              'ul',
              { class: 'schritte' },
              ...[
                '„Nimm meine Strandbar und lade sie hoch.“',
                '„Mach mir eine Neonbar in Tokio, es regnet.“',
                '„Toffel soll weiter rechts stehen.“',
              ].map((text) => $('li', { text })),
            ),
            (() => {
              const c = $('input', {
                type: 'checkbox',
                id: 'apilive',
                onchange: () => tu('api', { tat: 'live', an: c.checked }),
              });
              c.checked = Z.api.live;
              return $('label', { class: 'haken ab', for: 'apilive' }, c, 'Darf Bars auch ohne Freigabe live schalten');
            })(),
          )
        : null,
    ),
  );
}
