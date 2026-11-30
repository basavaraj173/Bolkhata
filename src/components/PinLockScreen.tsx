import React, { useState } from 'react';
import { Delete, Lock, ShieldCheck } from 'lucide-react';

interface PinLockScreenProps {
  expectedPin: string;
  onUnlock: () => void;
  autoLocked?: boolean;
}

export const PinLockScreen: React.FC<PinLockScreenProps> = ({
  expectedPin,
  onUnlock,
  autoLocked = false,
}) => {
  const [digits, setDigits] = useState('');
  const [error, setError] = useState(false);

  const handleDigit = (d: string) => {
    if (digits.length >= 4) return;
    const next = digits + d;
    setDigits(next);
    setError(false);

    if (next.length === 4) {
      if (next === expectedPin) {
        setTimeout(() => {
          onUnlock();
        }, 120);
      } else {
        setError(true);
        setTimeout(() => {
          setDigits('');
          setError(false);
        }, 480);
      }
    }
  };

  const handleBackspace = () => {
    setDigits((prev) => prev.slice(0, -1));
    setError(false);
  };

  return (
    <div className="min-h-screen bg-[#F7F6F2] flex flex-col justify-between px-5 py-8">
      {/* Top Demo Banner */}
      <div className="max-w-sm w-full mx-auto text-center">
        <p className="text-xs text-zinc-600 bg-zinc-200/70 rounded-lg px-3 py-2">
          Demo data only. Not secure storage for real financial records.
        </p>
      </div>

      {/* Center Lock Card */}
      <div className="max-w-sm w-full mx-auto bg-white border border-[#E5E2DC] rounded-2xl p-6 shadow-sm">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-12 h-12 rounded-xl bg-[#C84B11]/10 text-[#C84B11] flex items-center justify-center mb-3">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">BolKhata</h1>
          <p className="text-sm text-zinc-600 mt-1">
            {autoLocked
              ? 'Locked after 2 minutes of inactivity'
              : 'Enter 4-digit shop PIN to open ledger'}
          </p>
        </div>

        {/* 4 PIN Indicators */}
        <div className="flex items-center justify-center gap-4 mb-3">
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < digits.length;
            return (
              <div
                key={idx}
                className={`w-4 h-4 rounded-full border-2 transition-transform duration-150 ${
                  error
                    ? 'border-red-600 bg-red-600 scale-110'
                    : filled
                    ? 'border-[#C84B11] bg-[#C84B11] scale-110'
                    : 'border-zinc-300 bg-transparent'
                }`}
              />
            );
          })}
        </div>

        <div className="h-5 text-center mb-4">
          {error ? (
            <span className="text-xs font-medium text-red-600">
              Galat PIN · Try demo PIN {expectedPin}
            </span>
          ) : (
            <span className="text-xs text-zinc-500">Demo PIN: {expectedPin}</span>
          )}
        </div>

        {/* Large One-Handed Keypad */}
        <div className="grid grid-cols-3 gap-2.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => handleDigit(num)}
              className="min-h-[54px] rounded-xl bg-[#F7F6F2] hover:bg-zinc-200/80 active:scale-[0.97] text-xl font-semibold text-zinc-900 font-mono-num transition-all focus-visible:outline-2 focus-visible:outline-[#C84B11]"
            >
              {num}
            </button>
          ))}
          <div className="min-h-[54px]" />
          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="min-h-[54px] rounded-xl bg-[#F7F6F2] hover:bg-zinc-200/80 active:scale-[0.97] text-xl font-semibold text-zinc-900 font-mono-num transition-all focus-visible:outline-2 focus-visible:outline-[#C84B11]"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Backspace"
            className="min-h-[54px] rounded-xl bg-[#F7F6F2] hover:bg-zinc-200/80 active:scale-[0.97] text-zinc-700 flex items-center justify-center transition-all focus-visible:outline-2 focus-visible:outline-[#C84B11]"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="max-w-sm w-full mx-auto flex items-center justify-center gap-2 text-xs text-zinc-500">
        <ShieldCheck className="w-4 h-4 text-zinc-400" />
        <span>Auto-locks after 2 minutes idle</span>
      </div>
    </div>
  );
};
