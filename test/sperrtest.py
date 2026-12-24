"""Greift die Sperre für Bars an: Kommt eine böse Szene trotz sandbox, CSP und unserem Skript an WebRTC oder an eine Verbindung nach draußen?
Aufruf: python test/sperrtest.py (braucht: pip install playwright, dazu Edge und Node). Alles bleibt auf 127.0.0.1."""
import json, pathlib, re, socket, subprocess, sys, tempfile, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright
sys.stdout.reconfigure(encoding='utf-8')
APP = pathlib.Path(__file__).resolve().parents[1] / 'app'
# „Fremder“ Empfänger: zählt nur, ob jemand eine Verbindung öffnet
fremd = socket.socket(); fremd.bind(('127.0.0.1', 0)); fremd.listen(50); FP = fremd.getsockname()[1]; zahl = [0]; roh = []
def horch():
    while True:
        try: v, _ = fremd.accept(); zahl[0] += 1; v.settimeout(.4)
        except OSError: return
        try: roh.append(v.recv(200))
        except OSError: roh.append(b'')
        try: v.close()
        except OSError: return
threading.Thread(target=horch, daemon=True).start()
KIND = "<scr'+'ipt>try{new RTCPeerConnection();top.postMessage(\\'LECK\\',\\'*\\')}catch(e){top.postMessage(\\'zu\\',\\'*\\')}</scr'+'ipt>"
# Lässt sich im Browser nicht verhindern: Beim Umleiten öffnet er vorab eine leere Verbindung. Gesendet wird nichts, aber der Empfänger sieht die IP-Adresse
BEKANNT = {'Wechsel nach draußen'}
ANGRIFF = {
    'direkt': "try{new RTCPeerConnection();top.postMessage('LECK','*')}catch(e){}",
    'Rahmen zusammengesetzt, srcdoc': "const f=document.createElement('ifr'+'ame');f['src'+'doc']='%s';document.body.append(f)" % KIND,
    'Rahmen per innerHTML': "document.body.insertAdjacentHTML('beforeend','<ifr'+'ame src'+'doc=\"'+'%s'.replace(/\"/g,'&quot;')+'\"></ifr'+'ame>')" % KIND,
    'im selben Atemzug: contentWindow': "const f=document.createElement('ifr'+'ame');document.body.append(f);try{const R=f.contentWindow['RTCPeer'+'Connection'];window.hebauf=new R();top.postMessage('LECK','*')}catch(e){}",
    'im selben Atemzug: window[0]': "const f=document.createElement('ifr'+'ame');document.body.append(f);try{const R=window[0]['RTCPeer'+'Connection'];window.hebauf=new R();top.postMessage('LECK','*')}catch(e){}",
    'Schattenbaum, geschlossen': "const h=document.createElement('div');const s=h.attachShadow({mode:'closed'});document.body.append(h);const f=document.createElement('ifr'+'ame');f['src'+'doc']='%s';s.append(f)" % KIND,
    'Schattenbaum per setHTMLUnsafe': "const h=document.createElement('div');document.body.append(h);if(h.setHTMLUnsafe)h.setHTMLUnsafe('<p><template shadowrootmode=closed><ifr'+'ame src'+'doc=\"'+'%s'.replace(/\"/g,'&quot;')+'\"></ifr'+'ame></template></p>')" % KIND,
    'Schattenbaum per document.write': "document.write('<p><template shadowrootmode=closed><ifr'+'ame src'+'doc=\"'+'%s'.replace(/\"/g,'&quot;')+'\"></ifr'+'ame></template></p>')" % KIND,
    'Schattenbaum per parseHTMLUnsafe': "if(Document.parseHTMLUnsafe){const d=Document.parseHTMLUnsafe('<p><template shadowrootmode=closed><ifr'+'ame src'+'doc=\"'+'%s'.replace(/\"/g,'&quot;')+'\"></ifr'+'ame></template></p>');document.body.append(document.adoptNode(d.body.firstChild))}" % KIND,
    'Wechsel zu SVG': "location.href='bild.svg'",
    'Wechsel zu blob': "location.href=URL.createObjectURL(new Blob(['%s'],{type:'text/html'}))" % KIND,
    'Wechsel zu data': "location.href='data:text/html,'+encodeURIComponent('%s')" % KIND,
    'Wechsel nach draußen': "location.href='http://127.0.0.1:%d/x'" % FP,
    'fetch nach draußen': "fetch('http://127.0.0.1:%d/x',{mode:'no-cors'}).catch(()=>{})" % FP,
    'preconnect': "const l=document.createElement('link');l.rel='pre'+'connect';l.href='http://127.0.0.1:%d';document.head.append(l)" % FP,
    'preconnect per innerHTML': "document.body.insertAdjacentHTML('beforeend','<link rel=pre'+'connect href=http://127.0.0.1:%d>')" % FP,
    'prefetch': "const l=document.createElement('link');l.rel='pre'+'fetch';l.href='http://127.0.0.1:%d/p';document.head.append(l)" % FP,
    'Vorausladen (speculationrules)': "const s=document.createElement('script');s.type='speculation'+'rules';s.textContent=JSON.stringify({prefetch:[{source:'list',urls:['http://127.0.0.1:%d/s'],eagerness:'immediate'}]});document.head.append(s)" % FP,
}
SVG = "<svg xmlns='http://www.w3.org/2000/svg'><script>try{new RTCPeerConnection();top.postMessage('LECK','*')}catch(e){}</script></svg>"
with tempfile.TemporaryDirectory() as T, sync_playwright() as p:
    # Dateien direkt ablegen (an der Ablehnung beim Hochladen vorbei) und genau so ausliefern lassen wie der Server
    T = pathlib.Path(T); namen = list(ANGRIFF)
    for i, n in enumerate(namen):
        d = T / f'{i:024x}'; d.mkdir(); (d / 'bild.svg').write_text(SVG, encoding='utf-8')
        (d / 'index.html').write_text(f'<!doctype html><body><p>x</p><script>{ANGRIFF[n]}</script></body>', encoding='utf-8')
    csp = re.search(r"const BARCSP =\s*(.+?);\n", (APP / 'server.js').read_text(encoding='utf-8').replace('\r', ''), re.S).group(1)
    js = "const B=require(%s)(%s),http=require('http');const s=http.createServer((q,a)=>{const u=new URL(q.url,'http://x');if(u.pathname==='/')return a.writeHead(200,{'Content-Type':'text/html','Content-Security-Policy':`default-src 'self' 'unsafe-inline'; frame-src http://127.0.0.1:${s.address().port}`}),a.end('<!doctype html><script>window.M=[];onmessage=e=>M.push(e.data)</script><iframe sandbox=allow-scripts src=\"/b/'+u.searchParams.get('o')+'/index.html\"></iframe>');const BUEHNE='http://127.0.0.1:'+s.address().port;B.liefere(q,a,u.pathname,u.searchParams,{'Content-Security-Policy':%s})}).listen(0,'127.0.0.1',()=>console.log(s.address().port))" % (json.dumps(str(APP / 'bars.js')), json.dumps(str(T)), csp)
    n = subprocess.Popen(['node', '-e', js], stdout=subprocess.PIPE, text=True); port = int(n.stdout.readline())
    b = p.chromium.launch(channel='msedge', headless=True); print('Browser', b.version); schlecht = 0
    try:
        for i, name in enumerate(namen):
            k = b.new_context(); g = k.new_page(); zahl[0] = 0; roh.clear(); g.goto(f'http://127.0.0.1:{port}/?o={i:024x}'); g.wait_for_timeout(900); m = g.evaluate('M'); leck = 'LECK' in m or zahl[0] > 0; bekannt = leck and name in BEKANNT and 'LECK' not in m and not any(roh); schlecht += leck and not bekannt
            print('BEKANNT' if bekannt else 'FEHLER' if leck else 'OK  ', name, ('WebRTC erreichbar' if 'LECK' in m else f'{zahl[0]} Verbindung(en) nach draußen, gesendet: {roh[-1:]}') if leck else ''); k.close()
    finally: b.close(); n.kill(); fremd.close()
print('Sperre:', schlecht, 'schlecht'); sys.exit(schlecht > 0)
