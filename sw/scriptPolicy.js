// Which scripts the built page may run: a second wall, should anything a player typed
// or a list held ever be drawn as HTML. What it would be after is the signed-in
// player's Firebase token.
//
// Written into the page, not sent as a header (firebase.json has those), because the
// import map is an inline script whose hash changes with every build, and a page kept
// for offline must carry the hash of its OWN map. `frame-ancestors` is the one thing a
// page cannot say for itself, so that one is a header.
//
// Scripts only. Covers, songs and list imports come from too many addresses to list
// here, and a missed one would be a broken game.
import { createHash } from 'node:crypto';

const ALLOWED = [
  "'self'",
  'https://apis.google.com', // Firebase's Google sign-in window
  'https://*.firebaseio.com', // the database's fallback where WebSockets are blocked
];

const INLINE = /<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g;
const CHARSET = /<meta charset="[^"]*"\s*\/?>/i;

export function withScriptPolicy(html) {
  if (!CHARSET.test(html)) throw new Error('index.html has no <meta charset> to put the script policy after');
  // A browser reads \r\n as \n before it hashes, and a build on Windows may hold either.
  const hashes = [...html.matchAll(INLINE)].map(([, text]) => (
    `'sha256-${createHash('sha256').update(text.replace(/\r\n/g, '\n')).digest('base64')}'`));
  const policy = `script-src ${[...ALLOWED, ...hashes].join(' ')}; object-src 'none'; base-uri 'self'`;
  // Ahead of every script: a policy binds only what comes after it.
  return html.replace(CHARSET, (meta) => `${meta}\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`);
}
