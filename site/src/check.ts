// The page's checker: the CLI's own rules, run on whatever is in the editor, with each finding
// mapped back to the characters it covers so the editor can mark them.
import { checkPassages, RULES, type Finding, type Rule } from '../../src/rules.ts';
import type { Mode, Passage } from '../../src/extract.ts';

export type Mark = { start: number; end: number; findings: number[]; severity: 'tell' | 'smell' };
export type Checked = { findings: Finding[]; marks: Mark[]; located: Map<number, { start: number; end: number }> };

type Located = Passage & { offset: number };

export function ruleOf(f: Finding): Rule | undefined {
  return RULES.find((r) => r.id === f.rule);
}

export function check(text: string, mode: Mode): Checked {
  const passages: Located[] = [];
  // A passage is a run of non-blank lines. Newlines become spaces so offsets stay 1:1.
  for (const m of text.matchAll(/[^\n]*\S[^\n]*(?:\n[^\n]*\S[^\n]*)*/g)) {
    const offset = m.index ?? 0;
    const block = m[0];
    const line = text.slice(0, offset).split('\n').length;
    passages.push({ line, endLine: line + block.split('\n').length - 1, text: block.replace(/\n/g, ' '), mode, offset });
  }
  const findings = checkPassages(passages);
  const located = new Map<number, { start: number; end: number }>();
  findings.forEach((f, i) => {
    const p = passages.find((x) => x.line === f.line);
    if (!p) return;
    const at = p.text.indexOf(f.text);
    if (at < 0) return;
    located.set(i, { start: p.offset + at, end: p.offset + at + f.text.length });
  });
  return { findings, marks: toMarks(findings, located), located };
}

/** Overlapping findings become flat, non-overlapping marks, each knowing every finding under it. */
function toMarks(findings: Finding[], located: Map<number, { start: number; end: number }>): Mark[] {
  const cuts = new Set<number>();
  for (const r of located.values()) {
    cuts.add(r.start);
    cuts.add(r.end);
  }
  const points = [...cuts].sort((a, b) => a - b);
  const marks: Mark[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const start = points[i];
    const end = points[i + 1];
    if (start === undefined || end === undefined || start === end) continue;
    const under = [...located.entries()].filter(([, r]) => r.start <= start && r.end >= end).map(([k]) => k);
    if (under.length === 0) continue;
    const severity = under.some((k) => findings[k]?.severity === 'tell') ? 'tell' : 'smell';
    marks.push({ start, end, findings: under, severity });
  }
  return marks;
}

export function countLine(findings: Finding[]): string {
  const tells = findings.filter((f) => f.severity === 'tell').length;
  const smells = findings.length - tells;
  if (findings.length === 0) return 'No tells';
  const t = `${tells} ${tells === 1 ? 'tell' : 'tells'}`;
  const s = `${smells} ${smells === 1 ? 'smell' : 'smells'}`;
  return smells ? `${t} and ${s}` : t;
}
