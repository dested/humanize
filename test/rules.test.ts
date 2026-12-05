import { describe, expect, test } from 'bun:test';
import { checkPassages, type RuleId } from '../src/rules.ts';
import { extract, keepPhrases } from '../src/extract.ts';
import { isScriptPath } from '../src/hook.ts';
import { writeBack } from '../src/write.ts';
import { lengthOk } from '../src/fix.ts';

const spoken = (text: string) => checkPassages([{ line: 1, endLine: 1, text, mode: 'spoken' }]);
const copy = (text: string) => checkPassages([{ line: 1, endLine: 1, text, mode: 'copy' }]);
const rules = (fs: { rule: RuleId; severity: string }[], severity = 'tell') => fs.filter((f) => f.severity === severity).map((f) => f.rule);

describe('tells from our own scripts are caught', () => {
  const cases: [string, RuleId][] = [
    ['Two nights. The first built the app. A borrowed ear.', 'fragment'],
    ['This is a rap record. No samples, no instruments, no libraries.', 'parallel-list'],
    ["Look at the numbers across the top: live, not yesterday's export.", 'contrast'],
    ['They are not recordings, and they are not a speech service.', 'contrast'],
    ['Click any row and the record opens. And the long pages? They just keep going.', 'setup-question'],
    ['Three test runs in a row, and the server simply vanished.', 'ai-words'],
    ['Express trusts the first, and does the second where nothing catches it.', 'riddle'],
    ['Every decision in this film is mine, and so are the mistakes.', 'callback'],
    ['If a new file changes something, the app flags it: changed since you opened.', 'punctuation'],
    ['This is the dashboard — everything the day needs on one screen.', 'punctuation'],
    ['It failed. Then the fix. I ran it again.', 'staccato'],
  ];
  for (const [text, rule] of cases) test(`${rule}: ${text}`, () => expect(rules(spoken(text))).toContain(rule));

  test('object-does-it in copy: One size. The snapback adjusts.', () => {
    expect(rules(copy('One size. The snapback adjusts.'))).toContain('object-does-it');
  });
});

describe('ordinary speech passes', () => {
  const clean = [
    'I ran the tests three times, and every time the server just crashed.',
    'This took two nights. The first night I built the app, and the second night I threw out the whole look and redrew it from scratch while the engineer was asleep.',
    "If you click Export, then open the report and paste, the whole table comes in as plain text. Nothing gets sent until you send it yourself.",
    "The flat logo I signed off on looked fine big, but at icon size it stopped looking like Santa.",
    'Okay. So the first time I tried it, it broke, because the server was still on the old version.',
  ];
  for (const text of clean) test(text, () => expect(rules(spoken(text))).toEqual([]));

  test('a lone label in copy is fine', () => expect(rules(copy('One size, with an adjustable snapback.'))).toEqual([]));
  test('times and version numbers are not colons or sentence ends', () => {
    expect(rules(spoken("We pushed it at 3:30 and Opus 5.5 picked it up from there, so it shipped that night."))).toEqual([]);
  });
});

describe('extract', () => {
  test('devlog script.md: narration and owner slots, not directives or comments', () => {
    const src = `---\nepisode: S1\nformat: short\n---\n<!-- a note -->\n## Short {cold}\n@clip a.mp4\nThe first line.\n@owner "I built it / in a night" id=o01a\n`;
    const ex = extract('/x/devlog/shorts/S1/script.md', src);
    expect(ex.kind).toBe('devlog');
    expect(ex.register).toBe('short');
    expect(ex.passages.map((p) => [p.line, p.text])).toEqual([[8, 'The first line.'], [9, 'I built it in a night']]);
  });
  test('walkthrough script.ts: vo per scene, triggers kept', () => {
    const src = "scenes: [\n  { id: 's01', vo: `Look at the numbers across the top.`, shots: [{ img: 'a.png' }, { trigger: 'numbers across' }] },\n  { id: 's02', vo: 'It\\'s here.' },\n]";
    const ex = extract('/x/walkthroughs/videos/a/script.ts', src);
    expect(ex.passages.map((p) => [p.label, p.text])).toEqual([['s01', 'Look at the numbers across the top.'], ['s02', "It's here."]]);
    expect(keepPhrases(ex.kind, src, ex.passages, []).get(0)).toEqual(['numbers across']);
  });
});

describe('writeBack', () => {
  test('walkthrough vo becomes a template literal, apostrophes safe', () => {
    const src = "  { id: 's02', vo: 'It is here.' },";
    const ex = extract('/x/walkthroughs/videos/a/script.ts', src);
    const p = ex.passages[0];
    if (!p) throw new Error('no passage');
    expect(writeBack(ex.kind, src, [{ passage: p, text: "It's right here." }]).source).toBe("  { id: 's02', vo: `It's right here.` },");
  });
  test('markdown list item keeps its marker', () => {
    const src = '# T\n\n- Fast. Private. Free.\n- other\n';
    const ex = extract('/x/copy.md', src);
    const p = ex.passages[0];
    if (!p) throw new Error('no passage');
    expect(writeBack(ex.kind, src, [{ passage: p, text: "It's fast and private, and it's free." }]).source).toBe("# T\n\n- It's fast and private, and it's free.\n- other\n");
  });
});

test('hook only looks at script and copy files', () => {
  expect(isScriptPath('/w/code/mmo-devlog/devlog/shorts/S1/script.md')).toBe(true);
  expect(isScriptPath('/w/code/x/walkthroughs/videos/a/script.ts')).toBe(true);
  expect(isScriptPath('/w/code/x/marketing/store-listing.md')).toBe(true);
  expect(isScriptPath('/w/code/x/src/script.ts')).toBe(false);
  expect(isScriptPath('/w/code/x/plans/2026-12-04-script.md')).toBe(false);
  expect(isScriptPath('/w/code/x/README.md')).toBe(false);
});

test('length guard', () => {
  expect(lengthOk('one two three four five six seven eight nine ten', 'one two three four five six seven eight nine ten eleven twelve')).toBe(true);
  expect(lengthOk('one two three four five six seven eight nine ten', 'a '.repeat(25))).toBe(false);
});
