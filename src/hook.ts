// PostToolUse hook: when Claude writes or edits a script or copy file, check it and tell Claude
// what it can't hear. Reports only: it never blocks the write, and stays silent on clean files
// and on files that aren't scripts.
import { readFileSync, existsSync } from 'node:fs';
import { z } from 'zod';
import { extract } from './extract.ts';
import { checkPassages } from './rules.ts';

const HookInput = z.object({
  tool_name: z.string(),
  tool_input: z.object({ file_path: z.string().optional() }).passthrough(),
});

/** Files whose words get spoken or published. Code, docs and notes are left alone. */
export function isScriptPath(path: string): boolean {
  const p = path.replace(/\\/g, '/');
  if (/\/node_modules\//.test(p)) return false;
  if (/\/devlog\/(shorts|documentary)\/.+\/script\.md$/.test(p)) return true;
  if (/\/walkthroughs\/videos\/[^/]+\/script\.ts$/.test(p)) return true;
  if (/(^|\/)[^/]*(voiceover|narration|vo-script|script)[^/]*\.(md|txt)$/i.test(p) && !/\/plans\//.test(p)) return true;
  if (/(^|\/)(copy|store-listing|listing|app-store|landing-copy)[^/]*\.(md|txt)$/i.test(p)) return true;
  return false;
}

export async function runHook(): Promise<void> {
  let raw = '';
  for await (const chunk of process.stdin) raw += String(chunk);
  let json: unknown;
  try {
    json = JSON.parse(raw || '{}');
  } catch {
    return;
  }
  const parsed = HookInput.safeParse(json);
  if (!parsed.success) return;
  const path = parsed.data.tool_input.file_path;
  if (!path || !isScriptPath(path) || !existsSync(path)) return;
  const ex = extract(path, readFileSync(path, 'utf8'));
  const tells = checkPassages(ex.passages).filter((f) => f.severity === 'tell');
  if (tells.length === 0) return;
  const lines = tells.slice(0, 12).map((f) => `- line ${f.line}${f.label ? ` [${f.label}]` : ''}: ${f.rule} "${f.text}" (${f.why})`);
  const more = tells.length > 12 ? `\n- and ${tells.length - 12} more` : '';
  const msg =
    `humanize: ${tells.length} AI tells in ${path} (${ex.register}). You can't hear these in your own writing, so don't argue with them:\n` +
    `${lines.join('\n')}${more}\n` +
    `Fix them before this gets voiced or shipped: \`humanize fix ${path} --write\` (fresh session, keeps facts and triggers), then \`humanize check ${path}\`. The humanize skill has the method.`;
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: msg } }) + '\n');
}
