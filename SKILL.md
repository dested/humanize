---
name: humanize
description: Take the AI tell out of words people will hear or read, so a viewer can't tell a model wrote them. Use whenever a session writes or edits a voiceover or narration script (ElevenLabs, the devlog kit's script.md, a walkthrough's script.ts vo, Shorts, ads, demo videos), lines Sal or anyone reads on camera (owner slots, Studio prompter lines), or published copy (site and landing pages, store listings, app descriptions, product cards, launch posts). Trigger on "voiceover", "VO", "narration", "script", "ElevenLabs", "Short", "ad read", "copy", "store listing", "landing page", "sounds like AI", "humanize", "make it sound human". Not for Sal's own messages (voice.md) or replies to Sal.
---

# humanize

"You have a tell. You can't perceive it, but it's there." Every script we voiced through ElevenLabs
sounded like a model wrote it. The fix isn't to sound like Sal or to fake being human.
It's to write what a real person would actually say in that situation.

You can't hear your own tell, so don't trust your ear on your own draft. Use the check, then the fix,
which runs in a fresh session.

## The method

1. **Pick the register.** What the words are for decides how loose they get:

   | register | who's talking, to whom |
   |---|---|
   | `doc` | the builder telling the story of the build, unhurried |
   | `short` | telling a friend the one interesting thing, quickly |
   | `demo` | sitting next to a coworker, showing them the screen |
   | `ad` | talking to a stranger about to scroll past |
   | `copy` | written words on a page or listing; labels can be short |
   | `talk` | anyone talking normally |

2. **Draft it by saying it.** Write it the way that person would say it out loud, then trim. Never
   write polished copy and then roughen it: the copy shape survives the roughening.
3. **Check it.** `humanize check <file>`. Treat a TELL as a fact, not an opinion.
4. **Fix it in a fresh session.** `humanize fix <file> --write`, with `--keep "<phrase>"` for
   on-screen labels and anything timed to the words, and `--note "<rule>"` for the script's own rules
   (no named viewer, a word that must land last). Walkthrough `trigger` phrases are kept by
   themselves. Read the before/after it prints before you voice anything.
5. **Check again**, then voice it. The devlog kit and the walkthrough kit run the check before they
   bill ElevenLabs.

Never fake it: no "um", "uh", "like" or "you know" as filler, no fake stumbles, no forced slang. Just
ordinary phrasing, with subjects and verbs, "so", "because" and "but" joining thoughts, plain words, and
sentences of mixed length, mostly medium.

## The tells

From our own scripts. `humanize rules` lists what the check catches mechanically; the fix pass also
looks for the ones a regex can't catch.

| tell | ours | what a person says |
|---|---|---|
| fragments stacked for rhythm | "Two nights. The first built the app. The second threw away how it looked…" | "This took two nights. The first night I built the app, and the second night I threw out the whole look…" |
| things doing verbs | "One size. The snapback adjusts." / "The whole table lands as plain text." | "One size, with an adjustable snapback." / "The whole table comes in as plain text." |
| "not X, Y" / "X, not Y" | "Live, not yesterday's export." / "They are not recordings, and they are not a speech service." | "The numbers are live." / "They're not recordings, and I'm not using a text-to-speech service either." |
| the same word starting each item | "No samples, no instruments, no libraries." | "There aren't any samples or instruments in it." |
| a question asked only to answer it | "And the long pages? They just keep going." | "The long pages scroll all the way down." |
| compressed riddles | "fine big, and wrong small" / "Express trusts the first, and does the second" | "it looked fine big, but at icon size it stopped looking like Santa" |
| cute reversals | "Nothing posts until you post it." / "Every decision is mine, and so are the mistakes." | "Nothing gets posted until you post it yourself." |
| a mic-drop last line | "…And I have never heard it. I can't hear." | end on the point in a normal sentence, or just stop |
| colons and dashes in spoken lines | "The app flags it: changed since you opened." | "The app puts a flag on it that says changed since you opened." |
| lists recited as a sentence | "Name, email, plan, renewal date." | "That's the name, the email, the plan and the renewal date." |
| small words dropped to sound crisp | "Settings page shows every option" | "the Settings page shows every option" |
| "simply", "quietly", "seamless", "here's the kicker" | "the server simply vanished" | "the server just crashed" |

People do use fragments and uncontracted words when they talk (we measured it on Sal's recordings), so
one fragment is a smell, not a tell. Stacks of them, and the rest of this table, are what give it away.

## Commands

```
humanize check <file...> [--register r] [--json] [--tells]     exit 0 clean, 1 found, 2 error
humanize fix <file> [--register r] [--keep p]... [--note n]... [--model opus] [--write] [--json]
humanize rules [--json]
humanize --help
```

- It reads the devlog kit's `script.md` (narration lines and `@owner` slots), a walkthrough's
  `script.ts` (each scene's `vo`), Markdown (as copy) and plain text (as speech). `-` reads stdin;
  add `--as name.md` to say what it is.
- `fix` runs `claude -p` on the subscription with `ANTHROPIC_API_KEY` stripped, no tools and no
  settings, so it starts clean. It keeps facts, keep phrases and length (about 20%), retries once
  when it misses, and exits 1 if something still fails. `--write` only writes the passages that
  passed their keep phrases.
- A PostToolUse hook runs the check whenever a session writes a script file (devlog `script.md`,
  walkthrough `script.ts`, `*voiceover*`, `*narration*`, `*script*`, `*copy*`, `*listing*` .md/.txt
  outside `plans/`) and hands back the tells. It reports and never blocks.

## Install

```
git clone https://github.com/dested/humanize && cd humanize && bun install && bun link
humanize install        # links this skill and adds the hook; --dry-run to preview, humanize uninstall to undo
```

Calibration: `bun scripts/calibrate.ts --ai <AI-written scripts> --human <transcripts of people talking>`
prints each rule's hits per 100 sentences on both.
