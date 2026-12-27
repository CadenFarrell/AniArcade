// @vitest-environment jsdom
//
// What a round screen says to the player it is ABOUT, on their own phone. These
// screens are shared with local play, where nobody is "you", so a line written
// for the table read wrong online: "You made this one, and sits it out", "You is
// out", "Waiting for You to challenge" (found by reading every one, 2026-12-26).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import OutRound from '../../games/aniout/components/OutRound';
import DodgeRound from '../../games/anidodge/components/DodgeRound';
import NameRound from '../../games/aniname/components/NameRound';
import TurnScreen from '../../games/categories/components/TurnScreen';
import DraftScreen from '../../games/anidraft/components/DraftScreen';
import RoundReveal from '../../games/anichain/components/RoundReveal';

vi.mock('../services/firebase', () => ({ firebaseEnabled: false }));

afterEach(cleanup);
const noop = () => {};
const players = [{ id: 'a', name: 'Ana' }, { id: 'b', name: 'Ben' }, { id: 'c', name: 'Cat' }];
const text = () => document.body.textContent;

describe('your own phone', () => {
  it('AniOut tells a board’s maker they sit it out, with nothing to pick', () => {
    const set = { custom: true, authorId: 'a', odd: 'x', cards: [{ key: 'x', name: 'X' }], sentence: 'All red' };
    const props = { game: { round: 0, rounds: 1, phase: 'picking', picks: {}, scores: {} }, deal: { mode: 'odd', sets: [set] }, players, onPick: noop, onNext: noop };
    const { unmount } = render(<OutRound {...props} youId="a" />);
    expect(screen.getAllByText(/you made this one, so you sit it out/i)).toHaveLength(1);
    expect(text()).not.toMatch(/pick who/i);
    unmount();
    render(<OutRound {...props} youId="b" pickerId="b" />);
    expect(text()).toMatch(/Ana made this one, and sits it out\..*Pick who/);
  });

  const dodge = {
    id: 'g', round: 0, mode: 'ladder', judgeId: 'a', order: ['b', 'c'], options: [], submitted: {}, spent: {}, fair: {},
    rung: null, lives: { b: 1, c: 1 }, answers: {},
  };
  it('AniDodge says "You are out"', () => {
    const game = { ...dodge, phase: 'outcome', lives: { b: 0, c: 1 }, result: { judgeValid: true, lost: { b: 'blank' } } };
    const { unmount } = render(<DodgeRound game={game} players={players} youId="b" onNext={noop} />);
    expect(screen.getByText('You: no answer. You are out.')).toBeTruthy();
    unmount();
    render(<DodgeRound game={game} players={players} youId="c" onNext={noop} />);
    expect(screen.getByText('Ben: no answer. Ben is out.')).toBeTruthy();
  });

  it('AniDodge gives the judge the judge’s job', () => {
    const { unmount } = render(<DodgeRound game={{ ...dodge, phase: 'answer' }} players={players} youId="a" onLock={noop} />);
    expect(screen.getByText('Name one the others will say')).toBeTruthy();
    unmount();
    render(<DodgeRound game={{ ...dodge, phase: 'answer' }} players={players} youId="b" onLock={noop} />);
    expect(screen.getByText('Name one, just not the judge’s')).toBeTruthy();
  });

  it('AniName calls the bidder’s answers theirs', () => {
    const game = { order: ['a', 'b', 'c'], round: 0, rounds: 1, phase: 'review', bid: { by: 'a', n: 3 }, answers: [], passed: {}, scores: {}, deadlineAt: null };
    render(<NameRound game={game} deal={{ categories: [] }} players={players} youId="a" judgeAs="a" canActAs={() => false} />);
    expect(screen.getByText('The others are checking your answers…')).toBeTruthy();
    expect(text()).toMatch(/The others decide on the names/);
  });

  it('AniTag does not ask for a name while the last one is being judged', () => {
    const props = {
      seatName: 'Ana', roundNumber: 1, totalRounds: 1, noun: 'show', cap: 10, left: 5, canName: true, myPlayerId: 'a',
      pendingJudges: [players[1]], nameFor: (id) => id, usedFor: () => 0,
    };
    const { rerender } = render(<TurnScreen {...props} phase="judging" pending={{ kind: 'name', text: 'Naruto' }} />);
    expect(screen.getByText('Waiting for a yes or no.')).toBeTruthy();
    rerender(<TurnScreen {...props} phase="judging" pending={{ kind: 'declaration', text: 'hats' }} />);
    expect(screen.getByText('Your guess at the category')).toBeTruthy();
    rerender(<TurnScreen {...props} phase="naming" pending={null} />);
    expect(screen.getByRole('button', { name: 'Ask the judge' })).toBeTruthy();
  });

  it('AniDraft says who is next as a sentence', () => {
    const game = {
      round: 0, rounds: 1, order: ['a', 'b', 'c'], picks: [], roles: ['captain', 'healer'], board: [], scores: {}, dealFrom: 'board', mode: 'team',
    };
    render(<DraftScreen game={game} players={players} youId="b" canPick={false} onPick={noop} />);
    expect(text()).toMatch(/You’re next\./);
  });

  it('AniChain keeps "you" small in the middle of a sentence', () => {
    const game = {
      shape: 'pair', cap: 10, givers: ['a', 'b'], log: [], result: { kind: 'got', by: 'c', n: 3, value: 8 }, reveal: null,
    };
    render(<RoundReveal game={game} players={players} youId="a" />);
    expect(text()).toMatch(/and you and Ben \+4 each/);
  });
});
