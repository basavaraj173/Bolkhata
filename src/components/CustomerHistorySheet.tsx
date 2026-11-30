import React from 'react';
import { Bell, GitCommitHorizontal, RotateCcw, X } from 'lucide-react';
import { CustomerComputedState, Transaction } from '../types/ledger';
import { formatINR, getEffectiveAmounts, resolveAppendOnlyLinks } from '../utils/ledgerEngine';

interface CustomerHistorySheetProps {
  customerState: CustomerComputedState;
  transactions: Transaction[];
  onClose: () => void;
  onTriggerReminder: (customerName: string, label?: string) => void;
}

export const CustomerHistorySheet: React.FC<CustomerHistorySheetProps> = ({
  customerState,
  transactions,
  onClose,
  onTriggerReminder,
}) => {
  const { customer, pendingBalance, advanceCredit, totalSales, totalPaid } = customerState;
  const resolution = resolveAppendOnlyLinks(transactions);
  const custTxs = transactions
    .filter((tx) => tx.customerId === customer.id)
    .slice()
    .reverse();

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${customer.name} ledger history`}
    >
      <div className="w-full sm:max-w-lg max-h-[88vh] bg-white rounded-t-3xl sm:rounded-2xl border border-[#E5E2DC] flex flex-col overflow-hidden shadow-xl">
        <div className="w-10 h-1 bg-zinc-300 rounded-full mx-auto mt-3 sm:hidden shrink-0" />

        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E5E2DC] flex items-start justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-xl font-bold text-zinc-900">
              {customer.name}
              {customer.label ? (
                <span className="text-sm font-medium text-zinc-500 ml-2">
                  · {customer.label}
                </span>
              ) : null}
            </h2>
            <div className="text-xs text-zinc-500 mt-0.5 font-mono-num">
              Total sales ₹{formatINR(totalSales)} · Total paid ₹{formatINR(totalPaid)}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close history"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-zinc-600 hover:bg-zinc-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Balance Strip */}
        <div className="px-5 py-3.5 bg-[#F7F6F2] border-b border-[#E5E2DC] flex items-center justify-between gap-3 shrink-0">
          <div>
            <div className="text-xs font-medium text-zinc-600">
              {pendingBalance > 0
                ? 'Current Pending Balance'
                : advanceCredit > 0
                ? 'Advance Credit Available'
                : 'Account Settled'}
            </div>
            <div
              className={`text-3xl font-bold font-mono-num ${
                pendingBalance > 0
                  ? 'text-[#C84B11]'
                  : advanceCredit > 0
                  ? 'text-[#136F43]'
                  : 'text-zinc-800'
              }`}
            >
              ₹{formatINR(pendingBalance > 0 ? pendingBalance : advanceCredit)}
            </div>
          </div>

          {pendingBalance > 0 && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onTriggerReminder(customer.name, customer.label);
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#136F43] hover:bg-[#0f5a36] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Bell className="w-4 h-4" />
              <span>Yaad Dilao</span>
            </button>
          )}
        </div>

        {/* Append-only Audit Log */}
        <div className="overflow-y-auto flex-1 divide-y divide-[#EFECE6]">
          {custTxs.length === 0 ? (
            <div className="p-8 text-center text-sm text-zinc-500">
              No transactions for this customer yet.
            </div>
          ) : (
            custTxs.map((tx) => {
              const eff = getEffectiveAmounts(tx, resolution);
              const corrInfo = resolution.effectiveCorrections.get(tx.id);
              const dtStr = new Date(tx.timestamp).toLocaleString('en-IN', {
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              });

              return (
                <div
                  key={tx.id}
                  className={`px-5 py-3.5 ${eff.isUndone ? 'bg-zinc-50/80 opacity-75' : ''}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-zinc-500 flex-wrap">
                        <span className="font-mono-num font-semibold text-zinc-800">
                          {tx.id}
                        </span>
                        <span>·</span>
                        <span>{dtStr}</span>
                        {tx.transcriptSource && tx.transcriptSource !== 'System' && (
                          <>
                            <span>·</span>
                            <span>{tx.transcriptSource}</span>
                          </>
                        )}
                      </div>

                      <div className="text-sm font-semibold text-zinc-900 mt-1">
                        {tx.type === 'credit_sale' && 'Credit Sale'}
                        {tx.type === 'repayment' && 'Repayment Received'}
                        {tx.type === 'advance' && 'Advance Credit Stored'}
                        {tx.type === 'correction' && (
                          <span className="inline-flex items-center gap-1 text-amber-800">
                            <GitCommitHorizontal className="w-3.5 h-3.5" />
                            Correction for {tx.linkedTxId}
                          </span>
                        )}
                        {tx.type === 'undo' && (
                          <span className="inline-flex items-center gap-1 text-zinc-700">
                            <RotateCcw className="w-3.5 h-3.5" />
                            Undo Reversal of {tx.linkedTxId}
                          </span>
                        )}
                      </div>

                      {tx.items && (
                        <div className="text-xs text-zinc-600 mt-0.5">{tx.items}</div>
                      )}
                      {tx.reason && (
                        <div className="text-xs text-zinc-600 mt-0.5">{tx.reason}</div>
                      )}
                      {eff.isUndone && (
                        <div className="text-xs font-medium text-red-700 mt-1">
                          Reversed by linked undo entry
                        </div>
                      )}
                      {corrInfo && !eff.isUndone && (
                        <div className="text-xs font-medium text-amber-800 mt-1 font-mono-num">
                          Corrected to ₹{formatINR(corrInfo.newAmount)} (by {corrInfo.correctionTx.id})
                        </div>
                      )}
                    </div>

                    <div className="text-right shrink-0 font-mono-num">
                      {tx.type === 'credit_sale' && (
                        <>
                          <div
                            className={`text-lg font-bold ${
                              eff.isUndone ? 'line-through text-zinc-400' : 'text-zinc-900'
                            }`}
                          >
                            ₹{formatINR(tx.totalAmount)}
                          </div>
                          <div className="text-xs text-zinc-600">
                            Paid ₹{formatINR(tx.paidAmount)}
                            {tx.paymentMode !== 'None' ? ` (${tx.paymentMode})` : ''}
                          </div>
                        </>
                      )}

                      {(tx.type === 'repayment' || tx.type === 'advance') && (
                        <>
                          <div
                            className={`text-lg font-bold ${
                              eff.isUndone ? 'line-through text-zinc-400' : 'text-[#136F43]'
                            }`}
                          >
                            +₹{formatINR(tx.paidAmount)}
                          </div>
                          <div className="text-xs text-zinc-600">{tx.paymentMode}</div>
                        </>
                      )}

                      {tx.type === 'correction' && (
                        <div className="text-sm font-bold text-amber-800">
                          ₹{formatINR(tx.originalAmount ?? 0)} → ₹{formatINR(tx.newAmount ?? 0)}
                        </div>
                      )}

                      {tx.type === 'undo' && (
                        <div className="text-xs font-semibold text-zinc-600">
                          Reversed {tx.linkedTxId}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
