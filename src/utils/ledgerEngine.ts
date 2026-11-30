import {
  Customer,
  CustomerComputedState,
  TodaySummaryData,
  Transaction,
} from '../types/ledger';

export function generateTransactionId(transactions: Transaction[]): string {
  let maxNum = 0;
  for (const tx of transactions) {
    const match = /^T-(\d+)$/.exec(tx.id);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num > maxNum) maxNum = num;
    }
  }
  const next = maxNum + 1;
  return `T-${String(next).padStart(4, '0')}`;
}

export interface EffectiveTxResolution {
  undoneIds: Set<string>;
  effectiveCorrections: Map<
    string,
    { newAmount: number; field: 'paidAmount' | 'totalAmount'; correctionTx: Transaction }
  >;
}

/**
 * Resolves append-only undo and correction links chronologically.
 * - An active undo marks its linkedTxId as reversed.
 * - An active correction updates the effective amount of its linkedTxId.
 * - If a correction itself is undone, it has no effect.
 */
export function resolveAppendOnlyLinks(transactions: Transaction[]): EffectiveTxResolution {
  const undoneIds = new Set<string>();
  const effectiveCorrections = new Map<
    string,
    { newAmount: number; field: 'paidAmount' | 'totalAmount'; correctionTx: Transaction }
  >();

  // First pass: resolve undos in reverse/chronological order
  // Note: If T-X undoes T-Y, T-Y is undone. If T-Z undoes T-X, T-X is undone so T-Y is active again!
  for (let i = transactions.length - 1; i >= 0; i--) {
    const tx = transactions[i];
    if (tx.type === 'undo' && tx.linkedTxId && !undoneIds.has(tx.id)) {
      undoneIds.add(tx.linkedTxId);
    }
  }

  // Second pass: apply non-undone corrections in chronological order
  for (const tx of transactions) {
    if (
      tx.type === 'correction' &&
      tx.linkedTxId &&
      !undoneIds.has(tx.id) &&
      typeof tx.newAmount === 'number'
    ) {
      effectiveCorrections.set(tx.linkedTxId, {
        newAmount: tx.newAmount,
        field: tx.correctionField ?? 'paidAmount',
        correctionTx: tx,
      });
    }
  }

  return { undoneIds, effectiveCorrections };
}

export function getEffectiveAmounts(
  tx: Transaction,
  resolution: EffectiveTxResolution
): { totalAmount: number; paidAmount: number; isUndone: boolean; isCorrected: boolean } {
  if (resolution.undoneIds.has(tx.id)) {
    return { totalAmount: 0, paidAmount: 0, isUndone: true, isCorrected: false };
  }
  const corr = resolution.effectiveCorrections.get(tx.id);
  if (!corr) {
    return {
      totalAmount: tx.totalAmount,
      paidAmount: tx.paidAmount,
      isUndone: false,
      isCorrected: false,
    };
  }
  return {
    totalAmount: corr.field === 'totalAmount' ? corr.newAmount : tx.totalAmount,
    paidAmount: corr.field === 'paidAmount' ? corr.newAmount : tx.paidAmount,
    isUndone: false,
    isCorrected: true,
  };
}

export function computeCustomerState(
  customer: Customer,
  transactions: Transaction[],
  resolution?: EffectiveTxResolution
): CustomerComputedState {
  const res = resolution ?? resolveAppendOnlyLinks(transactions);
  let pending = 0;
  let advance = 0;
  let totalSales = 0;
  let totalPaid = 0;
  let lastTxTime: string | null = null;
  let activeTxCount = 0;

  for (const tx of transactions) {
    if (tx.customerId !== customer.id) continue;
    if (tx.type === 'correction' || tx.type === 'undo') {
      if (!lastTxTime || tx.timestamp > lastTxTime) lastTxTime = tx.timestamp;
      continue;
    }

    const eff = getEffectiveAmounts(tx, res);
    if (eff.isUndone) continue;

    activeTxCount += 1;
    if (!lastTxTime || tx.timestamp > lastTxTime) {
      lastTxTime = tx.timestamp;
    }

    if (tx.type === 'credit_sale') {
      totalSales += eff.totalAmount;
      totalPaid += eff.paidAmount;
      let remaining = eff.totalAmount - eff.paidAmount;
      if (remaining < 0) {
        // Excess paid directly at sale
        advance += Math.abs(remaining);
        remaining = 0;
      }
      if (advance > 0 && remaining > 0) {
        const applied = Math.min(advance, remaining);
        advance -= applied;
        remaining -= applied;
      }
      pending += remaining;
    } else if (tx.type === 'repayment') {
      totalPaid += eff.paidAmount;
      pending = Math.max(0, pending - eff.paidAmount);
    } else if (tx.type === 'advance') {
      totalPaid += eff.paidAmount;
      advance += eff.paidAmount;
    }
  }

  return {
    customer,
    pendingBalance: pending,
    advanceCredit: advance,
    totalSales,
    totalPaid,
    lastTxTime,
    activeTxCount,
  };
}

export function computeAllCustomerStates(
  customers: Customer[],
  transactions: Transaction[]
): CustomerComputedState[] {
  const res = resolveAppendOnlyLinks(transactions);
  const states = customers.map((c) => computeCustomerState(c, transactions, res));
  // Sorted by highest pending first, then by recent activity
  return states.sort((a, b) => {
    if (b.pendingBalance !== a.pendingBalance) {
      return b.pendingBalance - a.pendingBalance;
    }
    const timeA = a.lastTxTime ? new Date(a.lastTxTime).getTime() : 0;
    const timeB = b.lastTxTime ? new Date(b.lastTxTime).getTime() : 0;
    return timeB - timeA;
  });
}

export function getCustomerAverageSale(
  customerId: string,
  transactions: Transaction[]
): number {
  const res = resolveAppendOnlyLinks(transactions);
  const sales: number[] = [];
  for (const tx of transactions) {
    if (tx.customerId !== customerId || tx.type !== 'credit_sale') continue;
    const eff = getEffectiveAmounts(tx, res);
    if (!eff.isUndone && eff.totalAmount > 0) {
      sales.push(eff.totalAmount);
    }
  }
  if (sales.length === 0) return 0;
  return sales.reduce((acc, v) => acc + v, 0) / sales.length;
}

export function isSameLocalDay(isoA: string, dateB = new Date()): boolean {
  const a = new Date(isoA);
  return (
    a.getFullYear() === dateB.getFullYear() &&
    a.getMonth() === dateB.getMonth() &&
    a.getDate() === dateB.getDate()
  );
}

export function computeTodaySummary(
  transactions: Transaction[],
  customers: Customer[]
): TodaySummaryData {
  const res = resolveAppendOnlyLinks(transactions);
  const allStates = computeAllCustomerStates(customers, transactions);
  const highestPendingCustomer =
    allStates.length > 0 && allStates[0].pendingBalance > 0 ? allStates[0] : null;

  let totalSales = 0;
  let moneyCollected = 0;
  let creditGiven = 0;
  const todayTransactions: Transaction[] = [];

  for (const tx of transactions) {
    if (!isSameLocalDay(tx.timestamp)) continue;
    todayTransactions.push(tx);

    if (tx.type === 'correction' || tx.type === 'undo') continue;
    const eff = getEffectiveAmounts(tx, res);
    if (eff.isUndone) continue;

    if (tx.type === 'credit_sale') {
      totalSales += eff.totalAmount;
      moneyCollected += eff.paidAmount;
      creditGiven += Math.max(0, eff.totalAmount - eff.paidAmount);
    } else if (tx.type === 'repayment' || tx.type === 'advance') {
      moneyCollected += eff.paidAmount;
    }
  }

  return {
    totalSales,
    creditGiven,
    moneyCollected,
    highestPendingCustomer,
    todayTransactions: todayTransactions.slice().reverse(),
  };
}

export function findLastUndoableTransaction(
  transactions: Transaction[]
): Transaction | null {
  const res = resolveAppendOnlyLinks(transactions);
  for (let i = transactions.length - 1; i >= 0; i--) {
    const tx = transactions[i];
    if (tx.type === 'undo') continue;
    if (!res.undoneIds.has(tx.id)) {
      return tx;
    }
  }
  return null;
}

export function findLastCorrectableTransaction(
  transactions: Transaction[],
  customerId?: string
): Transaction | null {
  const res = resolveAppendOnlyLinks(transactions);
  for (let i = transactions.length - 1; i >= 0; i--) {
    const tx = transactions[i];
    if (tx.type === 'undo' || tx.type === 'correction') continue;
    if (res.undoneIds.has(tx.id)) continue;
    if (customerId && tx.customerId !== customerId) continue;
    return tx;
  }
  return null;
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

export function escapeCsvCell(val: string | number | undefined): string {
  let str = val === undefined || val === null ? '' : String(val);
  // Neutralize spreadsheet formula injection (=, +, -, @)
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportLedgerToCSV(
  transactions: Transaction[],
  customers: Customer[]
): void {
  const custMap = new Map(customers.map((c) => [c.id, c]));
  const res = resolveAppendOnlyLinks(transactions);
  const headers = [
    'Transaction ID',
    'Timestamp',
    'Customer Name',
    'Customer Label',
    'Type',
    'Total Amount (INR)',
    'Paid Amount (INR)',
    'Payment Mode',
    'Items',
    'Linked Tx ID',
    'Original Amount',
    'New Amount',
    'Reason',
    'Status',
    'Input Source',
  ];

  const rows = transactions.map((tx) => {
    const cust = custMap.get(tx.customerId);
    const eff = getEffectiveAmounts(tx, res);
    const status = eff.isUndone
      ? 'Reversed'
      : eff.isCorrected
      ? 'Corrected'
      : 'Active';
    return [
      tx.id,
      tx.timestamp,
      cust?.name ?? 'Unknown',
      cust?.label ?? '',
      tx.type,
      tx.totalAmount,
      tx.paidAmount,
      tx.paymentMode,
      tx.items ?? '',
      tx.linkedTxId ?? '',
      tx.originalAmount ?? '',
      tx.newAmount ?? '',
      tx.reason ?? '',
      status,
      tx.transcriptSource ?? 'System',
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  const csvContent = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dateStr = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `bolkhata-ledger-${dateStr}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
