// Sentence splitting and the small facts every rule asks about a sentence.
import nlp from 'compromise';
import { z } from 'zod';

export type Sentence = {
  text: string;
  /** words, lower case, punctuation stripped */
  words: string[];
  /** index of the sentence in its paragraph */
  index: number;
};

// A period between two digits ("Opus 5.5", "3.9%") or after a short abbreviation is not a boundary.
const ABBREVIATIONS = new Set(['mr', 'mrs', 'ms', 'dr', 'st', 'vs', 'etc', 'e.g', 'i.e', 'no', 'approx']);

export function splitSentences(paragraph: string): Sentence[] {
  const out: Sentence[] = [];
  let start = 0;
  const text = paragraph.trim();
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch !== '.' && ch !== '!' && ch !== '?') continue;
    const next = text[i + 1];
    const prev = text[i - 1];
    if (ch === '.' && prev !== undefined && /\d/.test(prev) && next !== undefined && /\d/.test(next)) continue;
    // swallow closing quotes/brackets and repeated punctuation
    let end = i + 1;
    while (end < text.length && /["'”’)\].!?]/.test(text[end] ?? '')) end++;
    if (end < text.length && !/\s/.test(text[end] ?? '')) continue;
    if (ch === '.') {
      const lastWord = text.slice(start, i).split(/\s+/).pop()?.toLowerCase() ?? '';
      if (ABBREVIATIONS.has(lastWord.replace(/[^a-z.]/g, '')) && lastWord.length <= 5 && lastWord !== 'no') continue;
    }
    push(text.slice(start, end));
    start = end;
    i = end - 1;
  }
  if (start < text.length) push(text.slice(start));
  return out;

  function push(raw: string) {
    const s = raw.trim();
    if (!s) return;
    out.push({ text: s, words: wordsOf(s), index: out.length });
  }
}

export function wordsOf(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[“”"]/g, '')
    .replace(/[’]/g, "'")
    .split(/[\s,;:()—–\-/]+/)
    .map((w) => w.replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, ''))
    .filter((w) => w.length > 0);
}

export type Term = { text: string; tags: string[] };

// compromise's json() is untyped: read it through one schema.
const TermsJson = z.array(z.object({ terms: z.array(z.object({ text: z.string(), tags: z.array(z.string()) })) }));

export function termsOf(s: string): Term[] {
  const parsed = TermsJson.safeParse(nlp(s).terms().json());
  if (!parsed.success) return [];
  return parsed.data.flatMap((item) => item.terms.map((t) => ({ text: t.text, tags: t.tags })));
}

/**
 * True when the sentence has a working verb. A participle used as an adjective
 * ("A borrowed ear.") doesn't count.
 */
export function hasVerb(s: string): boolean {
  const terms = termsOf(s);
  for (let i = 0; i < terms.length; i++) {
    const t = terms[i];
    if (!t || !t.tags.includes('Verb')) continue;
    const prev = terms[i - 1];
    const next = terms[i + 1];
    const adjectival =
      prev !== undefined &&
      (prev.tags.includes('Determiner') || prev.tags.includes('Adjective')) &&
      next !== undefined &&
      next.tags.includes('Noun');
    if (!adjectival) return true;
  }
  return false;
}

/** Words people say on their own as a whole sentence: never a fragment. */
const INTERJECTIONS = new Set([
  'okay', 'ok', 'yeah', 'yes', 'yep', 'no', 'nope', 'right', 'cool', 'sure', 'nice', 'wow', 'oh', 'well',
  'so', 'anyway', 'alright', 'thanks', 'hey', 'hi', 'hello', 'great', 'perfect', 'exactly', 'totally',
]);

export function isInterjection(s: Sentence): boolean {
  return s.words.length > 0 && s.words.length <= 3 && s.words.every((w) => INTERJECTIONS.has(w));
}

export function isQuestion(s: Sentence): boolean {
  return /\?["'”’)]*$/.test(s.text);
}
