// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useState } from 'react';

vi.mock('../../../shared/services/firebase');

import { useGameFlow } from './useGameFlow';

const players = ['Ann', 'Ben'].map((id) => ({ id, name: id, animeList: [] }));
const q = (id, answer) => ({ id, type: 'question', text: 'Tall?', answer });

// Into the first turn, both characters dealt.
function playing(talkMode) {
  const hook = renderHook(() => {
    const [view, setView] = useState('setup');
    return { view, setView, ...useGameFlow({ view, setView }) };
  });
  const run = (name, ...args) => act(() => { hook.result.current[name](...args); });
  run('handleStartGame', { players, settings: { talkMode, pointsPerPosition: [3, 2, 1, 0] } });
  for (const p of players) { run('handleCharacterAssigned', { name: `${p.id} char` }); run('handleRevealDone'); }
  return { run, now: () => hook.result.current };
}

beforeEach(() => localStorage.clear());

describe('putting a mis-tap right on one device', () => {
  it('typed play corrects the answer and leaves the turn where it went', () => {
    const { run, now } = playing(false);
    run('handleTurnComplete', q('a', 'Yes'));
    run('fixAnswer', 'No');
    expect(now().questionLogs.Ann[0].answer).toBe('No');
    expect(now().currentGuesser.id).toBe('Ben');
    expect(now().turnCounts.Ann).toBe(1);
    // A typed guess is graded, not tapped, so there is nothing to put right.
    run('handleWrongGuess', { id: 'g', type: 'guess', text: 'Levi', correct: false });
    expect(now().lastTap).toBeNull();
  });

  it('talk mode takes back the whole tap, "Got it!" included', () => {
    const { run, now } = playing(true);
    run('handleTurnComplete', q('a', 'Yes'));
    run('undoLastTap');
    expect(now().currentGuesser.id).toBe('Ann');
    expect(now().turnCounts.Ann).toBe(0);
    expect(now().questionLogs).toEqual({});

    run('handleCorrectGuess', { id: 'g', type: 'guess', text: 'Ann char', correct: true });
    expect(now().view).toBe('correctGuess');
    run('undoLastTap');
    expect(now().view).toBe('game');
    expect(now().lockedPositions).toEqual([]);
    expect(now().currentGuesser.id).toBe('Ann');
  });

  it('offers nothing after the clock runs out or the round ends', () => {
    const { run, now } = playing(true);
    run('handleTurnComplete', q('a', 'Yes'));
    run('handleTurnComplete', { id: 't', type: 'timer', text: "Time's up!" });
    expect(now().lastTap).toBeNull();
    run('handleTurnComplete', q('b', 'No'));
    run('finishRound', []);
    expect(now().lastTap).toBeNull();
  });
});
