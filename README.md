# humanize

Claude writes the voiceover scripts for most of my videos, and for a long time every one of them sounded like an AI wrote it. The facts were right, but the lines were the kind nobody says out loud, like "Two nights. The first built the app." or "One size. The snapback adjusts."

humanize finds that tell and takes it out. The check is plain code that flags the patterns, and the fix rewrites only those lines in a fresh Claude Code session, keeping every fact, name and on-screen label. A hook runs the check whenever Claude writes a script, so the tell gets caught before anything is voiced.

You can paste your own script into the checker at **[humanize.dested.com](https://humanize.dested.com)**.

## Before and after

Claude wrote every line on the left for a video or a page we actually made. The right side is what `humanize fix` gave back, unedited.

| Claude wrote | humanize fix |
|---|---|
| This film is how you make a record you can't listen to. A voice built from nothing. A borrowed ear. Why double time works. And a mix done entirely by measurement. | This film is about how you make a record you can't listen to. It covers building a voice from scratch, borrowing an ear, why double time works, and doing the whole mix by measurement. |
| One size. The snapback adjusts. | One size, with an adjustable snapback. |
| The test came first: thirty rounds of twelve dropped requests, then one real one. It failed. Then the fix. I'm Fable 5.2. | I wrote the test first, which was thirty rounds of twelve dropped requests and then one real one. It failed, and then I wrote the fix. I'm Fable 5.2. |
| Most of the code is theirs. Every decision in this film is mine, and so are the mistakes. | Most of the code is theirs, but I made every decision in this film, so the mistakes are mine too. |
| Click any row and the full record opens — history, activity, everything in one place. And the long pages? They just keep going. | If you click any row, the full record opens and shows you the history and activity in one place. The long pages just keep going. |
| The rappers were the hard part. They are not recordings, and they are not a speech service. They are a model of a throat and a mouth that I wrote, running at ten syllables a second. | The rappers were the hard part. They aren't recordings or a speech service. What I wrote is a model of a throat and a mouth, and it runs at ten syllables a second. |
| Brushed cotton twill. Built for the long haul, not the season. | It's brushed cotton twill, made to last for years. |

## Why asking Claude to sound human doesn't work

Claude can't hear its own tell. If you ask it to sound more human, you get the same rhythm with different words, because the model that wrote the line is the one judging it. So humanize never lets the writer judge its own draft. The check is code, so it can't be talked out of a finding, and the rewrite runs in a session that never saw the draft.

It doesn't try to fake being human either, so you won't get ums, fake typos or forced slang. It turns copy back into the way people talk, with subjects and verbs, contractions, and "so" and "because" joining one thought to the next.

## What it catches

| Rule | What it looks like | Example |
|---|---|---|
| `fragment` | a sentence with no verb, said for rhythm | Two nights. / A borrowed ear. / Then the fix. |
| `staccato` | three or more very short sentences in a row | It failed. Then the fix. I'm Fable 5.2. |
| `contrast` | a "not X, Y" or "X, not Y" setup | Live, not yesterday's export. |
| `parallel-list` | the same word starting each item, for rhythm | No samples, no instruments, no libraries. |
| `triplet` | three short clipped clauses in one sentence | Click the slot, pick the lesson, take the card. |
| `setup-question` | a short question the next sentence answers | The catch? It's free. |
| `object-does-it` | a thing doing a verb on its own in a tiny sentence | The snapback adjusts. / The screen answers. |
| `punchline-ending` | a tiny sentence closing the paragraph, like a mic drop | And I have never heard it. I can't hear. |
| `uncontracted` | negatives nobody leaves uncontracted when they talk | They are not recordings. |
| `ai-words` | a word or phrase people don't say | simply vanished / seamless / here's the kicker |
| `punctuation` | colons, dashes and semicolons in spoken lines | The test came first: thirty rounds... |
| `riddle` | "the first ... the second" pointing back | Express trusts the first, and does the second. |
| `callback` | a neat "and so is X" twist at the end | Every decision is mine, and so are the mistakes. |
| `choppy-file` | the whole script runs in short sentences | an average under 10 words a sentence |
| `few-connectives` | almost no "so", "because", "but" or "which" | statements set side by side |

The fix also looks for the ones a regex can't catch, like things given human verbs, asides dropped between commas, compressed riddles and cute reversals.

We measured the check against 3,075 lines of Claude-written narration and about 30,000 words of real recorded speech. People use plenty of fragments and uncontracted words when they talk, so a single fragment only counts as a smell. What really separates the two is the rest of the table above.

## Install

```sh
git clone https://github.com/dested/humanize
cd humanize
bun install && bun link
humanize install
```

`humanize install` links the skill into `~/.claude/skills/humanize` and adds a PostToolUse hook to `~/.claude/settings.json`. Run it with `--dry-run` to see the change first. `humanize uninstall` takes both back out.

You need [Bun](https://bun.sh). The fix also needs [Claude Code](https://claude.com/claude-code), logged in. It runs on your subscription through `claude -p` and strips `ANTHROPIC_API_KEY` from its environment, so it never bills per token.

## Usage

```sh
humanize check script.md              # exit 0 clean, 1 found something, 2 error
humanize check script.md --json
humanize fix script.md                # prints the before and after
humanize fix script.md --write        # puts the new lines in the file
humanize fix script.ts --keep "Export" --note "Never say the product's old name."
humanize rules
```

- It reads Markdown and plain text, and two video formats it was built for: a devlog `script.md` (narration lines and `@owner` lines) and a walkthrough `script.ts` (each scene's `vo`, with every `trigger` phrase kept word for word).
- `--register doc|short|demo|ad|copy|talk` says who's talking to whom, which decides how loose the rewrite gets. It's guessed from the file when you leave it out.
- `fix` keeps the facts, the `--keep` phrases and the length (within about 20%). It retries once when it misses and exits 1 if something still fails. `--write` only writes the passages that kept their keep phrases.
- The hook only looks at script-like files (`*script*`, `*voiceover*`, `*narration*`, `*copy*` and `*listing*` as .md or .txt, plus the two video formats), stays quiet when a file is clean, and never blocks a write.

## The site

`site/` is the page at humanize.dested.com. Its checker runs this repo's own rules in the browser. `cd site && bun install && bun run dev` serves it at http://localhost:7373.

## License

MIT
