// `humanize fix`: a fresh Claude Code session rewrites the passages that carry the tell.
// Fresh on purpose: the session that wrote a line can't hear what's wrong with it.
// Runs on the subscription through `claude -p`, with ANTHROPIC_API_KEY stripped so it can't bill per token.
import { spawnSync } from 'node:child_process';
import { z } from 'zod';
import type { Passage, Register } from './extract.ts';
import { checkPassages, RULES, type Finding } from './rules.ts';

export const REGISTER_GUIDE: Record<Register, string> = {
  doc: 'Documentary narration: the one who built it telling the story to someone interested, unhurried. Full sentences, plain words, past tense for what happened. Calm and matter-of-fact is fine; trailer voice is not.',
  short: 'A Short: telling a friend the one interesting thing that happened, quickly. Open on the interesting part. Short is fine; clipped is not.',
  demo: 'A product demo or tutorial: sitting next to a coworker and showing them the screen. "Here\'s", "if you click", "you\'ll see". Name what\'s on screen with the words on screen.',
  ad: 'An ad: talking to a stranger about to scroll past. The energy comes from what they get, not from rhythm tricks. Still sentences a person would say out loud.',
  copy: 'Written copy on a page, store listing or product card. Labels and specs can be short ("One size, adjustable snapback"). Plain and specific: no slogans, no things doing verbs, no taglines.',
  talk: 'Someone talking normally to one other person.',
};

const JUDGED_TELLS = [
  'things given human verbs: "Express trusts the first", "the whole table lands as plain text", "the screen answers", "the server simply vanished"',
  'an aside dropped between commas with no "which" or "that\'s": "At sixty pixels, the size it sits on a home screen, he\'s still Santa."',
  'a one-word dramatic aside: "I wrote it, performed it and mixed it, alone, in under an hour."',
  'a trailing tail tacked on with a participle: "..., running at ten syllables a second."',
  'compressed riddles you have to re-read: "fine big, and wrong small"',
  'cute reversals and wordplay endings: "Nothing posts until you post it."',
  'a list recited as its own sentence with no verb: "Name, email, plan, renewal date." Say "That\'s the name, the email, the plan and the renewal date."',
  'scene turns as fragments: "Then the documentation." / "Over to the storefront."',
  'the same sentence shape over and over (every sentence the same length, every paragraph ending on a short line)',
  'small words dropped to sound crisp: "Settings page shows every option" where a person says "the Settings page shows every option"',
  'passive voice that hides who does it: "the group is listed", "the ones are marked" where a person says "you get the group", "it marks them"',
  'a list hung off "which are" or a colon; a person says "that\'s the name, the birth date..." or splits it into a second sentence',
];

export const SYSTEM_PROMPT = (register: Register) => `You edit scripts so they don't sound like an AI model wrote them.

Language models write copy meant to be read and admired, and a listener hears it at once: clipped fragments stacked for rhythm, things doing verbs, "not X, Y" setups, lists of three, questions asked only to answer them, a mic-drop last line. People don't talk like that. Your job is to rewrite the passages that carry that tell into what a real person would actually say in this situation.

The situation (the register): ${REGISTER_GUIDE[register]}

Never fake being human. No "um", "uh", "like" or "you know" as filler, no fake stumbles, no forced slang, no jokes that weren't there. Just ordinary phrasing: subjects and verbs, contractions where people use them, "so", "because", "but", "which means" joining thoughts, and plain words. Varied sentence length, mostly medium, the way people talk.

The tells to remove (a mechanical check already flagged some, listed per passage):
${RULES.map((r) => `- ${r.looksLike}: ${r.example}`).join('\n')}
${JUDGED_TELLS.map((t) => `- ${t}`).join('\n')}

Hard rules:
- Keep every fact: numbers, names, dates, product terms and what happened. Add nothing that isn't in the original, and drop nothing that matters.
- Never name a button, screen, step or detail the original doesn't name. If the original says "until you post it", don't invent "click post": the on-screen label may be different.
- Keep the words of every phrase in "keep" exactly as written (same spelling and case): they are on-screen labels or timing cues. Build the sentence around them.
- Keep the point of view (I, we, you) and the order of ideas.
- Keep the length close: within about 20% of the original's word count.
- Say each passage in your head the way that person would say it out loud to someone next to them. If they'd phrase it differently, rewrite it; if they'd say it exactly like this, leave it ("changed": false). Don't rewrite for the sake of it.
- Write for the ear when the mode is "spoken": no colons, dashes or semicolons; numbers the way the original writes them.
- One passage in, one passage out, same id.`;

const Result = z.object({
  passages: z.array(z.object({ id: z.string(), text: z.string(), changed: z.boolean(), why: z.string() })),
});
export type FixResult = z.infer<typeof Result>;

const SCHEMA = {
  type: 'object',
  properties: {
    passages: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          text: { type: 'string' },
          changed: { type: 'boolean' },
          why: { type: 'string', description: 'one short line: what tell was removed, or "clean"' },
        },
        required: ['id', 'text', 'changed', 'why'],
      },
    },
  },
  required: ['passages'],
};

export type FixInput = {
  passages: Passage[];
  /** extra constraints for this script, passed through as written */
  notes: string[];
  register: Register;
  /** phrases that must survive verbatim, per passage index (triggers, UI labels) */
  keep: Map<number, string[]>;
  model: string;
};

export type FixedPassage = {
  passage: Passage;
  text: string;
  changed: boolean;
  why: string;
  before: Finding[];
  after: Finding[];
  missingKeep: string[];
};

export function runFix(input: FixInput): FixedPassage[] {
  const before = input.passages.map((p) => checkPassages([p]));
  let feedback = '';
  let result: FixResult | undefined;
  let fixed: FixedPassage[] = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    result = callClaude(input, before, feedback);
    fixed = input.passages.map((p, i) => {
      const r = result?.passages.find((x) => x.id === String(i + 1));
      let text = r?.text.trim() || p.text;
      // Captions and TTS both want the closing punctuation the original had.
      if (/[.!?]["'”’)]*$/.test(p.text) && !/[.!?]["'”’)]*$/.test(text)) text += '.';
      const changed = (r?.changed ?? false) && text !== p.text;
      const keep = input.keep.get(i) ?? [];
      const missingKeep = keep.filter((k) => !text.toLowerCase().includes(k.toLowerCase()));
      const after = changed ? checkPassages([{ ...p, text }]) : (before[i] ?? []);
      return { passage: p, text, changed, why: r?.why ?? '', before: before[i] ?? [], after, missingKeep };
    });
    const problems = fixed.flatMap((f, i) => [
      ...f.missingKeep.map((k) => `passage ${i + 1}: lost the keep phrase "${k}"`),
      ...(f.changed && !lengthOk(f.passage.text, f.text)
        ? [`passage ${i + 1}: ${words(f.text)} words against the original's ${words(f.passage.text)}; stay within about 20%`]
        : []),
      ...(f.changed ? f.after.filter((x) => x.severity === 'tell').map((x) => `passage ${i + 1}: still has ${x.rule}: "${x.text}"`) : []),
    ]);
    if (problems.length === 0) break;
    feedback = `Your last rewrite had these problems. Fix them and return every passage again:\n${problems.join('\n')}`;
  }
  return fixed;
}

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

export function lengthOk(before: string, after: string): boolean {
  const a = words(before);
  const b = words(after);
  return a < 6 || (b <= Math.ceil(a * 1.25) + 2 && b >= Math.floor(a * 0.75) - 2);
}

function callClaude(input: FixInput, before: Finding[][], feedback: string): FixResult {
  const items = input.passages.map((p, i) => ({
    id: String(i + 1),
    mode: p.mode,
    scene: p.label,
    text: p.text,
    keep: input.keep.get(i) ?? [],
    flagged: (before[i] ?? []).map((f) => `${f.rule}: "${f.text}" (${f.why})`),
  }));
  const notes = input.notes.length ? `Rules for this script:\n${input.notes.map((n) => `- ${n}`).join('\n')}\n\n` : '';
  const prompt = `${feedback ? feedback + '\n\n' : ''}${notes}Rewrite these passages. They play in this order, so they should read as one script.\n\n${JSON.stringify({ passages: items }, null, 2)}`;
  const env: Record<string, string | undefined> = { ...process.env, REPO_CALL: '1' };
  delete env['ANTHROPIC_API_KEY'];
  const args = [
    '-p',
    '--model', input.model,
    '--tools', '',
    '--setting-sources', '',
    '--strict-mcp-config',
    '--no-session-persistence',
    '--system-prompt', SYSTEM_PROMPT(input.register),
    '--output-format', 'json',
    '--json-schema', JSON.stringify(SCHEMA),
  ];
  const run = spawnSync('claude', args, { input: prompt, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 15 * 60 * 1000 });
  if (run.error) throw new Error(`couldn't run claude: ${run.error.message}. Is Claude Code installed and logged in?`);
  if (run.status !== 0) throw new Error(`claude -p exited ${run.status}: ${(run.stderr || run.stdout).slice(0, 800)}`);
  const Envelope = z.object({ is_error: z.boolean().optional(), structured_output: z.unknown().optional(), result: z.string().optional() });
  const env0 = Envelope.parse(JSON.parse(run.stdout));
  if (env0.is_error) throw new Error(`claude -p failed: ${env0.result ?? 'no detail'}`);
  const parsed = Result.safeParse(env0.structured_output);
  if (!parsed.success) throw new Error(`claude -p returned an unexpected shape: ${parsed.error.message.slice(0, 400)}`);
  return parsed.data;
}
