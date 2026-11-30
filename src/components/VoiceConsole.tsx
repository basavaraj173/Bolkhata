import React from 'react';
import {
  Check,
  Copy,
  MessageSquare,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ConfirmationCardData,
  Language,
  PendingPrompt,
  TranscriptRecord,
} from '../types/ledger';
import { formatINR } from '../utils/ledgerEngine';
import { LANGUAGE_CONFIG } from '../utils/voiceNlu';

interface VoiceConsoleProps {
  language: Language;
  onChangeLanguage: (lang: Language) => void;
  isListening: boolean;
  isSpeaking: boolean;
  muted: boolean;
  onToggleMute: () => void;
  interimText: string;
  lastTranscript: TranscriptRecord | null;
  confirmationCard: ConfirmationCardData | null;
  pendingPrompt: PendingPrompt | null;
  onMicToggle: () => void;
  onSimulatedCommand: (text: string, confidence?: number) => void;
  onResolvePromptButton: (answerText: string) => void;
  onCancelPrompt: () => void;
  sentWhatsappPreview: { customerName: string; message: string; phone?: string } | null;
  onDismissWhatsappPreview: () => void;
  showDesktopMic?: boolean;
}

const DEMO_GROUPS: Array<{
  title: string;
  items: Array<{ label: string; text: string; confidence?: number }>;
}> = [
  {
    title: 'Core Flows',
    items: [
      { label: 'Credit sale (Ramesh ₹200 / ₹50 UPI)', text: 'Ramesh ne 200 ka saman liya, 50 UPI kiya.' },
      { label: 'Balance query (Ramesh)', text: 'Ramesh ka total kitna baaki hai?' },
      { label: 'Repayment (Ramesh ₹300)', text: 'Ramesh ne 300 rupaye diye.' },
      { label: 'Correction (₹250 tha)', text: 'Actually, payment 250 tha.' },
      { label: 'Undo (Ruko)', text: 'Ruko' },
      { label: 'Daily summary', text: 'Aaj ka hisaab batao.' },
      { label: 'Reminder (Ramesh)', text: 'Ramesh ko yaad dilao.' },
    ],
  },
  {
    title: 'Guards & Mixed Numbers',
    items: [
      { label: 'Hindi: रमेश ने 200 का सामान लिया', text: 'रमेश ने 200 का सामान लिया' },
      { label: 'Hindi-English: "do sau pachaas"', text: 'Suresh ne do sau pachaas ka saman liya' },
      { label: 'High amount (>₹2,000)', text: 'Anita ne 2500 ka saman liya' },
      { label: 'Unknown customer (Vikram)', text: 'Vikram ne 150 ka saman liya' },
      { label: 'Low-confidence noise', text: 'mmph.. kuch.. sau', confidence: 0.31 },
    ],
  },
];

export const VoiceConsole: React.FC<VoiceConsoleProps> = ({
  language,
  onChangeLanguage,
  isListening,
  isSpeaking,
  muted,
  onToggleMute,
  interimText,
  lastTranscript,
  confirmationCard,
  pendingPrompt,
  onMicToggle,
  onSimulatedCommand,
  onResolvePromptButton,
  onCancelPrompt,
  sentWhatsappPreview,
  onDismissWhatsappPreview,
  showDesktopMic = true,
}) => {
  const [copiedMsg, setCopiedMsg] = React.useState(false);

  const handleCopyWhatsapp = (msg: string) => {
    navigator.clipboard?.writeText(msg);
    setCopiedMsg(true);
    setTimeout(() => setCopiedMsg(false), 1800);
  };

  return (
    <div className="space-y-4">
      {/* Language Switcher + Voice Output Control */}
      <div className="bg-white border border-[#E5E2DC] rounded-2xl p-3.5">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <span className="text-xs font-semibold text-zinc-600">Bhasha / Language</span>
          <button
            type="button"
            onClick={onToggleMute}
            className="min-h-[36px] px-2.5 rounded-lg text-xs font-medium text-zinc-700 hover:bg-[#F7F6F2] flex items-center gap-1.5"
          >
            {muted ? <VolumeX className="w-4 h-4 text-zinc-500" /> : <Volume2 className="w-4 h-4 text-[#C84B11]" />}
            <span>{muted ? 'Voice Muted' : isSpeaking ? 'Speaking...' : 'Voice On'}</span>
          </button>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F7F6F2] rounded-xl overflow-x-auto">
          {(Object.keys(LANGUAGE_CONFIG) as Language[]).map((langKey) => {
            const active = language === langKey;
            return (
              <button
                key={langKey}
                type="button"
                onClick={() => onChangeLanguage(langKey)}
                className={`flex-1 min-h-[40px] px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-white text-zinc-900 shadow-xs border border-[#E5E2DC]'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {LANGUAGE_CONFIG[langKey].nativeLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Desktop / Tablet Primary Mic Trigger */}
      {showDesktopMic && (
        <div className="hidden lg:flex flex-col items-center justify-center bg-white border border-[#E5E2DC] rounded-2xl p-5 text-center">
          <button
            type="button"
            onClick={onMicToggle}
            className={`w-24 h-24 rounded-full flex items-center justify-center transition-all active:scale-[0.96] shadow-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C84B11] ${
              isListening
                ? 'bg-zinc-900 text-white ring-8 ring-[#C84B11]/20'
                : 'bg-[#C84B11] hover:bg-[#b03f0d] text-white'
            }`}
            aria-label={isListening ? 'Stop listening' : 'Tap to speak'}
          >
            {isListening ? <MicOff className="w-9 h-9" /> : <Mic className="w-9 h-9" />}
          </button>
          <div className="mt-3 text-sm font-bold text-zinc-900">
            {isListening
              ? 'Sun raha hoon... (Tap to stop)'
              : pendingPrompt
              ? 'Jawaab bolein ya neeche chunein'
              : 'Bolne ke liye Mic dabayein'}
          </div>
          <p className="text-xs text-zinc-500 mt-0.5">
            Hinglish, Hindi, Tamil, Bengali, Marathi supported
          </p>
        </div>
      )}

      {/* Live Transcript Box */}
      <div className="bg-white border border-[#E5E2DC] rounded-2xl p-4">
        <div className="flex items-center justify-between gap-2 text-xs text-zinc-500 mb-1.5">
          <span className="font-semibold text-zinc-700">Transcript</span>
          {isListening ? (
            <span className="text-[#C84B11] font-semibold">Live voice · Listening</span>
          ) : lastTranscript ? (
            <span>
              {lastTranscript.source}
              {' · '}
              {lastTranscript.isLowConfidence
                ? 'Low confidence'
                : `${Math.round(lastTranscript.confidence * 100)}%`}
            </span>
          ) : (
            <span>Ready for voice or demo</span>
          )}
        </div>

        <div className="min-h-[44px] flex items-center">
          {interimText ? (
            <p className="text-base font-medium text-zinc-700 italic">&ldquo;{interimText}&rdquo;</p>
          ) : lastTranscript ? (
            <p
              className={`text-base font-semibold leading-snug ${
                lastTranscript.isLowConfidence ? 'text-amber-800' : 'text-zinc-900'
              }`}
            >
              &ldquo;{lastTranscript.text || '...'}&rdquo;
            </p>
          ) : (
            <p className="text-sm text-zinc-400">
              Try saying: &ldquo;Ramesh ne 200 ka saman liya, 50 UPI kiya&rdquo;
            </p>
          )}
        </div>
      </div>

      {/* Pending Interactive Follow-Up Card (Disambiguation / Overpayment / High Amount / Correction / Reminder / Unknown Customer) */}
      {pendingPrompt && (
        <div
          role="region"
          aria-label="Follow-up confirmation"
          className="bg-[#FFF9F5] border border-[#C84B11]/35 rounded-2xl p-4 space-y-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-[#C84B11]">
                Confirmation Required
              </div>
              <p className="text-base font-bold text-zinc-900 mt-0.5 leading-snug">
                {pendingPrompt.promptText}
              </p>
            </div>
            <button
              type="button"
              onClick={onCancelPrompt}
              aria-label="Dismiss question"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-200/60 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {pendingPrompt.type === 'confirm_whatsapp_reminder' &&
            pendingPrompt.reminderMessage && (
              <div className="bg-white border border-[#E5E2DC] rounded-xl p-3 text-xs text-zinc-700 leading-relaxed">
                <div className="flex items-center gap-1.5 font-semibold text-zinc-800 mb-1">
                  <MessageSquare className="w-3.5 h-3.5 text-[#136F43]" />
                  <span>WhatsApp Draft</span>
                </div>
                {pendingPrompt.reminderMessage}
              </div>
            )}

          {/* Quick One-Handed Reply Buttons (Owner can also speak these!) */}
          <div className="flex flex-wrap gap-2">
            {pendingPrompt.type === 'disambiguate_customer' &&
              pendingPrompt.candidates?.map((cand) => (
                <button
                  key={cand.id}
                  type="button"
                  onClick={() => onResolvePromptButton(cand.label ?? cand.name)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#C84B11]/40 hover:bg-[#C84B11] hover:text-white text-sm font-semibold text-zinc-900 transition-colors"
                >
                  {cand.label ?? cand.name}
                </button>
              ))}

            {pendingPrompt.type === 'overpayment_choice' && (
              <>
                <button
                  type="button"
                  onClick={() => onResolvePromptButton('Advance likh do')}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#136F43] hover:bg-[#0f5a36] text-white text-sm font-semibold"
                >
                  Advance likho (₹{formatINR(pendingPrompt.excessAmount ?? 0)})
                </button>
                <button
                  type="button"
                  onClick={() => onResolvePromptButton('Amount galat tha')}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-zinc-300 text-zinc-800 text-sm font-semibold hover:bg-zinc-100"
                >
                  Amount galat tha
                </button>
              </>
            )}

            {(pendingPrompt.type === 'confirm_high_amount' ||
              pendingPrompt.type === 'confirm_correction' ||
              pendingPrompt.type === 'confirm_unknown_customer') && (
              <>
                <button
                  type="button"
                  onClick={() => onResolvePromptButton('Haan')}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-[#C84B11] hover:bg-[#b03f0d] text-white text-sm font-semibold flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>Haan</span>
                </button>
                <button
                  type="button"
                  onClick={() => onResolvePromptButton('Nahi')}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-zinc-300 text-zinc-800 text-sm font-semibold hover:bg-zinc-100"
                >
                  Nahi
                </button>
              </>
            )}

            {pendingPrompt.type === 'confirm_whatsapp_reminder' && (
              <>
                <button
                  type="button"
                  onClick={() => onResolvePromptButton('Haan, bhej do')}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#136F43] hover:bg-[#0f5a36] text-white text-sm font-semibold flex items-center gap-1.5"
                >
                  <Send className="w-4 h-4" />
                  <span>Haan, bhej do</span>
                </button>
                <button
                  type="button"
                  onClick={() => onResolvePromptButton('Nahi')}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-zinc-300 text-zinc-800 text-sm font-semibold hover:bg-zinc-100"
                >
                  Cancel
                </button>
              </>
            )}

            {pendingPrompt.type === 'missing_detail' && (
              <button
                type="button"
                onClick={onCancelPrompt}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-zinc-300 text-zinc-700 text-xs font-semibold"
              >
                Tap mic to answer or cancel
              </button>
            )}
          </div>
        </div>
      )}

      {/* Sent WhatsApp Reminder Confirmation */}
      {sentWhatsappPreview && (
        <div className="bg-white border border-[#136F43]/40 rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-semibold text-[#136F43]">
              WhatsApp Reminder Dispatched · {sentWhatsappPreview.customerName}
            </div>
            <button
              type="button"
              onClick={onDismissWhatsappPreview}
              aria-label="Close reminder preview"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-zinc-700 bg-[#F7F6F2] rounded-xl p-3">
            {sentWhatsappPreview.message}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleCopyWhatsapp(sentWhatsappPreview.message)}
              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#E5E2DC] text-xs font-semibold text-zinc-800 flex items-center gap-1.5 hover:bg-zinc-50"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{copiedMsg ? 'Copied' : 'Copy text'}</span>
            </button>
            <a
              href={`https://wa.me/${sentWhatsappPreview.phone ? `91${sentWhatsappPreview.phone}` : ''}?text=${encodeURIComponent(
                sentWhatsappPreview.message
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#136F43] text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-[#0f5a36]"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Open WhatsApp</span>
            </a>
          </div>
        </div>
      )}

      {/* Confirmation / Action Result Card */}
      {confirmationCard && (
        <div
          aria-live="polite"
          className="bg-white border border-[#E5E2DC] rounded-2xl p-4 space-y-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs text-zinc-500 flex items-center gap-1.5">
                {confirmationCard.txId && (
                  <>
                    <span className="font-mono-num font-semibold text-zinc-800">
                      {confirmationCard.txId}
                    </span>
                    <span>·</span>
                  </>
                )}
                <span>{confirmationCard.txTypeLabel}</span>
                {confirmationCard.paymentMode && confirmationCard.paymentMode !== 'None' && (
                  <>
                    <span>·</span>
                    <span>{confirmationCard.paymentMode}</span>
                  </>
                )}
              </div>
              <p className="text-[15px] font-bold text-zinc-900 mt-1">
                {confirmationCard.spokenText}
              </p>
            </div>
          </div>

          <div className="pt-3 border-t border-[#EFECE6] flex items-end justify-between gap-4">
            <div>
              <div className="text-xs text-zinc-500">
                {confirmationCard.customerName}
                {confirmationCard.customerLabel ? ` (${confirmationCard.customerLabel})` : ''}
              </div>
              <div className="text-3xl font-bold font-mono-num text-zinc-900 mt-0.5">
                ₹{formatINR(confirmationCard.primaryAmount)}
              </div>
              {typeof confirmationCard.paidAmount === 'number' &&
                confirmationCard.paidAmount > 0 && (
                  <div className="text-xs font-mono-num text-[#136F43] font-medium mt-0.5">
                    Paid ₹{formatINR(confirmationCard.paidAmount)}
                  </div>
                )}
            </div>

            {typeof confirmationCard.pendingAfterTx === 'number' && (
              <div className="text-right">
                <div className="text-xs text-zinc-500">
                  {confirmationCard.advanceAfterTx && confirmationCard.advanceAfterTx > 0
                    ? 'Advance Credit'
                    : 'Running Baaki'}
                </div>
                <div
                  className={`text-2xl font-bold font-mono-num mt-0.5 ${
                    confirmationCard.advanceAfterTx && confirmationCard.advanceAfterTx > 0
                      ? 'text-[#136F43]'
                      : confirmationCard.pendingAfterTx > 0
                      ? 'text-[#C84B11]'
                      : 'text-zinc-800'
                  }`}
                >
                  ₹
                  {formatINR(
                    confirmationCard.advanceAfterTx && confirmationCard.advanceAfterTx > 0
                      ? confirmationCard.advanceAfterTx
                      : confirmationCard.pendingAfterTx
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Simulated Voice Demo Buttons */}
      <div className="bg-white border border-[#E5E2DC] rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-zinc-900">Simulated Voice Demo</h3>
            <p className="text-xs text-zinc-500">
              One-tap commands when testing without microphone
            </p>
          </div>
          <RotateCcw className="w-4 h-4 text-zinc-400" />
        </div>

        {DEMO_GROUPS.map((grp) => (
          <div key={grp.title} className="space-y-1.5">
            <div className="text-xs font-semibold text-zinc-500">{grp.title}</div>
            <div className="flex flex-wrap gap-1.5">
              {grp.items.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => onSimulatedCommand(item.text, item.confidence ?? 0.94)}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#F7F6F2] hover:bg-[#EAE7DF] active:scale-[0.98] border border-[#E5E2DC] text-xs font-medium text-zinc-800 text-left transition-all"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
