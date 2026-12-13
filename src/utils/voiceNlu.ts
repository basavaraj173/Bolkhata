import { Customer, Language, ParsedCommand, PaymentMode, VoiceIntent } from '../types/ledger';
import { transliterateIndicToLatin } from './indicTransliterate';
import { extractNumbersInOrder, normalizeUnicodeDigits } from './numberParser';

export const LANGUAGE_CONFIG: Record<
  Language,
  {
    label: string;
    nativeLabel: string;
    speechLang: string;
    ttsLang: string;
  }
> = {
  hinglish: {
    label: 'Hinglish',
    nativeLabel: 'Hinglish',
    speechLang: 'en-IN',
    ttsLang: 'hi-IN',
  },
  hindi: {
    label: 'Hindi',
    nativeLabel: 'हिन्दी',
    speechLang: 'hi-IN',
    ttsLang: 'hi-IN',
  },
  tamil: {
    label: 'Tamil',
    nativeLabel: 'தமிழ்',
    speechLang: 'ta-IN',
    ttsLang: 'ta-IN',
  },
  bengali: {
    label: 'Bengali',
    nativeLabel: 'বাংলা',
    speechLang: 'bn-IN',
    ttsLang: 'bn-IN',
  },
  marathi: {
    label: 'Marathi',
    nativeLabel: 'मराठी',
    speechLang: 'mr-IN',
    ttsLang: 'mr-IN',
  },
};

const STOP_WORDS = new Set([
  'ne', 'ka', 'ki', 'ke', 'ko', 'se', 'mein', 'me', 'hai', 'hain', 'tha', 'the', 'thi',
  'rupaye', 'rupee', 'rupees', 'rs', 'inr', 'saman', 'saaman', 'liya', 'liye', 'diya', 'diye',
  'kiya', 'karo', 'kardo', 'kar', 'do', 'batao', 'bataiye', 'kitna', 'total', 'baaki',
  'baki', 'pending', 'balance', 'hisab', 'hisaab', 'aaj', 'today', 'summary', 'payment',
  'upi', 'cash', 'gpay', 'phonepe', 'paytm', 'actually', 'wait', 'ruko', 'cancel',
  'undo', 'yaad', 'dilao', 'dila', 'reminder', 'bhej', 'bhejo', 'haan', 'han', 'ha',
  'yes', 'nahi', 'no', 'advance', 'galat', 'wala', 'wali', 'udhar', 'udhaar', 'credit',
  'paid', 'gave', 'took', 'bought', 'items', 'item', 'aur', 'and', 'sirf', 'only', 'ji', 'bhai',
]);

// Unicode-safe token checker: avoids JS \b failing on Devanagari/Tamil/Bengali characters
function containsAnyTerm(rawLower: string, latinLower: string, terms: string[]): boolean {
  const rawTokens = rawLower
    .replace(/[.,?!।;:'"()\-₹]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const latinTokens = latinLower
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  for (const term of terms) {
    if (term.includes(' ')) {
      if (rawLower.includes(term) || latinLower.includes(term)) return true;
    } else {
      if (rawTokens.includes(term) || latinTokens.includes(term)) return true;
    }
  }
  return false;
}

function detectPaymentMode(rawLower: string, latinLower: string): PaymentMode {
  if (
    containsAnyTerm(rawLower, latinLower, [
      'upi', 'gpay', 'google pay', 'phonepe', 'paytm', 'online', 'qr', 'bhim', 'यूपीआई', 'यूपीआइ',
    ]) ||
    /google\s*pay|phone\s*pe/i.test(latinLower)
  ) {
    return 'UPI';
  }
  if (
    containsAnyTerm(rawLower, latinLower, ['cash', 'nagad', 'nakad', 'नकद', 'कैश'])
  ) {
    return 'Cash';
  }
  return 'None';
}

function detectLabelHint(rawLower: string, latinLower: string): string | undefined {
  if (containsAnyTerm(rawLower, latinLower, ['gali', 'galii', 'गली', 'lane', 'street'])) {
    return 'Gali wala';
  }
  if (containsAnyTerm(rawLower, latinLower, ['dukan', 'dukaan', 'दुकान', 'shop'])) {
    return 'Dukaan wala';
  }
  if (containsAnyTerm(rawLower, latinLower, ['chai', 'tea', 'stall', 'चाय'])) {
    return 'Chai stall';
  }
  if (/block\s*b|b\s*block/i.test(latinLower)) return 'Block B';
  if (containsAnyTerm(rawLower, latinLower, ['dairy', 'milk', 'doodh', 'डेयरी', 'दूध'])) {
    return 'Dairy';
  }
  if (containsAnyTerm(rawLower, latinLower, ['tailor', 'darzi', 'दर्जी'])) {
    return 'Tailor';
  }
  return undefined;
}

export function matchCustomer(
  query: string | undefined,
  labelHint: string | undefined,
  customers: Customer[]
): { matches: Customer[]; exactByHint: Customer | null } {
  if (!query) return { matches: [], exactByHint: null };
  const q = transliterateIndicToLatin(query).toLowerCase().trim();
  const matches = customers.filter((c) => {
    const cname = transliterateIndicToLatin(c.name).toLowerCase();
    return cname === q || cname.includes(q) || q.includes(cname);
  });

  if (matches.length > 1 && labelHint) {
    const hintLower = labelHint.toLowerCase();
    const narrowed = matches.filter((c) =>
      (c.label ?? '').toLowerCase().includes(hintLower.split(' ')[0])
    );
    if (narrowed.length === 1) {
      return { matches: narrowed, exactByHint: narrowed[0] };
    }
  }

  return { matches, exactByHint: matches.length === 1 ? matches[0] : null };
}

function extractCustomerQuery(
  latinLower: string,
  customers: Customer[]
): string | undefined {
  const latinTokens = latinLower
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  // 1. Check known customer names directly against transliterated tokens
  for (const c of customers) {
    const cname = transliterateIndicToLatin(c.name).toLowerCase();
    if (latinTokens.includes(cname)) {
      return c.name;
    }
  }

  // 2. Fallback: look for "<Name> ne/ka/ko/ke/ki/bhai/ji" pattern
  const neMatch =
    /^([a-z]{2,20})\s+(?:ne|ka|ko|ki|ke|bhai|ji)\b/i.exec(latinLower.trim());
  if (neMatch) {
    const candidate = neMatch[1].trim();
    if (!STOP_WORDS.has(candidate.toLowerCase())) {
      return candidate.charAt(0).toUpperCase() + candidate.slice(1);
    }
  }

  // Also scan any token followed by ne/ka/ko/ki
  for (let i = 0; i < latinTokens.length - 1; i++) {
    const tok = latinTokens[i];
    const next = latinTokens[i + 1];
    if (
      ['ne', 'ka', 'ko', 'ki', 'ke'].includes(next) &&
      tok.length >= 3 &&
      !STOP_WORDS.has(tok) &&
      !/^\d+$/.test(tok)
    ) {
      return tok.charAt(0).toUpperCase() + tok.slice(1);
    }
  }

  // 3. First non-stopword alpha token in the first 3 words
  for (const w of latinTokens.slice(0, 3)) {
    if (
      w.length >= 3 &&
      !STOP_WORDS.has(w) &&
      !/^\d+$/.test(w) &&
      !/^(actually|credit|sale|paid|balance|total|remind|message|whatsapp|today|hisab|summary)$/i.test(
        w
      )
    ) {
      return w.charAt(0).toUpperCase() + w.slice(1);
    }
  }

  return undefined;
}

export function parseVoiceTranscript(
  rawText: string,
  customers: Customer[],
  hasActivePrompt: boolean
): ParsedCommand {
  const cleaned = normalizeUnicodeDigits(rawText).trim();
  const rawLower = cleaned.toLowerCase();
  const latinLower = transliterateIndicToLatin(cleaned).toLowerCase();

  const numbers = extractNumbersInOrder(cleaned);
  const labelHint = detectLabelHint(rawLower, latinLower);
  const paymentMode = detectPaymentMode(rawLower, latinLower);

  // If waiting on a follow-up answer, check conversational replies first
  if (hasActivePrompt) {
    if (
      containsAnyTerm(rawLower, latinLower, [
        'advance', 'एडवांस', 'अडवांस', 'அட்வான்ஸ்', 'অ্যাডভান্স', 'आगाऊ',
      ])
    ) {
      return { intent: 'choose_advance', rawText };
    }
    if (
      containsAnyTerm(rawLower, latinLower, [
        'galat', 'wrong', 'mistake', 'गलत', 'error', 'nahi', 'cancel',
      ]) &&
      !containsAnyTerm(rawLower, latinLower, ['haan', 'han', 'ha', 'हाँ', 'हां'])
    ) {
      return { intent: 'choose_error', rawText };
    }
    if (
      containsAnyTerm(rawLower, latinLower, [
        'haan', 'han', 'ha', 'yes', 'ok', 'okay', 'theek', 'thik', 'kardo', 'kar do',
        'kar doon', 'bhej do', 'bhejo', 'save', 'sahi', 'ji',
        'हाँ', 'हां', 'जी', 'ठीक', 'भेज दो', 'कर दो', 'ஆம்', 'சரி', 'হ্যাঁ', 'हो', 'होय',
      ])
    ) {
      return { intent: 'confirm_yes', rawText };
    }
    if (
      containsAnyTerm(rawLower, latinLower, [
        'nahi', 'na', 'no', 'mat', 'ruko', 'cancel', 'नहीं', 'मत', 'रहो', 'இல்லை', 'না', 'नाही',
      ])
    ) {
      return { intent: 'confirm_no', rawText };
    }
    if (labelHint) {
      return { intent: 'disambiguate_label', labelHint, rawText };
    }
  }

  // Undo: "Ruko" or "Cancel"
  if (
    containsAnyTerm(rawLower, latinLower, [
      'ruko', 'cancel', 'undo', 'wapas', 'वापस', 'रुको', 'कैंसल', 'ரத்து', 'বাতিল', 'रद्द',
    ])
  ) {
    return { intent: 'undo', rawText };
  }

  // Daily Summary: "Aaj ka hisaab batao"
  if (
    containsAnyTerm(rawLower, latinLower, [
      'hisab', 'hisaab', 'summary', 'aaj ka', 'today', 'report', 'kamai',
      'total sale', 'हिसाब', 'आज', 'कमाई', 'இன்று', 'கணக்கு', 'আজকের', 'হিসাব', 'हिशोब',
    ]) &&
    !containsAnyTerm(rawLower, latinLower, ['baki', 'baaki', 'pending', 'बाकी', 'பாக்கி', 'বাকি'])
  ) {
    return { intent: 'daily_summary', rawText };
  }

  const customerQuery = extractCustomerQuery(latinLower, customers);

  // Correction: "Actually, payment 250 tha."
  if (
    containsAnyTerm(rawLower, latinLower, [
      'actually', 'galat', 'galti', 'change', 'correct', 'correction', 'badal',
      'edit', 'tha', 'था', 'गलत', 'सुधार', 'बदल',
    ])
  ) {
    return {
      intent: 'correction',
      customerQuery,
      labelHint,
      amount: numbers[0],
      rawText,
    };
  }

  // Reminder: "Ramesh ko yaad dilao"
  if (
    containsAnyTerm(rawLower, latinLower, [
      'yaad', 'dilao', 'dila', 'remind', 'reminder', 'whatsapp', 'message',
      'bhej', 'याद', 'दिलाओ', 'मैसेज', 'நினைவூட்டல்', 'মনে', 'आठवण',
    ])
  ) {
    return {
      intent: 'reminder',
      customerQuery,
      labelHint,
      rawText,
    };
  }

  // Balance query: "Ramesh ka total kitna baaki hai?"
  if (
    containsAnyTerm(rawLower, latinLower, [
      'kitna', 'baki', 'baaki', 'pending', 'balance', 'bakaya', 'hisab',
      'कितना', 'बाकी', 'बकाया', 'பாக்கி', 'எவ்வளவு', 'বাকি', 'কত', 'किती',
    ]) &&
    numbers.length === 0
  ) {
    return {
      intent: 'balance_query',
      customerQuery,
      labelHint,
      rawText,
    };
  }

  // Credit sale vs Repayment
  const hasSaleKeywords = containsAnyTerm(rawLower, latinLower, [
    'saman', 'saaman', 'liya', 'liye', 'kharida', 'khareeda', 'udhar', 'udhaar',
    'bill', 'goods', 'items', 'item', 'sauda', 'सामान', 'लिया', 'उधार', 'खरीदा',
    'வாங்கினார்', 'নিয়েছে', 'घेतले',
  ]);
  const hasRepaymentKeywords = containsAnyTerm(rawLower, latinLower, [
    'diya', 'diye', 'de diye', 'jama', 'chuka', 'wapas', 'bheja', 'paid',
    'payment', 'received', 'mila', 'दिया', 'दिए', 'जमा', 'चुका', 'पेमेंट',
    'கொடுத்தார்', 'দিয়েছে', 'দিয়েছে', 'दिले',
  ]);

  if (hasSaleKeywords || numbers.length >= 2) {
    const total = numbers[0];
    const paid = numbers.length >= 2 ? numbers[1] : 0;
    return {
      intent: 'credit_sale',
      customerQuery,
      labelHint,
      amount: total,
      paidAmount: paid,
      paymentMode: paid > 0 ? (paymentMode === 'None' ? 'Cash' : paymentMode) : 'None',
      rawText,
    };
  }

  if (hasRepaymentKeywords) {
    return {
      intent: 'repayment',
      customerQuery,
      labelHint,
      amount: numbers[0],
      paymentMode: paymentMode === 'None' ? 'Cash' : paymentMode,
      rawText,
    };
  }

  if (customerQuery && numbers.length === 1) {
    if (containsAnyTerm(rawLower, latinLower, ['ka', 'ki', 'का', 'की', 'के'])) {
      return {
        intent: 'credit_sale',
        customerQuery,
        labelHint,
        amount: numbers[0],
        paidAmount: 0,
        paymentMode: 'None',
        rawText,
      };
    }
    return {
      intent: 'repayment',
      customerQuery,
      labelHint,
      amount: numbers[0],
      paymentMode: paymentMode === 'None' ? 'Cash' : paymentMode,
      rawText,
    };
  }

  if (hasActivePrompt && numbers.length >= 1) {
    return {
      intent: 'repayment',
      amount: numbers[0],
      rawText,
    };
  }

  return {
    intent: 'unknown' as VoiceIntent,
    customerQuery,
    labelHint,
    amount: numbers[0],
    rawText,
  };
}

/**
 * Generates short (<15 words) confirmations in the selected owner language.
 */
export const VOICE_TEXTS = {
  lowConfidence(lang: Language): string {
    switch (lang) {
      case 'hindi':
        return 'दोबारा बोलें, आवाज़ साफ़ नहीं आई।';
      case 'tamil':
        return 'மீண்டும் சொல்லுங்கள், குரல் தெளிவாக இல்லை.';
      case 'bengali':
        return 'আবার বলুন, কথা পরিষ্কার শোনা যায়নি।';
      case 'marathi':
        return 'पुन्हा बोला, आवाज स्पष्ट आला नाही.';
      default:
        return 'Dobara bolein, awaaz saaf nahi aayi.';
    }
  },
  unknownCommand(lang: Language): string {
    switch (lang) {
      case 'hindi':
        return 'समझ नहीं आया। ग्राहक का नाम और रकम बोलें।';
      case 'tamil':
        return 'புரியவில்லை. வாடிக்கையாளர் பெயர் மற்றும் தொகை சொல்லுங்கள்.';
      case 'bengali':
        return 'বোঝা যায়নি। কাস্টমারের নাম ও টাকা বলুন।';
      case 'marathi':
        return 'समजले नाही. ग्राहकाचे नाव आणि रक्कम बोला.';
      default:
        return 'Samajh nahi aaya. Customer ka naam aur rakam bolein.';
    }
  },
  creditSaleSaved(
    lang: Language,
    name: string,
    pendingAdded: number,
    totalPending: number
  ): string {
    switch (lang) {
      case 'hindi':
        return pendingAdded > 0
          ? `${name} के नाम ₹${pendingAdded} बाकी लिखा। कुल ₹${totalPending}।`
          : `${name} का पूरा पेमेंट जमा हो गया।`;
      case 'tamil':
        return `${name} கணக்கில் ₹${pendingAdded} பாக்கி சேர்த்தது. மொத்தம் ₹${totalPending}.`;
      case 'bengali':
        return `${name}-এর নামে ₹${pendingAdded} বাকি লেখা হলো। মোট ₹${totalPending}।`;
      case 'marathi':
        return `${name} यांच्या नावे ₹${pendingAdded} बाकी लिहिले. एकूण ₹${totalPending}.`;
      default:
        return pendingAdded > 0
          ? `${name} ke naam ₹${pendingAdded} baaki likh diya.`
          : `${name} ka poora payment jama ho gaya.`;
    }
  },
  repaymentSaved(lang: Language, name: string, paid: number, newPending: number): string {
    switch (lang) {
      case 'hindi':
        return `${name} से ₹${paid} जमा। अब ₹${newPending} बाकी।`;
      case 'tamil':
        return `${name} ₹${paid} கொடுத்தார். மீதி பாக்கி ₹${newPending}.`;
      case 'bengali':
        return `${name} ₹${paid} দিয়েছেন। এখন বাকি ₹${newPending}।`;
      case 'marathi':
        return `${name} कडून ₹${paid} जमा. आता ₹${newPending} बाकी.`;
      default:
        return `${name} se ₹${paid} jama. Naya baaki ₹${newPending}.`;
    }
  },
  balanceReply(lang: Language, name: string, pending: number, advance: number): string {
    if (advance > 0 && pending === 0) {
      switch (lang) {
        case 'hindi':
          return `${name} का कोई बाकी नहीं, ₹${advance} एडवांस जमा है।`;
        case 'tamil':
          return `${name} பாக்கி இல்லை, ₹${advance} அட்வான்ஸ் உள்ளது.`;
        case 'bengali':
          return `${name}-এর বাকি নেই, ₹${advance} অ্যাডভান্স আছে।`;
        case 'marathi':
          return `${name} बाकी नाही, ₹${advance} आगाऊ जमा आहे.`;
        default:
          return `${name} ka baaki zero hai, ₹${advance} advance jama hai.`;
      }
    }
    switch (lang) {
      case 'hindi':
        return `${name} का कुल ₹${pending} बाकी है।`;
      case 'tamil':
        return `${name} மொத்த பாக்கி ₹${pending} உள்ளது.`;
      case 'bengali':
        return `${name}-এর মোট ₹${pending} বাকি আছে।`;
      case 'marathi':
        return `${name} यांचे एकूण ₹${pending} बाकी आहेत.`;
      default:
        return `${name} ka total ₹${pending} baaki hai.`;
    }
  },
  askDisambiguateRamesh(lang: Language, name: string): string {
    switch (lang) {
      case 'hindi':
        return `दो ${name} हैं। कौन सा, गली वाला या दुकान वाला?`;
      case 'tamil':
        return `இரண்டு ${name} உள்ளனர். தெரு கடை அல்லது பெரிய கடை?`;
      case 'bengali':
        return `দুজন ${name} আছেন। গলির না দোকানের?`;
      case 'marathi':
        return `दोन ${name} आहेत. कोणता, गल्लीतला की दुकानातला?`;
      default:
        return `Do ${name} hain. Kaun sa, gali wala ya dukaan wala?`;
    }
  },
  askOverpayment(lang: Language, name: string, pending: number, excess: number): string {
    switch (lang) {
      case 'hindi':
        return `${name} का सिर्फ ₹${pending} बाकी है। ₹${excess} एडवांस लिखूं, या गलत था?`;
      case 'tamil':
        return `${name} பாக்கி ₹${pending} மட்டுமே. ₹${excess} அட்வான்ஸ் எழுதவா?`;
      case 'bengali':
        return `${name}-এর শুধু ₹${pending} বাকি। ₹${excess} অ্যাডভান্স লিখব?`;
      case 'marathi':
        return `${name} यांचे फक्त ₹${pending} बाकी. ₹${excess} आगाऊ लिहू का?`;
      default:
        return `${name} ka sirf ₹${pending} baaki hai. Baaki ₹${excess} advance likhun, ya amount galat tha?`;
    }
  },
  askCorrection(lang: Language, orig: number, next: number): string {
    switch (lang) {
      case 'hindi':
        return `₹${orig} को ₹${next} कर दूँ?`;
      case 'tamil':
        return `₹${orig}-ஐ ₹${next} ஆக மாற்றவா?`;
      case 'bengali':
        return `₹${orig}-কে ₹${next} করে দেব?`;
      case 'marathi':
        return `₹${orig} चे ₹${next} करू का?`;
      default:
        return `₹${orig} ko ₹${next} kar doon?`;
    }
  },
  correctionSaved(lang: Language, name: string, newAmt: number, newPending: number): string {
    switch (lang) {
      case 'hindi':
        return `सुधार सेव। ${name} का नया बाकी ₹${newPending}।`;
      case 'tamil':
        return `₹${newAmt} மாற்றப்பட்டது. ${name} பாக்கி ₹${newPending}.`;
      case 'bengali':
        return `সংশোধন সেভ। ${name}-এর বাকি ₹${newPending}।`;
      case 'marathi':
        return `दुरुस्ती सेव्ह. ${name} बाकी ₹${newPending}.`;
      default:
        return `₹${newAmt} update ho gaya. ${name} ka baaki ₹${newPending}.`;
    }
  },
  undoSaved(lang: Language, txId: string, name: string): string {
    switch (lang) {
      case 'hindi':
        return `${name} की एंट्री ${txId} रद्द कर दी गई।`;
      case 'tamil':
        return `${name} பதிவு ${txId} ரத்து செய்யப்பட்டது.`;
      case 'bengali':
        return `${name}-এর এন্ট্রি ${txId} বাতিল করা হয়েছে।`;
      case 'marathi':
        return `${name} यांची नोंद ${txId} रद्द केली.`;
      default:
        return `${name} ki entry ${txId} cancel kar di.`;
    }
  },
  dailySummaryReply(
    lang: Language,
    sales: number,
    collected: number,
    topName: string | null,
    topAmt: number
  ): string {
    switch (lang) {
      case 'hindi':
        return topName
          ? `आज बिक्री ₹${sales}, वसूली ₹${collected}। सबसे ज्यादा ${topName} ₹${topAmt}।`
          : `आज बिक्री ₹${sales}, वसूली ₹${collected} हुई।`;
      case 'tamil':
        return topName
          ? `இன்று விற்பனை ₹${sales}, வசூல் ₹${collected}. அதிகம் ${topName} ₹${topAmt}.`
          : `இன்று விற்பனை ₹${sales}, வசூல் ₹${collected}.`;
      case 'bengali':
        return topName
          ? `আজ বিক্রি ₹${sales}, আদায় ₹${collected}। বেশি বাকি ${topName} ₹${topAmt}।`
          : `আজ বিক্রি ₹${sales}, আদায় ₹${collected}।`;
      case 'marathi':
        return topName
          ? `आज विक्री ₹${sales}, वसुली ₹${collected}. सर्वाधिक ${topName} ₹${topAmt}.`
          : `आज विक्री ₹${sales}, वसुली ₹${collected}.`;
      default:
        return topName
          ? `Aaj ₹${sales} bikri, ₹${collected} jama. Sabse zyada ${topName} ₹${topAmt}.`
          : `Aaj ₹${sales} bikri aur ₹${collected} jama hua.`;
    }
  },
  askHighAmount(lang: Language, name: string, amount: number): string {
    switch (lang) {
      case 'hindi':
        return `बड़ी रकम: ${name} के ₹${amount} लिख दूँ? हाँ बोलें।`;
      case 'tamil':
        return `பெரிய தொகை: ${name} ₹${amount} பதிவு செய்யவா?`;
      case 'bengali':
        return `বড় অঙ্ক: ${name}-এর ₹${amount} লিখব কি?`;
      case 'marathi':
        return `मोठी रक्कम: ${name} चे ₹${amount} लिहू का?`;
      default:
        return `Badi rakam hai: ${name} ke ₹${amount} likh doon? Haan bolein.`;
    }
  },
  askUnknownCustomer(lang: Language, name: string): string {
    switch (lang) {
      case 'hindi':
        return `${name} नया ग्राहक है? नाम सेव कर दूँ?`;
      case 'tamil':
        return `${name} புதிய வாடிக்கையாளரா? சேமிக்கவா?`;
      case 'bengali':
        return `${name} কি নতুন কাস্টমার? নাম সেভ করব?`;
      case 'marathi':
        return `${name} नवीन ग्राहक आहे का? नाव सेव्ह करू?`;
      default:
        return `Naya customer ${name} hai? Naam save kar doon?`;
    }
  },
  askReminderConfirm(lang: Language, name: string, pending: number): string {
    switch (lang) {
      case 'hindi':
        return `${name} को ₹${pending} का WhatsApp रिमाइंडर भेज दूँ?`;
      case 'tamil':
        return `${name}-க்கு ₹${pending} WhatsApp நினைவூட்டல் அனுப்பவா?`;
      case 'bengali':
        return `${name}-কে ₹${pending} WhatsApp রিমাইন্ডার পাঠাব?`;
      case 'marathi':
        return `${name} ला ₹${pending} चे WhatsApp रिमाइंडर पाठवू का?`;
      default:
        return `${name} ko ₹${pending} ka WhatsApp reminder bhej doon?`;
    }
  },
  reminderSent(lang: Language, name: string): string {
    switch (lang) {
      case 'hindi':
        return `${name} को WhatsApp रिमाइंडर भेज दिया।`;
      case 'tamil':
        return `${name}-க்கு WhatsApp நினைவூட்டல் அனுப்பப்பட்டது.`;
      case 'bengali':
        return `${name}-কে WhatsApp রিমাইন্ডার পাঠানো হয়েছে।`;
      case 'marathi':
        return `${name} ला WhatsApp रिमाइंडर पाठवले.`;
      default:
        return `${name} ko WhatsApp reminder bhej diya.`;
    }
  },
  buildWhatsappDraft(lang: Language, name: string, pending: number): string {
    switch (lang) {
      case 'hindi':
        return `नमस्ते ${name} जी, किराना दुकान से आपका ₹${pending} बकाया है। कृपया सुविधा अनुसार भुगतान करें। धन्यवाद!`;
      case 'tamil':
        return `வணக்கம் ${name}, எங்கள் கடையின் பாக்கி ₹${pending} உள்ளது. வசதியான போது செலுத்தவும். நன்றி!`;
      case 'bengali':
        return `নমস্কার ${name}, দোকানের খাতায় আপনার ₹${pending} বাকি আছে। সুবিধামতো পরিশোধ করলে ভালো হয়। ধন্যবাদ!`;
      case 'marathi':
        return `नमस्कार ${name}, किराणा दुकानाचे ₹${pending} बाकी आहेत. कृपया सोयीनुसार जमा करावे. धन्यवाद!`;
      default:
        return `Namaste ${name} ji, aapka kirana khata mein ₹${pending} baaki hai. Kripya suvidha anusar UPI ya cash jama kar dein. Dhanyavaad!`;
    }
  },
};
