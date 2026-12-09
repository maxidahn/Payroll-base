import { expect, test } from 'bun:test';
import { ticketReviewAccessible, ticketEditable } from './ticketStatus.ts';

test('approved tickets cannot reopen stock review for any non-admin profile', () => {
  for (const profile of ['employee', 'hr', 'leader', 'buyer']) {
    expect(ticketReviewAccessible('aprobado', null, profile === 'admin')).toBe(false);
  }
});
test('sent tickets cannot reopen stock review even with a legacy draft status', () => {
  expect(ticketReviewAccessible('borrador', '2026-11-11T23:00:00Z', false)).toBe(false);
});
test('admins can consult approved reviews but cannot edit approved tickets', () => {
  expect(ticketReviewAccessible('aprobado', '2026-11-11T23:00:00Z', true)).toBe(true);
  expect(ticketEditable('aprobado')).toBe(false);
});
test('non-admins can still review drafts, pending and rejected tickets', () => {
  for (const state of ['borrador', 'por_aprobar', 'rechazado']) expect(ticketReviewAccessible(state, null, false)).toBe(true);
});