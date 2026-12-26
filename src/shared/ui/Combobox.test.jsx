// @vitest-environment jsdom
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Combobox from './Combobox';
import { scrollNeeded } from './useAboveKeyboard';

afterEach(cleanup);

function Box({ onSubmit }) {
  const [text, setText] = useState('');
  return (
    <>
      <Combobox
        value={text}
        onChange={setText}
        suggestions={text ? ['Levi', 'Lelouch'] : []}
        onSelect={setText}
        onSubmit={onSubmit}
        renderOption={(o) => o}
        ariaLabel="Guess"
      />
      <button type="button">Next</button>
    </>
  );
}

describe('Tab in a guess box', () => {
  it('fills in the first option without submitting, then moves on', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Box onSubmit={onSubmit} />);
    const box = screen.getByLabelText('Guess');
    await user.type(box, 'le');
    await user.tab();
    expect(box.value).toBe('Levi');
    expect(document.activeElement).toBe(box);
    expect(onSubmit).not.toHaveBeenCalled();
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Next' }));
  });

  it('fills in the highlighted option', async () => {
    const user = userEvent.setup();
    render(<Box />);
    await user.type(screen.getByLabelText('Guess'), 'le{ArrowDown}{ArrowDown}');
    await user.tab();
    expect(screen.getByLabelText('Guess').value).toBe('Lelouch');
  });
});

describe('on a phone', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('offers the best four, where a mouse gets them all', () => {
    const list = ['a', 'b', 'c', 'd', 'e', 'f'];
    const box = <Combobox value="x" suggestions={list} renderOption={(o) => o} ariaLabel="Guess" />;
    render(box);
    expect(screen.getAllByRole('option')).toHaveLength(6);
    cleanup();
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    render(box);
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('scrolls just far enough to clear the keyboard, never past the top bar', () => {
    const view = { viewTop: 0, viewBottom: 500 };
    expect(scrollNeeded({ boxTop: 200, listBottom: 450, ...view })).toBe(0);
    expect(scrollNeeded({ boxTop: 300, listBottom: 560, ...view })).toBe(68);
    expect(scrollNeeded({ boxTop: 100, listBottom: 700, ...view })).toBe(36);
  });
});
