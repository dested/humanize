import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import type { Mode } from '../../src/extract.ts';
import { check, countLine, ruleOf, type Mark } from './check.ts';
import { CHECK_OUTPUT, FIX_OUTPUT, HOOK_OUTPUT, PAIRS, SAMPLES, type Sample } from './samples.ts';

const REPO = 'https://github.com/dested/humanize';

export function App() {
  return (
    <div className="min-h-screen">
      <Header />
      <main>
        <Hero />
        <Pairs />
        <HowItWorks />
        <Install />
      </main>
      <Footer />
    </div>
  );
}

function Header() {
  return (
    <header className="mx-auto flex max-w-6xl items-center justify-between px-5 pt-6 sm:px-8">
      <a href="#top" className="font-script text-xl font-bold tracking-tight">
        humanize
      </a>
      <nav className="flex items-center gap-5 text-[15px] text-graphite sm:gap-7">
        <a className="hover:text-ink" href="#how">
          How it works
        </a>
        <a className="hover:text-ink" href="#install">
          Install
        </a>
        <a className="text-ink underline decoration-pencil decoration-2 underline-offset-4 hover:text-pencil" href={REPO}>
          GitHub
        </a>
      </nav>
    </header>
  );
}

function Hero() {
  return (
    <section id="top" className="mx-auto max-w-6xl px-5 pt-14 pb-20 sm:px-8 sm:pt-20">
      <h1 className="max-w-5xl text-[2.9rem] leading-[0.95] font-[740] tracking-[-0.035em] sm:text-7xl lg:text-[6.25rem]">
        Your scripts sound like an AI wrote them
      </h1>
      <Checker />
    </section>
  );
}

function Checker() {
  const [sampleId, setSampleId] = useState(SAMPLES[0]?.id ?? 'short');
  const sample: Sample = SAMPLES.find((s) => s.id === sampleId) ?? (SAMPLES[0] as Sample);
  const [text, setText] = useState(sample.before);
  const [yoursMode, setYoursMode] = useState<Mode>('spoken');
  const [showAfter, setShowAfter] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const [drawing, setDrawing] = useState(true);
  const area = useRef<HTMLTextAreaElement>(null);

  const mode: Mode = sample.id === 'yours' ? yoursMode : sample.mode;
  const result = useMemo(() => check(text, mode), [text, mode]);
  const order = useMemo(
    () =>
      result.findings
        .map((f, i) => ({ f, i, at: result.located.get(i)?.start ?? Number.MAX_SAFE_INTEGER }))
        .sort((a, b) => a.at - b.at),
    [result],
  );

  useEffect(() => {
    setDrawing(true);
    const t = window.setTimeout(() => setDrawing(false), 2600);
    return () => window.clearTimeout(t);
  }, [sampleId]);

  const pick = (s: Sample) => {
    setSampleId(s.id);
    setText(s.before);
    setShowAfter(false);
    setActive(null);
    if (s.id === 'yours') window.setTimeout(() => area.current?.focus(), 0);
  };

  const select = (i: number) => {
    const r = result.located.get(i);
    const el = area.current;
    if (!r || !el) return;
    el.focus();
    el.setSelectionRange(r.start, r.end);
  };

  return (
    <div className="mt-10 sm:mt-14">
      <div role="tablist" aria-label="Samples" className="flex flex-wrap gap-2">
        {SAMPLES.map((s) => (
          <button
            key={s.id}
            role="tab"
            aria-selected={s.id === sampleId}
            onClick={() => pick(s)}
            className={
              'rounded-full border px-4 py-1.5 text-[15px] transition-colors ' +
              (s.id === sampleId
                ? 'border-ink bg-ink text-white'
                : 'border-rule bg-sheet text-ink hover:border-graphite')
            }
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:gap-8">
        <div>
          <div className="sheet">
            <Editor
              text={text}
              onChange={(v) => {
                setText(v);
                setDrawing(false);
              }}
              marks={result.marks}
              active={active}
              drawing={drawing}
              areaRef={area}
              placeholder="Paste a script, a voiceover or some copy"
            />
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-4">
              <span className="text-2xl font-[720] tracking-tight text-pencil" aria-live="polite">
                {text.trim() ? countLine(result.findings) : 'Nothing to check yet'}
              </span>
              {sample.id === 'yours' && (
                <div className="flex rounded-full border border-rule bg-sheet p-0.5 text-sm" role="group" aria-label="What it is">
                  {(['spoken', 'copy'] as const).map((m) => (
                    <button
                      key={m}
                      onClick={() => setYoursMode(m)}
                      aria-pressed={yoursMode === m}
                      className={'rounded-full px-3 py-1 ' + (yoursMode === m ? 'bg-wash text-ink' : 'text-graphite hover:text-ink')}
                    >
                      {m === 'spoken' ? 'Spoken' : 'Written'}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              onClick={() => setShowAfter((v) => !v)}
              aria-expanded={showAfter}
              className="rounded-full bg-pencil px-5 py-2 text-[15px] font-[600] text-white hover:bg-[#174ea9]"
            >
              {showAfter ? 'Hide the rewrite' : 'Show the rewrite'}
            </button>
          </div>
          {showAfter && <After sample={sample} mode={mode} />}
        </div>

        <ol className="flex flex-col gap-2 self-start" aria-label="What the check found">
          {order.map(({ f, i }) => {
            const rule = ruleOf(f);
            return (
              <li key={i}>
                <button
                  onMouseEnter={() => setActive(i)}
                  onMouseLeave={() => setActive(null)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  onClick={() => select(i)}
                  className={
                    'w-full border-l-2 py-1.5 pr-2 pl-3 text-left transition-colors ' +
                    (active === i ? 'border-pencil bg-wash' : 'border-nonphoto hover:bg-sheet')
                  }
                >
                  <span className="block text-[15px] leading-snug font-[620]">
                    {capital(rule?.looksLike ?? f.rule)}
                    {f.severity === 'smell' && <span className="font-[450] text-graphite"> (once is fine)</span>}
                  </span>
                  <span className="mt-0.5 block font-script text-[13.5px] leading-snug text-graphite">“{f.text}”</span>
                </button>
              </li>
            );
          })}
          {text.trim() !== '' && order.length === 0 && (
            <li className="border-l-2 border-nonphoto py-1.5 pl-3 text-[15px] text-graphite">
              Nothing the check can catch. A person might still hear it, so read it out loud.
            </li>
          )}
        </ol>
      </div>
    </div>
  );
}

function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function After({ sample, mode }: { sample: Sample; mode: Mode }) {
  const after = sample.after;
  const count = useMemo(() => (after ? countLine(check(after, mode).findings) : ''), [after, mode]);
  if (after === null) {
    return (
      <div className="mt-6 border-l-2 border-pencil bg-sheet px-5 py-4">
        <p className="text-[17px] leading-relaxed">
          The rewrite runs on your machine, in a fresh Claude Code session that never saw your draft.
        </p>
        <Code>{'humanize fix your-script.md --write'}</Code>
        <a href="#install" className="mt-3 inline-block text-[15px] text-pencil underline underline-offset-4">
          Install it
        </a>
      </div>
    );
  }
  return (
    <div className="mt-6">
      <div className="mb-2 flex items-baseline justify-between gap-3 text-[15px]">
        <span className="font-[620]">After humanize fix</span>
        <span className="text-graphite">{count}</span>
      </div>
      <div className="sheet">
        <p className="script">{after}</p>
      </div>
    </div>
  );
}

function Editor(props: {
  text: string;
  onChange: (v: string) => void;
  marks: Mark[];
  active: number | null;
  drawing: boolean;
  areaRef: RefObject<HTMLTextAreaElement | null>;
  placeholder: string;
}) {
  const { text, onChange, marks, active, drawing, areaRef, placeholder } = props;
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // The backdrop sets the height; the textarea fills it, so nothing ever scrolls out of sync.
    if (box.current) box.current.style.minHeight = '9rem';
  }, []);
  return (
    <div ref={box} className="relative">
      <div aria-hidden className={'script backdrop' + (drawing ? ' drawing' : '')}>
        <Marked text={text} marks={marks} active={active} />
        {'\n'}
      </div>
      <textarea
        ref={areaRef}
        className="script editor"
        value={text}
        spellCheck={false}
        placeholder={placeholder}
        aria-label="Script to check"
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

function Marked({ text, marks, active }: { text: string; marks: Mark[]; active: number | null }) {
  const out: ReactNode[] = [];
  let at = 0;
  marks.forEach((m, k) => {
    if (m.start > at) out.push(text.slice(at, m.start));
    out.push(
      <mark
        key={k}
        className="mk"
        data-sev={m.severity}
        data-active={active !== null && m.findings.includes(active) ? '' : undefined}
        style={{ '--i': k } as CSSProperties}
      >
        {text.slice(m.start, m.end)}
      </mark>,
    );
    at = m.end;
  });
  if (at < text.length) out.push(text.slice(at));
  return <>{out}</>;
}

function Pairs() {
  return (
    <section className="border-t border-rule bg-sheet">
      <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
        <h2 className="max-w-3xl text-4xl leading-[1.02] font-[700] tracking-[-0.025em] sm:text-5xl">
          What it did to our own scripts
        </h2>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-graphite">
          Claude wrote every line on the left for a video or a page we actually made. The right side is what humanize fix
          gave back, unedited.
        </p>
        <div className="mt-12 flex flex-col gap-10">
          {PAIRS.map((p, i) => (
            <PairRow key={i} from={p.from} before={p.before} after={p.after} />
          ))}
        </div>
      </div>
    </section>
  );
}

function PairRow({ from, before, after }: { from: string; before: string; after: string }) {
  const marks = useMemo(() => check(before, from === 'A product card' ? 'copy' : 'spoken').marks, [before, from]);
  return (
    <div>
      <div className="mb-2 text-[15px] text-graphite">{from}</div>
      <div className="grid gap-px border border-rule bg-rule md:grid-cols-2">
        <p className="script bg-paper/60 px-5 py-4 text-graphite">
          <Marked text={before} marks={marks} active={null} />
        </p>
        <p className="script bg-sheet px-5 py-4">{after}</p>
      </div>
    </div>
  );
}

function HowItWorks() {
  return (
    <section id="how" className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
      <h2 className="max-w-3xl text-4xl leading-[1.02] font-[700] tracking-[-0.025em] sm:text-5xl">
        Why asking Claude to sound human doesn't work
      </h2>
      <div className="mt-6 max-w-2xl space-y-4 text-lg leading-relaxed">
        <p>
          Claude can't hear its own tell. Ask it to sound more human and you get the same rhythm with different words. So
          humanize never asks the writer to judge its own draft.
        </p>
        <p>
          The check is plain code, so it can't be talked out of a finding. The rewrite runs in a fresh Claude Code session
          that never saw the draft. It keeps every fact, name and on-screen label, then checks its own work. And a hook runs
          the check every time Claude writes a script, so the tell gets caught before anything is voiced.
        </p>
      </div>
      <div className="mt-12 grid gap-6 lg:grid-cols-2">
        <Terminal title="humanize check" body={CHECK_OUTPUT} />
        <Terminal title="humanize fix" body={FIX_OUTPUT} />
        <div className="lg:col-span-2">
          <Terminal title="The hook" body={HOOK_OUTPUT} />
        </div>
      </div>
    </section>
  );
}

function Terminal({ title, body }: { title: string; body: string }) {
  return (
    <figure className="min-w-0">
      <figcaption className="mb-2 font-script text-[15px] font-bold">{title}</figcaption>
      <pre className="term border border-rule bg-sheet p-4 text-ink">{body}</pre>
    </figure>
  );
}

function Install() {
  return (
    <section id="install" className="border-t border-rule bg-sheet">
      <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
        <h2 className="text-4xl leading-[1.02] font-[700] tracking-[-0.025em] sm:text-5xl">Install</h2>
        <ol className="mt-10 grid gap-8 md:grid-cols-3">
          <Step n={1} title="Get the CLI">
            <Code>{'git clone https://github.com/dested/humanize\ncd humanize\nbun install && bun link'}</Code>
          </Step>
          <Step n={2} title="Hook it into Claude Code">
            <Code>{'humanize install'}</Code>
            <p className="mt-3 text-[15px] leading-relaxed text-graphite">
              Links the skill into ~/.claude/skills and adds the hook to your settings. Run it with --dry-run first if you
              want to see the change.
            </p>
          </Step>
          <Step n={3} title="Use it">
            <Code>{'humanize check script.md\nhumanize fix script.md --write'}</Code>
          </Step>
        </ol>
        <p className="mt-10 max-w-2xl text-lg leading-relaxed">
          You need Bun. The fix also needs Claude Code, logged in: it runs on your subscription through claude -p and strips
          any API key from its environment, so it never bills per token.
        </p>
      </div>
    </section>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="min-w-0">
      <div className="flex items-baseline gap-3">
        <span className="font-script text-2xl font-bold text-pencil">{n}</span>
        <h3 className="text-xl font-[650]">{title}</h3>
      </div>
      <div className="mt-3">{children}</div>
    </li>
  );
}

function Code({ children }: { children: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="relative mt-3 border border-rule bg-paper">
      <pre className="term p-4 pr-20">{children}</pre>
      <button
        onClick={() => {
          void navigator.clipboard.writeText(children).then(() => {
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1500);
          });
        }}
        className="absolute top-2 right-2 rounded-full border border-rule bg-sheet px-3 py-1 text-[13px] hover:border-graphite"
      >
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}

function Footer() {
  return (
    <footer className="mx-auto flex max-w-6xl flex-wrap items-baseline justify-between gap-4 px-5 py-10 text-[15px] text-graphite sm:px-8">
      <span>The copy on this page passes humanize check. The quotes don't, on purpose.</span>
      <span className="flex gap-5">
        <a className="hover:text-ink" href={REPO}>
          GitHub
        </a>
        <span>MIT</span>
      </span>
    </footer>
  );
}
