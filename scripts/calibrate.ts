// Rule hit rates per 100 sentences: our AI-written scripts vs real people talking.
// Usage: bun scripts/calibrate.ts --ai <file...> --human <file...>
import { readFileSync } from 'node:fs';
import { extract } from '../src/extract.ts';
import { checkPassages, RULES } from '../src/rules.ts';
import { splitSentences } from '../src/sentences.ts';

const args = process.argv.slice(2);
const ai: string[] = [];
const human: string[] = [];
let into: string[] | undefined;
for (const a of args) {
  if (a === '--ai') into = ai;
  else if (a === '--human') into = human;
  else into?.push(a);
}

function rates(files: string[], cleanTranscript: boolean) {
  const counts = new Map<string, number>();
  let sentences = 0;
  for (const f of files) {
    let src = readFileSync(f, 'utf8');
    if (cleanTranscript) src = src.split('\n').map((l) => l.replace(/^\[[^\]]*\]\s*([^:]{1,30}:\s*)?/, '')).join(' ');
    const ex = extract(cleanTranscript ? 'x.txt' : f, src, cleanTranscript ? 'talk' : undefined);
    for (const p of ex.passages) sentences += splitSentences(p.text).length;
    for (const fi of checkPassages(ex.passages)) counts.set(fi.rule, (counts.get(fi.rule) ?? 0) + 1);
  }
  return { counts, sentences };
}
const a = rates(ai, false);
const h = rates(human, true);
console.log(`sentences: ai ${a.sentences}, human ${h.sentences}`);
console.log('rule'.padEnd(18), 'ai/100'.padStart(8), 'human/100'.padStart(10));
for (const r of RULES) {
  const ar = ((a.counts.get(r.id) ?? 0) / a.sentences) * 100;
  const hr = ((h.counts.get(r.id) ?? 0) / h.sentences) * 100;
  console.log(r.id.padEnd(18), ar.toFixed(2).padStart(8), hr.toFixed(2).padStart(10));
}
