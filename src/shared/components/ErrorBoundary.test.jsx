// @vitest-environment jsdom
//
// The boundary around a dialog that loads on demand (HubScreen's
// OnDemandDialog): a chunk that never arrives is a dialog over the page that
// says so, with Reload and Close, never the root boundary's reset and never a
// full screen dropped under the hub's board.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ErrorBoundary from './ErrorBoundary';

// vitest loads .env.local (production Firebase); nothing here may reach it.
vi.mock('../services/firebase', () => ({
  firebaseEnabled: false,
  getFirebaseAuth: () => { throw new Error('firebase touched'); },
  getFirebaseDb: () => { throw new Error('firebase touched'); },
  ensureSignedIn: () => { throw new Error('firebase touched'); },
}));

afterEach(cleanup);

function NeverArrived() {
  throw Object.assign(new Error('chunk gone'), { gameLoad: true });
}

describe('ErrorBoundary as a dialog', () => {
  it('says a dialog could not load, over the page, and Close closes it', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const onBack = vi.fn();
    render(
      <ErrorBoundary dialog subject="the credits" onBack={onBack}>
        <NeverArrived />
      </ErrorBoundary>,
    );
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Couldn't load the credits/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reload' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Reset/ })).toBeNull();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Close' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  // The dropped connection that lost the chunk can lose Kachi's picture too.
  it('puts the icon back when Kachi’s picture will not load', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<ErrorBoundary dialog subject="the credits" onBack={() => {}}><NeverArrived /></ErrorBoundary>);
    const face = document.querySelector('img');
    expect(face.getAttribute('src')).toBe('/kachi/rest-worry-2.webp');
    expect(document.querySelector('.bg-pop-amber')).toBeNull();
    fireEvent.error(face);
    expect(document.querySelector('img')).toBeNull();
    expect(document.querySelector('.bg-pop-amber svg')).toBeTruthy();
  });
});
