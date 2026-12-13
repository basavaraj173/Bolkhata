export type Language = 'hinglish' | 'hindi' | 'tamil' | 'bengali' | 'marathi';

export type PaymentMode = 'Cash' | 'UPI' | 'None';

export type TransactionType =
  | 'credit_sale'
  | 'repayment'
  | 'advance'
  | 'correction'
  | 'undo';

export interface Customer {
  id: string;
  name: string;
  label?: string; // e.g. "Gali wala", "Dukaan wala"
  phone?: string;
  createdAt: string;
}

export interface Transaction {
  id: string; // T-0001, T-0002, ...
  customerId: string;
  type: TransactionType;
  totalAmount: number; // Sale total for credit_sale; 0 for others
  paidAmount: number; // Cash/UPI received in this entry
  paymentMode: PaymentMode;
  items?: string;
  timestamp: string; // ISO string
  // Audit / append-only linkage fields:
  linkedTxId?: string;
  originalAmount?: number;
  newAmount?: number;
  correctionField?: 'paidAmount' | 'totalAmount';
  reason?: string;
  transcriptSource?: 'Live voice' | 'Simulated input' | 'System';
  rawTranscript?: string;
}

export interface CustomerComputedState {
  customer: Customer;
  pendingBalance: number;
  advanceCredit: number;
  totalSales: number;
  totalPaid: number;
  lastTxTime: string | null;
  activeTxCount: number;
}

export interface TodaySummaryData {
  totalSales: number;
  creditGiven: number;
  moneyCollected: number;
  highestPendingCustomer: CustomerComputedState | null;
  todayTransactions: Transaction[];
}

export type VoiceIntent =
  | 'credit_sale'
  | 'repayment'
  | 'balance_query'
  | 'correction'
  | 'undo'
  | 'daily_summary'
  | 'reminder'
  | 'confirm_yes'
  | 'confirm_no'
  | 'choose_advance'
  | 'choose_error'
  | 'disambiguate_label'
  | 'unknown';

export interface ParsedCommand {
  intent: VoiceIntent;
  customerQuery?: string;
  labelHint?: string;
  amount?: number;
  paidAmount?: number;
  paymentMode?: PaymentMode;
  items?: string;
  rawText: string;
}

export type PendingPromptType =
  | 'disambiguate_customer'
  | 'confirm_high_amount'
  | 'overpayment_choice'
  | 'confirm_correction'
  | 'confirm_unknown_customer'
  | 'confirm_whatsapp_reminder'
  | 'missing_detail';

export interface PendingPrompt {
  type: PendingPromptType;
  promptText: string;
  // Context payloads for resolving the prompt on next spoken answer or tap
  candidates?: Customer[];
  pendingCommand?: ParsedCommand;
  resolvedCustomer?: Customer;
  pendingAmount?: number;
  excessAmount?: number;
  targetTx?: Transaction;
  originalAmount?: number;
  newAmount?: number;
  correctionField?: 'paidAmount' | 'totalAmount';
  reminderMessage?: string;
  missingField?: 'amount' | 'customer';
}

export interface ConfirmationCardData {
  spokenText: string;
  customerName: string;
  customerLabel?: string;
  txId?: string;
  txTypeLabel: string;
  primaryAmount: number;
  paidAmount?: number;
  pendingAfterTx?: number;
  advanceAfterTx?: number;
  paymentMode?: PaymentMode;
  timestamp: string;
  statusTone: 'credit' | 'paid' | 'info' | 'warning' | 'undone';
}

export interface TranscriptRecord {
  text: string;
  source: 'Live voice' | 'Simulated input';
  confidence: number;
  timestamp: string;
  isLowConfidence?: boolean;
}
