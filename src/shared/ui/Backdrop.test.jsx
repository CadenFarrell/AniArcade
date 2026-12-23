// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CoverGameContext } from '../context/coverGameContext';
import Backdrop from './Backdrop';

afterEach(cleanup);

const quiz = { id: 'aniquiz', accent: 'red', kana: 'アニクイズ' };
const tune = { id: 'anitune', accent: 'blue', kana: 'アニチューン' };
const src = (c) => c.querySelector('img')?.getAttribute('src');
const strength = (c) => c.querySelector('[data-backdrop]').dataset.backdrop;

describe('Backdrop', () => {
  it('wears the open game’s print, ink and kana', () => {
    const { container } = render(<CoverGameContext.Provider value={quiz}><Backdrop /></CoverGameContext.Provider>);
    expect(src(container)).toBe('/art/games/aniquiz-v1.webp');
    expect(container.textContent).toBe(quiz.kana);
    expect(container.querySelector('[data-backdrop]').style.getPropertyValue('--game-ink')).toBe('var(--color-pop-red)');
  });

  it('lets an explicit game win over the open one', () => {
    const { container } = render(<CoverGameContext.Provider value={quiz}><Backdrop game={tune} /></CoverGameContext.Provider>);
    expect(src(container)).toBe('/art/games/anitune-v1.webp');
  });

  it('is quiet unless asked, so a round is readable by default', () => {
    expect(strength(render(<Backdrop game={quiz} />).container)).toBe('quiet');
    cleanup();
    expect(strength(render(<Backdrop bold game={quiz} />).container)).toBe('bold');
  });

  it('is the arcade’s own page with no game open', () => {
    expect(src(render(<Backdrop />).container)).toBe('/art/shono-shower.webp');
  });

  it('drops a print that will not load, and tries the next game’s', () => {
    const { container, rerender } = render(<Backdrop game={quiz} />);
    fireEvent.error(container.querySelector('img'));
    expect(src(container)).toBeUndefined();
    expect(container.textContent).toBe(quiz.kana);
    rerender(<Backdrop game={tune} />);
    expect(src(container)).toBe('/art/games/anitune-v1.webp');
  });
});
