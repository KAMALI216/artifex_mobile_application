/**
 * Intelligent Voice-to-Text Formatting Engine for Artifex Mobile.
 * Automatically converts raw voice recordings into properly formatted text:
 * - Capitalizes start of sentences and proper craft nouns (e.g. Dhokra, Terracotta, Kalamkari).
 * - Adds commas before connecting clauses and in list enumerations.
 * - Adds sentence-terminating punctuation (full stops for English/Tamil, danda for Hindi).
 * - Supports English, Tamil, Hindi, and regional Indic languages.
 * - Preserves craft terminology, dimensions, weights, and numbers.
 */

export const CRAFT_TERMS: string[] = [
  'Dhokra',
  'Terracotta',
  'Kalamkari',
  'Channapatna',
  'Madhubani',
  'Pattachitra',
  'Banarasi',
  'Chanderi',
  'Tussar',
  'Ikat',
  'Chikankari',
  'Bidri',
  'Warli',
  'Ajrakh',
  'Phulkari',
  'Paithani',
  'Korvai',
  'Kansa',
  'Blue Pottery',
  'Lacquer',
  'Bell Metal',
  'Meenakari',
  'Papier-Mache',
  'Mulberry Silk',
  'Sheesham',
  'Hale Mara',
  'Sandstone',
  'Makrana',
  'Zari',
  'Kantha',
  'Batik',
  'Kanchipuram',
  'Pochampally',
  'Kullu',
  'Kathputli',
  'Tanjore',
  'Mysore',
  'Kashmiri',
];

const EN_CLAUSE_CONJUNCTIONS = ['and', 'but', 'so', 'because', 'although', 'whereas', 'while'];

const HI_SENTENCE_ENDERS = [
  /(\bहै\b)(?!\s*[,।.\?!])/g,
  /(\bहूँ\b)(?!\s*[,।.\?!])/g,
  /(\bहैं\b)(?!\s*[,।.\?!])/g,
  /(\bथा\b)(?!\s*[,।.\?!])/g,
  /(\bथी\b)(?!\s*[,।.\?!])/g,
  /(\bथे\b)(?!\s*[,।.\?!])/g,
  /(\bगया\b)(?!\s*[,।.\?!])/g,
  /(\bगई\b)(?!\s*[,।.\?!])/g,
  /(\bगए\b)(?!\s*[,।.\?!])/g,
  /(\bबनाया\b)(?!\s*[,।.\?!])/g,
  /(\bबनाई\b)(?!\s*[,।.\?!])/g,
  /(\bबनाए\b)(?!\s*[,।.\?!])/g,
  /(\bसकते हैं\b)(?!\s*[,।.\?!])/g,
  /(\bसकती है\b)(?!\s*[,।.\?!])/g,
  /(\bदीजिए\b)(?!\s*[,।.\?!])/g,
  /(\bकीजिए\b)(?!\s*[,।.\?!])/g,
  /(\bहोता है\b)(?!\s*[,।.\?!])/g,
  /(\bहोती है\b)(?!\s*[,।.\?!])/g,
  /(\bरखा है\b)(?!\s*[,।.\?!])/g,
  /(\bकिया है\b)(?!\s*[,।.\?!])/g,
];

const TA_SENTENCE_ENDERS = [
  /(\bசெய்யப்பட்டுள்ளது\b)(?!\s*[,.\?!])/g,
  /(\bஉள்ளது\b)(?!\s*[,.\?!])/g,
  /(\bஉள்ளன\b)(?!\s*[,.\?!])/g,
  /(\bஆகும்\b)(?!\s*[,.\?!])/g,
  /(\bஉருவானது\b)(?!\s*[,.\?!])/g,
  /(\bபயன்படுத்தப்பட்டுள்ளது\b)(?!\s*[,.\?!])/g,
  /(\bநெய்யப்பட்டது\b)(?!\s*[,.\?!])/g,
  /(\bசெதுக்கப்பட்டுள்ளது\b)(?!\s*[,.\?!])/g,
  /(\bதயாரிக்கப்பட்டது\b)(?!\s*[,.\?!])/g,
  /(\bபொருந்தும்\b)(?!\s*[,.\?!])/g,
  /(\bஅமைந்துள்ளது\b)(?!\s*[,.\?!])/g,
  /(\bவடிவமைக்கப்பட்டது\b)(?!\s*[,.\?!])/g,
];

/**
 * Intelligent formatter that cleans up raw speech recognition text
 * into readable, properly punctuated, and capitalized sentences.
 */
export function formatIntelligentTranscript(rawText: string, language = 'en'): string {
  if (!rawText || !rawText.trim()) return '';

  let text = rawText.trim().replace(/\s+/g, ' ');
  const lang = (language || 'en').trim().toLowerCase();

  if (lang.startsWith('ta')) {
    return formatTamil(text);
  } else if (lang.startsWith('hi')) {
    return formatHindi(text);
  } else if (['te', 'kn', 'ml', 'mr', 'bn', 'gu', 'pa'].includes(lang)) {
    return formatOtherIndic(text, lang);
  } else {
    return formatEnglish(text);
  }
}

function formatEnglish(text: string): string {
  // 1. Capitalize craft terminology
  for (const term of CRAFT_TERMS) {
    const regex = new RegExp(`\\b${term}\\b`, 'gi');
    text = text.replace(regex, term);
  }

  // 2. Add comma before conjunctions if preceded by 4+ words without punctuation
  const words = text.split(' ');
  const formatted: string[] = [];
  let wordsSincePunct = 0;

  for (const w of words) {
    const clean = w.toLowerCase().replace(/[.,;:?!]/g, '');
    if (EN_CLAUSE_CONJUNCTIONS.includes(clean) && wordsSincePunct >= 4) {
      if (formatted.length > 0 && !/[.,!?;:]$/.test(formatted[formatted.length - 1])) {
        formatted[formatted.length - 1] = formatted[formatted.length - 1] + ',';
      }
      wordsSincePunct = 0;
    }

    formatted.push(w);
    if (/[.,!?;:]$/.test(w)) {
      wordsSincePunct = 0;
    } else {
      wordsSincePunct++;
    }
  }

  text = formatted.join(' ');

  // 3. Sentence capitalization (first word and words following .!?)
  text = text.replace(/^[a-z]/, (m) => m.toUpperCase());
  text = text.replace(/([.!?]\s+)([a-z])/g, (_, punct, letter) => `${punct}${letter.toUpperCase()}`);

  // 4. Ensure final terminal punctuation
  if (!/[.!?।]$/.test(text)) {
    text = text + '.';
  }

  return text;
}

function formatHindi(text: string): string {
  // 1. Add danda (।) after sentence enders
  for (const regex of HI_SENTENCE_ENDERS) {
    text = text.replace(regex, '$1।');
  }

  // 2. Add comma after list transitions
  text = text.replace(/\b(जैसे|उदाहरण के लिए)\b(?!\s*[,])/g, '$1,');

  // 3. Clean up duplicate punctuation and spacing
  text = text.replace(/[।.]+/g, '।');
  text = text.replace(/,+/g, ',');
  text = text.replace(/\s+([।,])/g, '$1');
  text = text.replace(/([।,])([^\s])/g, '$1 $2');

  text = text.trim();
  if (text && !/[।.\?!]$/.test(text)) {
    text = text + '।';
  }

  return text;
}

function formatTamil(text: string): string {
  // 1. Add period (.) after sentence enders
  for (const regex of TA_SENTENCE_ENDERS) {
    text = text.replace(regex, '$1.');
  }

  // 2. Clean up duplicate punctuation and spacing
  text = text.replace(/\.+/g, '.');
  text = text.replace(/,+/g, ',');
  text = text.replace(/\s+([.,])/g, '$1');
  text = text.replace(/([.,])([^\s])/g, '$1 $2');

  text = text.trim();
  if (text && !/[.!\?]$/.test(text)) {
    text = text + '.';
  }

  return text;
}

function formatOtherIndic(text: string, lang: string): string {
  text = text.trim();
  const terminator = ['hi', 'bn', 'mr'].includes(lang) ? '।' : '.';
  if (text && !/[.।!\?]$/.test(text)) {
    text = text + terminator;
  }
  return text;
}
