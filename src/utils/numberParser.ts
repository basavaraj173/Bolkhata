import { transliterateIndicToLatin } from './indicTransliterate';

// Converts Hindi, Hinglish, English, Tamil, Bengali, Marathi spoken numbers & Devanagari digits into numbers

const DEVANAGARI_DIGITS: Record<string, string> = {
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
  '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
};

const BENGALI_DIGITS: Record<string, string> = {
  '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4',
  '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9',
};

const TAMIL_DIGITS: Record<string, string> = {
  '௦': '0', '௧': '1', '௨': '2', '௩': '3', '௪': '4',
  '௫': '5', '௬': '6', '௭': '7', '௮': '8', '௯': '9',
};

export function normalizeUnicodeDigits(input: string): string {
  return input
    .replace(/[०-९]/g, (d) => DEVANAGARI_DIGITS[d] ?? d)
    .replace(/[০-৯]/g, (d) => BENGALI_DIGITS[d] ?? d)
    .replace(/[௦-௯]/g, (d) => TAMIL_DIGITS[d] ?? d);
}

const SPECIAL_MULTI_PHRASES: Array<[RegExp, number]> = [
  [/\b(dedh|derh|ded)\s*(sau|so)\b/gi, 150],
  [/\b(dhai|dhaai)\s*(sau|so)\b/gi, 250],
  [/\b(dedh|derh|ded)\s*(hazaar|hazar|hajaar)\b/gi, 1500],
  [/\b(dhai|dhaai)\s*(hazaar|hazar|hajaar)\b/gi, 2500],
  [/\b(sadhe|saade|sadha)\s*(ek)\s*(sau|so)\b/gi, 150],
  [/\b(sadhe|saade|sadha)\s*(do)\s*(sau|so)\b/gi, 250],
  [/\b(sadhe|saade|sadha)\s*(teen|tin)\s*(sau|so)\b/gi, 350],
  [/\b(sadhe|saade|sadha)\s*(char|chaar)\s*(sau|so)\b/gi, 450],
  [/\b(sadhe|saade|sadha)\s*(paanch|panch)\s*(sau|so)\b/gi, 550],
  [/\b(sadhe|saade|sadha)\s*(teen|tin)\s*(hazaar|hazar)\b/gi, 3500],
  [/\b(sadhe|saade|sadha)\s*(do)\s*(hazaar|hazar)\b/gi, 2500],
  [/\b(two)\s*(fifty)\b/gi, 250],
  [/\b(three)\s*(fifty)\b/gi, 350],
  [/\b(four)\s*(fifty)\b/gi, 450],
  [/\b(five)\s*(fifty)\b/gi, 550],
  [/\b(one)\s*(fifty)\b/gi, 150],
  [/\b(six)\s*(fifty)\b/gi, 650],
  [/\b(seven)\s*(fifty)\b/gi, 750],
  [/\b(eight)\s*(fifty)\b/gi, 850],
  [/\b(nine)\s*(fifty)\b/gi, 950],
  [/\b(two)\s*(twenty)\b/gi, 220],
  [/\b(two)\s*(thirty)\b/gi, 230],
  [/\b(three)\s*(twenty)\b/gi, 320],
  [/\b(one)\s*(twenty)\b/gi, 120],
];

const COMPOUND_HUNDRED_WORDS: Record<string, number> = {
  // Tamil
  nooru: 100,
  nuru: 100,
  'oru nooru': 100,
  irunooru: 200,
  irunuru: 200,
  munnooru: 300,
  naanooru: 400,
  ainooru: 500,
  ainuru: 500,
  aayiram: 1000,
  ayiram: 1000,
  // Bengali
  eksho: 100,
  aksho: 100,
  dusho: 200,
  tinsho: 300,
  charsho: 400,
  panchsho: 500,
  pachsho: 500,
  // Marathi
  shambhar: 100,
  donshe: 200,
  'don she': 200,
  tinshe: 300,
  'tin she': 300,
  charshe: 400,
  'char she': 400,
  pachshe: 500,
  'paach she': 500,
  'panch she': 500,
};

const UNIT_WORDS: Record<string, number> = {
  // English
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  // Hinglish / Hindi (includes transliterated Hindi variants)
  ek: 1, ak: 1, do: 2, teen: 3, tin: 3, char: 4, chaar: 4, paanch: 5, panch: 5,
  chhe: 6, che: 6, chhah: 6, saat: 7, sat: 7, aath: 8, ath: 8, nau: 9, das: 10,
  gyarah: 11, barah: 12, pandrah: 15, bees: 20, bis: 20, pachis: 25, pachees: 25,
  pachchees: 25, tees: 30, tis: 30, chaalis: 40, chalis: 40, pachaas: 50, pachas: 50,
  saath: 60, sath: 60, sattar: 70, assi: 80, assee: 80, nabbe: 90,
  // Tamil
  onnu: 1, oru: 1, rendu: 2, irandu: 2, moonu: 3, naalu: 4, anju: 5, aaru: 6,
  ezhu: 7, ettu: 8, ombathu: 9, patthu: 10, iruvathu: 20, muppathu: 30,
  naappathu: 40, aimbathu: 50,
  // Bengali
  dui: 2, paach: 5, choy: 6, aat: 8, noy: 9, dosh: 10,
  bish: 20, trish: 30, chollish: 40, ponchash: 50,
  // Marathi
  don: 2, saha: 6, daha: 10, vees: 20, pannas: 50,
};

const MULTIPLIER_WORDS: Record<string, number> = {
  hundred: 100,
  sau: 100,
  so: 100,
  thousand: 1000,
  hazaar: 1000,
  hazar: 1000,
  hajaar: 1000,
  hajar: 1000,
  k: 1000,
};

/**
 * Extracts all numeric amounts in order of appearance from mixed-language text.
 * Examples:
 * - "do sau pachaas" => [250]
 * - "दो सौ पचास" => [250]
 * - "Ramesh ne 200 ka saman liya, 50 UPI kiya" => [200, 50]
 * - "रमेश ने 200 का सामान लिया" => [200]
 */
export function extractNumbersInOrder(rawInput: string): number[] {
  const digitsNormalized = normalizeUnicodeDigits(rawInput)
    .replace(/₹|rs\.?|inr/gi, ' ')
    .replace(/(\d),(\d)/g, '$1$2');

  // Convert Indic scripts (Devanagari/Bengali/Tamil) to Latin so number words align cleanly
  let text = transliterateIndicToLatin(digitsNormalized);

  for (const [regex, val] of SPECIAL_MULTI_PHRASES) {
    text = text.replace(regex, ` ${val} `);
  }

  for (const [phrase, val] of Object.entries(COMPOUND_HUNDRED_WORDS)) {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    text = text.replace(new RegExp(`\\b${escaped}\\b`, 'gi'), ` ${val} `);
  }

  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s.]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  const results: number[] = [];
  let current = 0;
  let hasActive = false;

  const flush = () => {
    if (hasActive && current > 0) {
      results.push(current);
    }
    current = 0;
    hasActive = false;
  };

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];

    if (/^\d+(\.\d+)?$/.test(tok)) {
      const num = parseFloat(tok);
      const nextTok = tokens[i + 1];
      if (nextTok && MULTIPLIER_WORDS[nextTok]) {
        const mult = MULTIPLIER_WORDS[nextTok];
        current += num * mult;
        hasActive = true;
        i += 1;
        continue;
      }
      if (hasActive && current >= 100 && num < current) {
        current += num;
      } else {
        flush();
        current = num;
        hasActive = true;
      }
      continue;
    }

    const kMatch = /^(\d+)k$/.exec(tok);
    if (kMatch) {
      flush();
      results.push(parseInt(kMatch[1], 10) * 1000);
      continue;
    }

    if (tok in UNIT_WORDS) {
      const val = UNIT_WORDS[tok];
      if (hasActive) {
        if (current >= 100 && val < 100) {
          current += val;
        } else if (current >= 20 && current < 100 && val < 10) {
          current += val;
        } else {
          flush();
          current = val;
          hasActive = true;
        }
      } else {
        current = val;
        hasActive = true;
      }
      continue;
    }

    if (tok in MULTIPLIER_WORDS) {
      const mult = MULTIPLIER_WORDS[tok];
      if (hasActive) {
        if (current === 0) current = 1;
        const thousandsPart = Math.floor(current / 1000) * 1000;
        const rem = current % 1000;
        if (thousandsPart > 0 && mult === 100 && rem > 0) {
          current = thousandsPart + rem * 100;
        } else if (current > 1000 && mult === 100) {
          current += mult;
        } else {
          current = current * mult;
        }
      } else {
        current = mult;
        hasActive = true;
      }
      continue;
    }

    flush();
  }

  flush();
  return results;
}
