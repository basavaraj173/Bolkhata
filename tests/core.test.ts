import assert from 'node:assert/strict';
import { SEED_CUSTOMERS, SEED_TRANSACTIONS } from '../src/data/seedData.ts';
import {
  computeAllCustomerStates,
  computeCustomerState,
  computeTodaySummary,
  escapeCsvCell,
  generateTransactionId,
} from '../src/utils/ledgerEngine.ts';
import { extractNumbersInOrder } from '../src/utils/numberParser.ts';
import { matchCustomer, parseVoiceTranscript } from '../src/utils/voiceNlu.ts';

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

test('Seed customer balances reconcile from append-only ledger', () => {
  const states = computeAllCustomerStates(SEED_CUSTOMERS, SEED_TRANSACTIONS);
  const byId = new Map(states.map((s) => [s.customer.id, s]));
  assert.equal(byId.get('cust-suresh')?.pendingBalance, 1250);
  assert.equal(byId.get('cust-ramesh-dukaan')?.pendingBalance, 600);
  assert.equal(byId.get('cust-anita')?.pendingBalance, 500);
  assert.equal(byId.get('cust-vijay')?.pendingBalance, 320);
  assert.equal(byId.get('cust-ramesh-gali')?.pendingBalance, 150);
  assert.equal(byId.get('cust-meena')?.pendingBalance, 0);
});

test('Spoken Hinglish and Indic number words parse accurately', () => {
  assert.deepEqual(extractNumbersInOrder('Suresh ne do sau pachaas ka saman liya'), [250]);
  assert.deepEqual(extractNumbersInOrder('रमेश ने ५० रुपये दिए'), [50]);
  assert.deepEqual(extractNumbersInOrder('dedh sau rupaye'), [150]);
  assert.deepEqual(extractNumbersInOrder('Ramesh ne 200 ka saman liya, 50 UPI kiya'), [200, 50]);
});

test('Duplicate customer guard detects ambiguity and resolves label hints', () => {
  const cmd = parseVoiceTranscript('Ramesh ne 200 ka saman liya, 50 UPI kiya.', SEED_CUSTOMERS, false);
  assert.equal(cmd.intent, 'credit_sale');
  assert.equal(cmd.amount, 200);
  assert.equal(cmd.paidAmount, 50);
  assert.equal(cmd.paymentMode, 'UPI');

  const m1 = matchCustomer(cmd.customerQuery, cmd.labelHint, SEED_CUSTOMERS);
  assert.equal(m1.matches.length, 2);
  assert.equal(m1.exactByHint, null);

  const cmdWithHint = parseVoiceTranscript('Ramesh gali wala ko 100 diya', SEED_CUSTOMERS, false);
  const m2 = matchCustomer(cmdWithHint.customerQuery, cmdWithHint.labelHint, SEED_CUSTOMERS);
  assert.equal(m2.exactByHint?.id, 'cust-ramesh-gali');
});

test('Hindi, Tamil, Bengali, and Marathi voice commands parse cleanly', () => {
  const hi = parseVoiceTranscript('रमेश ने 200 का सामान लिया', SEED_CUSTOMERS, false);
  assert.equal(hi.intent, 'credit_sale');
  assert.equal(hi.amount, 200);

  const ta = parseVoiceTranscript('சுரேஷ் 300 வாங்கினார்', SEED_CUSTOMERS, false);
  assert.equal(ta.intent, 'credit_sale');
  assert.equal(ta.amount, 300);

  const bn = parseVoiceTranscript('অনীতা 400 নিয়েছে', SEED_CUSTOMERS, false);
  assert.equal(bn.intent, 'credit_sale');
  assert.equal(bn.amount, 400);

  const mr = parseVoiceTranscript('विजय ने 150 दिले', SEED_CUSTOMERS, false);
  assert.equal(mr.intent, 'repayment');
  assert.equal(mr.amount, 150);
});

test('Append-only undo restores prior balance without deleting rows', () => {
  const undoId = generateTransactionId(SEED_TRANSACTIONS);
  assert.equal(undoId, 'T-0009');

  const txs = [
    ...SEED_TRANSACTIONS,
    {
      id: undoId,
      customerId: 'cust-ramesh-gali',
      type: 'undo' as const,
      totalAmount: 0,
      paidAmount: 0,
      paymentMode: 'None' as const,
      linkedTxId: 'T-0007',
      timestamp: new Date().toISOString(),
    },
  ];
  const rameshGali = SEED_CUSTOMERS.find((c) => c.id === 'cust-ramesh-gali')!;
  const state = computeCustomerState(rameshGali, txs);
  assert.equal(state.pendingBalance, 250);
});

test('Today summary computes live totals and top pending customer', () => {
  const summary = computeTodaySummary(SEED_TRANSACTIONS, SEED_CUSTOMERS);
  assert.ok(summary.totalSales >= 0);
  assert.equal(summary.highestPendingCustomer?.customer.id, 'cust-suresh');
});

test('CSV export neutralizes spreadsheet formula prefixes', () => {
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(escapeCsvCell('+cmd'), "'+cmd");
  assert.equal(escapeCsvCell('-100'), "'-100");
  assert.equal(escapeCsvCell('@evil'), "'@evil");
  assert.equal(escapeCsvCell('Ramesh, Gali wala'), '"Ramesh, Gali wala"');
});

console.log(`All ${passed} tests passed.`);
