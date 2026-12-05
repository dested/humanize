// Pull the words a person will hear (or read) out of a file, with their line numbers.
// Knows the devlog kit's script.md, the walkthrough kit's script.ts, Markdown and plain text.

export const REGISTERS = ['doc', 'short', 'demo', 'ad', 'copy', 'talk'] as const;
export type Register = (typeof REGISTERS)[number];

export function isRegister(x: string): x is Register {
  return (REGISTERS as readonly string[]).includes(x);
}

export type Mode = 'spoken' | 'copy';

export type Passage = {
  /** 1-based line in the file where the passage starts */
  line: number;
  /** 1-based last line (same as line for one-line passages) */
  endLine: number;
  text: string;
  mode: Mode;
  /** what the passage is, when the file says (an owner slot, a scene's vo) */
  label?: string;
};

export type FileKind = 'devlog' | 'walkthrough' | 'markdown' | 'text';

export type Extracted = {
  kind: FileKind;
  register: Register;
  passages: Passage[];
};

export function detectKind(path: string, source: string): FileKind {
  if (/\.(ts|tsx|js|mjs)$/.test(path)) return 'walkthrough';
  if (/^---\n[\s\S]*?\bepisode:\s*\S/.test(source) || /devlog\/(shorts|documentary)\//.test(path.replace(/\\/g, '/'))) return 'devlog';
  if (/\.(md|mdx|markdown)$/.test(path)) return 'markdown';
  return 'text';
}

export function extract(path: string, source: string, register?: Register): Extracted {
  const src = source.replace(/\r\n/g, '\n');
  const kind = detectKind(path, src);
  switch (kind) {
    case 'devlog':
      return { kind, register: register ?? devlogRegister(path, src), passages: devlogPassages(src) };
    case 'walkthrough':
      return { kind, register: register ?? walkthroughRegister(src), passages: walkthroughPassages(src) };
    case 'markdown':
      return { kind, register: register ?? 'copy', passages: markdownPassages(src, register === undefined || register === 'copy' ? 'copy' : 'spoken') };
    case 'text':
      return { kind, register: register ?? 'talk', passages: plainPassages(src, register === 'copy' ? 'copy' : 'spoken') };
  }
}

function frontMatterValue(src: string, key: string): string | undefined {
  const fm = /^---\n([\s\S]*?)\n---/.exec(src)?.[1];
  if (!fm) return undefined;
  const m = new RegExp(`^${key}:\\s*(.+)$`, 'm').exec(fm);
  return m?.[1]?.trim();
}

function devlogRegister(path: string, src: string): Register {
  const format = frontMatterValue(src, 'format');
  if (format === 'short') {
    const slug = frontMatterValue(src, 'slug') ?? '';
    return /\bad\b|-ad$|^ad-/.test(slug) ? 'ad' : 'short';
  }
  if (format === 'ad') return 'ad';
  return /documentary\//.test(path.replace(/\\/g, '/')) ? 'doc' : 'short';
}

/** Blank out ranges with spaces so line numbers survive. */
function blank(src: string, re: RegExp): string {
  return src.replace(re, (m) => m.replace(/[^\n]/g, ' '));
}

function devlogPassages(src: string): Passage[] {
  let body = blank(src, /^---\n[\s\S]*?\n---\n/);
  body = blank(body, /<!--[\s\S]*?-->/g);
  const out: Passage[] = [];
  const lines = body.split('\n');
  lines.forEach((raw, i) => {
    const s = raw.trim();
    if (!s || s.startsWith('#') || s.startsWith('|')) return;
    if (s.startsWith('@')) {
      // An owner slot is a line the engineer will say on camera.
      const owner = /^@owner\s+"([^"]+)"/.exec(s);
      if (owner?.[1]) {
        const id = /\bid=(\S+)/.exec(s)?.[1];
        out.push({ line: i + 1, endLine: i + 1, text: owner[1].replace(/\s*\/\s*/g, ' '), mode: 'spoken', label: id ? `owner ${id}` : 'owner' });
      }
      return;
    }
    out.push({ line: i + 1, endLine: i + 1, text: stripMarkup(s), mode: 'spoken' });
  });
  return out;
}

function walkthroughRegister(src: string): Register {
  const tone = /^\s*tone:\s*['"`](\w+)['"`]/m.exec(src)?.[1];
  if (tone === 'sizzle' || tone === 'sales') return 'ad';
  return 'demo';
}

function walkthroughPassages(src: string): Passage[] {
  const out: Passage[] = [];
  const re = /\bvo:\s*(`(?:\\[\s\S]|[^`\\])*`|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")/g;
  for (let m = re.exec(src); m; m = re.exec(src)) {
    const lit = m[1];
    if (!lit) continue;
    const line = src.slice(0, m.index).split('\n').length;
    const text = lit.slice(1, -1).replace(/\\(.)/g, '$1').replace(/\$\{[^}]*\}/g, '').replace(/\s+/g, ' ').trim();
    const before = src.slice(Math.max(0, m.index - 600), m.index);
    const id = [...before.matchAll(/\bid:\s*['"`]([^'"`]+)['"`]/g)].pop()?.[1];
    const endLine = line + lit.split('\n').length - 1;
    if (text) out.push({ line, endLine, text, mode: 'spoken', label: id });
  }
  return out;
}

function markdownPassages(src: string, mode: Mode): Passage[] {
  let body = blank(src, /^---\n[\s\S]*?\n---\n/);
  body = blank(body, /<!--[\s\S]*?-->/g);
  body = blank(body, /^```[\s\S]*?^```/gm);
  return paragraphs(body, mode, (s) => !s.startsWith('#') && !s.startsWith('|') && !/^\s*[-*_]{3,}\s*$/.test(s));
}

function plainPassages(src: string, mode: Mode): Passage[] {
  return paragraphs(src, mode, () => true);
}

function paragraphs(body: string, mode: Mode, keep: (line: string) => boolean): Passage[] {
  const out: Passage[] = [];
  const lines = body.split('\n');
  let start = -1;
  let last = -1;
  let buf: string[] = [];
  const flush = () => {
    if (buf.length) out.push({ line: start + 1, endLine: last + 1, text: buf.join(' '), mode });
    buf = [];
    start = -1;
  };
  lines.forEach((raw, i) => {
    const s = raw.trim();
    if (!s || !keep(s)) return flush();
    const item = /^([-*+]|\d+[.)])\s+/.test(s);
    if (item) flush();
    if (start < 0) start = i;
    last = i;
    buf.push(stripMarkup(s.replace(/^([-*+]|\d+[.)])\s+/, '').replace(/^>\s?/, '')));
    if (item) flush();
  });
  flush();
  return out;
}

function stripMarkup(s: string): string {
  return s
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .trim();
}

/**
 * Phrases a rewrite must keep word for word, per passage index. The walkthrough kit cues
 * every shot after the first on a `trigger` that has to be an exact substring of the scene's vo.
 */
export function keepPhrases(kind: FileKind, source: string, passages: Passage[], extra: string[]): Map<number, string[]> {
  const out = new Map<number, string[]>();
  const src = source.replace(/\r\n/g, '\n');
  const lineStarts: number[] = [0];
  for (let i = 0; i < src.length; i++) if (src[i] === '\n') lineStarts.push(i + 1);
  passages.forEach((p, i) => {
    const keep: string[] = [];
    if (kind === 'walkthrough') {
      const from = lineStarts[p.line - 1] ?? 0;
      const nextP = passages[i + 1];
      const to = nextP ? (lineStarts[nextP.line - 1] ?? src.length) : src.length;
      const block = src.slice(from, to);
      for (const m of block.matchAll(/\btrigger:\s*(['"`])((?:\\.|(?!\1).)*)\1/g)) if (m[2]) keep.push(m[2]);
    }
    for (const e of extra) if (p.text.includes(e)) keep.push(e);
    if (keep.length) out.set(i, [...new Set(keep)]);
  });
  return out;
}
