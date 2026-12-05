// `humanize install` / `humanize uninstall`: wire the skill and the hook into Claude Code.
// Idempotent, and --dry-run prints the change without making it.
import { existsSync, lstatSync, mkdirSync, readFileSync, readlinkSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const HOOK_COMMAND = 'humanize hook';

const HookEntry = z.object({ type: z.string(), command: z.string() }).passthrough();
const Matcher = z.object({ matcher: z.string().optional(), hooks: z.array(HookEntry) }).passthrough();
const Settings = z
  .object({ hooks: z.record(z.string(), z.array(Matcher)).optional() })
  .passthrough();
type Settings = z.infer<typeof Settings>;

function claudeDir(): string {
  return process.env['CLAUDE_CONFIG_DIR'] ?? join(homedir(), '.claude');
}

/** The repo root: the folder holding SKILL.md, two levels up from this file. */
function packageRoot(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), '..');
}

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}

/** The file as written (to keep its key order on write) and its typed view. */
function readSettings(path: string): { raw: Record<string, unknown>; settings: Settings } {
  if (!existsSync(path)) return { raw: {}, settings: {} };
  const raw: unknown = JSON.parse(readFileSync(path, 'utf8'));
  const parsed = Settings.safeParse(raw);
  if (!parsed.success || !isRecord(raw)) throw new Error(`${path} isn't a settings object Claude Code would read`);
  return { raw, settings: parsed.data };
}

function writeSettings(path: string, raw: Record<string, unknown>, hooks: Settings['hooks']) {
  if (hooks && Object.keys(hooks).length) raw['hooks'] = hooks;
  else delete raw['hooks'];
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(raw, null, 2) + '\n');
}

function hasHook(s: Settings): boolean {
  return (s.hooks?.['PostToolUse'] ?? []).some((m) => m.hooks.some((h) => /\bhumanize\b.*\bhook\b/.test(h.command)));
}

export function install(dryRun: boolean): string[] {
  const done: string[] = [];
  const root = packageRoot();
  const skills = join(claudeDir(), 'skills');
  const link = join(skills, 'humanize');

  if (existsSync(link) || isLink(link)) {
    done.push(isLink(link) && resolve(dirname(link), readlinkSync(link)) === root ? `skill already linked: ${link}` : `left alone: ${link} already exists and isn't this checkout`);
  } else {
    if (!dryRun) {
      mkdirSync(skills, { recursive: true });
      symlinkSync(root, link, process.platform === 'win32' ? 'junction' : 'dir');
    }
    done.push(`${dryRun ? 'would link' : 'linked'} the skill: ${link} -> ${root}`);
  }

  const settingsPath = join(claudeDir(), 'settings.json');
  const { raw, settings } = readSettings(settingsPath);
  if (hasHook(settings)) {
    done.push(`hook already in ${settingsPath}`);
  } else {
    const hooks = settings.hooks ?? {};
    const post = hooks['PostToolUse'] ?? [];
    post.push({ matcher: 'Write|Edit|MultiEdit', hooks: [{ type: 'command', command: HOOK_COMMAND, timeout: 10 }] });
    hooks['PostToolUse'] = post;
    if (!dryRun) writeSettings(settingsPath, raw, hooks);
    done.push(`${dryRun ? 'would add' : 'added'} a PostToolUse hook (Write|Edit|MultiEdit -> \`${HOOK_COMMAND}\`) to ${settingsPath}`);
  }
  done.push('New Claude Code sessions pick both up. Undo with `humanize uninstall`.');
  return done;
}

export function uninstall(dryRun: boolean): string[] {
  const done: string[] = [];
  const root = packageRoot();
  const link = join(claudeDir(), 'skills', 'humanize');
  if (isLink(link) && resolve(dirname(link), readlinkSync(link)) === root) {
    if (!dryRun) unlinkSync(link);
    done.push(`${dryRun ? 'would remove' : 'removed'} the skill link ${link}`);
  } else {
    done.push(`no skill link of ours at ${link}`);
  }
  const settingsPath = join(claudeDir(), 'settings.json');
  const { raw, settings } = readSettings(settingsPath);
  if (hasHook(settings) && settings.hooks) {
    const post = (settings.hooks['PostToolUse'] ?? [])
      .map((m) => ({ ...m, hooks: m.hooks.filter((h) => !/\bhumanize\b.*\bhook\b/.test(h.command)) }))
      .filter((m) => m.hooks.length > 0);
    if (post.length) settings.hooks['PostToolUse'] = post;
    else delete settings.hooks['PostToolUse'];
    if (!dryRun) writeSettings(settingsPath, raw, settings.hooks);
    done.push(`${dryRun ? 'would remove' : 'removed'} the hook from ${settingsPath}`);
  } else {
    done.push(`no humanize hook in ${settingsPath}`);
  }
  return done;
}

function isLink(p: string): boolean {
  try {
    return lstatSync(p).isSymbolicLink();
  } catch {
    return false;
  }
}
