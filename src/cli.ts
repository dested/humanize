#!/usr/bin/env bun
// humanize: find and remove the tell that a script or piece of copy was written by an AI model.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { extract, isRegister, keepPhrases, REGISTERS, type Register } from './extract.ts';
import { checkPassages, RULES, type Finding } from './rules.ts';
import { runFix } from './fix.ts';
import { writeBack } from './write.ts';
import { runHook } from './hook.ts';
import { install, uninstall } from './install.ts';

const HELP = `humanize: find and remove the tell that a script or copy was written by an AI model

usage:
  humanize check <file...> [--register <r>] [--json] [--tells]
      lint the spoken lines (devlog script.md, walkthrough script.ts) or the copy (.md, .txt)
      exit 0 clean, 1 something found, 2 usage or read error
  humanize fix <file> [--register <r>] [--keep <phrase>]... [--note <rule>]... [--model <m>] [--write] [--json]
      rewrite the passages that carry the tell in a fresh \`claude -p\` session (your subscription,
      ANTHROPIC_API_KEY stripped). Prints before/after; --write puts the new lines in the file.
      Walkthrough triggers are kept word for word automatically; --keep adds on-screen labels etc.
      exit 0 done, 1 some passage still has a tell or lost a keep phrase, 2 error
  humanize rules [--json]       the tells it checks, with examples
  humanize install [--dry-run]  link the skill into ~/.claude/skills and add the hook to ~/.claude/settings.json
  humanize uninstall [--dry-run]
  humanize hook                 PostToolUse hook: checks a script file Claude just wrote (reads hook JSON on stdin)

registers (what the words are for; guessed from the file when left out):
  doc    documentary narration       short  a Short
  demo   a product demo or tutorial  ad     an ad
  copy   written copy (site, store)  talk   anything else spoken

stdin: pass - as the file and --as <name.ext> to say what it is.
`;

type Args = { positional: string[]; flags: Map<string, string[]>; bools: Set<string> };

const VALUE_FLAGS = new Set(['--register', '--keep', '--note', '--model', '--as']);

function parseArgs(argv: string[]): Args {
  const positional: string[] = [];
  const flags = new Map<string, string[]>();
  const bools = new Set<string>();
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === undefined) continue;
    if (VALUE_FLAGS.has(a)) {
      const v = argv[++i];
      if (v === undefined) fail(`${a} needs a value`);
      flags.set(a, [...(flags.get(a) ?? []), v]);
    } else if (a.startsWith('--')) bools.add(a);
    else positional.push(a);
  }
  return { positional, flags, bools };
}

function fail(msg: string): never {
  process.stderr.write(`humanize: ${msg}\nRun \`humanize --help\` for usage.\n`);
  process.exit(2);
}

function readInput(file: string, as: string | undefined): { path: string; source: string } {
  if (file === '-') return { path: as ?? 'stdin.txt', source: readFileSync(0, 'utf8') };
  const path = resolve(file);
  if (!existsSync(path)) fail(`no such file: ${path}`);
  return { path, source: readFileSync(path, 'utf8') };
}

function registerFlag(args: Args): Register | undefined {
  const r = args.flags.get('--register')?.[0];
  if (r === undefined) return undefined;
  if (!isRegister(r)) fail(`unknown register "${r}": use one of ${REGISTERS.join(', ')}`);
  return r;
}

function formatFinding(path: string, f: Finding): string {
  const where = f.label ? ` [${f.label}]` : '';
  return `${path}:${f.line}${where}  ${f.severity === 'tell' ? 'TELL ' : 'smell'}  ${f.rule}: "${f.text}"\n      ${f.why}`;
}

function cmdCheck(args: Args) {
  if (args.positional.length === 0) fail('check needs a file');
  const json = args.bools.has('--json');
  const tellsOnly = args.bools.has('--tells');
  const reports = args.positional.map((file) => {
    const { path, source } = readInput(file, args.flags.get('--as')?.[0]);
    const ex = extract(path, source, registerFlag(args));
    const findings = checkPassages(ex.passages).filter((f) => !tellsOnly || f.severity === 'tell');
    return { path, kind: ex.kind, register: ex.register, passages: ex.passages.length, findings };
  });
  const total = reports.reduce((n, r) => n + r.findings.length, 0);
  if (json) {
    process.stdout.write(JSON.stringify({ ok: total === 0, files: reports }, null, 2) + '\n');
  } else {
    for (const r of reports) {
      const tells = r.findings.filter((f) => f.severity === 'tell').length;
      process.stdout.write(`${r.path}  (${r.kind}, ${r.register}, ${r.passages} passages): ${tells} tells, ${r.findings.length - tells} smells\n`);
      for (const f of r.findings) process.stdout.write(formatFinding(r.path, f) + '\n');
    }
    if (total > 0) process.stdout.write(`\nNext: humanize fix <file> rewrites them in a fresh session (add --write to apply).\n`);
  }
  process.exit(total === 0 ? 0 : 1);
}

function cmdFix(args: Args) {
  const file = args.positional[0];
  if (!file) fail('fix needs a file');
  const { path, source } = readInput(file, args.flags.get('--as')?.[0]);
  const ex = extract(path, source, registerFlag(args));
  if (ex.passages.length === 0) fail(`found no spoken lines or copy in ${path}`);
  const keep = keepPhrases(ex.kind, source, ex.passages, args.flags.get('--keep') ?? []);
  const model = args.flags.get('--model')?.[0] ?? 'opus';
  const fixed = runFix({ passages: ex.passages, register: ex.register, keep, model, notes: args.flags.get('--note') ?? [] });
  const changed = fixed.filter((f) => f.changed);
  const problems = fixed.filter((f) => f.missingKeep.length > 0 || (f.changed && f.after.some((x) => x.severity === 'tell')));

  let wrote = false;
  let skipped = 0;
  if (args.bools.has('--write') && file !== '-' && changed.length > 0) {
    const out = writeBack(ex.kind, source, changed.filter((f) => f.missingKeep.length === 0).map((f) => ({ passage: f.passage, text: f.text })));
    writeFileSync(path, out.source);
    wrote = true;
    skipped = out.skipped.length;
  }

  if (args.bools.has('--json')) {
    process.stdout.write(
      JSON.stringify(
        {
          path,
          register: ex.register,
          wrote,
          passages: fixed.map((f) => ({
            line: f.passage.line,
            label: f.passage.label,
            before: f.passage.text,
            after: f.text,
            changed: f.changed,
            why: f.why,
            tellsBefore: f.before.filter((x) => x.severity === 'tell').length,
            tellsAfter: f.after.filter((x) => x.severity === 'tell').length,
            missingKeep: f.missingKeep,
          })),
        },
        null,
        2,
      ) + '\n',
    );
  } else {
    process.stdout.write(`${path}  (${ex.kind}, ${ex.register}): ${changed.length} of ${fixed.length} passages rewritten\n\n`);
    for (const f of fixed) {
      if (!f.changed) continue;
      const where = f.passage.label ? ` [${f.passage.label}]` : '';
      process.stdout.write(`line ${f.passage.line}${where}  ${f.why}\n  - ${f.passage.text}\n  + ${f.text}\n`);
      if (f.missingKeep.length) process.stdout.write(`  ! lost keep phrase: ${f.missingKeep.map((k) => `"${k}"`).join(', ')} (not written)\n`);
      const left = f.after.filter((x) => x.severity === 'tell');
      if (left.length) process.stdout.write(`  ! still flagged: ${left.map((x) => `${x.rule} "${x.text}"`).join('; ')}\n`);
      process.stdout.write('\n');
    }
    if (wrote) process.stdout.write(`Wrote ${path}${skipped ? ` (${skipped} passages couldn't be placed and were left as they were)` : ''}.\n`);
    else if (changed.length) process.stdout.write(`Nothing written. Run again with --write to apply.\n`);
  }
  process.exit(problems.length ? 1 : 0);
}

function cmdRules(args: Args) {
  if (args.bools.has('--json')) {
    process.stdout.write(JSON.stringify(RULES, null, 2) + '\n');
    return;
  }
  for (const r of RULES) process.stdout.write(`${r.id}  (${r.modes.join(', ')})\n  ${r.looksLike}\n  e.g. ${r.example}\n  instead: ${r.instead}\n\n`);
}

const argv = process.argv.slice(2);
const cmd = argv[0];
if (!cmd || cmd === '--help' || cmd === '-h' || cmd === 'help') {
  process.stdout.write(HELP);
  process.exit(cmd ? 0 : 2);
}
const args = parseArgs(argv.slice(1));
if (args.bools.has('--help')) {
  process.stdout.write(HELP);
  process.exit(0);
}
try {
  switch (cmd) {
    case 'check':
      cmdCheck(args);
      break;
    case 'fix':
      cmdFix(args);
      break;
    case 'rules':
      cmdRules(args);
      break;
    case 'install':
      for (const line of install(args.bools.has('--dry-run'))) process.stdout.write(line + '\n');
      break;
    case 'uninstall':
      for (const line of uninstall(args.bools.has('--dry-run'))) process.stdout.write(line + '\n');
      break;
    case 'hook':
      // A hook must never fail the tool call it watches: any error is swallowed.
      await runHook().catch(() => undefined);
      process.exit(0);
    default:
      fail(`unknown command "${cmd}"`);
  }
} catch (e) {
  process.stderr.write(`humanize: ${e instanceof Error ? e.message : String(e)}\n`);
  process.exit(2);
}
