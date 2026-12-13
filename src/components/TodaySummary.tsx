import React from 'react';
import { ArrowDownLeft, ArrowUpRight, Crown, Download, Receipt } from 'lucide-react';
import { Customer, TodaySummaryData, Transaction } from '../types/ledger';
import { formatINR, getEffectiveAmounts, resolveAppendOnlyLinks } from '../utils/ledgerEngine';

interface TodaySummaryProps {
  summary: TodaySummaryData;
  customers: Customer[];
  allTransactions: Transaction[];
  onSelectCustomer: (customerId: string) => void;
  onExportCsv: () => void;
}

export const TodaySummary: React.FC<TodaySummaryProps> = ({
  summary,
  customers,
  allTransactions,
  onSelectCustomer,
  onExportCsv,
}) => {
  const custMap = new Map(customers.map((c) => [c.id, c]));
  const resolution = resolveAppendOnlyLinks(allTransactions);

  return (
    <section aria-label="Today Summary" className="space-y-4">
      <div className="bg-white border border-[#E5E2DC] rounded-2xl p-4">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-bold text-zinc-900">Aaj Ka Hisaab</h2>
            <p className="text-xs text-zinc-500">
              {new Date().toLocaleDateString('en-IN', {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
              })}
              {' · '}
              {summary.todayTransactions.length} entries today
            </p>
          </div>
          <button
            type="button"
            onClick={onExportCsv}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E5E2DC] bg-[#F7F6F2] hover:bg-zinc-200/70 text-xs font-semibold text-zinc-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
        </div>

        {/* 3 Clean Metric Cells */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-xl bg-[#F7F6F2] p-3">
            <div className="text-[11px] font-medium text-zinc-600">Total Bikri</div>
            <div className="text-xl sm:text-2xl font-bold font-mono-num text-zinc-900 mt-1">
              ₹{formatINR(summary.totalSales)}
            </div>
          </div>

          <div className="rounded-xl bg-[#F7F6F2] p-3">
            <div className="text-[11px] font-medium text-zinc-600">Udhaar Diya</div>
            <div className="text-xl sm:text-2xl font-bold font-mono-num text-[#C84B11] mt-1">
              ₹{formatINR(summary.creditGiven)}
            </div>
          </div>

          <div className="rounded-xl bg-[#F7F6F2] p-3">
            <div className="text-[11px] font-medium text-zinc-600">Vasooli / Paid</div>
            <div className="text-xl sm:text-2xl font-bold font-mono-num text-[#136F43] mt-1">
              ₹{formatINR(summary.moneyCollected)}
            </div>
          </div>
        </div>

        {/* Highest Pending Customer Callout */}
        {summary.highestPendingCustomer && (
          <button
            type="button"
            onClick={() => onSelectCustomer(summary.highestPendingCustomer!.customer.id)}
            className="w-full mt-3 min-h-[56px] px-3.5 py-2.5 rounded-xl border border-[#E5E2DC] bg-[#FAF9F6] hover:bg-[#F3F0EA] flex items-center justify-between gap-3 text-left transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#C84B11]/10 text-[#C84B11] flex items-center justify-center shrink-0">
                <Crown className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs text-zinc-500">Highest Pending</div>
                <div className="text-sm font-semibold text-zinc-900 truncate">
                  {summary.highestPendingCustomer.customer.name}
                  {summary.highestPendingCustomer.customer.label
                    ? ` (${summary.highestPendingCustomer.customer.label})`
                    : ''}
                </div>
              </div>
            </div>
            <div className="text-lg font-bold font-mono-num text-[#C84B11] shrink-0">
              ₹{formatINR(summary.highestPendingCustomer.pendingBalance)}
            </div>
          </button>
        )}
      </div>

      {/* Today's Transaction Stream */}
      <div className="bg-white border border-[#E5E2DC] rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E5E2DC]">
          <h3 className="text-sm font-bold text-zinc-900">Today&apos;s Entries</h3>
        </div>

        {summary.todayTransactions.length === 0 ? (
          <div className="px-6 py-10 text-center text-zinc-500">
            <Receipt className="w-7 h-7 mx-auto mb-2 text-zinc-400" />
            <p className="text-sm">No entries recorded today yet.</p>
          </div>
        ) : (
          <div className="divide-y divide-[#EFECE6]">
            {summary.todayTransactions.map((tx) => {
              const cust = custMap.get(tx.customerId);
              const eff = getEffectiveAmounts(tx, resolution);
              const timeStr = new Date(tx.timestamp).toLocaleTimeString('en-IN', {
                hour: '2-digit',
                minute: '2-digit',
              });

              return (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => cust && onSelectCustomer(cust.id)}
                  className="w-full px-4 py-3 text-left flex items-center justify-between gap-3 hover:bg-[#FAF9F6]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        eff.isUndone || tx.type === 'undo'
                          ? 'bg-zinc-100 text-zinc-500'
                          : tx.type === 'repayment' || tx.type === 'advance'
                          ? 'bg-[#136F43]/10 text-[#136F43]'
                          : 'bg-[#C84B11]/10 text-[#C84B11]'
                      }`}
                    >
                      {tx.type === 'repayment' || tx.type === 'advance' ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-zinc-900 truncate">
                        {cust?.name ?? 'Customer'}
                        {cust?.label ? ` · ${cust.label}` : ''}
                      </div>
                      <div className="text-xs text-zinc-500 flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono-num">{tx.id}</span>
                        <span>·</span>
                        <span>{timeStr}</span>
                        <span>·</span>
                        <span className="capitalize">
                          {tx.type.replace('_', ' ')}
                          {eff.isUndone ? ' (Reversed)' : eff.isCorrected ? ' (Corrected)' : ''}
                        </span>
                        {tx.paymentMode !== 'None' && (
                          <>
                            <span>·</span>
                            <span>{tx.paymentMode}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    {tx.type === 'credit_sale' && (
                      <>
                        <div
                          className={`text-base font-bold font-mono-num ${
                            eff.isUndone ? 'line-through text-zinc-400' : 'text-zinc-900'
                          }`}
                        >
                          ₹{formatINR(eff.totalAmount || tx.totalAmount)}
                        </div>
                        {tx.paidAmount > 0 && !eff.isUndone && (
                          <div className="text-[11px] font-mono-num text-[#136F43]">
                            Paid ₹{formatINR(eff.paidAmount)}
                          </div>
                        )}
                      </>
                    )}
                    {(tx.type === 'repayment' || tx.type === 'advance') && (
                      <div
                        className={`text-base font-bold font-mono-num ${
                          eff.isUndone ? 'line-through text-zinc-400' : 'text-[#136F43]'
                        }`}
                      >
                        +₹{formatINR(eff.paidAmount || tx.paidAmount)}
                      </div>
                    )}
                    {tx.type === 'correction' && (
                      <div className="text-sm font-bold font-mono-num text-amber-700">
                        ₹{formatINR(tx.originalAmount ?? 0)} → ₹{formatINR(tx.newAmount ?? 0)}
                      </div>
                    )}
                    {tx.type === 'undo' && (
                      <div className="text-xs font-mono-num text-zinc-500">
                        Undid {tx.linkedTxId}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
