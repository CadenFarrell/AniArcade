// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import NextButton from './NextButton';
import { CeremonyContext } from '../context/ceremonyContext';

beforeEach(() => vi.useFakeTimers({ toFake: ['performance'] }));
afterEach(() => { cleanup(); vi.useRealTimers(); });

const enter = (el = document.body, init = {}) => fireEvent.keyDown(el, { key: 'Enter', ...init });
const wait = (ms) => act(() => { vi.advanceTimersByTime(ms); });

it('takes Enter from anywhere, but not the one that brought the screen up', () => {
  const onClick = vi.fn();
  const { rerender } = render(<NextButton enterKey={1} onClick={onClick}>Next</NextButton>);
  enter();
  wait(300);
  enter();
  expect(onClick).not.toHaveBeenCalled();
  wait(400);
  enter(document.body, { repeat: true });
  enter(document.body, { ctrlKey: true });
  expect(onClick).not.toHaveBeenCalled();
  enter();
  expect(onClick).toHaveBeenCalledOnce();

  // The same button on the next screen starts its guard again.
  rerender(<NextButton enterKey={2} onClick={onClick}>Next</NextButton>);
  enter();
  expect(onClick).toHaveBeenCalledOnce();
});

it('leaves Enter to a box, another button, and an open dialog', () => {
  const onClick = vi.fn();
  render(
    <>
      <input aria-label="Box" />
      <button type="button">Other</button>
      <div data-testid="page"><NextButton onClick={onClick}>Next</NextButton></div>
    </>,
  );
  wait(700);
  enter(screen.getByLabelText('Box'));
  enter(screen.getByRole('button', { name: 'Other' }));
  screen.getByTestId('page').setAttribute('inert', '');
  enter();
  expect(onClick).not.toHaveBeenCalled();
  screen.getByTestId('page').removeAttribute('inert');
  enter();
  expect(onClick).toHaveBeenCalledOnce();
});

it('does nothing while disabled', () => {
  const onClick = vi.fn();
  render(<NextButton disabled onClick={onClick}>Next</NextButton>);
  wait(700);
  enter();
  expect(onClick).not.toHaveBeenCalled();
});

it('waits for a staged reveal to land', () => {
  const onClick = vi.fn();
  render(
    <CeremonyContext.Provider value={{ splashAt: 2000 }}>
      <NextButton onClick={onClick}>Next</NextButton>
    </CeremonyContext.Provider>,
  );
  wait(1500);
  enter();
  expect(onClick).not.toHaveBeenCalled();
  wait(1200);
  enter();
  expect(onClick).toHaveBeenCalledOnce();
});
