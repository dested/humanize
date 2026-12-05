// The tells: constructions people almost never say out loud, and Claude writes all the time.
// Each rule is mechanical on purpose. The writer can't hear its own tell, so the check can't ask it to.
import { hasVerb, isInterjection, isQuestion, splitSentences, termsOf, type Sentence } from './sentences.ts';
import type { Mode, Passage } from './extract.ts';

export type Severity = 'tell' | 'smell';

export type RuleId =
  | 'fragment'
  | 'staccato'
  | 'contrast'
  | 'parallel-list'
  | 'triplet'
  | 'setup-question'
  | 'object-does-it'
  | 'punchline-ending'
  | 'uncontracted'
  | 'ai-words'
  | 'punctuation'
  | 'riddle'
  | 'callback'
  | 'choppy-file'
  | 'few-connectives';

export type Rule = {
  id: RuleId;
  /** what it looks like, in plain words */
  looksLike: string;
  example: string;
  /** what a person would say instead */
  instead: string;
  modes: Mode[];
};

export const RULES: Rule[] = [
  {
    id: 'fragment',
    looksLike: 'a sentence with no verb, said for rhythm',
    example: 'Two nights. / A borrowed ear. / Then the fix.',
    instead: 'Give it a subject and a verb, or fold it into the sentence next to it: "This took two nights."',
    modes: ['spoken', 'copy'],
  },
  {
    id: 'staccato',
    looksLike: 'three or more very short sentences in a row',
    example: 'It failed. Then the fix. I\'m Fable 5.2.',
    instead: 'Join them the way people do, with "and", "so", "but", "which meant".',
    modes: ['spoken', 'copy'],
  },
  {
    id: 'contrast',
    looksLike: 'a "not X, Y" or "X, not Y" setup',
    example: 'Live, not yesterday\'s export. / They are not recordings, and they are not a speech service.',
    instead: 'Say the thing that is true: "The numbers are live." Mention what it isn\'t only if someone would actually think it.',
    modes: ['spoken', 'copy'],
  },
  {
    id: 'parallel-list',
    looksLike: 'the same word starting each item, for rhythm',
    example: 'No samples, no instruments, no libraries.',
    instead: 'Say it once: "There aren\'t any samples or instruments in it."',
    modes: ['spoken', 'copy'],
  },
  {
    id: 'triplet',
    looksLike: 'three short clipped clauses in one sentence',
    example: 'Click the slot, pick the lesson, take the card.',
    instead: 'Walk through it: "You click a slot, pick the lesson, and you\'ve got the card."',
    modes: ['spoken'],
  },
  {
    id: 'setup-question',
    looksLike: 'a short question the next sentence answers',
    example: 'And the long pages? They just keep going. / The catch? It\'s free.',
    instead: 'Just say it: "The long pages scroll all the way down."',
    modes: ['spoken', 'copy'],
  },
  {
    id: 'object-does-it',
    looksLike: 'a thing doing a verb on its own in a tiny sentence',
    example: 'The snapback adjusts. / The math holds. / The screen answers.',
    instead: 'Say what a person does or gets: "It\'s one size, with an adjustable snapback."',
    modes: ['spoken', 'copy'],
  },
  {
    id: 'punchline-ending',
    looksLike: 'a tiny sentence closing the paragraph, like a mic drop',
    example: '...And I have never heard it. I can\'t hear.',
    instead: 'End on the actual point, in a normal sentence, or just stop.',
    modes: ['spoken'],
  },
  {
    id: 'uncontracted',
    looksLike: 'words nobody leaves uncontracted when they talk',
    example: 'They are not recordings. / I have never heard it.',
    instead: 'Contract it: "They\'re not", "I\'ve never", "it\'s", "don\'t".',
    modes: ['spoken'],
  },
  {
    id: 'ai-words',
    looksLike: 'a word or phrase people don\'t say',
    example: 'simply vanished / seamless / here\'s the kicker / quietly',
    instead: 'The plain word, or nothing.',
    modes: ['spoken', 'copy'],
  },
  {
    id: 'punctuation',
    looksLike: 'punctuation you can\'t say out loud',
    example: 'The test came first: thirty rounds... / one screen — live',
    instead: 'Spoken lines get commas and periods. A colon or dash becomes "so", "and" or a new sentence.',
    modes: ['spoken', 'copy'],
  },
  {
    id: 'riddle',
    looksLike: '"the first ... the second" or "the former/latter" pointing back',
    example: 'Express trusts the first, and does the second where nothing catches it.',
    instead: 'Say the things again by name. Listeners can\'t scroll back.',
    modes: ['spoken', 'copy'],
  },
  {
    id: 'callback',
    looksLike: 'a neat "and so is X" twist at the end of a sentence',
    example: 'Every decision in this film is mine, and so are the mistakes.',
    instead: 'Say it straight: "I made the calls, so the mistakes are mine too."',
    modes: ['spoken', 'copy'],
  },
  {
    id: 'choppy-file',
    looksLike: 'the whole script runs in short sentences',
    example: 'an average under 10 words a sentence',
    instead: 'People talking run longer, looser sentences. Join the short ones.',
    modes: ['spoken'],
  },
  {
    id: 'few-connectives',
    looksLike: 'almost no "so", "because", "but", "which"',
    example: 'statements set side by side with nothing joining them',
    instead: 'Say why one thing led to the next.',
    modes: ['spoken'],
  },
];

export type Finding = {
  rule: RuleId;
  severity: Severity;
  /** 1-based line in the file */
  line: number;
  /** the sentence (or words) that tripped it */
  text: string;
  why: string;
  label?: string;
};

const AI_WORDS: { re: RegExp; instead: string }[] = [
  { re: /\bsimply\b/i, instead: '"just", or cut it' },
  { re: /\bquietly\b/i, instead: 'cut it' },
  { re: /\bgenuinely\b|\btruly\b|\bdeeply\b/i, instead: 'cut it' },
  { re: /\bseamless(ly)?\b|\beffortless(ly)?\b|\belegant(ly)?\b/i, instead: 'say what it does' },
  { re: /\brobust\b|\bpowerful\b|\bcutting[- ]edge\b|\bgame[- ]chang/i, instead: 'say what it does' },
  { re: /\bleverag(e|es|ing)\b|\butiliz(e|es|ing)\b/i, instead: '"use"' },
  { re: /\bstreamlin|\bsupercharg|\bempower|\belevat(e|es|ing)\b|\bunlock(s|ing)?\b/i, instead: 'say what changes for the person' },
  { re: /\bcrucial(ly)?\b|\bnotably\b|\bmoreover\b|\bfurthermore\b|\bthus\b|\btherefore\b|\bwhereas\b|\balbeit\b|\bnevertheless\b/i, instead: '"so", "but", "and", or cut it' },
  { re: /\bdelve\b|\btapestry\b|\btestament to\b|\ba nod to\b|\bat its core\b|\bin a world where\b/i, instead: 'cut it' },
  { re: /\bhere'?s the (thing|kicker|catch|twist|trick)\b|\bthe kicker\b|\blet that sink in\b|\bmake no mistake\b|\bspoiler\b/i, instead: 'cut the setup and say it' },
  { re: /\b(and )?that'?s the (whole )?point\b|\bthat changes everything\b|\bit just works\b|\band it shows\b/i, instead: 'cut it' },
  { re: /\bit'?s worth noting\b|\bit should be noted\b|\bworth mentioning\b/i, instead: 'cut it and say the thing' },
  { re: /\bvanish(ed|es)?\b/i, instead: 'what actually happened: "crashed", "went away", "disappeared"' },
  { re: /\bfrom nothing\b|\bfrom scratch, by hand\b/i, instead: '"from scratch"' },
  { re: /\bin (a )?single\b|\bentirely\b/i, instead: 'cut it, or "all"' },
];

const CONNECTIVES = /\b(so|because|cause|but|which|since|when|if|then|though|although|until|while|that's why|turns out|meaning|and so)\b/i;

export function checkPassages(passages: Passage[]): Finding[] {
  const findings: Finding[] = [];
  let spokenSentences = 0;
  let spokenWords = 0;
  let joined = 0;
  let firstSpokenLine = 0;

  for (const p of passages) {
    const sentences = splitSentences(p.text);
    const add = (rule: RuleId, severity: Severity, text: string, why: string) => {
      const rule0 = RULES.find((r) => r.id === rule);
      if (rule0 && !rule0.modes.includes(p.mode)) return;
      findings.push({ rule, severity, line: p.line, text, why, label: p.label });
    };

    if (p.mode === 'spoken') {
      if (!firstSpokenLine) firstSpokenLine = p.line;
      for (const s of sentences) {
        if (isInterjection(s)) continue;
        spokenSentences++;
        spokenWords += s.words.length;
        if (CONNECTIVES.test(s.text) || s.words.length >= 18) joined++;
      }
    }

    checkFragments(p, sentences, add);
    checkStaccato(sentences, add);
    checkContrast(p.text, sentences, add);
    checkParallel(sentences, add);
    checkTriplets(sentences, add);
    checkSetupQuestions(sentences, add);
    checkObjects(sentences, add);
    checkEnding(sentences, add);
    if (p.mode === 'spoken') checkContractions(p.text, add);
    checkWords(p.text, add);
    checkRiddles(p.text, sentences, add);
    checkPunctuation(p, add);
  }

  if (spokenSentences >= 8) {
    const avg = spokenWords / spokenSentences;
    if (avg < 10) {
      findings.push({
        rule: 'choppy-file',
        severity: 'tell',
        line: firstSpokenLine,
        text: `${avg.toFixed(1)} words a sentence over ${spokenSentences} sentences`,
        why: 'the whole script runs in short sentences; people talking run longer and looser',
      });
    }
    const rate = joined / spokenSentences;
    if (rate < 0.3) {
      findings.push({
        rule: 'few-connectives',
        severity: 'smell',
        line: firstSpokenLine,
        text: `${Math.round(rate * 100)}% of sentences join two thoughts`,
        why: 'statements set side by side; say why one led to the next ("so", "because", "which meant")',
      });
    }
  }
  return findings;
}

type Add = (rule: RuleId, severity: Severity, text: string, why: string) => void;

const SIGN_OFF = /^(i'?m|this is|i am)\s+[A-Z]/i;

function isFragment(s: Sentence): boolean {
  if (s.words.length === 0 || s.words.length > 9) return false;
  if (isInterjection(s)) return false;
  if (isQuestion(s)) return false;
  return !hasVerb(s.text);
}

function checkFragments(p: Passage, sentences: Sentence[], add: Add) {
  for (let i = 0; i < sentences.length; i++) {
    const s = sentences[i];
    if (!s || !isFragment(s)) continue;
    // In written copy a lone label ("One size.") is fine; a run of them isn't.
    if (p.mode === 'copy') {
      const prev = sentences[i - 1];
      const next = sentences[i + 1];
      const stacked = (prev !== undefined && isFragment(prev)) || (next !== undefined && isFragment(next));
      if (!stacked || sentences.length < 2) continue;
    }
    const prev = sentences[i - 1];
    const next = sentences[i + 1];
    const stacked = [prev, next].some((x) => x !== undefined && (isFragment(x) || isShort(x)));
    add('fragment', stacked ? 'tell' : 'smell', s.text, stacked ? 'no verb, next to another clipped line: it reads like a trailer' : 'no verb: fine once in a while, a tell when it keeps happening');
  }
}

function isShort(s: Sentence): boolean {
  return s.words.length > 0 && s.words.length <= 6 && !isInterjection(s);
}

function checkStaccato(sentences: Sentence[], add: Add) {
  let run: Sentence[] = [];
  const flush = () => {
    if (run.length >= 3) add('staccato', 'tell', run.map((s) => s.text).join(' '), `${run.length} short sentences in a row`);
    run = [];
  };
  for (const s of sentences) {
    if (isShort(s)) run.push(s);
    else flush();
  }
  flush();
}

const NEG = String.raw`(?:is not|are not|was not|were not|isn't|aren't|wasn't|weren't|'s not|'re not|not)`;

function checkContrast(text: string, sentences: Sentence[], add: Add) {
  const patterns: { re: RegExp; why: string }[] = [
    { re: new RegExp(String.raw`\b${NEG}\s+(?:just|only|merely|about|simply)\b[^.!?]{0,80}?[,.;:—–-]\s*(?:it'?s|it is|this is|that'?s|they'?re|they are|but|instead|rather)\b`, 'i'), why: '"not just X, it\'s Y" setup' },
    { re: /\bnot (?:just|only|merely)\b[^.!?]{1,60}\bbut\b/i, why: '"not only X but Y" setup' },
    { re: new RegExp(String.raw`\b${NEG}\s+[^.!?,]{1,40},\s*and\s+(?:it|they|he|she|this|that)\s*${NEG}\b`, 'i'), why: '"it isn\'t X, and it isn\'t Y" build-up' },
    { re: new RegExp(String.raw`\b(?:it'?s|this is|that'?s|they'?re)\s+not\s+(?:a|an|the)?\s*[\w' -]{1,30}[.;—–]\s*(?:it'?s|this is|that'?s|they'?re)\b`, 'i'), why: '"it\'s not X. It\'s Y." setup' },
    { re: /\b(?:less|fewer) [\w' -]{1,25}, more [\w' -]{1,25}[.!]/i, why: '"less X, more Y" slogan' },
  ];
  for (const { re, why } of patterns) {
    const m = re.exec(text);
    if (m) add('contrast', 'tell', m[0], why);
  }
  for (const s of sentences) {
    // "Live, not yesterday's export." / "One screen, not five."
    if (/,\s*not\s+(?:a |an |the |just |yet )?[\w'’ -]{1,30}[.!]["'”’]*$/i.test(s.text) && s.words.length <= 14) {
      add('contrast', 'tell', s.text, '"X, not Y" tag on the end');
    }
    // "Not a demo. A real app."
    if (/^not\b/i.test(s.text) && !hasVerb(s.text) && s.words.length <= 8) add('contrast', 'tell', s.text, 'sentence that starts "Not ..." with no verb');
  }
}

function checkParallel(sentences: Sentence[], add: Add) {
  const re = /\b(no|every|each|one|all|zero|never|any|same|new)\s+[\w'’-]+(?:\s+[\w'’-]+)?,\s+\1\s+[\w'’-]+/i;
  for (const s of sentences) {
    const m = re.exec(s.text);
    if (m) add('parallel-list', 'tell', s.text, `"${m[1]?.toLowerCase()} X, ${m[1]?.toLowerCase()} Y" rhythm`);
  }
}

function checkTriplets(sentences: Sentence[], add: Add) {
  for (const s of sentences) {
    if (s.words.length > 15) continue;
    const parts = s.text
      .replace(/[.!?]+["'”’]*$/, '')
      .split(/,\s*(?:and\s+|or\s+)?|\s+and\s+/)
      .map((x) => x.trim())
      .filter(Boolean);
    if (parts.length < 3) continue;
    const short = parts.every((x) => x.split(/\s+/).length <= 4);
    if (short) add('triplet', 'smell', s.text, `${parts.length} clipped items in a row`);
  }
}

function checkSetupQuestions(sentences: Sentence[], add: Add) {
  for (let i = 0; i < sentences.length - 1; i++) {
    const q = sentences[i];
    const a = sentences[i + 1];
    if (!q || !a || !isQuestion(q) || isQuestion(a)) continue;
    if (q.words.length > 5) continue;
    if (/^(right|okay|ok|you know|see|why not|huh|really)\?/i.test(q.text)) continue;
    add('setup-question', 'tell', `${q.text} ${a.text}`, 'a question asked only to answer it');
  }
}

function checkObjects(sentences: Sentence[], add: Add) {
  for (const s of sentences) {
    if (s.words.length < 2 || s.words.length > 5) continue;
    if (!/^(the|its|their|every|each|this|that|your)\b/i.test(s.text)) continue;
    const tags = termsOf(s.text).map((t) => t.tags);
    const last = tags[tags.length - 1];
    const hasPronounSubject = tags.some((t) => t.includes('Pronoun') && !t.includes('Possessive'));
    if (last && last.includes('Verb') && !last.includes('Copula') && !hasPronounSubject) {
      add('object-does-it', 'tell', s.text, 'a thing doing a verb on its own in a tiny sentence');
    }
  }
}

function checkEnding(sentences: Sentence[], add: Add) {
  if (sentences.length < 3) return;
  const last = sentences[sentences.length - 1];
  if (!last || last.words.length > 4 || isInterjection(last) || isQuestion(last)) return;
  if (SIGN_OFF.test(last.text)) return;
  add('punchline-ending', 'smell', last.text, 'tiny closing line, like a mic drop');
}

const UNCONTRACTED: { re: RegExp; to: string }[] = [
  { re: /\b(do|does|did|is|are|was|were|have|has|could|would|should) not\b(?!\s*[.,!?;:"”]|$)/gi, to: "n't" },
  { re: /\bwill not\b/gi, to: "won't" },
  { re: /\bcannot\b/gi, to: "can't" },
  { re: /\b(they|we|you) are not\b/gi, to: "they're not / we're not" },
  { re: /\bI have never\b|\bI had never\b/gi, to: "I've never" },
];

function checkContractions(text: string, add: Add) {
  for (const { re, to } of UNCONTRACTED) {
    re.lastIndex = 0;
    for (let m = re.exec(text); m; m = re.exec(text)) {
      add('uncontracted', 'smell', m[0], `people say ${to} here unless they're stressing it`);
    }
  }
}

function checkRiddles(text: string, sentences: Sentence[], add: Add) {
  const fl = /\bthe (former|latter)\b/i.exec(text);
  if (fl) add('riddle', 'tell', fl[0], 'the listener has to remember which was which');
  for (const s of sentences) {
    if (/\bthe first\b(?! (time|night|day|week|one|thing|version|round|step|try|attempt|place|line|pass|build|test|frame|minute|hour))/i.test(s.text) &&
        /\bthe second\b(?! (time|night|day|week|one|thing|version|round|step|try|attempt|place|line|pass|build|test|frame|minute|hour))/i.test(s.text)) {
      add('riddle', 'tell', s.text, '"the first ... the second": say the things again by name');
    }
    if (/,\s*and so (is|are|was|were|did|does|do|has|have) (the|my|our|its|his|her|their|your) [\w' -]{1,25}[.!]["'”’]*$/i.test(s.text)) {
      add('callback', 'tell', s.text, 'a neat twist on the end of the sentence');
    }
  }
}

function checkWords(text: string, add: Add) {
  for (const { re, instead } of AI_WORDS) {
    const m = re.exec(text);
    if (m) add('ai-words', 'tell', m[0], `instead: ${instead}`);
  }
}

function checkPunctuation(p: Passage, add: Add) {
  const dash = /\s[—–]\s|[a-z][—–][a-z]|\s--\s/i.exec(p.text);
  if (dash) add('punctuation', p.mode === 'spoken' ? 'tell' : 'smell', around(p.text, dash.index), 'a dash: say it as "and", "so" or a new sentence');
  if (p.mode !== 'spoken') return;
  // A colon that isn't a time (3:30), a ratio (16:9) or a label at the start ("Q: ...").
  const colon = /(?<![\d])[a-z'")\]]:\s+\S/i.exec(p.text);
  if (colon) add('punctuation', 'tell', around(p.text, colon.index), 'a colon reveal: people don\'t talk in colons');
  const semi = /;\s/.exec(p.text);
  if (semi) add('punctuation', 'smell', around(p.text, semi.index), 'a semicolon: make it two sentences or join with "and"/"but"');
}

function around(text: string, at: number): string {
  const start = Math.max(0, text.lastIndexOf(' ', Math.max(0, at - 30)));
  const end = text.indexOf(' ', Math.min(text.length, at + 30));
  return text.slice(start, end < 0 ? undefined : end).trim();
}
