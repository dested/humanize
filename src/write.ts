// Put rewritten passages back into the file they came from, leaving everything else byte for byte.
import type { FileKind, Passage } from './extract.ts';

export type Replacement = { passage: Passage; text: string };

export function writeBack(kind: FileKind, source: string, replacements: Replacement[]): { source: string; skipped: Replacement[] } {
  const crlf = source.includes('\r\n');
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const skipped: Replacement[] = [];
  // Bottom-up so earlier line numbers stay valid.
  const ordered = [...replacements].sort((a, b) => b.passage.line - a.passage.line);
  for (const r of ordered) {
    const ok = kind === 'walkthrough' ? replaceVo(lines, r) : replaceLines(kind, lines, r);
    if (!ok) skipped.push(r);
  }
  const out = lines.join('\n');
  return { source: crlf ? out.replace(/\n/g, '\r\n') : out, skipped };
}

function replaceVo(lines: string[], r: Replacement): boolean {
  const from = r.passage.line - 1;
  const to = r.passage.endLine - 1;
  const block = lines.slice(from, to + 1).join('\n');
  const re = /\bvo:\s*(`(?:\\[\s\S]|[^`\\])*`|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")/;
  const m = re.exec(block);
  if (!m || !m[1]) return false;
  const literal = '`' + r.text.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${') + '`';
  const next = block.slice(0, m.index) + block.slice(m.index, m.index + m[0].length).replace(m[1], literal) + block.slice(m.index + m[0].length);
  lines.splice(from, to - from + 1, ...next.split('\n'));
  return true;
}

function replaceLines(kind: FileKind, lines: string[], r: Replacement): boolean {
  const from = r.passage.line - 1;
  const first = lines[from];
  if (first === undefined) return false;
  if (kind === 'devlog' && /^\s*@owner\s+"/.test(first)) {
    // Owner slots keep their directive; the breath marks are gone, the engineer re-reads anyway.
    lines[from] = first.replace(/^(\s*@owner\s+")[^"]*(")/, `$1${r.text.replace(/"/g, "'")}$2`);
    return true;
  }
  const indent = /^\s*/.exec(first)?.[0] ?? '';
  const marker = /^\s*((?:[-*+]|\d+[.)])\s+|>\s?)/.exec(first)?.[1] ?? '';
  lines.splice(from, r.passage.endLine - r.passage.line + 1, `${indent}${marker}${r.text}`);
  return true;
}
