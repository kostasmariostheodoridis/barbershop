// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { BookingConfirmation } from '@barbershop/contracts';
import ManageBooking from './manage-booking';

vi.mock('../../../components/reschedule-form', () => ({
  default: ({ booking, onSaved }: { booking: BookingConfirmation; onSaved: (result: BookingConfirmation) => void }) =>
    <button onClick={() => onSaved({ ...booking, version: 2 })}>Αποθήκευση αλλαγής</button>,
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.location.hash = '';
});

it('clears the previous reschedule notice after cancellation succeeds', async () => {
  const token = 'a'.repeat(64);
  const booking: BookingConfirmation = {
    id: '98b5c618-e68c-42bb-af6e-35eff4034152',
    employeeId: '4c97b8dd-572e-4353-bf06-eb27498d91a8',
    reference: 'DEMO', version: 1, serviceName: 'Κούρεμα', employeeName: 'Δοκιμαστικός κουρέας',
    startAt: '2026-12-08T10:00:00Z', endAt: '2026-12-08T10:30:00Z',
    durationMinutes: 30, priceCents: 1500, timezone: 'Europe/Athens', status: 'confirmed',
    managementToken: token, canCancel: true, canReschedule: true,
  };
  window.location.hash = 'token=' + token;
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  vi.stubGlobal('fetch', vi.fn()
    .mockResolvedValueOnce(Response.json(booking))
    .mockResolvedValueOnce(Response.json({ ...booking, version: 3, status: 'cancelled', canCancel: false, canReschedule: false })));

  render(<ManageBooking />);
  fireEvent.click(await screen.findByRole('button', { name: 'Αλλαγή ημέρας ή ώρας' }));
  fireEvent.click(screen.getByRole('button', { name: 'Αποθήκευση αλλαγής' }));
  expect(screen.getByText(/Το ραντεβού μεταφέρθηκε/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Ακύρωση ραντεβού' }));
  await screen.findByRole('heading', { name: 'Το ραντεβού ακυρώθηκε.' });
  await waitFor(() => expect(screen.queryByText(/Το ραντεβού μεταφέρθηκε/)).toBeNull());
});
