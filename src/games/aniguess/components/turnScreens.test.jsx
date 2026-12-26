// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('../../../shared/services/firebase');

import { renderArcade } from '../../../shared/testing/arcade';
import GameScreen from './GameScreen';
import OnlineAnswererView from './OnlineAnswererView';
import OnlineGameScreen from './OnlineGameScreen';

afterEach(cleanup);

const player = (id) => ({ id, name: id, animeList: [] });
const PLAYERS = [player('Ann'), player('Ben'), player('Cat')];
const who = (id) => ({ playerId: id, name: id, character: { name: `${id} char`, series: 'Show' } });

const local = (props) => ({
  guesser: PLAYERS[0], character: { name: 'Levi' }, players: PLAYERS, lockedPositions: [], questionLog: [],
  turnCount: 0, onPeek: vi.fn(), onTurnComplete: vi.fn(), onCorrectGuess: vi.fn(), onWrongGuess: vi.fn(),
  timerEnabled: false, timerSeconds: 60, ...props,
});
const online = (props) => ({
  guesser: PLAYERS[0], players: PLAYERS, lockedPositions: [], questionLog: [], turnCount: 0,
  onPeek: vi.fn(), onSubmitQuestion: vi.fn(), onSubmitGuess: vi.fn(), pendingAction: null, ...props,
});
const answering = (props) => ({
  guesser: PLAYERS[0], players: PLAYERS, myPlayerId: 'Ben', onAnswer: vi.fn(), onUnsure: vi.fn(),
  pendingAction: { id: 'q', kind: 'question', text: 'Am I tall?', askedBy: 'Ann', resolved: false }, ...props,
});

describe('a turn on one device', () => {
  it('ends the question with one question mark, and "Not sure" gives the turn back', async () => {
    const user = userEvent.setup();
    const props = local();
    renderArcade(<GameScreen {...props} />);
    await user.click(screen.getByRole('button', { name: 'Ask a Question' }));
    await user.type(screen.getByLabelText('Your question'), 'Am I tall??{Enter}');
    expect(screen.getByText('Am I tall?')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Not sure' }));
    expect(screen.getByRole('button', { name: 'Ask a Question' })).toBeTruthy();
    expect(props.onTurnComplete).not.toHaveBeenCalled();
  });

  it('offers only a guess on the last turn', () => {
    renderArcade(<GameScreen {...local({ turnsLeft: 1 })} />);
    expect(screen.queryByRole('button', { name: 'Ask a Question' })).toBeNull();
    expect(screen.getByLabelText('Your guess')).toBeTruthy();
    expect(screen.getByText(/Last turn, Ann/)).toBeTruthy();
  });

  it('offers only a guess on the last turn in talk mode', () => {
    renderArcade(<GameScreen {...local({ turnsLeft: 1, talkMode: true })} />);
    expect(screen.queryByRole('button', { name: 'Yes' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Wrong' })).toBeTruthy();
  });
});

describe('a turn online', () => {
  it('sends one question mark', async () => {
    const user = userEvent.setup();
    const props = online();
    renderArcade(<OnlineGameScreen {...props} />);
    await user.click(screen.getByRole('button', { name: 'Ask a Question' }));
    await user.type(screen.getByLabelText('Your question'), 'Am I tall{Enter}');
    expect(props.onSubmitQuestion).toHaveBeenCalledWith('Am I tall?');
  });

  it('swaps an open question box for the guess box when the last turn arrives', async () => {
    const user = userEvent.setup();
    const { rerender } = renderArcade(<OnlineGameScreen {...online({ turnsLeft: 2 })} />);
    await user.click(screen.getByRole('button', { name: 'Ask a Question' }));
    rerender(<OnlineGameScreen {...online({ turnsLeft: 1 })} />);
    expect(screen.queryByLabelText('Your question')).toBeNull();
    expect(screen.getByLabelText('Your guess')).toBeTruthy();
  });

  it('hides the character recap when the pinned card says it all', () => {
    const { rerender } = renderArcade(<OnlineAnswererView {...answering({ whoIsWho: [who('Ann')] })} />);
    expect(screen.queryByRole('button', { name: /everyone’s characters/ })).toBeNull();
    rerender(<OnlineAnswererView {...answering({ whoIsWho: [who('Ann'), who('Cat')] })} />);
    expect(screen.getByRole('button', { name: /everyone’s characters/ })).toBeTruthy();
  });

  it('drops "Nobody was sure" once the next question is waiting, on both screens', () => {
    const unsure = { kind: 'unsure', playerId: 'Ann', name: 'Ann', text: 'Am I tall?' };
    const pendingAction = { id: 'q2', kind: 'question', text: 'Am I old?', askedBy: 'Ann', resolved: false };
    const asker = renderArcade(<OnlineGameScreen {...online({ lastOutcome: unsure })} />);
    expect(screen.getByText(/Nobody was sure/)).toBeTruthy();
    asker.rerender(<OnlineGameScreen {...online({ lastOutcome: unsure, pendingAction })} />);
    expect(screen.queryByText(/Nobody was sure/)).toBeNull();
    // Any other outcome still shows while a question waits.
    asker.rerender(<OnlineGameScreen {...online({ lastOutcome: { ...unsure, kind: 'guess' }, pendingAction })} />);
    expect(screen.getByText(/still in/)).toBeTruthy();
    cleanup();
    const other = renderArcade(<OnlineAnswererView {...answering({ lastOutcome: unsure, pendingAction: null })} />);
    expect(screen.getByText(/Nobody was sure/)).toBeTruthy();
    other.rerender(<OnlineAnswererView {...answering({ lastOutcome: unsure, pendingAction })} />);
    expect(screen.queryByText(/Nobody was sure/)).toBeNull();
  });

  it('lets someone who said "Not sure" still answer', () => {
    const p = answering();
    renderArcade(<OnlineAnswererView {...p} pendingAction={{ ...p.pendingAction, unsure: { Ben: true } }} />);
    expect(screen.getByRole('button', { name: 'Waiting for the others…' }).disabled).toBe(true);
    expect(screen.getByRole('button', { name: 'Yes' }).disabled).toBe(false);
  });
});
