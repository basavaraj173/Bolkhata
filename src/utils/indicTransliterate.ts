// Lightweight syllabic transliteration for Devanagari (Hindi/Marathi), Bengali, and Tamil
// into normalized lowercase Latin for reliable multilingual NLU and customer matching.

const DEVA_VOWELS: Record<string, string> = {
  'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo',
  'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au',
  'ऑ': 'o', 'ॲ': 'a', 'ऍ': 'e',
};

const DEVA_CONSONANTS: Record<string, string> = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n',
  'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n',
  'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm',
  'य': 'y', 'र': 'r', 'ल': 'l', 'ळ': 'l', 'व': 'v',
  'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h',
  // Nukta forms
  'क़': 'q', 'ख़': 'kh', 'ग़': 'gh', 'ज़': 'z', 'ड़': 'd', 'ढ़': 'dh', 'फ़': 'f',
};

const DEVA_MATRAS: Record<string, string> = {
  'ा': 'a', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo',
  'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au',
  'ॉ': 'o', 'ॅ': 'e',
};

const DEVA_HALANT = '्';
const DEVA_MODIFIERS = new Set(['ं', 'ँ', 'ः', '़']);

function transliterateDevanagariWord(word: string): string {
  // Normalize nukta combinations before mapping
  const chars = Array.from(word);
  let out = '';

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1];

    // Check nukta consonant pair
    const pair = next === '़' ? ch + next : ch;
    const step = next === '़' ? 2 : 1;

    if (DEVA_CONSONANTS[pair] || DEVA_CONSONANTS[ch]) {
      const base = DEVA_CONSONANTS[pair] ?? DEVA_CONSONANTS[ch];
      const afterIdx = i + step;
      const after = chars[afterIdx];

      if (base === 'v' && after === 'ा') {
        // Common Hinglish phonetic "वा" -> "wa" (e.g. वाला -> wala)
        out += 'wa';
        i = afterIdx;
        continue;
      }

      if (after === DEVA_HALANT) {
        out += base;
        i = afterIdx;
        continue;
      }

      if (after && DEVA_MATRAS[after]) {
        out += base + DEVA_MATRAS[after];
        i = afterIdx;
        continue;
      }

      // Inherent 'a' unless at end of word (schwa deletion in Hindi/Marathi)
      const isWordEnd = afterIdx >= chars.length || DEVA_MODIFIERS.has(after);
      out += isWordEnd ? base : base + 'a';
      if (step === 2) i += 1;
      continue;
    }

    if (DEVA_VOWELS[ch]) {
      out += DEVA_VOWELS[ch];
      continue;
    }

    if (ch === 'ं' || ch === 'ँ') {
      // Anusvara at end of word like हाँ -> haan, मैं -> main
      if (i === chars.length - 1) {
        out += 'n';
      } else {
        out += 'n';
      }
      continue;
    }

    if (ch === 'ः') continue;
    if (ch === '।') {
      out += ' ';
      continue;
    }

    out += ch;
  }

  return out;
}

const BENGALI_MAP: Record<string, string> = {
  'অ': 'o', 'আ': 'a', 'ই': 'i', 'ঈ': 'ee', 'উ': 'u', 'ঊ': 'oo', 'এ': 'e', 'ঐ': 'oi', 'ও': 'o', 'ঔ': 'ou',
  'ক': 'k', 'খ': 'kh', 'গ': 'g', 'ঘ': 'gh', 'ঙ': 'n',
  'চ': 'ch', 'ছ': 'chh', 'জ': 'j', 'ঝ': 'jh', 'ঞ': 'n',
  'ট': 't', 'ঠ': 'th', 'ড': 'd', 'ঢ': 'dh', 'ণ': 'n',
  'ত': 't', 'থ': 'th', 'দ': 'd', 'ধ': 'dh', 'ন': 'n',
  'প': 'p', 'ফ': 'ph', 'ব': 'b', 'ভ': 'bh', 'ম': 'm',
  'য': 'j', 'র': 'r', 'ল': 'l', 'শ': 'sh', 'ষ': 'sh', 'স': 's', 'হ': 'h',
  'ড়': 'r', 'ঢ়': 'rh', 'য়': 'y', 'ৎ': 't',
  'া': 'a', 'ি': 'i', 'ী': 'ee', 'ু': 'u', 'ূ': 'oo', 'ে': 'e', 'ৈ': 'oi', 'ো': 'o', 'ৌ': 'ou',
  'ং': 'ng', 'ঃ': 'h', 'ঁ': 'n', '্': '',
};

function transliterateBengaliWord(word: string): string {
  const chars = Array.from(word);
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1];
    const mapped = BENGALI_MAP[ch];
    if (mapped !== undefined) {
      out += mapped;
      const isConsonant = ch >= '\u0995' && ch <= '\u09B9';
      if (isConsonant && next && next !== '্' && !['া','ি','ী','ু','ূ','ে','ৈ','ো','ৌ'].includes(next)) {
        out += 'o';
      }
    } else {
      out += ch;
    }
  }
  return out;
}

const TAMIL_MAP: Record<string, string> = {
  'அ': 'a', 'ஆ': 'aa', 'இ': 'i', 'ஈ': 'ee', 'உ': 'u', 'ஊ': 'oo', 'எ': 'e', 'ஏ': 'ae', 'ஐ': 'ai', 'ஒ': 'o', 'ஓ': 'oo', 'ஔ': 'au',
  'க': 'k', 'ங': 'ng', 'ச': 'ch', 'ஜ': 'j', 'ஞ': 'nj', 'ட': 't', 'ண': 'n', 'த': 'th', 'ந': 'n', 'ன': 'n',
  'ப': 'p', 'ம': 'm', 'ய': 'y', 'ர': 'r', 'ற': 'r', 'ல': 'l', 'ள': 'l', 'ழ': 'zh', 'வ': 'v', 'ஷ': 'sh', 'ஸ': 's', 'ஹ': 'h',
  'ா': 'a', 'ி': 'i', 'ீ': 'ee', 'ு': 'u', 'ூ': 'oo', 'ெ': 'e', 'ே': 'ae', 'ை': 'ai', 'ொ': 'o', 'ோ': 'oo', 'ௌ': 'au', '்': '',
};

function transliterateTamilWord(word: string): string {
  const chars = Array.from(word);
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1];
    const mapped = TAMIL_MAP[ch];
    if (mapped !== undefined) {
      out += mapped;
      const isConsonant = ch >= '\u0B95' && ch <= '\u0BB9';
      if (isConsonant && next && next !== '்' && !['ா','ி','ீ','ு','ூ','ெ','ே','ை','ொ','ோ','ௌ'].includes(next)) {
        out += 'a';
      }
    } else {
      out += ch;
    }
  }
  return out;
}

const PHONETIC_FIXUPS: Array<[RegExp, string]> = [
  [/\bha+n\b/gi, 'haan'],
  [/\bnahin\b/gi, 'nahi'],
  [/\bnaheen\b/gi, 'nahi'],
  [/\brupay\b/gi, 'rupaye'],
  [/\brupai\b/gi, 'rupaye'],
  [/\brupe\b/gi, 'rupaye'],
  [/\brupaye\b/gi, 'rupaye'],
  [/\bsaamaan\b/gi, 'saman'],
  [/\bsamaan\b/gi, 'saman'],
  [/\bbaaki\b/gi, 'baki'],
  [/\bbaakee\b/gi, 'baki'],
  [/\bhisaab\b/gi, 'hisab'],
  [/\bpachaas\b/gi, 'pachas'],
  [/\bdukaan\b/gi, 'dukan'],
  [/\bgalee\b/gi, 'gali'],
  [/\bmina\b/gi, 'meena'],
  [/\baneeta\b/gi, 'anita'],
  [/\bdie\b/gi, 'diye'],
  [/\bdeeye\b/gi, 'diye'],
  [/\bliye\b/gi, 'liya'],
  [/\byaad\b/gi, 'yaad'],
  [/\byad\b/gi, 'yaad'],
  [/\bdilaao\b/gi, 'dilao'],
  [/\byoopiaaee\b/gi, 'upi'],
  [/\byupiaai\b/gi, 'upi'],
  [/\byupeeaai\b/gi, 'upi'],
  [/\bkaish\b/gi, 'cash'],
  [/\bkainsal\b/gi, 'cancel'],
  [/\bekchuali\b/gi, 'actually'],
  [/\bedvaans\b/gi, 'advance'],
  [/\badvaans\b/gi, 'advance'],
];

export function transliterateIndicToLatin(input: string): string {
  const words = input.split(/(\s+)/);
  const converted = words
    .map((part) => {
      if (/^\s+$/.test(part)) return part;
      if (/[\u0900-\u097F]/.test(part)) {
        return transliterateDevanagariWord(part);
      }
      if (/[\u0980-\u09FF]/.test(part)) {
        return transliterateBengaliWord(part);
      }
      if (/[\u0B80-\u0BFF]/.test(part)) {
        return transliterateTamilWord(part);
      }
      return part;
    })
    .join('');

  let normalized = converted.toLowerCase();
  for (const [rx, rep] of PHONETIC_FIXUPS) {
    normalized = normalized.replace(rx, rep);
  }
  return normalized;
}
