// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import Customers from './customers';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('keeps the selected customer history when an older request resolves later', async () => {
  const customers = ['First Demo', 'Second Demo'].map((name, index) => ({
    id: String(index + 1), name, telephone: '2025550142', email: null, appointments: 1, version: 1,
  }));
  function visit(serviceName: string) {
    return { id: serviceName, reference: 'DEMO', serviceName, employeeName: 'Demo Staff',
      startAt: '2026-12-10T07:00:00Z', timezone: 'Europe/Athens', status: 'confirmed', priceCents: 1500 };
  }
  let resolveFirst!: (result: Response) => void;
  vi.stubGlobal('fetch', vi.fn((url: string) => {
    if (url.endsWith('/1')) return new Promise<Response>(resolve => { resolveFirst = resolve; });
    if (url.endsWith('/2')) return Promise.resolve(Response.json({ appointments: [visit('Second Haircut')] }));
    return Promise.resolve(Response.json({ customers }));
  }));

  render(<Customers />);
  expect(screen.getByText('Φόρτωση…')).toBeTruthy();
  const first = await screen.findByRole('heading', { name: 'First Demo' });
  const second = screen.getByRole('heading', { name: 'Second Demo' });
  fireEvent.click(within(first.closest('li')!).getByRole('button', { name: 'Ιστορικό' }));
  fireEvent.click(within(second.closest('li')!).getByRole('button', { name: 'Ιστορικό' }));
  await screen.findByText(/Second Haircut/);
  await act(async () => { resolveFirst(Response.json({ appointments: [visit('First Haircut')] })); });
  expect(screen.queryByText(/First Haircut/)).toBeNull();
  expect(screen.getByText(/Second Haircut/)).toBeTruthy();
});
