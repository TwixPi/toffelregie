// Abzeichen (Mod, Sub …) von Twitch und Emotes von 7TV, BTTV und FFZ. Fällt etwas aus, geht der Chat ohne weiter.
module.exports = ({ cid, geheim, kanal }) => {
  const abz = new Map(),
    emo = new Map(),
    hol = async (u, o = {}) => {
      const r = await fetch(u, { ...o, signal: AbortSignal.timeout(12000) });
      if (!r.ok) throw Error(r.status);
      return r.json();
    };
  async function lade() {
    if (cid && geheim)
      try {
        const t = (
            await hol('https://id.twitch.tv/oauth2/token', {
              method: 'POST',
              body: new URLSearchParams({ client_id: cid, client_secret: geheim, grant_type: 'client_credentials' }),
            })
          ).access_token,
          h = { headers: { Authorization: 'Bearer ' + t, 'Client-Id': cid } };
        for (const u of ['chat/badges/global', 'chat/badges?broadcaster_id=' + kanal])
          for (const s of (await hol('https://api.twitch.tv/helix/' + u, h)).data)
            for (const v of s.versions)
              if (v.image_url_2x.startsWith('https://static-cdn.jtvnw.net/')) abz.set(s.set_id + '/' + v.id, v.image_url_2x);
      } catch (e) {
        console.error('Abzeichen:', e.message);
      }
    const n = new Map(),
      tu = async (u, f) => {
        try {
          f(await hol(u));
        } catch (e) {
          if (e.message !== '404') console.error('Emotes:', e.message);
        }
      },
      gut = (c, u) => {
        if (
          typeof c === 'string' &&
          c.length < 40 &&
          /^https:\/\/(cdn\.7tv\.app|cdn\.betterttv\.net|cdn\.frankerfacez\.com)\/[\w\/.-]+$/.test(u)
        )
          n.set(c, u);
      };
    const s7 = (l) => (l || []).forEach((e) => gut(e.name, `https://cdn.7tv.app/emote/${e.id}/2x.webp`)),
      bt = (l) => (l || []).forEach((e) => gut(e.code, `https://cdn.betterttv.net/emote/${e.id}/2x`));
    await tu('https://api.betterttv.net/3/cached/emotes/global', bt);
    await tu('https://7tv.io/v3/emote-sets/global', (d) => s7(d.emotes));
    await tu('https://api.frankerfacez.com/v1/room/id/' + kanal, (d) =>
      Object.values(d.sets || {}).forEach((s) =>
        (s.emoticons || []).forEach((e) => gut(e.name, `https://cdn.frankerfacez.com/emote/${e.id}/2`)),
      ),
    );
    await tu('https://api.betterttv.net/3/cached/users/twitch/' + kanal, (d) => {
      bt(d.channelEmotes);
      bt(d.sharedEmotes);
    });
    await tu('https://7tv.io/v3/users/twitch/' + kanal, (d) => s7(d.emote_set && d.emote_set.emotes));
    if (n.size) {
      emo.clear();
      n.forEach((v, k) => emo.set(k, v));
    }
    console.log('Icons:', abz.size, 'Abzeichen,', emo.size, 'Emotes');
  }
  if (process.env.CHAT !== '0') {
    lade();
    setInterval(lade, 36e5).unref();
  }
  return {
    abz,
    emo,
    abzeichen: (b) =>
      (b || '')
        .split(',')
        .map((x) => abz.get(x))
        .filter(Boolean)
        .slice(0, 5),
    mehr: (t) => {
      const o = {};
      for (const w of t.split(' ')) if (emo.has(w)) o[w] = emo.get(w);
      return o;
    },
  };
};
