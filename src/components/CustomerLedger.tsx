import React from 'react';
import { ChevronRight, Download, Users } from 'lucide-react';
import { CustomerComputedState } from '../types/ledger';
import { formatINR } from '../utils/ledgerEngine';

interface CustomerLedgerProps {
  states: CustomerComputedState[];
  onSelectCustomer: (customerId: string) => void;
  onExportCsv: () => void;
  selectedCustomerId?: string | null;
}

function formatRelativeTime(iso: string | null): string {
  if (!iso) return 'No entries';
  const diffMin = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const hrs = Math.floor(diffMin / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export const CustomerLedger: React.FC<CustomerLedgerProps> = ({
  states,
  onSelectCustomer,
  onExportCsv,
  selectedCustomerId,
}) => {
  const totalPending = states.reduce((acc, s) => acc + s.pendingBalance, 0);
  const totalAdvance = states.reduce((acc, s) => acc + s.advanceCredit, 0);

  return (
    <section aria-label="Customer Ledger" className="bg-white border border-[#E5E2DC] rounded-2xl overflow-hidden">
      <div className="px-4 py-3.5 border-b border-[#E5E2DC] flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-zinc-900">Customer Ledger</h2>
          <p className="text-xs text-zinc-600 font-mono-num">
            Total baaki ₹{formatINR(totalPending)}
            {totalAdvance > 0 ? ` · Advance ₹${formatINR(totalAdvance)}` : ''}
            {' · '}
            {states.length} customers
          </p>
        </div>

        <button
          type="button"
          onClick={onExportCsv}
          className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E5E2DC] bg-[#F7F6F2] hover:bg-zinc-200/70 text-xs font-semibold text-zinc-800 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <Download className="w-4 h-4" />
          <span>Export CSV</span>
        </button>
      </div>

      {states.length === 0 ? (
        <div className="px-6 py-12 text-center text-zinc-500">
          <Users className="w-8 h-8 mx-auto mb-2 text-zinc-400" />
          <p className="text-sm font-medium text-zinc-700">No customers in ledger yet</p>
          <p className="text-xs mt-1">Tap the mic and speak a customer sale or payment.</p>
        </div>
      ) : (
        <div className="divide-y divide-[#EFECE6]">
          {states.map((st) => {
            const isSelected = selectedCustomerId === st.customer.id;
            const hasPending = st.pendingBalance > 0;
            const hasAdvance = st.advanceCredit > 0;

            return (
              <button
                key={st.customer.id}
                type="button"
                onClick={() => onSelectCustomer(st.customer.id)}
                className={`w-full min-h-[68px] px-4 py-3.5 text-left flex items-center justify-between gap-3 transition-colors hover:bg-[#FAF9F6] active:bg-[#F2F0EA] focus-visible:outline-2 focus-visible:outline-[#C84B11] ${
                  isSelected ? 'bg-[#C84B11]/5' : ''
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="text-[16px] font-semibold text-zinc-900 truncate">
                      {st.customer.name}
                    </span>
                    {st.customer.label && (
                      <span className="text-xs font-medium text-zinc-500 truncate">
                        · {st.customer.label}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-zinc-500 mt-0.5 flex items-center gap-1.5">
                    <span>{st.activeTxCount} entries</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatRelativeTime(st.lastTxTime)}</span>
                    {hasAdvance && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#136F43] font-semibold font-mono-num">
                          Advance ₹{formatINR(st.advanceCredit)}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-right">
                    <div
                      className={`text-xl font-bold font-mono-num leading-tight ${
                        hasPending
                          ? 'text-[#C84B11]'
                          : hasAdvance
                          ? 'text-[#136F43]'
                          : 'text-zinc-500'
                      }`}
                    >
                      ₹{formatINR(hasPending ? st.pendingBalance : hasAdvance ? st.advanceCredit : 0)}
                    </div>
                    <div className="text-[11px] font-medium text-zinc-500">
                      {hasPending ? 'Baaki' : hasAdvance ? 'Advance' : 'Settled'}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-zinc-400" />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
};
