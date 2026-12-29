import { screen } from '@testing-library/react-native';

import { txn } from '@/data/memory/repository-contract';
import { defaultSettings } from '@/data/defaults';
import type { PlanInput } from '@/types';

import { renderWithRepo } from '../../../../test-support/render';
import { CardStatements } from '../CardStatements';
import { card } from '../testing/fixtures';

jest.mock('@/global.css', () => ({}));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const input = (o: Partial<PlanInput>): PlanInput => ({ settings: { ...defaultSettings(), startingBalance: 1_000_000, startingBalanceDate: '2026-10-01' }, categories: [], recurring: [], overrides: [], debtOverrides: [], cheques: [], accounts: [], balanceSnapshots: [], debtPayments: [], matches: [], debts: [], transactions: [], ...o });

it('says when a bill was only counted as paid on its due date', async () => {
  const visa = card({ id: 'v', balance: 0, balanceDate: '2026-10-01', statementDay: 14, dueDay: 28 });
  await renderWithRepo(<CardStatements card={visa} input={input({ debts: [visa], transactions: [txn({ id: 'a', date: '2026-12-05', amount: 300_000, cardId: 'v' })] })} now="2026-12-29" />, {});
  expect(await screen.findByTestId('card-statement-expected-0')).toHaveTextContent(/Counted as paid when it was due.*3,000\.00/);
  expect(screen.getByTestId('card-statement-state')).toHaveTextContent('✓ Paid and closed');
});

it('starts on the statement to pay next for a card added after its due date', async () => {
  const visa = card({ id: 'v', balance: 20_000, balanceDate: '2026-12-29', statementDay: 1, dueDay: 2 });
  await renderWithRepo(<CardStatements card={visa} input={input({ debts: [visa] })} now="2026-12-29" />, {});
  expect((await screen.findByTestId('card-statement-total')).props.children).toBe('AED 200.00');
  expect(screen.getByText(/2 Jan 2027/)).toBeTruthy();
});
