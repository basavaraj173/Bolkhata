import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, BookOpen, CalendarDays, Lock, Mic, MicOff, Settings } from 'lucide-react';
import { CustomerHistorySheet } from './components/CustomerHistorySheet';
import { CustomerLedger } from './components/CustomerLedger';
import { PinLockScreen } from './components/PinLockScreen';
import { SettingsModal } from './components/SettingsModal';
import { TodaySummary } from './components/TodaySummary';
import { VoiceConsole } from './components/VoiceConsole';
import { SEED_CUSTOMERS, SEED_TRANSACTIONS } from './data/seedData';
import { useSpeechVoice } from './hooks/useSpeechVoice';
import {
  ConfirmationCardData,
  Customer,
  Language,
  ParsedCommand,
  PendingPrompt,
  Transaction,
  TranscriptRecord,
} from './types/ledger';
import {
  computeAllCustomerStates,
  computeCustomerState,
  computeTodaySummary,
  exportLedgerToCSV,
  findLastCorrectableTransaction,
  findLastUndoableTransaction,
  generateTransactionId,
  getCustomerAverageSale,
  getEffectiveAmounts,
  resolveAppendOnlyLinks,
} from './utils/ledgerEngine';
import { transliterateIndicToLatin } from './utils/indicTransliterate';
import { matchCustomer, parseVoiceTranscript, VOICE_TEXTS } from './utils/voiceNlu';

const STORAGE_KEYS = {
  customers: 'bolkhata_customers_v1',
  transactions: 'bolkhata_transactions_v1',
  pin: 'bolkhata_pin_v1',
  lang: 'bolkhata_lang_v1',
};

const AUTO_LOCK_MS = 2 * 60 * 1000; // 2 minutes

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  // Persistent state
  const [customers, setCustomers] = useState<Customer[]>(() =>
    loadFromStorage(STORAGE_KEYS.customers, SEED_CUSTOMERS)
  );
  const [transactions, setTransactions] = useState<Transaction[]>(() =>
    loadFromStorage(STORAGE_KEYS.transactions, SEED_TRANSACTIONS)
  );
  const [pin, setPin] = useState<string>(() =>
    loadFromStorage(STORAGE_KEYS.pin, '1234')
  );
  const [language, setLanguage] = useState<Language>(() =>
    loadFromStorage(STORAGE_KEYS.lang, 'hinglish')
  );

  // Security / Lock state
  const [isLocked, setIsLocked] = useState(true);
  const [autoLocked, setAutoLocked] = useState(false);

  // UI state
  const [activeTab, setActiveTab] = useState<'ledger' | 'today'>('ledger');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [muted, setMuted] = useState(false);

  // Voice & Command state
  const [lastTranscript, setLastTranscript] = useState<TranscriptRecord | null>(null);
  const [confirmationCard, setConfirmationCard] = useState<ConfirmationCardData | null>(null);
  const [pendingPrompt, setPendingPrompt] = useState<PendingPrompt | null>(null);
  const [sentWhatsappPreview, setSentWhatsappPreview] = useState<{
    customerName: string;
    message: string;
    phone?: string;
  } | null>(null);

  // Sync persistence
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.customers, JSON.stringify(customers));
    } catch {
      // ignore quota errors
    }
  }, [customers]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.transactions, JSON.stringify(transactions));
    } catch {
      // ignore quota errors
    }
  }, [transactions]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.pin, JSON.stringify(pin));
    } catch {
      // ignore
    }
  }, [pin]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.lang, JSON.stringify(language));
    } catch {
      // ignore
    }
  }, [language]);

  // 2-minute auto-lock idle timer
  const idleTimerRef = useRef<number | null>(null);
  const resetIdleTimer = useCallback(() => {
    if (idleTimerRef.current) {
      window.clearTimeout(idleTimerRef.current);
    }
    if (!isLocked) {
      idleTimerRef.current = window.setTimeout(() => {
        setAutoLocked(true);
        setIsLocked(true);
      }, AUTO_LOCK_MS);
    }
  }, [isLocked]);

  useEffect(() => {
    if (isLocked) return;
    resetIdleTimer();
    const events = ['pointerdown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, resetIdleTimer, { passive: true }));
    return () => {
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
      events.forEach((ev) => window.removeEventListener(ev, resetIdleTimer));
    };
  }, [isLocked, resetIdleTimer]);

  // Computed ledger views (always computed from append-only entries)
  const customerStates = useMemo(
    () => computeAllCustomerStates(customers, transactions),
    [customers, transactions]
  );

  const todaySummary = useMemo(
    () => computeTodaySummary(transactions, customers),
    [transactions, customers]
  );

  const selectedCustomerState = useMemo(
    () => customerStates.find((s) => s.customer.id === selectedCustomerId) ?? null,
    [customerStates, selectedCustomerId]
  );

  // Keep latest state refs for voice callbacks
  const stateRef = useRef({
    customers,
    transactions,
    language,
    pendingPrompt,
  });
  stateRef.current = { customers, transactions, language, pendingPrompt };

  const speakRef = useRef<(text: string, overrideLang?: Language) => void>(() => {});

  const respondAndSpeak = useCallback(
    (spokenText: string, card: Omit<ConfirmationCardData, 'spokenText' | 'timestamp'> | null) => {
      speakRef.current(spokenText, stateRef.current.language);
      if (card) {
        setConfirmationCard({
          ...card,
          spokenText,
          timestamp: new Date().toISOString(),
        });
      }
    },
    []
  );

  const commitSaleOrRepayment = useCallback(
    (
      cmd: ParsedCommand,
      customer: Customer,
      source: 'Live voice' | 'Simulated input',
      skipHighCheck = false
    ) => {
      const { transactions: curTxs, language: curLang } = stateRef.current;
      const amount = cmd.amount ?? 0;

      if (amount <= 0) {
        const promptText =
          curLang === 'hindi'
            ? 'कितने रुपये लिखने हैं?'
            : 'Kitne rupaye likhne hain?';
        speakRef.current(promptText, curLang);
        setPendingPrompt({
          type: 'missing_detail',
          promptText,
          pendingCommand: cmd,
          resolvedCustomer: customer,
          missingField: 'amount',
        });
        return;
      }

      const custState = computeCustomerState(customer, curTxs);

      // Overpayment protection on repayment: never allow negative balance
      if (cmd.intent === 'repayment' && amount > custState.pendingBalance) {
        const excess = amount - custState.pendingBalance;
        const promptText = VOICE_TEXTS.askOverpayment(
          curLang,
          customer.name,
          custState.pendingBalance,
          excess
        );
        speakRef.current(promptText, curLang);
        setPendingPrompt({
          type: 'overpayment_choice',
          promptText,
          pendingCommand: cmd,
          resolvedCustomer: customer,
          pendingAmount: custState.pendingBalance,
          excessAmount: excess,
        });
        return;
      }

      // High or unusual amount guard (> ₹2,000 or > 3x customer average sale)
      const avgSale = getCustomerAverageSale(customer.id, curTxs);
      const isUnusual =
        amount > 2000 || (avgSale > 0 && amount > avgSale * 3 && amount > 500);

      if (!skipHighCheck && isUnusual) {
        const promptText = VOICE_TEXTS.askHighAmount(curLang, customer.name, amount);
        speakRef.current(promptText, curLang);
        setPendingPrompt({
          type: 'confirm_high_amount',
          promptText,
          pendingCommand: cmd,
          resolvedCustomer: customer,
        });
        return;
      }

      const txId = generateTransactionId(curTxs);
      const nowIso = new Date().toISOString();

      if (cmd.intent === 'credit_sale') {
        const paid = Math.min(amount, cmd.paidAmount ?? 0);
        const newTx: Transaction = {
          id: txId,
          customerId: customer.id,
          type: 'credit_sale',
          totalAmount: amount,
          paidAmount: paid,
          paymentMode: paid > 0 ? cmd.paymentMode ?? 'Cash' : 'None',
          items: cmd.items,
          timestamp: nowIso,
          transcriptSource: source,
          rawTranscript: cmd.rawText,
        };
        const updatedTxs = [...curTxs, newTx];
        setTransactions(updatedTxs);

        const afterState = computeCustomerState(customer, updatedTxs);
        const pendingAdded = Math.max(0, amount - paid - custState.advanceCredit);
        const spoken = VOICE_TEXTS.creditSaleSaved(
          curLang,
          customer.name,
          pendingAdded,
          afterState.pendingBalance
        );

        respondAndSpeak(spoken, {
          customerName: customer.name,
          customerLabel: customer.label,
          txId,
          txTypeLabel: 'Credit Sale',
          primaryAmount: amount,
          paidAmount: paid,
          pendingAfterTx: afterState.pendingBalance,
          advanceAfterTx: afterState.advanceCredit,
          paymentMode: newTx.paymentMode,
          statusTone: pendingAdded > 0 ? 'credit' : 'paid',
        });
      } else {
        const newTx: Transaction = {
          id: txId,
          customerId: customer.id,
          type: 'repayment',
          totalAmount: 0,
          paidAmount: amount,
          paymentMode: cmd.paymentMode && cmd.paymentMode !== 'None' ? cmd.paymentMode : 'Cash',
          timestamp: nowIso,
          transcriptSource: source,
          rawTranscript: cmd.rawText,
        };
        const updatedTxs = [...curTxs, newTx];
        setTransactions(updatedTxs);

        const afterState = computeCustomerState(customer, updatedTxs);
        const spoken = VOICE_TEXTS.repaymentSaved(
          curLang,
          customer.name,
          amount,
          afterState.pendingBalance
        );

        respondAndSpeak(spoken, {
          customerName: customer.name,
          customerLabel: customer.label,
          txId,
          txTypeLabel: 'Repayment',
          primaryAmount: amount,
          paidAmount: amount,
          pendingAfterTx: afterState.pendingBalance,
          advanceAfterTx: afterState.advanceCredit,
          paymentMode: newTx.paymentMode,
          statusTone: 'paid',
        });
      }
      setPendingPrompt(null);
    },
    [respondAndSpeak]
  );

  const executeParsedCommand = useCallback(
    (
      cmd: ParsedCommand,
      source: 'Live voice' | 'Simulated input',
      forcedCustomer?: Customer
    ) => {
      const { customers: curCusts, transactions: curTxs, language: curLang } =
        stateRef.current;

      // 1. Undo ("Ruko" / "Cancel")
      if (cmd.intent === 'undo') {
        const target = findLastUndoableTransaction(curTxs);
        if (!target) {
          const msg = 'Koi pichli entry cancel karne ke liye nahi hai.';
          speakRef.current(msg, curLang);
          return;
        }
        const cust = curCusts.find((c) => c.id === target.customerId);
        const txId = generateTransactionId(curTxs);
        const undoTx: Transaction = {
          id: txId,
          customerId: target.customerId,
          type: 'undo',
          totalAmount: 0,
          paidAmount: 0,
          paymentMode: 'None',
          linkedTxId: target.id,
          originalAmount: target.paidAmount > 0 ? target.paidAmount : target.totalAmount,
          newAmount: 0,
          reason: 'Owner said Ruko/Cancel',
          timestamp: new Date().toISOString(),
          transcriptSource: source,
          rawTranscript: cmd.rawText,
        };
        const updatedTxs = [...curTxs, undoTx];
        setTransactions(updatedTxs);
        const afterState = cust ? computeCustomerState(cust, updatedTxs) : null;
        const spoken = VOICE_TEXTS.undoSaved(curLang, target.id, cust?.name ?? 'Customer');
        respondAndSpeak(spoken, {
          customerName: cust?.name ?? 'Customer',
          customerLabel: cust?.label,
          txId,
          txTypeLabel: `Undo (${target.id})`,
          primaryAmount: target.paidAmount > 0 ? target.paidAmount : target.totalAmount,
          pendingAfterTx: afterState?.pendingBalance,
          advanceAfterTx: afterState?.advanceCredit,
          statusTone: 'undone',
        });
        setPendingPrompt(null);
        return;
      }

      // 2. Daily Summary ("Aaj ka hisaab batao")
      if (cmd.intent === 'daily_summary') {
        const sum = computeTodaySummary(curTxs, curCusts);
        setActiveTab('today');
        const top = sum.highestPendingCustomer;
        const spoken = VOICE_TEXTS.dailySummaryReply(
          curLang,
          sum.totalSales,
          sum.moneyCollected,
          top ? top.customer.name : null,
          top ? top.pendingBalance : 0
        );
        respondAndSpeak(spoken, {
          customerName: 'Aaj Ka Hisaab',
          txTypeLabel: 'Daily Summary',
          primaryAmount: sum.totalSales,
          paidAmount: sum.moneyCollected,
          pendingAfterTx: top?.pendingBalance,
          statusTone: 'info',
        });
        setPendingPrompt(null);
        return;
      }

      // 3. Correction ("Actually, payment 250 tha")
      if (cmd.intent === 'correction') {
        let custFilterId: string | undefined = forcedCustomer?.id;
        if (!custFilterId && cmd.customerQuery) {
          const m = matchCustomer(cmd.customerQuery, cmd.labelHint, curCusts);
          if (m.exactByHint) custFilterId = m.exactByHint.id;
        }
        const target = findLastCorrectableTransaction(curTxs, custFilterId);
        if (!target) {
          speakRef.current('Badalne ke liye koi entry nahi mili.', curLang);
          return;
        }
        if (!cmd.amount || cmd.amount <= 0) {
          const promptText = 'Naya sahi amount kya likhna hai?';
          speakRef.current(promptText, curLang);
          setPendingPrompt({
            type: 'missing_detail',
            promptText,
            pendingCommand: cmd,
            missingField: 'amount',
          });
          return;
        }

        const res = resolveAppendOnlyLinks(curTxs);
        const eff = getEffectiveAmounts(target, res);
        const correctionField: 'paidAmount' | 'totalAmount' =
          target.type === 'repayment' || target.type === 'advance' || eff.paidAmount > 0
            ? 'paidAmount'
            : 'totalAmount';
        const origAmt =
          correctionField === 'paidAmount' ? eff.paidAmount : eff.totalAmount;

        const targetCust = curCusts.find((c) => c.id === target.customerId);
        const promptText = VOICE_TEXTS.askCorrection(curLang, origAmt, cmd.amount);
        speakRef.current(promptText, curLang);
        setPendingPrompt({
          type: 'confirm_correction',
          promptText,
          targetTx: target,
          resolvedCustomer: targetCust,
          originalAmount: origAmt,
          newAmount: cmd.amount,
          correctionField,
        });
        return;
      }

      // 4. Customer-targeted intents: credit_sale, repayment, balance_query, reminder
      if (
        cmd.intent === 'credit_sale' ||
        cmd.intent === 'repayment' ||
        cmd.intent === 'balance_query' ||
        cmd.intent === 'reminder'
      ) {
        let customer: Customer | null = forcedCustomer ?? null;

        if (!customer) {
          if (!cmd.customerQuery) {
            const promptText =
              curLang === 'hindi'
                ? 'किस ग्राहक का नाम लिखना है?'
                : 'Kis customer ka naam likhna hai?';
            speakRef.current(promptText, curLang);
            setPendingPrompt({
              type: 'missing_detail',
              promptText,
              pendingCommand: cmd,
              missingField: 'customer',
            });
            return;
          }

          const { matches, exactByHint } = matchCustomer(
            cmd.customerQuery,
            cmd.labelHint,
            curCusts
          );

          if (exactByHint) {
            customer = exactByHint;
          } else if (matches.length > 1) {
            // Multiple Ramesh -> ALWAYS ask first!
            const promptText = VOICE_TEXTS.askDisambiguateRamesh(
              curLang,
              matches[0].name
            );
            speakRef.current(promptText, curLang);
            setPendingPrompt({
              type: 'disambiguate_customer',
              promptText,
              candidates: matches,
              pendingCommand: cmd,
            });
            return;
          } else {
            // Unknown customer
            if (cmd.intent === 'balance_query' || cmd.intent === 'reminder') {
              const msg = `${cmd.customerQuery} naam ka customer khata mein nahi mila.`;
              speakRef.current(msg, curLang);
              return;
            }
            const promptText = VOICE_TEXTS.askUnknownCustomer(
              curLang,
              cmd.customerQuery
            );
            speakRef.current(promptText, curLang);
            setPendingPrompt({
              type: 'confirm_unknown_customer',
              promptText,
              pendingCommand: cmd,
            });
            return;
          }
        }

        // Now we have a uniquely resolved customer!
        if (cmd.intent === 'balance_query') {
          const st = computeCustomerState(customer, curTxs);
          const spoken = VOICE_TEXTS.balanceReply(
            curLang,
            customer.name,
            st.pendingBalance,
            st.advanceCredit
          );
          respondAndSpeak(spoken, {
            customerName: customer.name,
            customerLabel: customer.label,
            txTypeLabel: 'Balance Check',
            primaryAmount: st.pendingBalance > 0 ? st.pendingBalance : st.advanceCredit,
            pendingAfterTx: st.pendingBalance,
            advanceAfterTx: st.advanceCredit,
            statusTone: 'info',
          });
          setPendingPrompt(null);
          return;
        }

        if (cmd.intent === 'reminder') {
          const st = computeCustomerState(customer, curTxs);
          if (st.pendingBalance <= 0) {
            const msg = `${customer.name} ka koi baaki nahi hai.`;
            speakRef.current(msg, curLang);
            return;
          }
          const draft = VOICE_TEXTS.buildWhatsappDraft(
            curLang,
            customer.name,
            st.pendingBalance
          );
          const promptText = VOICE_TEXTS.askReminderConfirm(
            curLang,
            customer.name,
            st.pendingBalance
          );
          speakRef.current(promptText, curLang);
          setPendingPrompt({
            type: 'confirm_whatsapp_reminder',
            promptText,
            resolvedCustomer: customer,
            pendingAmount: st.pendingBalance,
            reminderMessage: draft,
          });
          return;
        }

        // credit_sale or repayment
        commitSaleOrRepayment(cmd, customer, source, false);
        return;
      }

      // Unrecognized command -> ask politely without touching money records
      const fallbackMsg = VOICE_TEXTS.unknownCommand(curLang);
      respondAndSpeak(fallbackMsg, {
        customerName: 'Command Not Recognized',
        txTypeLabel: 'Try Again',
        primaryAmount: 0,
        statusTone: 'warning',
      });
    },
    [commitSaleOrRepayment, respondAndSpeak]
  );

  const handleTranscriptInput = useCallback(
    (rawText: string, source: 'Live voice' | 'Simulated input', confidence: number): boolean => {
      const { customers: curCusts, transactions: curTxs, language: curLang, pendingPrompt: curPrompt } =
        stateRef.current;

      const trimmed = rawText.trim();
      const isLow = !trimmed || confidence < 0.40;

      setLastTranscript({
        text: trimmed || '(silence)',
        source,
        confidence,
        timestamp: new Date().toISOString(),
        isLowConfidence: isLow,
      });

      if (isLow) {
        // Low confidence or silence: never save, ask again & keep listening
        const lowMsg = VOICE_TEXTS.lowConfidence(curLang);
        respondAndSpeak(lowMsg, {
          customerName: 'Low Confidence',
          txTypeLabel: 'Voice Retry',
          primaryAmount: 0,
          statusTone: 'warning',
        });
        return true;
      }

      const parsed = parseVoiceTranscript(trimmed, curCusts, Boolean(curPrompt));

      // Resolve active pending prompt if present
      if (curPrompt) {
        if (curPrompt.type === 'disambiguate_customer' && curPrompt.candidates) {
          const lower = transliterateIndicToLatin(trimmed).toLowerCase();
          const chosen = curPrompt.candidates.find((c) => {
            const lbl = (c.label ?? '').toLowerCase();
            return (
              (lbl && lower.includes(lbl.split(' ')[0])) ||
              (parsed.labelHint &&
                lbl.includes(parsed.labelHint.toLowerCase().split(' ')[0]))
            );
          });
          if (chosen && curPrompt.pendingCommand) {
            setPendingPrompt(null);
            executeParsedCommand(curPrompt.pendingCommand, source, chosen);
            return false;
          }
          if (parsed.intent === 'confirm_no' || parsed.intent === 'undo') {
            setPendingPrompt(null);
            speakRef.current('Theek hai, cancel kar diya.', curLang);
            return false;
          }
          speakRef.current(curPrompt.promptText, curLang);
          return true;
        }

        if (curPrompt.type === 'confirm_unknown_customer' && curPrompt.pendingCommand) {
          if (parsed.intent === 'confirm_yes') {
            const newName = curPrompt.pendingCommand.customerQuery ?? 'Naya Customer';
            const newCust: Customer = {
              id: `cust-${Date.now()}`,
              name: newName,
              createdAt: new Date().toISOString(),
            };
            const updatedCusts = [...curCusts, newCust];
            setCustomers(updatedCusts);
            stateRef.current.customers = updatedCusts;
            setPendingPrompt(null);
            executeParsedCommand(curPrompt.pendingCommand, source, newCust);
            return false;
          }
          if (parsed.intent === 'confirm_no' || parsed.intent === 'undo') {
            setPendingPrompt(null);
            speakRef.current('Theek hai, customer save nahi kiya.', curLang);
            return false;
          }
          speakRef.current(curPrompt.promptText, curLang);
          return true;
        }

        if (
          curPrompt.type === 'confirm_high_amount' &&
          curPrompt.pendingCommand &&
          curPrompt.resolvedCustomer
        ) {
          if (parsed.intent === 'confirm_yes') {
            commitSaleOrRepayment(
              curPrompt.pendingCommand,
              curPrompt.resolvedCustomer,
              source,
              true
            );
            return false;
          }
          if (parsed.intent === 'confirm_no' || parsed.intent === 'undo') {
            setPendingPrompt(null);
            speakRef.current('Theek hai, entry cancel kar di.', curLang);
            return false;
          }
          speakRef.current(curPrompt.promptText, curLang);
          return true;
        }

        if (
          curPrompt.type === 'overpayment_choice' &&
          curPrompt.resolvedCustomer &&
          curPrompt.pendingCommand
        ) {
          if (parsed.intent === 'choose_advance' || parsed.intent === 'confirm_yes') {
            const cust = curPrompt.resolvedCustomer;
            const pendingAmt = curPrompt.pendingAmount ?? 0;
            const excessAmt = curPrompt.excessAmount ?? 0;
            const mode =
              curPrompt.pendingCommand.paymentMode &&
              curPrompt.pendingCommand.paymentMode !== 'None'
                ? curPrompt.pendingCommand.paymentMode
                : 'Cash';
            const nowIso = new Date().toISOString();

            const newEntries: Transaction[] = [];
            let workingTxs = [...curTxs];

            if (pendingAmt > 0) {
              const id1 = generateTransactionId(workingTxs);
              const repTx: Transaction = {
                id: id1,
                customerId: cust.id,
                type: 'repayment',
                totalAmount: 0,
                paidAmount: pendingAmt,
                paymentMode: mode,
                timestamp: nowIso,
                transcriptSource: source,
                rawTranscript: trimmed,
              };
              workingTxs = [...workingTxs, repTx];
              newEntries.push(repTx);
            }

            const id2 = generateTransactionId(workingTxs);
            const advTx: Transaction = {
              id: id2,
              customerId: cust.id,
              type: 'advance',
              totalAmount: 0,
              paidAmount: excessAmt,
              paymentMode: mode,
              reason: 'Overpayment stored as advance credit',
              timestamp: nowIso,
              transcriptSource: source,
              rawTranscript: trimmed,
            };
            workingTxs = [...workingTxs, advTx];
            newEntries.push(advTx);

            setTransactions(workingTxs);
            setPendingPrompt(null);
            const after = computeCustomerState(cust, workingTxs);
            const spoken = `${cust.name} ka baaki zero, ₹${excessAmt} advance likh diya.`;
            respondAndSpeak(spoken, {
              customerName: cust.name,
              customerLabel: cust.label,
              txId: id2,
              txTypeLabel: 'Settled + Advance',
              primaryAmount: pendingAmt + excessAmt,
              paidAmount: pendingAmt + excessAmt,
              pendingAfterTx: after.pendingBalance,
              advanceAfterTx: after.advanceCredit,
              paymentMode: mode,
              statusTone: 'paid',
            });
            return false;
          }

          if (
            parsed.intent === 'choose_error' ||
            parsed.intent === 'confirm_no' ||
            parsed.intent === 'undo'
          ) {
            setPendingPrompt(null);
            speakRef.current('Theek hai, entry save nahi ki.', curLang);
            return false;
          }
          speakRef.current(curPrompt.promptText, curLang);
          return true;
        }

        if (curPrompt.type === 'confirm_correction' && curPrompt.targetTx) {
          if (parsed.intent === 'confirm_yes') {
            const txId = generateTransactionId(curTxs);
            const corrTx: Transaction = {
              id: txId,
              customerId: curPrompt.targetTx.customerId,
              type: 'correction',
              totalAmount: 0,
              paidAmount: 0,
              paymentMode: curPrompt.targetTx.paymentMode,
              linkedTxId: curPrompt.targetTx.id,
              originalAmount: curPrompt.originalAmount,
              newAmount: curPrompt.newAmount,
              correctionField: curPrompt.correctionField ?? 'paidAmount',
              reason: `Owner corrected ${curPrompt.targetTx.id} from ₹${curPrompt.originalAmount} to ₹${curPrompt.newAmount}`,
              timestamp: new Date().toISOString(),
              transcriptSource: source,
              rawTranscript: trimmed,
            };
            const updatedTxs = [...curTxs, corrTx];
            setTransactions(updatedTxs);
            setPendingPrompt(null);

            const cust = curCusts.find((c) => c.id === curPrompt.targetTx!.customerId);
            const after = cust ? computeCustomerState(cust, updatedTxs) : null;
            const spoken = VOICE_TEXTS.correctionSaved(
              curLang,
              cust?.name ?? 'Customer',
              curPrompt.newAmount ?? 0,
              after?.pendingBalance ?? 0
            );
            respondAndSpeak(spoken, {
              customerName: cust?.name ?? 'Customer',
              customerLabel: cust?.label,
              txId,
              txTypeLabel: `Correction (${curPrompt.targetTx.id})`,
              primaryAmount: curPrompt.newAmount ?? 0,
              pendingAfterTx: after?.pendingBalance,
              advanceAfterTx: after?.advanceCredit,
              statusTone: 'info',
            });
            return false;
          }
          if (parsed.intent === 'confirm_no' || parsed.intent === 'undo') {
            setPendingPrompt(null);
            speakRef.current('Theek hai, purani entry waisi hi rakhi.', curLang);
            return false;
          }
          speakRef.current(curPrompt.promptText, curLang);
          return true;
        }

        if (
          curPrompt.type === 'confirm_whatsapp_reminder' &&
          curPrompt.resolvedCustomer &&
          curPrompt.reminderMessage
        ) {
          if (parsed.intent === 'confirm_yes') {
            const cust = curPrompt.resolvedCustomer;
            setSentWhatsappPreview({
              customerName: cust.label ? `${cust.name} (${cust.label})` : cust.name,
              message: curPrompt.reminderMessage,
              phone: cust.phone,
            });
            setPendingPrompt(null);
            const spoken = VOICE_TEXTS.reminderSent(curLang, cust.name);
            respondAndSpeak(spoken, {
              customerName: cust.name,
              customerLabel: cust.label,
              txTypeLabel: 'WhatsApp Reminder',
              primaryAmount: curPrompt.pendingAmount ?? 0,
              pendingAfterTx: curPrompt.pendingAmount,
              statusTone: 'paid',
            });
            return false;
          }
          if (parsed.intent === 'confirm_no' || parsed.intent === 'undo') {
            setPendingPrompt(null);
            speakRef.current('Theek hai, message nahi bheja.', curLang);
            return false;
          }
          speakRef.current(curPrompt.promptText, curLang);
          return true;
        }

        if (curPrompt.type === 'missing_detail' && curPrompt.pendingCommand) {
          if (parsed.intent === 'undo' || parsed.intent === 'confirm_no') {
            setPendingPrompt(null);
            speakRef.current('Cancel kar diya.', curLang);
            return false;
          }
          if (curPrompt.missingField === 'amount' && parsed.amount) {
            const merged: ParsedCommand = {
              ...curPrompt.pendingCommand,
              amount: parsed.amount,
            };
            setPendingPrompt(null);
            executeParsedCommand(merged, source, curPrompt.resolvedCustomer);
            return false;
          }
          if (curPrompt.missingField === 'customer' && parsed.customerQuery) {
            const merged: ParsedCommand = {
              ...curPrompt.pendingCommand,
              customerQuery: parsed.customerQuery,
              labelHint: parsed.labelHint,
            };
            setPendingPrompt(null);
            executeParsedCommand(merged, source);
            return false;
          }
        }
      }

      // Normal fresh command flow
      executeParsedCommand(parsed, source);
      return false;
    },
    [commitSaleOrRepayment, executeParsedCommand, respondAndSpeak]
  );

  const {
    recognitionSupported,
    synthesisSupported,
    isListening,
    isSpeaking,
    interimText,
    voiceError,
    startListening,
    stopListening,
    speak,
  } = useSpeechVoice({
    language,
    muted,
    onFinalTranscript: (transcript, confidence) =>
      handleTranscriptInput(transcript, 'Live voice', confidence),
  });

  speakRef.current = speak;

  const handleMicToggle = () => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  };

  const handleSimulatedCommand = (text: string, confidence = 0.94) => {
    handleTranscriptInput(text, 'Simulated input', confidence);
  };

  const handleTriggerReminderFromHistory = (name: string, label?: string) => {
    const phrase = label ? `${name} ${label} ko yaad dilao` : `${name} ko yaad dilao`;
    handleTranscriptInput(phrase, 'Simulated input', 0.95);
  };

  const handleResetDemoData = () => {
    setCustomers(SEED_CUSTOMERS);
    setTransactions(SEED_TRANSACTIONS);
    setPendingPrompt(null);
    setConfirmationCard(null);
    setLastTranscript(null);
    setSentWhatsappPreview(null);
  };

  if (isLocked) {
    return (
      <PinLockScreen
        expectedPin={pin}
        autoLocked={autoLocked}
        onUnlock={() => {
          setIsLocked(false);
          setAutoLocked(false);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F6F2] text-zinc-900 flex flex-col pb-24 lg:pb-8">
      {/* Compact Sticky Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E5E2DC]">
        <div className="max-w-6xl mx-auto px-4 h-13 flex items-center justify-between gap-4">
          <span className="text-xl font-bold tracking-tight text-zinc-900 whitespace-nowrap shrink-0 font-display">
            BolKhata
          </span>

          {/* Desktop Tab Switcher */}
          <nav className="hidden lg:flex items-center gap-6" aria-label="Primary sections">
            <button
              type="button"
              onClick={() => setActiveTab('ledger')}
              className={`min-h-[44px] px-1 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'ledger'
                  ? 'border-[#C84B11] text-zinc-900'
                  : 'border-transparent text-zinc-500 hover:text-zinc-900'
              }`}
            >
              Customer Ledger
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('today')}
              className={`min-h-[44px] px-1 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'today'
                  ? 'border-[#C84B11] text-zinc-900'
                  : 'border-transparent text-zinc-500 hover:text-zinc-900'
              }`}
            >
              Today Summary
            </button>
          </nav>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setAutoLocked(false);
                setIsLocked(true);
              }}
              aria-label="Lock app"
              className="min-h-[44px] px-3 rounded-xl text-xs font-semibold text-zinc-700 hover:bg-[#F7F6F2] flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Lock className="w-4 h-4" />
              <span className="hidden sm:inline">Lock</span>
            </button>
            <button
              type="button"
              onClick={() => setShowSettings(true)}
              aria-label="Settings"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-zinc-700 hover:bg-[#F7F6F2]"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 pt-3 space-y-3">
        {/* Required Demo Data Notice + Speech Support Banner */}
        <div className="space-y-2">
          <div className="bg-[#EFECE4] border border-[#E0DCD2] rounded-xl px-3.5 py-2 text-xs text-zinc-700 flex items-center justify-between gap-2 flex-wrap">
            <span>Demo data only. Not secure storage for real financial records.</span>
            <span className="text-zinc-500 font-mono-num">Auto-lock: 2m idle</span>
          </div>

          {(!recognitionSupported || !synthesisSupported || voiceError) && (
            <div
              role="status"
              className="bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5 text-xs text-amber-900 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                {voiceError ? (
                  <span>{voiceError}</span>
                ) : (
                  <span>
                    Browser voice {!recognitionSupported ? 'recognition' : 'speech'} is not
                    fully supported on this device/browser. Use the Simulated Voice Demo buttons
                    for full testing.
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Responsive 2-Column Counter Layout (Mobile-first stacked -> Desktop 12-col split) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Voice Terminal */}
          <div className="lg:col-span-5 space-y-4">
            <VoiceConsole
              language={language}
              onChangeLanguage={setLanguage}
              isListening={isListening}
              isSpeaking={isSpeaking}
              muted={muted}
              onToggleMute={() => setMuted((m) => !m)}
              interimText={interimText}
              lastTranscript={lastTranscript}
              confirmationCard={confirmationCard}
              pendingPrompt={pendingPrompt}
              onMicToggle={handleMicToggle}
              onSimulatedCommand={handleSimulatedCommand}
              onResolvePromptButton={(answer) => handleSimulatedCommand(answer, 0.96)}
              onCancelPrompt={() => setPendingPrompt(null)}
              sentWhatsappPreview={sentWhatsappPreview}
              onDismissWhatsappPreview={() => setSentWhatsappPreview(null)}
              showDesktopMic={true}
            />
          </div>

          {/* Right Column: Customer Ledger / Today Tab */}
          <div className="lg:col-span-7">
            {activeTab === 'ledger' ? (
              <CustomerLedger
                states={customerStates}
                selectedCustomerId={selectedCustomerId}
                onSelectCustomer={(id) => setSelectedCustomerId(id)}
                onExportCsv={() => exportLedgerToCSV(transactions, customers)}
              />
            ) : (
              <TodaySummary
                summary={todaySummary}
                customers={customers}
                allTransactions={transactions}
                onSelectCustomer={(id) => setSelectedCustomerId(id)}
                onExportCsv={() => exportLedgerToCSV(transactions, customers)}
              />
            )}
          </div>
        </div>
      </main>

      {/* Mobile One-Handed Thumb Dock (Compact height <= 60px + raised Mic CTA) */}
      <nav
        aria-label="Mobile navigation and voice trigger"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E5E2DC] px-4 h-16 flex items-center justify-around"
      >
        <button
          type="button"
          onClick={() => setActiveTab('ledger')}
          className={`min-h-[48px] min-w-[76px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
            activeTab === 'ledger' ? 'text-[#C84B11]' : 'text-zinc-500'
          }`}
        >
          <BookOpen className="w-5 h-5" />
          <span>Ledger</span>
        </button>

        <button
          type="button"
          onClick={handleMicToggle}
          aria-label={isListening ? 'Stop listening' : 'Speak into BolKhata'}
          className={`-mt-6 w-16 h-16 rounded-full flex items-center justify-center shadow-lg transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C84B11] ${
            isListening
              ? 'bg-zinc-900 text-white ring-4 ring-[#C84B11]/30'
              : 'bg-[#C84B11] text-white'
          }`}
        >
          {isListening ? <MicOff className="w-7 h-7" /> : <Mic className="w-7 h-7" />}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('today')}
          className={`min-h-[48px] min-w-[76px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
            activeTab === 'today' ? 'text-[#C84B11]' : 'text-zinc-500'
          }`}
        >
          <CalendarDays className="w-5 h-5" />
          <span>Today</span>
        </button>
      </nav>

      {/* Per-Customer Append-Only History Drawer */}
      {selectedCustomerState && (
        <CustomerHistorySheet
          customerState={selectedCustomerState}
          transactions={transactions}
          onClose={() => setSelectedCustomerId(null)}
          onTriggerReminder={handleTriggerReminderFromHistory}
        />
      )}

      {/* Settings / PIN / Reset Modal */}
      {showSettings && (
        <SettingsModal
          currentPin={pin}
          onUpdatePin={(newPin) => setPin(newPin)}
          onResetDemoData={handleResetDemoData}
          onLockNow={() => {
            setAutoLocked(false);
            setIsLocked(true);
          }}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}
