"""Prüft die Datei für Toffels PC mit einem nachgebauten OBS in einem unsichtbaren Browser. Das echte OBS und die echte Webseite sind nie beteiligt.
Aufruf: python test/dateitest.py (braucht: pip install playwright, dazu Edge oder Chrome)"""
import atexit,copy,json,os,pathlib,re,shutil,sys,tempfile,time
from urllib.parse import quote
from playwright.sync_api import sync_playwright
sys.stdout.reconfigure(encoding='utf-8')
ROH=(pathlib.Path(__file__).resolve().parents[1]/'app/obs-datei/toffels-regie-obs.html').read_text(encoding='utf-8')
# So wie der Server sie ausliefert: mit Adresse
# (nicht im Temp-Ordner, dort verweigert sie absichtlich den Einbau)
ORT=pathlib.Path(__file__).resolve().parent/f'.pruef-{os.getpid()}';ORT.mkdir();atexit.register(shutil.rmtree,ORT,True);DATEI=ORT/'toffels-regie-obs.html';DATEI.write_text(ROH.replace('https://regie.example','https://regie.test'),encoding='utf-8');URL=DATEI.as_uri()
LINK='https://regie.test/o/aufzug#'+'z'*32+'.'+'s'*32;gut=bad=0
def ok(n,x,mehr=''):
    global gut,bad
    if x:gut+=1
    else:bad+=1
    print('OK  ' if x else 'FEHLER',n,'' if x else mehr)
T0=dict(positionX=0.,positionY=0.,scaleX=1.,scaleY=1.,rotation=0.,alignment=5,boundsType='OBS_BOUNDS_NONE',boundsWidth=0.,boundsHeight=0.,cropLeft=0,cropRight=0,cropTop=0,cropBottom=0)
class Obs:
    """Kleiner Nachbau: Szenen, Gruppen, Quellen, Reihenfolge. Merkt sich jeden Aufruf"""
    def __init__(s,szenen,b=1920,h=1080,groesse=None,auth=True):
        s.nr=0;s.S={};s.gruppen=set();s.inputs={};s.daten={};s.rufe=[];s.b,s.h=b,h;s.programm=list(szenen)[0];s.auth=auth;s.falsch=False;s.groesse=groesse or {};s.leitungen=[];s.hoch=False;s.live=False;s.spur=[];s.geist=['',0]
        for n,l in szenen.items():s.S[n]=[];[s.rein(n,x) for x in l]
    def rein(s,szene,x):
        if isinstance(x,tuple):
            g,l=x;s.S[g]=[];s.gruppen.add(g);[s.rein(g,y) for y in l];x=g
        elif x not in s.S:s.inputs.setdefault(x,{})
        s.nr+=1;s.S[szene].append(dict(sceneItemId=s.nr,sourceName=x,sceneItemEnabled=True,t=dict(T0)));return s.nr
    def tr(s,i):
        w,h=(1080,1920) if i['sourceName'][:2]=='H|' else s.groesse.get(i['sourceName'],(1920,1080));t=dict(i['t']);t.update(sourceWidth=float(w),sourceHeight=float(h),width=w*t['scaleX'],height=h*t['scaleY']);return t
    def find(s,szene,name):return next((i for i in s.S[szene] if i['sourceName']==name),None)
    def folge(s,szene):return [i['sourceName'] for i in s.S[szene]]
    def ruf(s,a,d):
        s.rufe.append(a);z=('H|' if d.get('canvasUuid') else '')+(d.get('sceneName') or '');assert d.get('canvasUuid') in(None,'H');I=lambda:next(i for i in s.S[z] if i['sceneItemId']==d['sceneItemId'])
        if a=='GetVideoSettings':return dict(baseWidth=s.b,baseHeight=s.h)
        if a=='GetCanvasList' and s.hoch:return dict(canvases=[dict(canvasName='Main',canvasUuid='M',canvasFlags=dict(MAIN=True),canvasVideoSettings=dict(baseWidth=s.b,baseHeight=s.h)),dict(canvasName='Aitum Vertical',canvasUuid='H',canvasFlags=dict(MAIN=False),canvasVideoSettings=dict(baseWidth=1080,baseHeight=1920))])
        if a=='GetSceneList' and d.get('canvasUuid'):return dict(currentProgramSceneName=None,scenes=[dict(sceneName=n[2:],sceneUuid='u-'+n) for n in s.S if n[:2]=='H|'])
        if a=='GetSceneList' and s.geist[1]:s.geist[1]-=1;geist=[dict(sceneName=s.geist[0],sceneUuid='u-weg')]
        else:geist=[]
        if a=='GetSceneList':return dict(currentProgramSceneName=s.programm,scenes=geist+[dict(sceneName=n,sceneUuid='u-'+n) for n in s.S if n not in s.gruppen and n[:2]!='H|'])
        if a=='GetCurrentProgramScene':return dict(currentProgramSceneName=s.programm)
        if a in('GetSceneItemList','GetGroupSceneItemList'):return dict(sceneItems=[dict(sceneItemId=i['sceneItemId'],sourceName=i['sourceName'],sourceUuid='u-'+i['sourceName'],sceneItemEnabled=i['sceneItemEnabled'],sceneItemIndex=k,inputKind='browser_source' if i['sourceName'].startswith(('Alert','Regie')) and i['sourceName'] in s.inputs else None,isGroup=i['sourceName'] in s.gruppen,sourceType='OBS_SOURCE_TYPE_SCENE' if i['sourceName'] in s.S else 'OBS_SOURCE_TYPE_INPUT',sceneItemTransform=s.tr(i)) for k,i in enumerate(s.S[z])])
        if a=='GetSceneItemTransform':return dict(sceneItemTransform=s.tr(I()))
        if a=='CreateScene':assert z not in s.S;s.S[z]=[];return {}
        if a=='RemoveScene':del s.S[z];s.geist=[z,3];return {}   # wie OBS: Die Szene steht noch kurz in der Liste, ihr Inhalt ist schon weg
        if a=='CreateSceneItem' and d.get('sourceUuid','')[2:] in s.S and z[:2]!='H|':return dict(sceneItemId=s.rein(z,d['sourceUuid'][2:]))
        if a=='SetSceneItemTransform':I()['t'].update({k:v for k,v in d['sceneItemTransform'].items() if k in T0});return {}
        if a=='SetSceneItemEnabled':I()['sceneItemEnabled']=d['sceneItemEnabled'];return {}
        if a=='SetSceneItemIndex':
            i=I();s.S[z].remove(i);s.S[z].insert(d['sceneItemIndex'],i);return {}
        if a=='CreateSceneItem' and d.get('sourceUuid'):assert d['sourceUuid'][2:] in s.inputs;return dict(sceneItemId=s.rein(z,d['sourceUuid'][2:]))
        if a=='CreateSceneItem':return dict(sceneItemId=s.rein(z,d['sourceName'])) if d['sourceName'] in s.inputs else 1/0
        if a=='RemoveSceneItem':   # wie OBS: Eine Quelle, die in keiner Szene mehr liegt, verschwindet ganz
            i=I();s.S[z].remove(i);n=i['sourceName']
            if not any(x['sourceName']==n for l in s.S.values() for x in l):s.inputs.pop(n,None)
            return {}
        if a=='CreateInput':
            assert d['inputName'] not in s.inputs;s.inputs[d['inputName']]=d['inputSettings'];return dict(sceneItemId=s.rein(z,d['inputName']))
        if a=='SetInputSettings':s.inputs[d['inputName']].update(d['inputSettings']);return {}
        if a=='RemoveInput':del s.inputs[d['inputName']];return {}
        if a=='GetPersistentData':return dict(slotValue=s.daten.get(d['slotName']))
        if a=='SetPersistentData':s.daten[d['slotName']]=d['slotValue'];return {}
        if a=='GetCurrentSceneTransitionCursor':return dict(transitionCursor=1.)
        if a=='GetSourceActive':return dict(videoActive=True)
        if a in('GetStreamStatus','GetRecordStatus'):return dict(outputActive=s.live)
        raise Exception(a)
    def leitung(s,ws):
        s.leitungen.append(ws);ws.send(json.dumps(dict(op=0,d=dict(rpcVersion=1,**({'authentication':dict(salt='a',challenge='b')} if s.auth else {})))))
        def an(m):
            m=json.loads(m);d=m['d']
            if m['op']==1:return ws.close(code=4009) if s.falsch else ws.send(json.dumps(dict(op=2,d={})))
            try:r=s.ruf(d['requestType'],d.get('requestData') or {});o=dict(requestStatus=dict(result=True),responseData=r)
            except Exception as e:o=dict(requestStatus=dict(result=False,comment=repr(e)[:60]))
            ws.send(json.dumps(dict(op=7,d=dict(requestId=d['requestId'],**o))))
        ws.on_message(an)
STUMMEL='<script>addEventListener("message",e=>{(window.P=window.P||[]).push(e.data)});window.B=(d)=>parent.postMessage({regie:1,...d},"*")</script>'
def seite(c,o,ziel=URL,gilt=True,vorher=''):
    g=c.new_page();g.fehler=[];g.on('pageerror',lambda e:g.fehler.append(str(e)));g.on('dialog',lambda d:d.accept())
    if vorher:g.add_init_script(vorher)
    g.route('https://regie.test/**',lambda r:r.fulfill(content_type='text/html',body=f'<script>parent.postMessage({{gilt:{str(gilt).lower()}}},"*")</script>' if '/o/pruef' in r.request.url else STUMMEL) if gilt is not None else r.abort())
    g.route_web_socket('ws://127.0.0.1:4455',o.leitung);g.goto(ziel);return g
st=lambda g:g.locator('[role=status]').inner_text()
def warte(g,f,sek=8):
    t=time.time()
    while time.time()-t<sek:
        if f():return True
        g.wait_for_timeout(60)
    return False
def verbinde(g,pw='x',link=LINK):
    g.fill('#pw',pw);g.fill('#link',link);g.click('button:text-is("Verbinden")');warte(g,lambda:re.search('Verbunden|nicht|kein|fehlt|unvollständig|Leinwand',st(g)),14);return st(g)
def baue(g,bar='Bar',spiel='Spiel',av='Cam',sch='Game',alerts=()):
    g.select_option('#bar',bar);g.select_option('#spiel',spiel);g.select_option('#avatar',av);g.select_option('#schirm',sch)
    for a in alerts:g.check(f'input[value="{a}"]')
    g.click('button:text-is("In OBS einbauen")');g.wait_for_timeout(120);warte(g,lambda:re.search('Eingebaut|geklappt',st(g)),12);return st(g)
def welt(**k):return Obs({'Bar':['Game','Cam','Alert'],'Spiel':['Game','Alert'],'Pause':['Bild']},**k)
RICHTIG=['Game','Regie Hinten','Cam','Regie Bar','Alert','Regie Aufzug']
def einrichten(c):
    o=welt();g=seite(c,o);m=verbinde(g);ok('verbindet',m.startswith('Verbunden'),m);m=baue(g,alerts=['Alert']);ok('baut richtig herum ein',m.startswith('Eingebaut') and o.folge('Bar')==RICHTIG and o.folge('Spiel')==['Game','Regie Gameplay','Alert','Regie Aufzug'] and o.folge('Pause')==['Bild'],(m,o.S))
    ok('fragt nie nach fremden Einstellungen',not {'GetInputSettings','GetStreamServiceSettings','SetCurrentProgramScene','StartStream'}&set(o.rufe));u=o.inputs['Regie Bar'];ok('Seiten bekommen keinen Zugriff auf OBS',all(o.inputs[n]['webpage_control_level']==0 for n in o.inputs if n.startswith('Regie')) and 'pw=' not in u['url'] and 's'*32 not in u['url'])
    v=copy.deepcopy(o.S);m=baue(g,alerts=['Alert']);ok('zweimal einbauen ändert nichts',[o.folge(s) for s in v]==[[i['sourceName'] for i in v[s]] for s in v],o.S)
    i=o.find('Bar','Regie Bar');i['sceneItemEnabled']=False;i['t'].update(positionX=300.,scaleX=.4);o.rein('Bar','Regie Bar');o.inputs['Regie Bar 2']={};o.rein('Pause','Regie Bar 2');m=baue(g,alerts=['Alert']);i=o.find('Bar','Regie Bar');ok('ausgeblendet, verschoben, doppelt, kopiert: Einbauen repariert alles',i['sceneItemEnabled'] and i['t']['positionX']==0 and i['t']['scaleX']==1 and o.folge('Bar')==RICHTIG and o.folge('Pause')==['Bild'],o.S)
    g.click('button:text-is("Aus OBS entfernen")');warte(g,lambda:'sind weg' in st(g));ok('Entfernen lässt nur die eigenen Sachen stehen',sorted(o.inputs)==['Alert','Bild','Cam','Game'] and o.folge('Bar')==['Game','Cam','Alert'] and not o.daten.get('toffels_regie'),o.S);ok('keine Fehler in der Seite',not g.fehler,g.fehler);g.close()
    o=Obs({'Spiel':['Game','Cam','Alert'],'Bar':['Game','Cam','Alert']});g=seite(c,o);verbinde(g);baue(g,bar='Spiel',spiel='Bar');m=baue(g,bar='Bar',spiel='Spiel');ok('vertauschte Szenen lassen sich korrigieren',o.folge('Spiel')==['Game','Cam','Alert','Regie Gameplay','Regie Aufzug'] and o.folge('Bar')[:4]==['Game','Regie Hinten','Cam','Regie Bar'],(m,o.folge('Spiel'),o.folge('Bar')));g.close()
    # ---------- Kein Alert doppelt, keiner lädt neu
    HAKEN=dict(shutdown=False,restart_when_active=False)
    o=Obs({'Bar':['Game','Cam','Alert'],'Spiel':['Game'],'Pause':['Bild'],'Start':['Alert','Bild']});o.inputs['Alert'].update(shutdown=True,restart_when_active=True,url='geheim');o.find('Bar','Alert')['t'].update(positionX=70.,scaleX=.5,cropTop=12);g=seite(c,o);verbinde(g);m=baue(g,alerts=['Alert'])
    ok('Alert lädt nie neu, seine Adresse bleibt',o.inputs['Alert']==HAKEN|{'url':'geheim'} and 'GetInputSettings' not in o.rufe,o.inputs['Alert']);x=o.find('Spiel','Alert')
    ok('fehlt der Alert im Gameplay, kommt dieselbe Quelle dazu, gleich gestellt',m.startswith('Eingebaut') and 'Achtung' not in m and o.folge('Spiel')==['Game','Regie Gameplay','Alert','Regie Aufzug'] and x['t']==o.find('Bar','Alert')['t'],(m,o.S['Spiel']))
    w=g.locator('section:has(h2:text-is("Damit kein Alert doppelt kommt"))');ok('Seite nennt die Szenen, in denen er noch fehlt',w.is_visible() and [i.get_attribute('value') for i in w.locator('input').all()]==['Pause'],w.inner_text())
    w.locator('input').check();w.locator('button').click();warte(g,lambda:st(g).startswith(('Fertig','Das hat')));ok('und legt ihn dort dazu',o.folge('Pause')==['Bild','Alert'] and w.is_hidden(),(st(g),o.S['Pause']))
    r=g.evaluate("(async()=>{const l=[];for(const [a,d] of [['SetInputSettings',{inputName:'Alert',inputSettings:{url:'x'},overlay:true}],['SetInputSettings',{inputName:'Alert',inputSettings:{shutdown:false,restart_when_active:false}}],['SetInputSettings',{inputName:'Alert',inputSettings:{shutdown:false,restart_when_active:false,url:'x'},overlay:true}],['SetInputSettings',{inputName:'Bild',inputSettings:{shutdown:false,restart_when_active:false},overlay:true}],['CreateSceneItem',{sceneName:'Pause',sourceUuid:'u-Alert'}],['CreateSceneItem',{sceneName:'Pause',sourceName:'Alert'}]])l.push(await o.frag(a,d).then(()=>'DURCH',()=>'nein'));return l})()");ok('mehr als diese zwei Haken geht nicht',set(r)=={'nein'} and o.inputs['Alert']['url']=='geheim',r);ok('keine Fehler bei den Alerts',not g.fehler,g.fehler);g.close()
    o=Obs({'Bar':['Game','Cam','Alert'],'Spiel':['Game','Alert Kopie']});g=seite(c,o);verbinde(g);m=baue(g,alerts=['Alert']);ok('liegt im Gameplay eine eigene Kopie, warnt er und legt nichts dazu','Achtung' in m and 'Alert Kopie' in m and o.find('Spiel','Alert') is None,m);g.close()
def gruppen(c):
    o=Obs({'Bar':['Game',('Gr',['Alert']),('Figur',['Cam','Licht'])],'Spiel':['Game']});g=seite(c,o);verbinde(g);m=baue(g,alerts=['Alert']);ok('Avatar und Alert in Gruppen: Gruppe wird einsortiert',m.startswith('Eingebaut') and o.folge('Bar')==['Game','Regie Hinten','Figur','Regie Bar','Gr','Regie Aufzug'],(m,o.S));g.close()
    o=Obs({'Bar':[('Alles',['Game','Cam'])],'Spiel':['Game']});g=seite(c,o);verbinde(g);m=baue(g);ok('alles in einer Gruppe: sagt, was zu tun ist, und ändert nichts','zusammen in einer Gruppe' in m and o.folge('Bar')==['Alles'],m);g.close()
    o=welt();o.find('Bar','Cam')['t']['rotation']=90.;g=seite(c,o);verbinde(g);m=baue(g);ok('gedrehte Quelle: sagt es','gedreht' in m,m);g.close()
def meldungen(c):
    for n,o,k,muster in(('21:9',welt(b=2560,h=1080),{},'16:9'),('OBS ohne Passwort',welt(auth=False),{},'kein WebSocket-Passwort'),('abgeschnittener Link',welt(),dict(link=LINK[:60]),'unvollständig'),('Passwort vergessen einzugeben',welt(),dict(pw=''),'fehlt')):
        g=seite(c,o);m=verbinde(g,**k);ok(n+': klare Ansage',muster in m and g.locator('#bar').is_hidden(),m);g.close()
    o=welt();o.falsch=True;g=seite(c,o);m=verbinde(g);ok('falsches Passwort: klare Ansage','stimmt nicht' in m,m);g.close()
    g=seite(c,welt(),gilt=False);m=verbinde(g);ok('alter Regie-Link: klare Ansage, kein Einbauen','gilt nicht mehr' in m and g.locator('#bar').is_hidden(),m);g.close()
    o=welt(b=2560,h=1440);g=seite(c,o);verbinde(g);baue(g);ok('1440p wird angenommen',o.inputs['Regie Bar']['width']==2560);g.close()
    d=pathlib.Path(tempfile.mkdtemp())/'Downloads';d.mkdir();z=d/'toffels-regie-obs (1).html';shutil.copy(DATEI,z);g=seite(c,welt(),z.as_uri());ok('im Download-Ordner: nur die Warnung, kein Einbauen','festen Platz' in g.inner_text('body') and not g.locator('button:visible').count(),g.inner_text('body')[:200]);g.close();shutil.rmtree(d.parent)
    g=seite(c,welt(),vorher='window.obsstudio={}');ok('von Hand in OBS gezogen: zeigt nichts im Stream',g.inner_text('body').strip()=='');g.close()
    o=welt();o.daten['toffels_regie']={'avatar':{'name':'Alte Cam'},'spiel':{'name':'Game'},'alerts':[]};o.rein('Bar','Regie Bar') if 'Regie Bar' in o.inputs else (o.inputs.update({'Regie Bar':{},'Regie Gameplay':{}}),o.rein('Bar','Regie Bar'),o.rein('Spiel','Regie Gameplay'));g=seite(c,o);verbinde(g);ok('umbenannter Avatar: sagt, was fehlt','Alte Cam' in g.inner_text('body'));g.close()
def laufen(c):
    """Die Datei, wie sie in OBS läuft. Unsere Webseite ist ein Stummel und hier der Angreifer"""
    def start(o,av={'name':'Cam','m':[.4,.1,.2,.8],'r':.5625,'s':[0,0,1,.5625]},alerts=()):
        o.daten['toffels_regie']={'avatar':av,'spiel':{'name':'Game'},'alerts':list(alerts)};[o.rein('Bar',n) for n in('Regie Hinten','Regie Bar','Regie Aufzug')];[o.rein('Spiel',n) for n in('Regie Gameplay','Regie Aufzug')]
        g=seite(c,o,URL+'#aufzug='+'z'*32+'.'+'s'*32+'&pw=a-b-c');f=lambda:[f for f in g.frames if '/o/aufzug' in f.url][0];warte(g,lambda:len(g.frames)>1 and (f().evaluate('(window.P||[]).some(p=>p.lage&&"art" in p.lage)')));g.F=f();return g
    letzt=lambda g:g.F.evaluate('window.P.filter(p=>p.lage).pop().lage')
    def bitte(g,d,ms=250):g.F.evaluate('d=>B(d)',d);g.wait_for_timeout(ms)
    P={'id':'avatar','x':100,'y':200,'b':1000,'s':[0,0,1,.5625],'rand':{'r':700}}
    o=welt(groesse={'Cam':(1280,720)});i=o.find('Bar','Cam');g=start(o);ok('Passwort nimmt die Datei selbst aus der Adresse','pw=' not in o.inputs['Regie Aufzug'].get('url','pw='));l=letzt(g);ok('meldet nur Kennungen und Zahlen, keine Namen von Szenen oder Quellen',l['art']=='bar' and l['datei']>=2 and {q['id'] for q in l['quellen']}=={'avatar','spiel'} and not re.search('Cam|Game|Pause|Bild|a-b-c',json.dumps(l)),l)
    bitte(g,{'tat':'stell','ort':'bar','boxen':[P]});ok('verschiebt den Avatar und schneidet am Bildschirm ab',abs(i['t']['positionX']-100)<1 and i['t']['cropRight']>=510 and i['t']['cropLeft']==0,i)
    vorher=copy.deepcopy(o.S);n=len(o.rufe)
    for d in({'tat':'stell','ort':'bar','boxen':[{**P,'id':'Bild'},{**P,'id':'__proto__'},{**P,'x':'NaN'},None,5]},{'tat':'constructor'},{'tat':'frag','art':'StartStream'},{'tat':'stell','boxen':'x'},{'tat':'__proto__'}):bitte(g,d,60)
    ok('feindliche Webseite: fremde Quellen und Unsinn prallen ab',o.S==vorher and 'StartStream' not in o.rufe)
    ok('Schranke hält auch von innen',g.evaluate("(async()=>{const r=[];for(const [a,d] of [['StartStream',{}],['GetInputSettings',{inputName:'Cam'}],['SetInputSettings',{inputName:'Cam',inputSettings:{}}],['RemoveSceneItem',{sceneName:'Bar',sceneItemId:2}],['SetSceneItemEnabled',{sceneName:'Bar',sceneItemId:2,sceneItemEnabled:false}],['SetSceneItemTransform',{sceneName:'Pause',sceneItemId:1,sceneItemTransform:{}}],['CreateSceneItem',{sceneName:'Bar',sourceName:'Cam'}],['GetSourceScreenshot',{sourceName:'Cam'}],['GetPersistentData',{slotName:'fremd'}]])r.push(await o.frag(a,d).then(()=>1,()=>0));return r})()")==[0]*9)
    n=len(o.rufe);g.F.evaluate("for(let i=0;i<5000;i++)B({tat:'programm',nr:i})");g.wait_for_timeout(900);ok('Dauerfeuer bremst OBS nicht aus',len(o.rufe)-n<450,len(o.rufe)-n)
    o.programm='Pause';bitte(g,{'tat':'programm','nr':99001});o.rein('Pause','Bar');g.wait_for_timeout(100);g.close()
    o=welt(groesse={'Cam':(1280,720)});i=o.find('Bar','Cam');i['t'].update(cropLeft=300,cropRight=200);g=start(o);bitte(g,{'tat':'stell','ort':'bar','boxen':[{**P,'rand':None}]});a=dict(i['t']);bitte(g,{'tat':'stell','ort':'bar','boxen':[P]});b=dict(i['t']);g.wait_for_timeout(1700);bitte(g,{'tat':'stell','ort':'bar','boxen':[{**P,'rand':None}]});d=dict(i['t']);ok('dein eigener Zuschnitt bleibt immer weg',(a['cropLeft'],a['cropRight'])==(300,200) and b['cropLeft']==300 and b['cropRight']>=510 and (d['cropLeft'],d['cropRight'])==(300,200) and abs(a['positionX']-(100+300/1280*1000))<1.5,(a,b,d))
    i['t'].update(cropLeft=50,cropRight=60);g.wait_for_timeout(1700);bitte(g,{'tat':'stell','ort':'bar','boxen':[{**P,'rand':None}]});ok('schneidest du neu zu, gilt der neue',(i['t']['cropLeft'],i['t']['cropRight'])==(50,60),i['t']);g.close()
    o=welt(groesse={'Cam':(1280,720)});i=o.find('Bar','Cam');i['t'].update(scaleX=-.5,scaleY=.5,positionX=900.);g=start(o);bitte(g,{'tat':'stell','ort':'bar','boxen':[P]});t=i['t'];vis=1280-t['cropLeft']-t['cropRight'];links=t['positionX']+vis*t['scaleX'];ok('gespiegelter Avatar bleibt gespiegelt und sitzt richtig',t['scaleX']<0 and abs(links-100)<1.5 and t['cropLeft']>=510 and t['cropRight']==0 and t['positionX']<=701,t);g.close()
    o=welt();j=o.find('Bar','Alert');j['t'].update(scaleX=-1.,positionX=1920.);g=start(o,alerts=[{'id':'a0011223344','name':'Alert'}]);bitte(g,{'tat':'stell','ort':'bar','boxen':[{'id':'a0011223344','x':50,'y':60,'b':960}]});ok('gespiegelter Alert auch',abs(j['t']['scaleX']+.5)<.01 and abs(j['t']['positionX']-1010)<1.5,j['t']);g.close()
    o=Obs({'Haupt':['Rahmen','Bar'],'Bar':['Game','Cam'],'Spiel':['Game']});g=start(o);ok('Bar-Szene steckt in einer anderen: wird erkannt',letzt(g)['art']=='bar',letzt(g));g.close()
    o=welt(b=2560,h=1080);g=c.new_page();g.close();o.daten['toffels_regie']={'avatar':None,'spiel':{'name':'Game'},'alerts':[]};g=seite(c,o,URL+'#aufzug='+'z'*32+'.'+'s'*32);warte(g,lambda:len(g.frames)>1 and '"leinwand"' in json.dumps(g.frames[1].evaluate('window.P||[]')));ok('falsche Leinwand: rührt nichts an und meldet es','"leinwand"' in json.dumps(g.frames[1].evaluate('window.P||[]')) and 'SetSceneItemTransform' not in o.rufe);g.close()
    for art,o in(('ohne',welt(auth=False)),('passwort',welt())):
        o.falsch=art=='passwort';g=seite(c,o,URL+'#aufzug='+'z'*32+'.'+'s'*32);g.wait_for_timeout(900);g.frames[1].evaluate('B({tat:"bereit"})');warte(g,lambda:len(g.frames)>1 and f'"{art}"' in json.dumps(g.frames[1].evaluate('window.P||[]')));ok(f'meldet den echten Grund: {art}',f'"{art}"' in json.dumps(g.frames[1].evaluate('window.P||[]')));g.close()
    g=seite(c,welt(),URL+'#bar='+'z'*32);g.wait_for_timeout(500);ok('die drei anderen Quellen reden gar nicht mit OBS',g.evaluate('o')is None);g.close()
def hochkant(c):
    """Zweite Leinwand (Beta): einbauen, stellen, und nichts anderes anfassen"""
    o=welt();g=seite(c,o);verbinde(g);ok('altes OBS: erklärt, was fehlt, und bietet keinen Knopf an','Aitum Vertical' in g.inner_text('body') and g.locator('button:text-is("Hochkant einbauen")').is_hidden());baue(g);ok('altes OBS: der normale Einbau klappt wie immer',o.folge('Bar')[:4]==RICHTIG[:4]);g.close()
    o=welt(groesse={'Cam':(1280,720)});o.hoch=True;o.S['H|Hoch']=[];o.S['H|Andere']=[];o.rein('H|Hoch','Uhr');g=seite(c,o);verbinde(g);ok('erst die normale Bar, dann Hochkant',g.locator('#hszene').is_hidden() and 'zuerst oben' in g.inner_text('body'))
    baue(g,alerts=['Alert']);vorher=copy.deepcopy({k:v for k,v in o.S.items() if k!='H|Hoch'});warte(g,lambda:g.locator('#hszene').is_visible());g.select_option('#hszene',label='Hoch');k=lambda:(g.click('button:text-matches("^Hochkant (neu )?einbauen$")'),g.wait_for_timeout(150),warte(g,lambda:re.search('ist eingebaut|geklappt',st(g)),12),st(g))[-1]
    S=['Game','Regie Hochkant Hinten','Cam','Regie Hochkant','Alert','Uhr'];m=k();ok('Hochkant: richtige Reihenfolge, fremde Quelle bleibt',m.startswith('Hochkant ist eingebaut') and o.folge('H|Hoch')==S,(m,o.folge('H|Hoch')));ok('normale Szenen bleiben, wie sie waren',{a:b for a,b in o.S.items() if a!='H|Hoch'}==vorher)
    u=o.inputs['Regie Hochkant'];ok('Hochkant-Quellen ohne Steuerschlüssel und ohne OBS-Zugriff',u['width']==1080 and u['height']==1920 and u['webpage_control_level']==0 and 's'*32 not in u['url'] and 'pw=' not in u['url'],u);m=k();ok('zweimal einbauen ändert nichts',o.folge('H|Hoch')==S,o.folge('H|Hoch'))
    g.close()
    z='#aufzug='+'z'*32+'.'+'s'*32;o.daten['toffels_regie']['avatar'].update(m=[.4,.1,.2,.8],r=.5625,s=[0,0,1,.5625]);aid=o.daten['toffels_regie']['alerts'][0]['id'];g=seite(c,o,URL+z);warte(g,lambda:len(g.frames)>1 and g.frames[1].evaluate('(window.P||[]).some(p=>p.lage&&p.lage.hoch)'));ok('meldet, dass Hochkant eingebaut ist',g.frames[1].evaluate('(window.P||[]).some(p=>p.lage&&p.lage.hoch===true)'))
    B=[{'id':'spiel','x':40,'y':718,'b':1000,'h':562},{'id':'avatar','x':-200,'y':300,'b':1000,'s':[0,0,1,.5625],'unten':712},{'id':aid,'x':500,'y':130,'b':480},{'id':'Uhr','x':1,'y':1,'b':9}];breit=copy.deepcopy(o.S['Bar']);uhr=copy.deepcopy(o.find('H|Hoch','Uhr'));g.frames[1].evaluate('d=>B(d)',{'tat':'stell','ort':'hoch','boxen':B});g.wait_for_timeout(400)
    q,a,l=[o.find('H|Hoch',n)['t'] for n in('Game','Cam','Alert')];ok('Spielbild sitzt im Bildschirm',(q['positionX'],q['positionY'],q['boundsWidth'],q['boundsHeight'],q['boundsType'])==(40,718,1000,562,'OBS_BOUNDS_SCALE_INNER'),q);unten=a['positionY']+(720-a['cropTop']-a['cropBottom'])*a['scaleY'];ok('Avatar hört über dem Spiel auf',a['positionX']==-200 and abs(a['scaleX']-1000/1280)<.001 and 709<=unten<=713,(a,unten));ok('Alert sitzt',abs(l['scaleX']-.25)<.001 and l['positionX']==500,l)
    ok('meldet Quellen auf der Hochkant-Leinwand',sorted(g.frames[1].evaluate('window.P.filter(p=>p.lage).pop().lage.hochda'))==sorted(['avatar','spiel',aid]))
    ok('Hochkant verschiebt weder die Bar-Szene noch fremde Quellen',o.S['Bar']==breit and o.find('H|Hoch','Uhr')==uhr)
    r=g.evaluate("(async()=>{const r=[];for(const [a,d] of [['CreateSceneItem',{canvasUuid:'H',sceneName:'Hoch',sourceUuid:'u-Bild'}],['CreateSceneItem',{canvasUuid:'H',sceneName:'Hoch',sourceUuid:'u-Cam'}],['RemoveSceneItem',{canvasUuid:'H',sceneName:'Hoch',sceneItemId:%d}],['SetSceneItemTransform',{canvasUuid:'H',sceneName:'Hoch',sceneItemId:%d,sceneItemTransform:{}}],['CreateScene',{canvasUuid:'H',sceneName:'x'}],['CallVendorRequest',{}]])r.push(await o.frag(a,d).then(()=>'DURCH',()=>'nein'));return r})()"%(uhr['sceneItemId'],uhr['sceneItemId']));ok('im Betrieb: nichts anlegen, nichts Fremdes anfassen',r==['nein']*6,r);g.close()
    g=seite(c,o);verbinde(g);g.check('input[value="Uhr"]');g.click('button:text-is("Hochkant neu einbauen")');g.wait_for_timeout(150);warte(g,lambda:re.search('ist eingebaut|geklappt',st(g)),12);z_=o.daten['toffels_regie']['alerts'];ok('Alert nur in der Hochkant-Szene: freigeben ohne neuen Bar-Einbau',[x['name'] for x in z_]==['Alert','Uhr'] and 'nur hochkant' in g.inner_text('body') and 'Uhr' not in o.folge('Bar') and o.folge('H|Hoch')[-2:]==['Alert','Uhr'],(z_,o.folge('H|Hoch'),st(g)));g.close()
    g=seite(c,o);verbinde(g);r=g.evaluate("o.frag('CreateSceneItem',{canvasUuid:'H',sceneName:'Hoch',sourceUuid:'u-Bild'}).then(()=>'DURCH',()=>'nein')");ok('beim Einrichten: nur freigegebene Quellen',r=='nein',r);g.click('button:text-is("Aus OBS entfernen")');warte(g,lambda:'sind weg' in st(g));ok('Entfernen nimmt auch Hochkant heraus',not [n for n in o.inputs if n.startswith('Regie')] and o.folge('H|Hoch')==['Game','Cam','Alert','Uhr'],o.folge('H|Hoch'));ok('keine Fehler in der Seite',not g.fehler,g.fehler);g.close()
def kamera(c):
    """Eigene Szene für die virtuelle Kamera (Beta): bauen, umschalten, sonst nichts anfassen"""
    o=welt();o.hoch=True;o.S['H|Hoch']=[];g=seite(c,o);verbinde(g);kn='button:text-matches("^Kamera-Szene (neu )?bauen$")';ok('Kamera erst, wenn breit und hochkant eingebaut sind',g.locator(kn).is_hidden())
    baue(g);warte(g,lambda:g.locator('#hszene').is_visible());g.click('button:text-is("Hochkant einbauen")');g.wait_for_timeout(150);warte(g,lambda:'Hochkant ist eingebaut' in st(g),12);vorher=copy.deepcopy(o.S)
    def bau():g.click(kn);g.wait_for_timeout(150);warte(g,lambda:re.search('ist fertig|geklappt',st(g)),12);return st(g)
    S=['Regie Kamera Hintergrund','Bar','H|Hoch'];m=bau();ok('Kamera-Szene: Hintergrund, breit, hochkant',m.endswith('Kamera aus.') and o.folge('Regie Kamera')==S,(m,o.S.get('Regie Kamera')));u=o.inputs['Regie Kamera Hintergrund'];ok('Hintergrund kennt keinen Schlüssel',u['url'].endswith('#kamera') and u['webpage_control_level']==0,u)
    o.inputs['Logo']={};o.rein('Regie Kamera','Logo');bau();ok('noch mal bauen: nichts doppelt, eigenes Logo bleibt',sorted(o.folge('Regie Kamera'))==sorted(S+['Logo']) and o.folge('Regie Kamera')[:3]==S,o.folge('Regie Kamera'));ok('deine Szenen bleiben, wie sie waren',{k:v for k,v in o.S.items() if k!='Regie Kamera'}==vorher)
    baue(g);ok('normal neu einbauen lässt die Kamera-Szene in Ruhe',sorted(o.folge('Regie Kamera'))==sorted(S+['Logo']) and 'Regie Kamera' not in g.locator('#bar').inner_text(),o.folge('Regie Kamera'))
    r=g.evaluate("(async()=>{const r=[];for(const [a,d] of [['CreateScene',{sceneName:'Neu'}],['RemoveScene',{sceneName:'Bar'}],['CreateSceneItem',{sceneName:'Regie Kamera',sourceUuid:'u-Pause'}],['CreateSceneItem',{sceneName:'Pause',sourceUuid:'u-Bar'}]])r.push(await o.frag(a,d).then(()=>'DURCH',()=>'nein'));return r})()");ok('andere Szenen: weder anlegen noch löschen noch verschachteln',set(r)=={'nein'},r);ok('keine Fehler in der Seite',not g.fehler,g.fehler);g.close()
    g=seite(c,o,URL+'#kamera');g.wait_for_timeout(300);ok('Hintergrund: redet weder mit OBS noch mit dem Server',len(g.frames)==1 and g.evaluate('o')is None and 'gradient' in g.evaluate('getComputedStyle(document.body).backgroundImage'));g.close()
    g=seite(c,o,URL+'#aufzug='+'z'*32+'.'+'s'*32);warte(g,lambda:len(g.frames)>1 and g.frames[1].evaluate('(window.P||[]).some(p=>p.lage&&p.lage.kamera)'));ok('meldet, dass es die Kamera-Szene gibt',g.frames[1].evaluate('window.P.filter(p=>p.lage).pop().lage.kamera===true'))
    rest=lambda:{k:v for k,v in o.S.items() if k!='Regie Kamera'};vorher=copy.deepcopy(rest());logo=copy.deepcopy(o.find('Regie Kamera','Logo'))
    def um(art,ms=900):g.frames[1].evaluate('d=>B(d)',{'tat':'kamera','art':art});g.wait_for_timeout(ms);b,h=[o.find('Regie Kamera',n) for n in('Bar','H|Hoch')];P=lambda i:tuple(round(i['t'][k]) for k in('positionX','positionY','boundsWidth','boundsHeight'));return b['sceneItemEnabled'],h['sceneItemEnabled'],P(b),P(h)
    r=um('breit');ok('nur breit: füllt das ganze Bild',r[:3]==(True,False,(0,0,1920,1080)),r);r=um('hoch');ok('nur hochkant: mittig, volle Höhe',r[:2]==(False,True) and r[3]==(656,0,608,1080),r);r=um('beides');ok('beides nebeneinander, ohne Überlappung',r[:2]==(True,True) and r[2][0]+r[2][2]<r[3][0] and r[3][0]+r[3][2]<1920,r)
    um('hoch',60);um('breit',60);r=um('beides');ok('schnell durchgeschaltet: das Letzte gilt',r[:2]==(True,True) and r[2]==(36,190,1245,700),r);v=copy.deepcopy(o.S);um('constructor',200);um('',200);ok('Unsinn prallt ab, alles andere bleibt stehen',o.S==v and rest()==vorher and o.find('Regie Kamera','Logo')==logo);ok('keine Fehler im Betrieb',not g.fehler,g.fehler);g.close()
    g=seite(c,o);verbinde(g);g.click('button:text-is("Aus OBS entfernen")');warte(g,lambda:'sind weg' in st(g));ok('Entfernen nimmt die Kamera-Szene mit, deine Szenen bleiben','Regie Kamera' not in o.S and not [n for n in o.inputs if n.startswith('Regie')] and 'Bar' in o.S,(st(g),list(o.S)));g.close()
def ki(c):
    """So bedient das Skript regie.ps1 die Datei: gleiche Knöpfe, gleiche Schranke, Antwort als JSON"""
    def ruf(o,tat,**d):
        g=seite(c,o,URL+'#ki');r=g.evaluate('([t,d])=>regieKI(t,d)',[tat,dict(pw='x',link=LINK)|d]);ok(f'{tat}: keine Fehler in der Seite',not g.fehler,g.fehler) if g.fehler else None;g.close();return r
    o=welt();g=seite(c,o);ok('ohne #ki gibt es keinen Zugang von außen',g.evaluate('typeof window.regieKI')=='undefined');g.close()
    r=ruf(o,'uebersicht');ok('Übersicht: Szenen und Quellen, sonst nichts',r['ok'] and [z['name'] for z in r['szenen']]==['Pause','Spiel','Bar'] and [q['name'] for q in r['szenen'][2]['quellenVonUntenNachOben']]==['Game','Cam','Alert'] and r['eingebaut']=={'bar':None,'gameplay':None} and 'z'*32 not in json.dumps(r),r)
    vor=o.folge('Spiel');r=ruf(o,'einbauen',bar='Bar',avatar='Cam',bildschirm='Game',alerts=['Alert']);ok('nur Bar: drei Quellen, Gameplay-Szene bleibt unberührt',r['ok'] and o.folge('Bar')==RICHTIG and o.folge('Spiel')==vor and 'Regie Gameplay' not in o.inputs,(r,o.S))
    r=ruf(o,'einbauen',bar='Bar',spiel='Spiel',avatar='Cam',bildschirm='Game');ok('Gameplay (Beta) dazu',r['ok'] and o.folge('Spiel')==['Game','Alert','Regie Gameplay','Regie Aufzug'],o.folge('Spiel'));r=ruf(o,'einbauen',bar='Bar',avatar='Cam',bildschirm='Game');ok('und wieder weg',r['ok'] and o.folge('Spiel')==vor,o.folge('Spiel'))
    v=copy.deepcopy(o.S);l=[ruf(o,'einbauen',bar='Gibtsnicht'),ruf(o,'einbauen',bar='Bar',avatar='Nö'),ruf(o,'einbauen',bar='Bar',alerts=['Weg']),ruf(o,'hochkant',szene='x'),ruf(o,'messen',was='Alert'),ruf(o,'constructor')];ok('falsche Namen: klare Ansage, nichts verändert',all(not r['ok'] and r['text'] for r in l) and o.S==v,l)
    o.live=True;r=ruf(o,'einbauen',bar='Bar');ok('live: rührt nichts an',not r['ok'] and 'live' in r['text'] and o.S==v,r);r=ruf(o,'live',link='');ok('live lässt sich auch ohne Regie-Link prüfen',r=={'ok':True,'text':'','live':True},r);o.live=False
    o.falsch=True;r=ruf(o,'uebersicht');ok('falsches Passwort: sagt es',not r['ok'] and 'Passwort' in r['text'],r);o.falsch=False
    r=ruf(o,'einbauen',bar='Bar',avatar='Cam',bildschirm='Game',alerts=['Alert']);ok('Übersicht nennt Szenen ohne Alert',r['alertsFehlenIn']==[{'szene':'Pause','alerts':['Alert']}],r.get('alertsFehlenIn'));r=ruf(o,'alerts',szenen=['constructor']);ok('Alerts: unbekannte Szene',not r['ok'],r);r=ruf(o,'alerts',szenen=['Pause']);ok('Alerts dazulegen über die KI',r['ok'] and r['alertsFehlenIn']==[] and o.folge('Pause')==['Bild','Alert'],r)
    r=ruf(o,'entfernen');ok('Entfernen',r['ok'] and not [n for n in o.inputs if n.startswith('Regie')],r)
with sync_playwright() as p:
    b=p.chromium.launch(channel='msedge',headless=True)
    for f in [einrichten,gruppen,meldungen,laufen,hochkant,kamera,ki] if len(sys.argv)<2 else [globals()[sys.argv[1]]]:
        c=b.new_context(viewport={'width':900,'height':900});f(c);c.close()
    b.close()
print(gut,'gut,',bad,'schlecht');sys.exit(bool(bad))
