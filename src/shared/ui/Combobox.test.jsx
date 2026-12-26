// @vitest-environment jsdom
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Combobox from './Combobox';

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
