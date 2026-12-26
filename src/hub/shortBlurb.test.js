import { describe, expect, it } from 'vitest';
import { games } from './registry';

// The line under a tile's title on a phone, where there is no hover to read the
// full blurb with. Two lines on a 360px phone hold about 36 characters; a longer
// one pushes every tile in its row taller.
const FITS = 36;

describe.each(games.map((g) => [g.id, g]))('%s on a phone tile', (_id, game) => {
  it('has a short line that fits', () => {
    expect(typeof game.shortBlurb).toBe('string');
    expect(game.shortBlurb.length).toBeGreaterThan(5);
    expect(game.shortBlurb.length).toBeLessThanOrEqual(FITS);
  });
});
