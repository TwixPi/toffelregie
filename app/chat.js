// Liest Toffels Twitch-Chat ohne Anmeldung mit, so wie jeder Zuschauer. Es wird nie etwas geschrieben und nichts auf der Platte gespeichert.
const entpackt = (s) => (s || '').replace(/\\s/g, ' ').replace(/\\:/g, ';').replace(/\\\\/g, '\\');
module.exports = ({ kanal, chatRein, chatRaus, lage }) => {
  const BOTS = new Set(['streamelements', 'wizebot', 'soundalerts', 'nightbot', 'streamlabs']),
    x = {
      da: false,
      verarbeite,
      aus() {
        zu = true;
        w && w.close();
      },
    };
  let w,
    zu = false,
    pause = 2;
  function verarbeite(z) {
    const m = z.match(/^@(\S+) :(\S+) ([A-Z]+) #\w+(?: :(.*))?$/);
    if (!m) return;
    const t = Object.fromEntries(
        m[1].split(';').map((a) => {
          const i = a.indexOf('=');
          return [a.slice(0, i), a.slice(i + 1)];
        }),
      ),
      was = m[3],
      text = m[4] || '',
      wer = m[2].split('!')[0];
    const zeile = (name, txt) =>
      chatRein({
        id: t.id,
        wer: t['user-id'],
        name: entpackt(name).slice(0, 30),
        farbe: /^#[0-9a-f]{6}$/i.test(t.color || '') ? t.color : '',
        text: txt.slice(0, 500),
        abz: t.badges || '',
        emotes: /^[\w:,\/-]*$/.test(t.emotes || '') ? t.emotes || '' : '',
      });
    if (was === 'PRIVMSG') {
      const klar = text.replace(/^\x01ACTION (.*)\x01$/, '$1');
      if (t.id && !BOTS.has(wer) && !klar.startsWith('!')) zeile(t['display-name'] || wer, klar);
    } else if (was === 'CLEARMSG') chatRaus((m) => m.id === t['target-msg-id']);
    else if (was === 'CLEARCHAT') chatRaus((m) => !t['target-user-id'] || m.wer === t['target-user-id']);
  }
  const lebt = () => {
    clearTimeout(x.wache);
    x.wache = setTimeout(() => {
      try {
        w.close();
      } catch {}
    }, 420000);
    x.wache.unref();
  };
  function verbinde() {
    if (zu) return;
    w = new WebSocket('wss://irc-ws.chat.twitch.tv:443');
    w.onopen = () => {
      w.send('CAP REQ :twitch.tv/tags twitch.tv/commands');
      w.send('NICK justinfan' + ((10000 + Math.random() * 80000) | 0));
      w.send('JOIN #' + kanal);
      lebt();
    };
    w.onmessage = (e) => {
      lebt();
      for (const z of String(e.data).split('\r\n')) {
        if (z.startsWith('PING')) w.send('PONG :tmi.twitch.tv');
        else if (/ ROOMSTATE /.test(z)) {
          if (!x.da) {
            x.da = true;
            pause = 2;
            lage(true);
          }
        } else if (/^(:\S+ )?RECONNECT/.test(z)) w.close();
        else if (z)
          try {
            verarbeite(z);
          } catch (f) {
            console.error('Chat:', f.message);
          }
      }
    };
    w.onerror = () => {};
    w.onclose = () => {
      if (x.da) {
        x.da = false;
        lage(false);
      }
      if (!zu) setTimeout(verbinde, pause * 1000);
      pause = Math.min(60, pause * 2);
    };
  }
  if (process.env.CHAT !== '0') verbinde();
  return x;
};
