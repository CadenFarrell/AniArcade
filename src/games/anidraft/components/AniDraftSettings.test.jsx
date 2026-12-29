// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import AniDraftSettings from './AniDraftSettings';
import { DEFAULT_PREFS } from '../prefs';
import { makeProfile, renderArcade } from '../../../shared/testing/arcade';

vi.mock('../../../shared/services/firebase');
afterEach(cleanup);

const mount = (names, values = {}) => renderArcade(
  <AniDraftSettings values={{ ...DEFAULT_PREFS, ...values }} players={names.map((n) => makeProfile(n))} online onChange={vi.fn()} onReset={vi.fn()} />,
);

it('says what Auto rounds does, then the number once the table can play', () => {
  mount(['Ana']);
  expect(screen.getByText(/Auto picks the number of rounds for your group size\./)).toBeTruthy();
  cleanup();
  mount(['Ana', 'Ben', 'Cat']);
  expect(screen.getByText(/Auto: 3 rounds for 3 players\./)).toBeTruthy();
  expect(screen.queryByText(/Auto picks/)).toBeNull();
  cleanup();
  // Picked something else: Auto is still on the list, so it still says.
  mount(['Ana', 'Ben', 'Cat'], { rounds: '2' });
  expect(screen.getByText(/Auto picks the number of rounds/)).toBeTruthy();
});
