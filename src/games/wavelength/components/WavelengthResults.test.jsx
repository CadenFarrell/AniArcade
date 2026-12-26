// @vitest-environment jsdom
//
// The final screen for a pair (one score, won or not) beside the ordinary one.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import WavelengthResults from './WavelengthResults';
import { readHistory } from '../../../shared/hooks/useRecordResult';
import { renderArcade } from '../../../shared/testing/arcade';

vi.mock('../../../shared/services/firebase', () => ({
  firebaseEnabled: false,
  getFirebaseAuth: () => { throw new Error('firebase touched'); },
  getFirebaseDb: () => { throw new Error('firebase touched'); },
  ensureSignedIn: () => { throw new Error('firebase touched'); },
}));

const players = [{ id: 'ann', name: 'Ann' }, { id: 'ben', name: 'Ben' }];
const log = (...pts) => pts.map((p, round) => ({
  round, psychicId: 'ann', left: 'Hot', right: 'Cold', clue: 'tea', target: 50, psychicPoints: p, dials: { ben: 4 },
}));
const draw = (over) => renderArcade(
  <WavelengthResults players={players} totalScores={{ ann: 5, ben: 5 }} onBack={() => {}} {...over} />,
);
const lines = () => Object.fromEntries(Object.entries(readHistory()).map(([id, [e]]) => [id, [e.won, e.place]]));

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('AniWave final scores', () => {
  it('gives a pair one score and records the win for both', () => {
    draw({ team: true, log: log(4, 1) });
    expect(screen.getByRole('heading', { name: 'Final scores' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Team win: Ann & Ben' })).toBeTruthy();
    expect(screen.getByText('5 of 8')).toBeTruthy();
    expect(lines()).toEqual({ ann: [true, 1], ben: [true, 1] });
  });

  it('records a win for neither when the pair falls short', () => {
    draw({ team: true, log: log(3, 0) });
    expect(screen.getByRole('region', { name: 'Finished: Ann & Ben' })).toBeTruthy();
    expect(lines()).toEqual({ ann: [false, null], ben: [false, null] });
  });

  it('still ranks a bigger table', () => {
    const three = [...players, { id: 'cat', name: 'Cat' }];
    draw({ players: three, totalScores: { ann: 5, ben: 7, cat: 1 }, log: log(4) });
    expect(screen.getByRole('region', { name: 'Winner: Ben' })).toBeTruthy();
    expect(lines()).toEqual({ ann: [false, 2], ben: [true, 1], cat: [false, 3] });
  });
});
