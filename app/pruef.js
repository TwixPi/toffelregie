// Steckt unsichtbar in der Einrichtung auf Toffels PC und sagt nur eins: Gilt der Regie-Link, der hinter dem # steht?
fetch('/o/gilt', { headers: { Authorization: 'Bearer ' + location.hash.slice(1) } })
  .then((r) => (r.ok || r.status === 401 ? parent.postMessage({ gilt: r.ok }, '*') : null))
  .catch(() => {});
