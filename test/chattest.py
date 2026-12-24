"""Prüft den Chat im Bild in einem unsichtbaren Browser: weiches Einblenden, Flut, lange Pause, lange Nachricht, Löschen, neue Verbindung.
Aufruf: python test/chattest.py [flut|rest] (braucht: pip install playwright, dazu Edge). Server, Twitch und OBS sind nie beteiligt."""
import json, pathlib, sys
from playwright.sync_api import sync_playwright
sys.stdout.reconfigure(encoding='utf-8')
APP = pathlib.Path(__file__).resolve().parents[1] / 'app'
lies = lambda n: (APP / n).read_text(encoding='utf-8')
gut = bad = 0
TEIL = sys.argv[1] if len(sys.argv) > 1 else ''
haengt = []
def ok(n, x, mehr=''):
    global gut, bad
    gut, bad = gut + bool(x), bad + (not x)
    print('OK  ' if x else 'FEHLER', n, '' if x else mehr)
teil = dict(x=40, y=600, b=400, h=360, g=90, an=True)
STAND = dict(fassung='x', jetzt=0, kulisse=None, masse=dict(timer=[280, 120]), ansichten=dict(spiel=dict(chat=teil, timer=dict(x=0, y=0, g=100, an=False))),
             aussehen=dict(spiel=dict(schrift='rund', look='klar', farbe='#fff', akzent='#fff')), timer=dict(laeuft=False, rest=0, ende=0, titel='', sichtbar=False))
VOR = """{
const enc = new TextEncoder();
window.fetch = async () => ({ ok: true, status: 200, body: new ReadableStream({ start(c) { window.LEITUNG = c; window.schick = (n, d) => c.enqueue(enc.encode('event: ' + n + '\\ndata: ' + JSON.stringify(d) + '\\n\\n')); } }) });
window.nr = 0; window.nach = (text, mehr) => ({ id: 'n' + ++window.nr, name: 'wer' + window.nr, farbe: '', text, abz: [], emotes: '', ...mehr });
let weg = false; Object.defineProperty(document, 'hidden', { get: () => weg }); window.verstecke = (v) => { weg = v; document.dispatchEvent(new Event('visibilitychange')); };
// OBS zeichnet eine unsichtbare Quelle nicht: keine Bilder mehr, der Rest läuft weiter
const raf = window.requestAnimationFrame.bind(window); let halt = false, stau = []; window.requestAnimationFrame = (f) => (halt ? stau.push(f) : raf(f)); window.eis = (v) => { halt = v; if (!v) { const l = stau; stau = []; l.forEach((f) => raf(f)); } };
window.lage = () => { const c = document.querySelector('.chat'), l = c.querySelector('.lauf'), k = c.getBoundingClientRect(); return [...l.children].map((e) => { const r = e.getBoundingClientRect(); return { id: e.dataset.id, o: e.style.opacity === '' ? 1 : +e.style.opacity, unten: r.bottom - k.bottom, oben: r.top - k.top, h: r.height }; }); };
// Bild für Bild mitschreiben
window.film = (ms) => new Promise((g) => { const l = [], t0 = performance.now(); const s = () => { l.push({ t: performance.now() - t0, l: lage(), g: +(document.querySelector('.lauf').style.opacity || 1) }); performance.now() - t0 < ms ? raf(s) : g(l); }; raf(s); });
}"""
HTML = f'<!doctype html><meta charset="utf-8"><style>{lies("szene.css")}</style><script>{VOR}</script><body data-ansicht="spiel"><div id="b"></div><script>{lies("chatbild.js")}</script><script>{lies("szene.js")}</script></body>'
def sprung(film):
    """größter Satz einer Nachricht zwischen zwei Bildern, in Pixeln je Sekunde und in Pixeln"""
    m = 0
    for a, b in zip(film, film[1:]):
        v = {e['id']: e['unten'] for e in a['l']}
        for e in b['l']:
            if e['id'] in v: m = max(m, abs(v[e['id']] - e['unten']) / max(1, (b['t'] - a['t']) / 16.7))
    return m
with sync_playwright() as p:
    b = p.chromium.launch(channel='msedge', headless=True)
    k = b.new_context(viewport=dict(width=1920, height=1080), service_workers='block')
    k.route('**/*', lambda r: r.fulfill(body=HTML, content_type='text/html') if r.request.url == 'https://regie.test/o/spiel' else r.abort())
    def neu(alt=()):
        g = k.new_page(); g.fehler = []; g.on('pageerror', lambda e: g.fehler.append(str(e))); g.goto('https://regie.test/o/spiel'); g.wait_for_timeout(300); assert g.evaluate('!!window.schick'), g.fehler
        g.evaluate('([s, l]) => { schick("stand", s); schick("chatalt", l.map((t) => nach(t))); }', [STAND, list(alt)]); g.wait_for_timeout(450); return g
    alle = []
    g = neu(['alt eins', 'alt zwei', 'alt drei']); alle.append(g)
    l = g.evaluate('lage()'); ok('beim Start steht der alte Chat sofort da', len(l) == 3 and all(e['o'] == 1 for e in l) and abs(l[-1]['unten']) < 1, l)
    f = g.evaluate('(async () => { const x = film(1200); schick("chat", nach("Hallo zusammen")); return x; })()')
    o = [e['o'] for b_ in f for e in b_['l'] if e['id'] == 'n4']
    ok('eine Nachricht blendet weich ein', len({round(x, 2) for x in o if 0 < x < 1}) >= 6 and o == sorted(o) and o[-1] == 1, o[:20]); ok('und schiebt die anderen ohne Satz hoch', 0 < sprung(f) < 12 and abs(f[-1]['l'][-1]['unten']) < 1, sprung(f))
    # Flut
    if TEIL != 'rest':
        f = g.evaluate('(async () => { const x = film(15500); for (let i = 0; i < 500; i++) schick("chat", nach("Flut Nummer " + i + (i % 7 ? "" : " mit etwas mehr Text, der in die zweite Zeile läuft"))); return x; })()')
        gesehen = {e['id'] for b_ in f for e in b_['l'] if e['unten'] < 1 and e['oben'] > -1}
        fertig = next((b_['t'] for b_ in f if b_['l'] and b_['l'][-1]['id'] == 'n504' and abs(b_['l'][-1]['unten']) < 1), None)
        ok('500 auf einmal: jede läuft durchs Bild', len(gesehen) >= 495, len(gesehen)); ok('ohne Sprung', sprung(f) < 60, sprung(f)); ok('und ist in unter 15 s durch', fertig and fertig < 15000, fertig); ok('dabei wächst die Seite nicht', max(len(b_['l']) for b_ in f) < 60, max(len(b_['l']) for b_ in f))
        print('     Flut fertig nach', fertig and round(fertig), 'ms, schnellster Schritt', round(sprung(f), 1), 'px je Bild')
    if TEIL != 'flut':
        # 20 Minuten im Spiel: OBS zeichnet die Quelle nicht
        for name, an, aus in (('OBS meldet „unsichtbar“', 'verstecke(true); eis(true);', 'eis(false); verstecke(false);'), ('OBS sagt nichts, zeichnet nur nicht', 'eis(true);', 'eis(false);')):
            g.evaluate('() => { %s }' % an)
            for _ in range(4): g.evaluate('() => { for (let i = 0; i < 50; i++) schick("chat", nach("im Spiel " + i)); }'); g.wait_for_timeout(600)
            g.evaluate('() => schick("chat", nach("die letzte"))'); g.wait_for_timeout(200)
            f = g.evaluate('(async () => { %s return film(900); })()' % aus); letzte = f[-1]['l'][-1]['id']
            ok(name + ': danach steht der neueste Chat sofort richtig', f[1]['l'][-1]['id'] == letzte == 'n%d' % g.evaluate('nr') and abs(f[1]['l'][-1]['unten']) < 1, f[1]['l'][-1]); ok(name + ': nichts fliegt nach', sprung(f) < .5, sprung(f))
            if 'meldet' in name: ok('und blendet als Ganzes weich auf', f[0]['g'] < .4 and f[-1]['g'] == 1 and len({round(b_['g'], 2) for b_ in f}) > 6, [b_['g'] for b_ in f][:8])
        # Lange Nachricht, höher als der Kasten
        f = g.evaluate('(async () => { const x = film(6000); schick("chat", nach("sehr lange Nachricht ".repeat(40).slice(0, 500) + " " + "W".repeat(300))); return x; })()'); lang = [(b_['t'], b_['l'][-1]) for b_ in f if b_['l'][-1]['h'] > 200]
        H = 360; steht = [t for t, e in lang if -60 < e['oben'] < 30]
        ok('eine sehr lange Nachricht gleitet genauso herein', lang and lang[0][1]['o'] < .6 and sprung(f) < 60, (lang[:1], sprung(f)))
        if lang and lang[0][1]['h'] > H: ok('ihr Anfang bleibt lesbar stehen', steht and steht[-1] - steht[0] > 800, steht and steht[-1] - steht[0])
        else: print('     (passte ganz in den Kasten:', lang and lang[0][1]['h'], 'px)')
        ok('am Ende steht sie ganz unten', abs(g.evaluate('lage()')[-1]['unten']) < 1 or g.wait_for_timeout(4000) or abs(g.evaluate('lage()')[-1]['unten']) < 1)
        # Löschen
        r = g.evaluate('(async () => { const a = nach("bleibt"), x = nach("WERBUNG"), c = nach("bleibt auch"); for (const m of [a, x, c]) schick("chat", m); await new Promise((r) => setTimeout(r, 60)); schick("chatweg", { id: x.id }); const f = await film(1200); return [f.slice(2).some((b) => b.l.some((e) => e.id === x.id)), f.at(-1).l.at(-1).id === c.id, f.at(-1).l.at(-1).unten]; })()')
        ok('Gelöschtes verschwindet auch mitten in der Bewegung', not r[0] and r[1] and abs(r[2]) < 1, r)
        r = g.evaluate('(async () => { const l = Array.from({ length: 300 }, (_, i) => nach("Spam " + i)); l.forEach((m) => schick("chat", m)); await new Promise((r) => setTimeout(r, 300)); l.forEach((m) => schick("chatweg", { id: m.id })); await new Promise((r) => setTimeout(r, 200)); const f = await film(900); return f.some((b) => b.l.some((e) => l.some((m) => m.id === e.id))); })()'); ok('gelöschter Spam aus der Warteschlange kommt nie ins Bild', not r)
        # Neue Verbindung
        g = neu(['a', 'b', 'c', 'd']); alle.append(g)
        r = g.evaluate('(async () => { const alt = [...document.querySelectorAll(".lauf > div")]; const L = LEITUNG; delete window.schick; L.close(); await new Promise((r) => setTimeout(r, 3300)); const m = (id, text) => ({ ...nach(text), id }); schick("chatalt", [m("n1", "a"), m("n2", "b"), m("n4", "d"), m("neu", "verpasst")]); const f = await film(1000), jetzt = [...document.querySelectorAll(".lauf > div")]; return [jetzt.map((e) => e.dataset.id), jetzt[0] === alt[0] && jetzt[2] === alt[3], f.flatMap((b) => b.l).filter((e) => e.id === "neu").some((e) => e.o > 0 && e.o < 1)]; })()')
        ok('nach einem Abbruch wird nur ergänzt, was fehlt, Gelöschtes geht', r[0] == ['n1', 'n2', 'n4', 'neu'] and r[1] and r[2], r)
        # Langsames Emote: hält die Reihenfolge, blockiert aber nicht ewig
        k.route('https://cdn.test/**', lambda x: haengt.append(x)) # antwortet nie
        r = g.evaluate('(async () => { schick("chat", nach("schau LANGSAM", { mehr: { LANGSAM: "https://cdn.test/x.png" } })); schick("chat", nach("danach")); await new Promise((r) => setTimeout(r, 500)); const v = lage().length; await new Promise((r) => setTimeout(r, 2200)); return [v, lage().map((e) => e.id), document.querySelectorAll(".lauf img").length]; })()')
        ok('ein hängendes Emote hält den Chat höchstens kurz auf', r[0] == 4 and len(r[1]) == 6 and r[2] == 1, r)
        # Chat aus, Nachrichten laufen weiter
        aus = json.loads(json.dumps(STAND)); aus['ansichten']['spiel']['chat']['an'] = False
        r = g.evaluate('(async (s) => { schick("stand", s); await new Promise((r) => setTimeout(r, 500)); for (let i = 0; i < 900; i++) schick("chat", nach("im Aus " + i)); await new Promise((r) => setTimeout(r, 300)); return document.querySelectorAll(".lauf > div").length; })', aus); g.evaluate('(s) => schick("stand", s)', STAND); g.wait_for_timeout(600); l = g.evaluate('lage()')
        ok('ausgeschaltet staut sich nichts, beim Einschalten ist er aktuell', r <= 150 and l[-1]['id'] == 'n%d' % g.evaluate('nr') and abs(l[-1]['unten']) < 1, (r, l[-1:]))
    ok('keine Fehler auf der Seite', not sum((x.fehler for x in alle), []), sum((x.fehler for x in alle), []))
    for x in haengt: x.abort()
    b.close()
print('Chat:', gut, 'gut,', bad, 'schlecht'); sys.exit(bad > 0)
