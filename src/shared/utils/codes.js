// The five characters a person reads out or types: a room's code and a friend's.
// No 0/O/1/I. The two are separate namespaces, so a room and a friend may share
// one. Pure, and mirrored by database.rules.json's own pattern.
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_RE = /^[A-HJ-NP-Z2-9]{5}$/;

export function generateCode(random = Math.random) {
  let code = '';
  for (let i = 0; i < 5; i++) code += CODE_CHARS[Math.floor(random() * CODE_CHARS.length)];
  return code;
}

/** A typed code, cleaned: upper case, no spaces. Valid or not is CODE_RE's call. */
export const cleanCode = (raw) => String(raw ?? '').replace(/\s+/g, '').toUpperCase();
