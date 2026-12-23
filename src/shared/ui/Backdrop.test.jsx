// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CoverGameContext } from '../context/coverGameContext';
import { PosterContext } from '../context/posterContext';
import Backdrop from './Backdrop';

afterEach(cleanup);

const quiz = { id: 'aniquiz', accent: 'red' };
const tune = { id: 'anitune', accent: 'blue' };
const pool = Array.from({ length: 40 }, (_, i) => `https://x/c${i}.jpg`);
const page = (c) => c.querySelector('[data-backdrop]');
const hung = (c) => new Set([...c.querySelectorAll('[data-wall=posters] img')].map((i) => i.getAttribute('src')));
const show = (el, posters = pool, draw = 1) => render(<PosterContext.Provider value={{ pool: posters, draw }}>{el}</PosterContext.Provider>).container;

describe('Backdrop', () => {
  it('hangs the player’s covers in the open game’s colour', () => {
    const c = show(<CoverGameContext.Provider value={quiz}><Backdrop /></CoverGameContext.Provider>);
    expect(hung(c).size).toBe(18);
    expect(page(c).style.getPropertyValue('--glow')).toBe('var(--color-pop-red)');
  });

  it('lets an explicit game win over the open one', () => {
    const c = show(<CoverGameContext.Provider value={quiz}><Backdrop game={tune} /></CoverGameContext.Provider>);
    expect(page(c).style.getPropertyValue('--glow')).toBe('var(--color-pop-blue)');
  });

  it('hangs a fresh wall on the next draw, and the same one within a draw', () => {
    const srcs = (c) => [...c.querySelectorAll('[data-wall=posters] img')].map((i) => i.getAttribute('src'));
    const first = srcs(show(<Backdrop game={quiz} />));
    expect(srcs(show(<Backdrop bold game={quiz} />))).toEqual(first);
    expect(srcs(show(<Backdrop game={quiz} />, pool, 2))).not.toEqual(first);
  });

  it('is quiet and blurred unless asked, so a round is readable and gives nothing away', () => {
    const quiet = show(<Backdrop game={quiz} />);
    expect(page(quiet).dataset.backdrop).toBe('quiet');
    expect(quiet.querySelector('[data-wall]').className).toMatch(/\bblur-/);
    cleanup();
    const bold = show(<Backdrop bold game={quiz} />);
    expect(page(bold).dataset.backdrop).toBe('bold');
    expect(bold.querySelector('[data-wall]').className).not.toMatch(/\bblur-/);
  });

  it('draws the arcade’s own print when there is nothing to hang', () => {
    const c = show(<Backdrop game={quiz} />, []);
    expect(c.querySelector('[data-wall=print] img').getAttribute('src')).toBe('/art/shono-shower.webp');
  });

  it('waits for popular covers without flashing the print', () => {
    const c = render(<PosterContext.Provider value={{ pool: [], draw: 1, pending: true }}><Backdrop game={quiz} /></PosterContext.Provider>).container;
    expect(c.querySelector('[data-wall=posters]')).toBeTruthy();
    expect(c.querySelector('img')).toBeNull();
  });

  it('drops a cover that will not load, and falls back once none do', () => {
    const c = show(<Backdrop game={quiz} />, pool.slice(0, 6));
    fireEvent.error(c.querySelector('img'));
    expect(hung(c).size).toBe(5);
    while (c.querySelector('[data-wall=posters] img')) fireEvent.error(c.querySelector('[data-wall=posters] img'));
    expect(c.querySelector('[data-wall=print]')).toBeTruthy();
  });
});
