# BolKhata

**BolKhata** is a mobile-first, voice-first kirana shop ledger web prototype designed for shop owners in India who prefer speaking over typing. Operated one-handed at a busy counter, it supports **Hinglish** (default), **Hindi**, **Tamil**, **Bengali**, and **Marathi**, mixing regional speech with everyday English terms like `payment`, `UPI`, and `cancel`.

> **Demo Notice:** BolKhata uses browser `localStorage` with preloaded sample customers for demonstration purposes only. It is not intended as secure storage for real financial records.

---

## Key Features

- **One-Handed Counter Ergonomics:** Large thumb-accessible mic button, live transcript display (`Live voice` or `Simulated input`), instant confirmation card with bold ₹ figures, and a customer ledger sorted by highest pending balance.
- **Multilingual Voice Recognition & Speech Synthesis:** Uses the browser `SpeechRecognition` and `speechSynthesis` APIs with locale switching (`en-IN`, `hi-IN`, `ta-IN`, `bn-IN`, `mr-IN`) and short (<15 words) spoken confirmations in the owner's selected language.
- **Indic Script Transliteration & Mixed Number Parsing:** Understands Devanagari, Bengali, Tamil, and Latin transcripts as well as mixed spoken numbers (`"do sau pachaas"`, `"dhai sau"`, `"two fifty"`, `"200"`).
- **Append-Only Ledger Integrity:**
  - Unique sequential transaction IDs (`T-0001`, `T-0002`, ...).
  - Corrections and undos never overwrite or delete entries—they append linked records storing the original amount, new amount, timestamp, and reason.
  - Customer balances are always computed dynamically from append-only ledger entries.
  - Per-customer audit history drawer and one-click **CSV Export**.
- **Built-In Safety & Confirmation Guards:**
  - **Low Confidence / Silence Guard:** Never writes from low-confidence transcripts (`< 40%`) or silence; asks the owner to repeat while keeping the mic active.
  - **Duplicate Name Disambiguation:** Preloaded with two customers named `Ramesh` (`Gali wala` and `Dukaan wala`); always asks which one before saving.
  - **Overpayment Protection:** Never creates a negative pending balance; asks whether excess cash should be stored as an `Advance` credit (applied automatically to the next sale) or if the amount was a mistake.
  - **High / Unusual Amount Guard:** Amounts over `₹2,000` (or `> 3×` a customer's average sale) require explicit `"Haan"` confirmation.
  - **Unknown Customer Confirmation:** Prompts before creating a new customer record.
- **Today Summary Tab:** Displays daily sales, credit given, money collected, highest pending customer, and today's entry stream.
- **WhatsApp Payment Reminders:** Drafts a polite localized payment reminder and opens/copies it only after explicit confirmation (`"Haan, bhej do"`).
- **4-Digit PIN Lock & Auto-Lock:** Protects the ledger with a 4-digit PIN (default demo PIN: `1234`) and automatically locks after 2 minutes of inactivity.
- **Simulated Voice Demo Controls:** Includes one-tap simulated voice commands so all workflows can be tested reliably even if browser speech APIs are unavailable.

---

## Supported Voice Flows

| Intent | Example Command | Behavior |
| --- | --- | --- |
| **Credit Sale** | `"Ramesh ne 200 ka saman liya, 50 UPI kiya."` | Records ₹200 sale, ₹50 paid via UPI, ₹150 pending. |
| **Repayment** | `"Ramesh ne 300 rupaye diye."` | Reduces pending balance; offers advance credit if payment exceeds pending. |
| **Balance Query** | `"Ramesh ka total kitna baaki hai?"` | Speaks and displays the customer's current pending or advance balance. |
| **Correction** | `"Actually, payment 250 tha."` | Confirms `"₹300 ko ₹250 kar doon?"` and appends a linked correction entry. |
| **Undo** | `"Ruko"` or `"Cancel"` | Appends a linked undo entry reversing the exact last active transaction by ID. |
| **Daily Summary** | `"Aaj ka hisaab batao."` | Opens the Today tab and speaks sales, collections, and top pending customer. |
| **Reminder** | `"Ramesh ko yaad dilao."` | Drafts a WhatsApp message and dispatches only after `"Haan, bhej do"`. |

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons
- **Voice:** Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition` & `speechSynthesis`)
- **Persistence:** Client-side `localStorage` with preloaded sample seed data

---

## Getting Started

### Prerequisites

- Node.js 18+ (or Bun)
- A browser with Web Speech API support (such as Chrome or Edge on desktop/Android) for live microphone testing

### Installation & Development

```bash
# Install dependencies
npm install

# Start the development server on port 3000
npm run dev
```

Open `http://localhost:3000` in your browser and enter the default demo PIN **`1234`** (configurable in **Settings**).

### Build & Type Check

```bash
# Type-check with TypeScript
npm run lint

# Build production bundle
npm run build
```

---

## Project Structure

```text
├── index.html                        # Entry HTML, metadata, and Google Fonts
├── metadata.json                     # App manifest and microphone permission
├── package.json                      # Scripts and dependencies
├── src/
│   ├── App.tsx                       # Main application, voice state machine, auto-lock timer
│   ├── index.css                     # Tailwind CSS v4 setup and tabular numeral utilities
│   ├── main.tsx                      # React root mount
│   ├── types/
│   │   └── ledger.ts                 # TypeScript interfaces for ledger, intents, and prompts
│   ├── data/
│   │   └── seedData.ts               # Sample customers (including two Ramesh entries) & seed transactions
│   ├── hooks/
│   │   └── useSpeechVoice.ts         # Browser SpeechRecognition & speechSynthesis hook
│   ├── utils/
│   │   ├── indicTransliterate.ts     # Devanagari, Bengali, and Tamil transliteration helpers
│   │   ├── numberParser.ts           # Multilingual spoken number parser
│   │   ├── voiceNlu.ts               # Intent/entity parser and localized voice responses
│   │   └── ledgerEngine.ts           # Append-only balance computation, audit links, and CSV export
│   └── components/
│       ├── VoiceConsole.tsx          # Language tabs, transcript view, prompts, and demo buttons
│       ├── CustomerLedger.tsx        # Pending-sorted customer list and CSV export trigger
│       ├── CustomerHistorySheet.tsx  # Per-customer append-only audit trail drawer
│       ├── TodaySummary.tsx          # Daily sales, collections, credit, and entry stream
│       ├── PinLockScreen.tsx         # 4-digit shop PIN lock screen
│       └── SettingsModal.tsx         # PIN update, manual lock, and demo data reset
```
