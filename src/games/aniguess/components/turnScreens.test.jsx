// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('../../../shared/services/firebase');

import { renderArcade } from '../../../shared/testing/arcade';
import GameScreen from './GameScreen';
import OnlineCharacterAssignment from './OnlineCharacterAssignment';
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

  it('shows your own questions while somebody else is up, once you have asked any', async () => {
    const user = userEvent.setup();
    const { rerender } = renderArcade(<OnlineAnswererView {...answering()} />);
    expect(screen.queryByRole('button', { name: /Your questions/ })).toBeNull();
    // Newest first, as the log is kept: the first one asked is still number 1.
    const myQuestionLog = [
      { id: 'm2', type: 'question', text: 'Am I old?', answer: 'No' },
      { id: 'm1', type: 'question', text: 'Am I a villain?', answer: 'No' },
    ];
    rerender(<OnlineAnswererView {...answering({ myQuestionLog })} />);
    // Folded, so it cannot be taken for the guesser's list.
    expect(screen.queryByText('Am I a villain?')).toBeNull();
    await user.click(screen.getByRole('button', { name: /Your questions \(2\)/ }));
    expect(screen.getByText('Am I a villain?').closest('li').textContent).toMatch(/^1/);
  });

  it('marks a player who gave up as out, with no place and no part in a tie', () => {
    const lockedPositions = [
      { playerId: 'Ben', position: 1, turnsUsed: 4 },
      { playerId: 'Cat', position: null, unsolved: true, turnsUsed: 4 },
    ];
    renderArcade(<OnlineAnswererView {...answering({ lockedPositions })} />);
    expect(screen.getByText('Out')).toBeTruthy();
    expect(screen.queryByText('Tie')).toBeNull();
    expect(screen.queryByText('#null')).toBeNull();
  });

  it('lets someone who said "Not sure" still answer', () => {
    const p = answering();
    renderArcade(<OnlineAnswererView {...p} pendingAction={{ ...p.pendingAction, unsure: { Ben: true } }} />);
    expect(screen.getByRole('button', { name: 'Waiting for the others…' }).disabled).toBe(true);
    expect(screen.getByRole('button', { name: 'Yes' }).disabled).toBe(false);
  });

  it('lets anyone but the asker correct a mis-tapped answer, the next guesser included', async () => {
    const user = userEvent.setup();
    const lastOutcome = { kind: 'question', playerId: 'Cat', name: 'Cat', text: 'Am I tall?', answer: 'Yes', entryId: 'e1' };
    const onFixAnswer = vi.fn();
    const next = renderArcade(<OnlineGameScreen {...online({ lastOutcome, onFixAnswer })} />);
    await user.click(screen.getByRole('button', { name: 'Change to No' }));
    expect(onFixAnswer).toHaveBeenCalledWith('No');
    next.rerender(<OnlineGameScreen {...online({ lastOutcome: { ...lastOutcome, playerId: 'Ann' }, onFixAnswer })} />);
    expect(screen.queryByRole('button', { name: /Change to/ })).toBeNull();
    cleanup();
    const props = answering({ lastOutcome: { ...lastOutcome, corrected: true, answer: 'No' }, onFixAnswer });
    const other = renderArcade(<OnlineAnswererView {...props} />);
    expect(screen.getByText('Correction:')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Change to Yes' })).toBeTruthy();
    other.rerender(<OnlineAnswererView {...props} myPlayerId="Cat" />);
    expect(screen.queryByRole('button', { name: /Change to/ })).toBeNull();
  });
});

describe('picking a character online', () => {
  const pick = (by, name, approvedBy = []) => ({ id: `${by}-pick`, by, value: { name, series: 'Show' }, approvedBy });
  const picking = (props) => ({
    allPlayers: PLAYERS, voterCount: 2, myPlayerId: 'Ben', onPropose: vi.fn(), onApprove: vi.fn(),
    assignmentNumber: 1, totalPlayers: 3, sharedShowsOnly: false, ...props,
    guesser: { ...PLAYERS[0], animeList: [{ title: 'Show', characters: [{ id: 1, name: 'Zoro' }] }] },
  });

  it('keeps everyone’s pick up and approves one of them', async () => {
    const user = userEvent.setup();
    const props = picking({ pickBoard: [pick('Ben', 'Levi'), pick('Cat', 'Luffy', ['Cat'])] });
    const { rerender } = renderArcade(<OnlineCharacterAssignment {...props} />);
    expect(screen.getByText('Levi', { selector: 'p' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Approve this pick Luffy' }));
    expect(props.onApprove).toHaveBeenCalledWith('Cat-pick');
    // Mine is up, so the buttons change mine; nobody else's is touched.
    expect(screen.getByRole('button', { name: 'Re-roll mine' })).toBeTruthy();
    rerender(<OnlineCharacterAssignment {...props} pickBoard={[pick('Cat', 'Luffy', ['Ben', 'Cat'])]} />);
    expect(screen.getByRole('button', { name: 'Pick at random' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /You approved/ }));
    expect(props.onApprove).toHaveBeenLastCalledWith(null);
  });

  it('asks a lone picker to use the character, not to approve it', async () => {
    const user = userEvent.setup();
    const props = picking({ voterCount: 1, pickBoard: [pick('Ben', 'Levi')] });
    renderArcade(<OnlineCharacterAssignment {...props} />);
    expect(screen.queryByText(/approve/i)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Use this character Levi' }));
    expect(props.onApprove).toHaveBeenCalledWith('Ben-pick');
  });
});
