// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const service = vi.hoisted(() => ({
  state: { account: null, phase: 'saved' },
  prepareSignIn: null, signIn: null, signOutHere: null, deleteAccount: null, retryAccount: null,
}));
vi.mock('../services/account', () => ({
  accountState: () => service.state,
  subscribeAccount: () => () => {},
  prepareSignIn: () => service.prepareSignIn(),
  signIn: () => service.signIn(),
  signOutHere: (o) => service.signOutHere(o),
  deleteAccount: () => service.deleteAccount(),
  retryAccount: () => service.retryAccount(),
}));
const { default: AccountModal } = await import('./AccountModal');

const reload = vi.fn();
const onClose = vi.fn();
const open = () => { render(<AccountModal onClose={onClose} reload={reload} />); return userEvent.setup(); };
const button = (name) => screen.findByRole('button', { name });
const pressable = async (name) => { const b = await button(name); await vi.waitFor(() => expect(b.disabled).toBe(false)); return b; };

beforeEach(() => {
  service.state = { account: null, phase: 'saved' };
  service.prepareSignIn = vi.fn(async () => {});
  reload.mockClear(); onClose.mockClear();
});
afterEach(cleanup);

describe('AccountModal', () => {
  it('signs in with one press', async () => {
    service.signIn = vi.fn(async () => ({ done: true }));
    const user = open();
    await user.click(await pressable('Sign in with Google'));
    expect(service.signIn).toHaveBeenCalledTimes(1);
    expect(reload).not.toHaveBeenCalled();
  });

  it('warns before replacing anything, and Cancel changes nothing', async () => {
    const go = vi.fn(async () => ({ done: true, reload: true }));
    service.signIn = async () => ({ replaces: true, go });
    const user = open();
    await user.click(await pressable('Sign in with Google'));
    await user.click(await button('Cancel'));
    expect(go).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
    await user.click(await button('Use my account'));
    expect(go).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('says why it cannot sign in', async () => {
    service.prepareSignIn = async () => { throw new Error('Open this in Safari.'); };
    open();
    expect(await screen.findByText('Open this in Safari.')).toBeTruthy();
    expect((await button('Sign in with Google')).disabled).toBe(true);
  });

  it('asks again before signing out with games unsaved', async () => {
    service.state = { account: { email: 'kai@example.com' }, phase: 'offline' };
    service.signOutHere = vi.fn(async (o) => Boolean(o?.anyway));
    const user = open();
    await user.click(await pressable('Sign out'));
    await user.click((await screen.findAllByRole('button', { name: 'Sign out' })).at(-1));
    expect(reload).not.toHaveBeenCalled();
    await user.click(await button('Sign out anyway'));
    expect(service.signOutHere).toHaveBeenLastCalledWith({ anyway: true });
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('offers to sign in again when the browser dropped it', async () => {
    service.state = { account: { email: 'kai@example.com' }, phase: 'signed-out' };
    open();
    expect(await screen.findByText('Sign in again')).toBeTruthy();
  });
});
