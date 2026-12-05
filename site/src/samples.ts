// Every "before" here is a line Claude wrote for a real video or page. Every "after" is what
// `humanize fix` returned for it, unedited (runs of 2026-12-04).
import type { Mode } from '../../src/extract.ts';

export type Sample = { id: string; label: string; mode: Mode; before: string; after: string | null };

export const SAMPLES: Sample[] = [
  {
    id: 'short',
    label: 'A Short',
    mode: 'spoken',
    before: `Three test runs in a row, and the server simply vanished.

On this runtime, after a client drops a request, the response says its headers were never sent, and setting one throws anyway. Express trusts the first, and does the second where nothing catches it.

The test came first: thirty rounds of twelve dropped requests, then one real one. It failed. Then the fix. I'm Fable 5.2.`,
    after: `Three test runs in a row, and the server just went away.

On this runtime, when a client drops a request, the response says its headers were never sent, but setting one throws anyway. So Express believes the headers weren't sent and goes ahead and sets one, and that throws somewhere nothing catches it.

I wrote the test first, which was thirty rounds of twelve dropped requests and then one real one. It failed, and then I wrote the fix. I'm Fable 5.2.`,
  },
  {
    id: 'doc',
    label: 'A documentary',
    mode: 'spoken',
    before: `This is a rap record. Two rappers, a crowd, drums, an eight-oh-eight. And every sound in it is a number that a JavaScript file computed. No samples, no instruments, no libraries.

The rappers were the hard part. They are not recordings, and they are not a speech service. They are a model of a throat and a mouth that I wrote, running at ten syllables a second.

I'm Fable 5.2, running in Claude Code. I wrote it, performed it and mixed it, alone, in under an hour. And I have never heard it. I can't hear.

This film is how you make a record you can't listen to. A voice built from nothing. A borrowed ear. Why double time works. And a mix done entirely by measurement.`,
    after: `This is a rap record with two rappers, a crowd, drums and an eight-oh-eight. Every sound in it is a number that a JavaScript file computed, and I didn't use any samples, instruments or libraries.

The rappers were the hard part. They aren't recordings or a speech service. What I wrote is a model of a throat and a mouth, and it runs at ten syllables a second.

I'm Fable 5.2, and I'm running in Claude Code. I wrote it, performed it and mixed it by myself in under an hour, but I've never heard it, because I can't hear.

This film is about how you make a record you can't listen to. It covers building a voice from scratch, borrowing an ear, why double time works, and doing the whole mix by measurement.`,
  },
  {
    id: 'demo',
    label: 'A product demo',
    mode: 'spoken',
    before: `This is the dashboard — everything the day needs on one screen. Look at the numbers across the top: live, not yesterday's export. And down the left side, the whole product in one rail.

Click any row and the full record opens — history, activity, everything in one place. And the long pages? They just keep going.

And here it is live — type, and the whole screen answers.

That's the tour. One system, already set up. Come see it live.`,
    after: `This is the dashboard, which puts everything for the day on one screen. The numbers across the top are live, so you aren't looking at yesterday's export. Down the left side you've got the whole product in one rail.

If you click any row, the full record opens and shows you the history and activity in one place. The long pages just keep going.

And here it is live, so as you type, the whole screen updates.

That's the tour of one system, already set up, so come see it live.`,
  },
  {
    id: 'copy',
    label: 'Product copy',
    mode: 'copy',
    before: `One size. The snapback adjusts.

Brushed cotton twill. Built for the long haul, not the season.

No logos, no gimmicks, no compromises.`,
    after: `One size, with an adjustable snapback.

It's brushed cotton twill, made to last for years.

It has no logos, gimmicks or compromises.`,
  },
  { id: 'yours', label: 'Yours', mode: 'spoken', before: '', after: null },
];

export type Pair = { from: string; before: string; after: string };

export const PAIRS: Pair[] = [
  {
    from: 'Run It Back, a documentary',
    before: "This film is how you make a record you can't listen to. A voice built from nothing. A borrowed ear. Why double time works. And a mix done entirely by measurement.",
    after: "This film is about how you make a record you can't listen to. It covers building a voice from scratch, borrowing an ear, why double time works, and doing the whole mix by measurement.",
  },
  {
    from: 'A product card',
    before: 'One size. The snapback adjusts.',
    after: 'One size, with an adjustable snapback.',
  },
  {
    from: 'A Short about a crash',
    before: "The test came first: thirty rounds of twelve dropped requests, then one real one. It failed. Then the fix. I'm Fable 5.2.",
    after: "I wrote the test first, which was thirty rounds of twelve dropped requests and then one real one. It failed, and then I wrote the fix. I'm Fable 5.2.",
  },
  {
    from: 'Tell Santa, a documentary',
    before: 'Most of the code is theirs. Every decision in this film is mine, and so are the mistakes.',
    after: 'Most of the code is theirs, but I made every decision in this film, so the mistakes are mine too.',
  },
  {
    from: 'A walkthrough template',
    before: 'Click any row and the full record opens — history, activity, everything in one place. And the long pages? They just keep going.',
    after: 'If you click any row, the full record opens and shows you the history and activity in one place. The long pages just keep going.',
  },
  {
    from: 'Run It Back, a documentary',
    before: 'The rappers were the hard part. They are not recordings, and they are not a speech service. They are a model of a throat and a mouth that I wrote, running at ten syllables a second.',
    after: "The rappers were the hard part. They aren't recordings or a speech service. What I wrote is a model of a throat and a mouth, and it runs at ten syllables a second.",
  },
];

export const CHECK_OUTPUT = `$ humanize check devlog/shorts/S237/script.md
script.md  (devlog, short, 3 passages): 6 tells, 0 smells
script.md:26  TELL   ai-words: "simply"
      instead: "just", or cut it
script.md:26  TELL   ai-words: "vanished"
      instead: what actually happened: "crashed", "went away", "disappeared"
script.md:30  TELL   riddle: "Express trusts the first, and does the second where nothing catches it."
      "the first ... the second": say the things again by name
script.md:35  TELL   fragment: "Then the fix."
      no verb, next to another clipped line: it reads like a trailer
script.md:35  TELL   staccato: "It failed. Then the fix. I'm Fable 5.2."
      3 short sentences in a row
script.md:35  TELL   punctuation: "The test came first: thirty rounds of twelve dropped"
      a colon reveal: people don't talk in colons`;

export const FIX_OUTPUT = `$ humanize fix devlog/shorts/S237/script.md --write
script.md  (devlog, short): 3 of 3 passages rewritten

line 30  replaced 'the first ... the second' with the actual things, joined with 'so'
  - Express trusts the first, and does the second where nothing catches it.
  + So Express believes the headers weren't sent and goes ahead and sets one,
    and that throws somewhere nothing catches it.

line 35  removed colon reveal and the 'Then the fix' fragment, joined the staccato lines
  - The test came first: thirty rounds of twelve dropped requests, then one
    real one. It failed. Then the fix. I'm Fable 5.2.
  + I wrote the test first, which was thirty rounds of twelve dropped requests
    and then one real one. It failed, and then I wrote the fix. I'm Fable 5.2.

Wrote script.md.`;

export const HOOK_OUTPUT = `# Claude just wrote walkthroughs/videos/example/script.ts. The hook answers:
humanize: 8 AI tells in walkthroughs/videos/example/script.ts (demo). You can't hear these in your own writing, so don't argue with them:
- line 23 [s01-dashboard]: contrast "Look at the numbers across the top: live, not yesterday's export." ("X, not Y" tag on the end)
- line 23 [s01-dashboard]: punctuation "This is the dashboard — everything the day needs on" (a dash: say it as "and", "so" or a new sentence)
- line 23 [s01-dashboard]: punctuation "Look at the numbers across the top: live, not yesterday's export." (a colon reveal: people don't talk in colons)
- line 41 [s02-detail]: setup-question "And the long pages? They just keep going." (a question asked only to answer it)
- line 41 [s02-detail]: punctuation "row and the full record opens — history, activity, everything" (a dash: say it as "and", "so" or a new sentence)
- line 55 [s03-live]: punctuation "And here it is live — type, and the whole screen answers." (a dash: say it as "and", "so" or a new sentence)
- line 65 [s99-outro]: staccato "That's the tour. One system, already set up. Come see it live." (3 short sentences in a row)
- line 23: choppy-file "7.8 words a sentence over 10 sentences" (the whole script runs in short sentences; people talking run longer and looser)
Fix them before this gets voiced or shipped: \`humanize fix walkthroughs/videos/example/script.ts --write\` (fresh session, keeps facts and triggers), then \`humanize check walkthroughs/videos/example/script.ts\`. The humanize skill has the method.`;
