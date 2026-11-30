# BolKhata — Voice-First Kirana Credit Ledger

> **Bolo. Likho. Hisaab Pakka.**
> A voice-first, append-only digital kirana ledger supporting **Hinglish, Hindi (हिन्दी), Tamil (தமிழ்), Bengali (বাংলা), and Marathi (मराठी)** with deterministic safety guardrails.

---

## Quick Start for Judges (< 1 Minute)

No `.env` file, API key, or external database is required.

```bash
npm install
npm run dev
```

Open **http://localhost:3000** in your browser and enter the demo PIN:

- **Demo PIN:** `1234`

> **Voice Input Note:** Live microphone recognition uses the browser's `Web Speech API` (`SpeechRecognition`), which works best in **Chrome or Edge** over `http://localhost:3000` or HTTPS. On any browser—or without a microphone—you can test every flow using the built-in **Simulated Voice Demo** buttons on the left panel.

---

## Key Capabilities & Commands to Try

| Flow | Sample Command / Action | What BolKhata Does |
| --- | --- | --- |
| **Mixed Credit Sale + Disambiguation** | `"Ramesh ne 200 ka saman liya, 50 UPI kiya."` | Detects two customers named Ramesh and asks **Gali wala** vs. **Dukaan wala** before saving `₹50 UPI + ₹150 Udhaar`. |
| **Spoken Number Words** | `"Suresh ne do sau pachaas ka saman liya"` | Offline number parser converts `"do sau pachaas"` (and `"dedh sau"`, Indic digits `०-९`, `০-৯`, `௦-௯`) into `₹250`. |
| **Devanagari & 5 Languages** | Switch to `हिन्दी` → `"रमेश ने 200 का सामान लिया"` | Syllabic transliteration (`indicTransliterate.ts`) matches Latin/Indic names seamlessly. |
| **High-Amount Guard** | `"Anita ne 2500 ka saman liya"` | Prompts confirmation whenever an entry exceeds `₹2,000` or `3×` customer average (above `₹500`). |
| **Confidence Gate** | Tap **Low-confidence noise** (`0.31`) | Rejects noisy market speech (`< 0.40` confidence) without modifying accounts. |
| **Corrections & `Ruko` Undo** | `"Actually, payment 250 tha."` → `"Ruko"` | Appends linked `correction` and `undo` entries—never deletes or overwrites rows. |
| **Closing Summary & WhatsApp** | `"Aaj ka hisaab batao"` / `"Ramesh ko yaad dilao"` | Computes live sales, credit, collections, and top pending dues; drafts WhatsApp reminders only sent after `"Haan"`. |
| **Audit Trail & CSV Export** | Click any customer row → **Export CSV** | Opens per-customer append-only history sheet and exports a formula-safe 15-column CSV ledger. |

---

## Scripts

```bash
npm run dev      # Start Vite dev server at http://localhost:3000
npm test         # Run unit tests for NLU, number parser, and append-only ledger
npm run lint     # Run TypeScript type check (tsc --noEmit)
npm run build    # Build production bundle into dist/
npm run preview  # Preview production bundle locally
```

---

## Architecture Overview

- `src/hooks/useSpeechVoice.ts` — Web Speech API capture (`en-IN`, `hi-IN`, `ta-IN`, `bn-IN`, `mr-IN`) and speech synthesis replies.
- `src/utils/indicTransliterate.ts` — Offline syllabic transliteration for Devanagari, Bengali, and Tamil scripts.
- `src/utils/numberParser.ts` — Spoken number phrase and multi-script digit parser.
- `src/utils/voiceNlu.ts` — Deterministic intent extraction and multi-language prompt/response generator.
- `src/utils/ledgerEngine.ts` — Event-sourced append-only transaction resolution (`resolveAppendOnlyLinks()`), balance computation, daily summary, and formula-safe CSV export.
- `src/components/` — `PinLockScreen`, `VoiceConsole`, `CustomerLedger`, `TodaySummary`, `CustomerHistorySheet`, `SettingsModal`.

---

## Prototype Scope

- Data is stored locally in browser `localStorage` with seeded sample kirana customers for immediate testing.
- Use **Lock** or **Settings → Reset Sample Customers & Ledger** anytime to test the 4-digit PIN lock (`2m` idle auto-lock) or reset demo state.
