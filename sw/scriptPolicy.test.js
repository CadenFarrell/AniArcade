import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { withScriptPolicy } from './scriptPolicy.js';

const sha = (text) => `'sha256-${createHash('sha256').update(text).digest('base64')}'`;
const page = (map) => `<head><meta charset="UTF-8" /><script type="importmap">${map}</script>`
  + '<script type="module" crossorigin src="/assets/a.js"></script></head>';

describe('withScriptPolicy', () => {
  it('allows this build’s import map by its hash, and no other inline script', () => {
    const out = withScriptPolicy(page('{"imports":{}}'));
    expect(out).toContain(sha('{"imports":{}}'));
    expect(out.match(/sha256-/g)).toHaveLength(1);
    expect(out).not.toContain('unsafe');
  });

  it('comes before every script', () => {
    const out = withScriptPolicy(page('{}'));
    expect(out.indexOf('Content-Security-Policy')).toBeLessThan(out.indexOf('<script'));
  });

  it('hashes Windows line ends the way a browser does', () => {
    expect(withScriptPolicy(page('{\r\n}'))).toContain(sha('{\n}'));
  });

  it('fails the build rather than ship a page without it', () => {
    expect(() => withScriptPolicy('<head></head>')).toThrow(/charset/);
  });
});
