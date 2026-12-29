// The worker's install and activate, run against a fake CacheStorage and a
// fake network. The template is a classic script, not a module, so it is
// evaluated here the way the browser would: with `self`, `caches` and `fetch`
// in scope. What this pins is what a deploy costs a returning player — only
// the files whose bytes changed — and that a failed install leaves nothing
// behind. Real Cache and crypto.subtle behaviour is the browser playtest's
// offline.spec.js.
import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const SOURCE = readFileSync(new URL('./serviceWorker.template.js', import.meta.url), 'utf8');

const bytes = (text) => new TextEncoder().encode(text);
// As sw/plugin.js writes them: 16 hex characters of the file's SHA-256.
const hashOf = (text) => createHash('sha256').update(bytes(text)).digest('hex').slice(0, 16);
const manifest = (files) => Object.fromEntries(Object.entries(files).map(([url, text]) => [url, hashOf(text)]));

const ORIGIN = 'https://arcade.test';
// Files are keyed by path here; a page's request carries the whole address.
const pathOf = (request) => {
  const url = typeof request === 'string' ? request : request.url;
  return url.startsWith(ORIGIN) ? url.slice(ORIGIN.length) : url;
};

class FakeCache {
  constructor(files = {}) {
    this.files = new Map(Object.entries(files));
  }
  async match(request) {
    const url = pathOf(request);
    return this.files.has(url) ? new Response(bytes(this.files.get(url))) : undefined;
  }
  async put(url, res) {
    this.files.set(url, await res.text());
  }
}

class FakeCacheStorage {
  // name -> files, in creation order, as keys() promises.
  constructor(stores = {}) {
    this.stores = new Map(Object.entries(stores).map(([name, files]) => [name, new FakeCache(files)]));
  }
  async keys() { return [...this.stores.keys()]; }
  async has(name) { return this.stores.has(name); }
  async delete(name) { return this.stores.delete(name); }
  async open(name) {
    if (!this.stores.has(name)) this.stores.set(name, new FakeCache());
    return this.stores.get(name);
  }
  // As the real one: the named cache alone when `cacheName` is given (and
  // nothing when there is no such cache), else every cache in creation order.
  async match(request, { cacheName } = {}) {
    const searched = cacheName ? [this.stores.get(cacheName)].filter(Boolean) : [...this.stores.values()];
    for (const cache of searched) {
      const hit = await cache.match(request);
      if (hit) return hit;
    }
    return undefined;
  }
  contents(name) {
    return this.stores.has(name) ? Object.fromEntries(this.stores.get(name).files) : null;
  }
}

// A relative URL is fine in a worker and a TypeError under Node, so the worker
// gets a Request that only remembers what it was asked for.
class FakeRequest {
  constructor(url, init = {}) {
    this.url = url;
    this.cache = init.cache;
  }
}

/** One worker: `server` is what the network holds, `stores` what the phone does. */
// `browser` is the HTTP cache: what a request that does not say `reload` finds.
function worker({ version, server, stores = {}, browser = {}, precache = manifest(server), offline = false }) {
  const handlers = {};
  const requests = [];
  let skipped = false;
  const caches = new FakeCacheStorage(stores);
  const self = {
    __ANIARCADE_SW__: { VERSION: version, PRECACHE: precache },
    location: { origin: ORIGIN },
    addEventListener: (type, fn) => { handlers[type] = fn; },
    skipWaiting: async () => { skipped = true; },
    clients: { claim: async () => {} },
  };
  const fetch = async (request) => {
    requests.push(request);
    if (offline) throw new TypeError('Failed to fetch');
    const path = pathOf(request);
    if (request.cache !== 'reload' && path in browser) return new Response(bytes(browser[path]));
    return path in server
      ? new Response(bytes(server[path]))
      : new Response('not found', { status: 404 });
  };
  new Function('self', 'caches', 'fetch', 'Request', SOURCE)(self, caches, fetch, FakeRequest);

  const run = async (type) => {
    let done;
    handlers[type]({ waitUntil: (promise) => { done = promise; } });
    await done;
  };
  // What the page gets back for a request, as text — or null when the worker
  // steps aside and leaves it to the browser.
  const ask = async (path, mode = 'no-cors') => {
    let answer = null;
    handlers.fetch({
      request: { method: 'GET', url: `${ORIGIN}${path}`, mode },
      respondWith: (promise) => { answer = promise; },
    });
    return answer && (await answer).text();
  };
  return {
    caches,
    install: () => run('install'),
    activate: () => run('activate'),
    ask,
    downloaded: () => requests.map((r) => r.url).sort(),
    requests,
    skipped: () => skipped,
  };
}

describe('the service worker install', () => {
  const v1 = {
    '/index.html': '<html>one</html>',
    '/assets/index-a1.js': 'entry one',
    '/assets/AniQuizGame-b2.js': 'quiz',
    '/art/great-wave.webp': 'a print',
    '/sounds/tap.mp3': 'tap',
  };

  it('downloads everything on a first visit, public/ files past the HTTP cache', async () => {
    const sw = worker({ version: 'v1', server: v1 });
    await sw.install();

    expect(sw.downloaded()).toEqual(Object.keys(v1).sort());
    // Chunks are named by their content, so the page's own copy will do.
    for (const r of sw.requests) expect([r.url, r.cache]).toEqual([r.url, r.url.startsWith('/assets/') ? undefined : 'reload']);
    expect(sw.caches.contents('aniarcade-v1')).toEqual(v1);
    expect(sw.skipped()).toBe(true);
  });

  it('downloads a chunk again when the browser is holding something else under its name', async () => {
    // index.html with a 200, which is how hosting answers a chunk that is gone.
    const quiz = '/assets/AniQuizGame-b2.js';
    const sw = worker({ version: 'v1', server: v1, browser: { [quiz]: '<html>one</html>' } });
    await sw.install();

    expect(sw.requests.filter((r) => r.url === quiz).map((r) => r.cache)).toEqual([undefined, 'reload']);
    expect(sw.caches.contents('aniarcade-v1')).toEqual(v1);
  });

  it('never takes a public/ file from the HTTP cache', async () => {
    const sw = worker({ version: 'v1', server: v1, browser: { '/sounds/tap.mp3': 'an old tap' } });
    await sw.install();

    expect(sw.caches.contents('aniarcade-v1')).toEqual(v1);
  });

  it('downloads only what a deploy changed, and copies the rest', async () => {
    const v2 = {
      ...v1,
      '/index.html': '<html>two</html>',
      '/assets/index-c3.js': 'entry two',
    };
    delete v2['/assets/index-a1.js'];
    const sw = worker({ version: 'v2', server: v2, stores: { 'aniarcade-v1': v1 } });
    await sw.install();

    expect(sw.downloaded()).toEqual(['/assets/index-c3.js', '/index.html']);
    expect(sw.caches.contents('aniarcade-v2')).toEqual(v2);
    // The previous build's cache is install's to read, never to change.
    expect(sw.caches.contents('aniarcade-v1')).toEqual(v1);
  });

  it('downloads a public/ file re-encoded under the same name', async () => {
    const v2 = { ...v1, '/sounds/tap.mp3': 'a better tap' };
    const sw = worker({ version: 'v2', server: v2, stores: { 'aniarcade-v1': v1 } });
    await sw.install();

    expect(sw.downloaded()).toEqual(['/sounds/tap.mp3']);
    expect(sw.caches.contents('aniarcade-v2')).toEqual(v2);
  });

  it('never trusts a held file by its name alone', async () => {
    // What a deploy landing mid-install leaves: hosting answers a chunk that
    // is gone with index.html and a 200, stored under the chunk's name.
    const held = { ...v1, '/assets/AniQuizGame-b2.js': '<html>one</html>' };
    const sw = worker({ version: 'v2', server: v1, stores: { 'aniarcade-v1': held } });
    await sw.install();

    expect(sw.downloaded()).toEqual(['/assets/AniQuizGame-b2.js']);
    expect(sw.caches.contents('aniarcade-v2')).toEqual(v1);
  });

  it('finds an unchanged file in any cache of ours, and in no one else\'s', async () => {
    const sw = worker({
      version: 'v3',
      server: v1,
      stores: {
        'aniarcade-v1': { '/art/great-wave.webp': v1['/art/great-wave.webp'] },
        'someone-else': { '/sounds/tap.mp3': v1['/sounds/tap.mp3'] },
        'aniarcade-v2': { '/index.html': v1['/index.html'] },
      },
    });
    await sw.install();

    expect(sw.downloaded()).toEqual(['/assets/AniQuizGame-b2.js', '/assets/index-a1.js', '/sounds/tap.mp3']);
    expect(sw.caches.contents('aniarcade-v3')).toEqual(v1);
  });

  it('fails whole when a file is missing, leaving no cache for the build', async () => {
    const sw = worker({
      version: 'v2',
      server: v1,
      precache: { ...manifest(v1), '/assets/gone-d4.js': hashOf('gone') },
      stores: { 'aniarcade-v1': v1 },
    });

    await expect(sw.install()).rejects.toThrow(/404.*gone-d4/);
    expect(sw.caches.contents('aniarcade-v2')).toBeNull();
    expect(sw.caches.contents('aniarcade-v1')).toEqual(v1);
    expect(sw.skipped()).toBe(false);
  });

  it('leaves a cache that was already whole alone when a re-install fails', async () => {
    // The same files under a changed worker: one VERSION, so one cache name.
    const sw = worker({
      version: 'v1',
      server: {},
      precache: { ...manifest(v1), '/assets/gone-d4.js': hashOf('gone') },
      stores: { 'aniarcade-v1': v1 },
    });

    await expect(sw.install()).rejects.toThrow(/404/);
    expect(sw.caches.contents('aniarcade-v1')).toEqual(v1);
  });
});

// Two builds on the phone, as after any deploy: the one before (kept for pages
// still open on it) and this one. They share every name that is not
// content-hashed, and the older cache comes first in creation order.
describe('the service worker answering a page', () => {
  const before = {
    '/index.html': '<html>one</html>',
    '/assets/index-a1.js': 'entry one',
    '/sounds/tap.mp3': 'tap',
  };
  const current = {
    '/index.html': '<html>two</html>',
    '/assets/index-c3.js': 'entry two',
    '/sounds/tap.mp3': 'a better tap',
  };
  const phone = (options = {}) => worker({
    version: 'v2',
    server: current,
    stores: { 'aniarcade-v1': before, 'aniarcade-v2': current },
    ...options,
  });

  it('opens this build with no signal, not the one before', async () => {
    expect(await phone({ offline: true }).ask('/', 'navigate')).toBe('<html>two</html>');
  });

  it('opens the live page when there is signal', async () => {
    const sw = phone({ server: { ...current, '/': '<html>three</html>' } });
    expect(await sw.ask('/', 'navigate')).toBe('<html>three</html>');
  });

  it('serves this build\'s copy of a file both builds name', async () => {
    const sw = phone({ offline: true });
    expect(await sw.ask('/sounds/tap.mp3')).toBe('a better tap');
    expect(sw.requests).toEqual([]);
  });

  it('still serves the build before its own chunks, for a page left open on it', async () => {
    expect(await phone({ offline: true }).ask('/assets/index-a1.js')).toBe('entry one');
  });

  it('leaves what it never stored to the browser', async () => {
    expect(await phone().ask('/casts/index.json')).toBeNull();
    expect(await phone().ask('/src/main.jsx')).toBeNull();
  });
});

describe('the service worker activate', () => {
  it('keeps the build before this one and drops the older ones', async () => {
    const sw = worker({
      version: 'v3',
      server: { '/index.html': 'three' },
      stores: { 'aniarcade-v1': {}, 'someone-else': {}, 'aniarcade-v2': {} },
    });
    await sw.install();
    await sw.activate();

    expect(await sw.caches.keys()).toEqual(['someone-else', 'aniarcade-v2', 'aniarcade-v3']);
  });
});
