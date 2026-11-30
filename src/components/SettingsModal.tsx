import React, { useState } from 'react';
import { Lock, RotateCcw, X } from 'lucide-react';

interface SettingsModalProps {
  currentPin: string;
  onUpdatePin: (newPin: string) => void;
  onResetDemoData: () => void;
  onLockNow: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  currentPin,
  onUpdatePin,
  onResetDemoData,
  onLockNow,
  onClose,
}) => {
  const [newPin, setNewPin] = useState(currentPin);
  const [savedMsg, setSavedMsg] = useState(false);

  const handleSavePin = (e: React.FormEvent) => {
    e.preventDefault();
    if (/^\d{4}$/.test(newPin)) {
      onUpdatePin(newPin);
      setSavedMsg(true);
      setTimeout(() => setSavedMsg(false), 1800);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Shop Lock & Demo Controls"
    >
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-[#E5E2DC] p-5 shadow-xl">
        <div className="w-10 h-1 bg-zinc-300 rounded-full mx-auto mb-3 sm:hidden" />
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-zinc-900">Lock & Demo Settings</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-zinc-600 hover:bg-zinc-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSavePin} className="space-y-3 pb-4 border-b border-[#E5E2DC]">
          <label className="block text-sm font-medium text-zinc-800">
            4-Digit Shop PIN (Auto-locks after 2 min)
          </label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              className="flex-1 min-h-[44px] px-3 rounded-xl border border-zinc-300 font-mono-num text-lg tracking-widest focus:outline-2 focus:outline-[#C84B11]"
              placeholder="1234"
            />
            <button
              type="submit"
              disabled={!/^\d{4}$/.test(newPin)}
              className="min-h-[44px] px-4 rounded-xl bg-zinc-900 text-white text-sm font-medium disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              {savedMsg ? 'Saved' : 'Update PIN'}
            </button>
          </div>
        </form>

        <div className="pt-4 space-y-2.5">
          <button
            type="button"
            onClick={() => {
              onLockNow();
              onClose();
            }}
            className="w-full min-h-[46px] px-4 rounded-xl border border-zinc-300 text-zinc-900 font-medium text-sm flex items-center justify-center gap-2 hover:bg-zinc-50"
          >
            <Lock className="w-4 h-4" />
            <span>Lock BolKhata Now</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onResetDemoData();
              onClose();
            }}
            className="w-full min-h-[46px] px-4 rounded-xl border border-red-200 text-red-700 bg-red-50/60 font-medium text-sm flex items-center justify-center gap-2 hover:bg-red-50"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset Sample Customers & Ledger</span>
          </button>
        </div>
      </div>
    </div>
  );
};
