/* eslint-disable react-refresh/only-export-components */
import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { Frame } from './Frame';
import { Sorter, Tree, type TreeNode } from './Kit';
import { Slider, Toggle, Segmented, Verdict } from '@/components/ui/Controls';
import { Button } from '@/components/ui/Button';
import { Cite } from '@/components/ui/Cite';
import { cn } from '@/lib/utils';
import * as I from '@/lib/clinical/incont';

/* ───────────────────────── shared bits */

function Chips<V extends string>({ items, onPick, label, active }: { items: { v: V; l: string }[]; onPick: (v: V) => void; label: string; active?: V }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={label}>
      <span className="text-xs text-muted-foreground">{label}:</span>
      {items.map((p) => (
        <button key={p.v} type="button" onClick={() => onPick(p.v)} aria-pressed={active === p.v}
          className={cn('rounded-full border px-2.5 py-1 text-xs font-medium transition hover:border-primary hover:bg-primary/5', active === p.v && 'border-primary bg-primary/10')}>
          {p.l}
        </button>
      ))}
    </div>
  );
}

const RED = 'hsl(0 70% 50%)';
const GREEN = 'hsl(150 60% 40%)';
const AMBER = 'hsl(38 90% 50%)';
const BLUE = 'hsl(205 70% 50%)';
const VIOLET = 'hsl(262 60% 55%)';

/* ───────────────────────── 1. SUI pathway (AUA/SUFU 2017, amended 2023) */

const SUI_NODES: Record<string, TreeNode> = {
  start: {
    q: 'What does the leakage look like?',
    help: 'Use her words first, then a bladder diary if the pattern is unclear.',
    options: [
      { label: 'Leaks with cough, sneeze, lifting or exercise', next: 'eval' },
      { label: 'Leaks mostly with a sudden urge', result: { tone: 'info', title: 'Urgency-predominant: this is not the SUI index pathway', body: 'Start with OAB care. If she also has stress leaks (urgency-predominant mixed UI), AUA/SUFU Statement 2 requires additional evaluation before any SUI surgery.', src: ['ic-aua-sui', 'ic-aua-oab'] } },
    ],
  },
  eval: {
    q: 'Statement 1 work-up: history with bother, pelvic exam, objective SUI with a comfortably full bladder, PVR, urinalysis. What did it show?',
    options: [
      { label: 'SUI seen, PVR and urinalysis normal', next: 'index' },
      { label: 'SUI not demonstrated', result: { tone: 'warn', title: 'Additional evaluation before surgery', body: 'Statement 2: inability to demonstrate SUI calls for more testing (repeat the stress test with a fuller bladder and standing; consider urodynamics). With POP-Q stage 3 or higher prolapse, repeat the test with the prolapse reduced.', src: ['ic-aua-sui'] } },
      { label: 'Hematuria or pyuria on urinalysis', result: { tone: 'stop', title: 'Explain the urinalysis first', body: 'Unexplained hematuria or pyuria is a Statement 2 trigger. Culture and evaluate the hematuria before any anti-incontinence surgery.', src: ['ic-aua-sui'] } },
      { label: 'Raised PVR or weak stream', result: { tone: 'warn', title: 'Voiding dysfunction: test before you obstruct', body: 'An elevated PVR or significant voiding dysfunction moves her out of the index group (Statement 2). A sling adds outlet resistance; retropubic slings needed surgery for voiding dysfunction in 2.7% in TOMUS. Consider urodynamics.', src: ['ic-aua-sui', 'ic-tomus'] } },
    ],
  },
  index: {
    q: 'Any of: neurogenic LUTD, prior SUI or prolapse surgery, high-grade prolapse, urgency-predominant mixed UI?',
    options: [
      { label: 'None of these (index patient)', next: 'goal' },
      { label: 'Yes, at least one', result: { tone: 'info', title: 'Non-index patient: individualise', body: 'Urodynamics may be performed (Statement 6). Cystoscopy only with a specific reason. With a fixed, immobile urethra, options are a pubovaginal sling, retropubic sling or bulking (Statement 16). With neurogenic disease, slings may be offered after counselling about retention.', src: ['ic-aua-sui'] } },
    ],
  },
  goal: {
    q: 'Index patient: urodynamics and cystoscopy are not needed. What does she want now?',
    help: 'Statement 8: counsel on observation, PFMT, other non-surgical options and surgery.',
    options: [
      { label: 'Avoid surgery for now', next: 'cons' },
      { label: 'Surgery now', next: 'mesh' },
    ],
  },
  cons: {
    q: 'Which non-surgical option fits?',
    options: [
      { label: 'Supervised pelvic floor training', result: { tone: 'ok', title: 'Supervised PFMT, at least 3 months', body: 'At least 8 contractions 3 times a day (NICE); trial protocols hold 6-8 s and add fast contractions. Cochrane: cure 56% vs 6% without treatment (RR 8.38). Try the PFMT coach below.', src: ['ic-nice-ng123', 'ic-cochrane-pfmt', 'ic-bo-1999'] } },
      { label: 'Continence pessary or vaginal insert', result: { tone: 'ok', title: 'Device trial', body: 'ATLAS: much or very much better at 3 months in 40% with a pessary vs 49% with behavioral therapy; differences gone at 12 months. Useful for leakage limited to sport or while deciding on surgery.', src: ['ic-atlas', 'ic-aua-sui'] } },
      { label: 'BMI over 30', result: { tone: 'ok', title: 'Weight loss plus PFMT', body: 'PRIDE: losing about 8% of body weight cut weekly leaks by 47% vs 28%, driven by fewer stress leaks. NICE advises weight loss when BMI is over 30.', src: ['ic-pride', 'ic-nice-ng123'] } },
      { label: 'Not bothered enough to treat', result: { tone: 'info', title: 'Observation is a listed option', body: 'Statement 7: bother guides the decision. Observation with advice and a review date is legitimate.', src: ['ic-aua-sui'] } },
    ],
  },
  mesh: {
    q: 'After counselling on mesh risks, FDA notifications and non-mesh alternatives (Statement 10), is a synthetic sling acceptable?',
    options: [
      { label: 'Yes, mesh is acceptable', next: 'route' },
      { label: 'No mesh', next: 'nomesh' },
    ],
  },
  route: {
    q: 'Which trade-off does she prefer?',
    help: 'Statement 13: retropubic, transobturator or single-incision sling may be offered.',
    options: [
      { label: 'Best durability; accepts voiding and bladder-injury risk', result: { tone: 'ok', title: 'Retropubic midurethral sling', body: 'TOMUS: objective success 80.8% at 12 months, 51.3% at 5 years (vs 43.4% transobturator). Voiding dysfunction needing surgery 2.7%. NICE prefers this route.', src: ['ic-tomus', 'ic-tomus5', 'ic-nice-ng123'] } },
      { label: 'Avoid retropubic space and voiding problems', result: { tone: 'ok', title: 'Transobturator midurethral sling', body: 'TOMUS: 77.7% objective success at 12 months and no voiding-dysfunction surgery, but groin/thigh neurologic symptoms 9.4% vs 4.0%. NICE limits this route to specific circumstances.', src: ['ic-tomus', 'ic-nice-ng123'] } },
      { label: 'Smallest operation', result: { tone: 'ok', title: 'Single-incision mini-sling', body: 'SIMS: success 79.1% at 15 months and 72.0% at 36 months (non-inferior), but mesh exposure 3.3% and dyspareunia 11.7% vs 4.8%. AUA evidence Grade B.', src: ['ic-sims', 'ic-aua-sui'] } },
    ],
  },
  nomesh: {
    q: 'Which non-mesh option?',
    options: [
      { label: 'Durable cure; accepts a bigger operation', result: { tone: 'ok', title: 'Autologous fascial (pubovaginal) sling', body: 'SISTEr: stress-specific success 66% vs 49% for Burch at 24 months, with more UTI, voiding difficulty and urge incontinence. Required when mesh is contraindicated, e.g. urethral injury or concomitant diverticulectomy.', src: ['ic-sister', 'ic-aua-sui'] } },
      { label: 'Already having abdominal surgery', result: { tone: 'ok', title: 'Burch colposuspension', body: 'Open or laparoscopic; stress-specific success 49% at 24 months in SISTEr; retreatment 13% vs 4% for the fascial sling; wound problems are common.', src: ['ic-sister', 'ic-aua-sui'] } },
      { label: 'Lowest risk; accepts lower cure', result: { tone: 'ok', title: 'Urethral bulking (polyacrylamide hydrogel)', body: 'FDA-approved 2020 for SUI due to ISD. Versus TVT at 1 year: satisfaction 59.8% vs 95.0%, but 3 vs 19 perioperative complications. Repeat injections are common.', src: ['ic-fda-bulkamid', 'ic-pahg-tvt'] } },
    ],
  },
};

function SuiPathway() {
  return <Tree id="sui-pathway" title="SUI pathway walker" sub="AUA/SUFU guideline (2017, amended 2023): evaluation, index patient, and option by priority. Tap an earlier answer to change it." src={['ic-aua-sui']} start="start" nodes={SUI_NODES} />;
}

/* ───────────────────────── 2. PFMT coach */

function PelvicFloor({ level, phase }: { level: number; phase: I.PfmtPhase['phase'] }) {
  const L = Math.max(0, Math.min(1, level));
  const lift = 14 * L;
  const ctrlY = 206 - 26 * L;
  const ctrlX = 168 + 8 * L;
  const urethraW = 7 - 3 * L;
  const active = phase === 'squeeze' || phase === 'fast';
  return (
    <svg viewBox="0 0 320 230" className="h-auto w-full" role="img" aria-label={`Sagittal pelvis: pelvic floor ${active ? 'contracting and lifting' : 'relaxed'}`}>
      <ellipse cx={86} cy={150} rx={11} ry={26} transform="rotate(-20 86 150)" fill="currentColor" className="text-muted-foreground" opacity={0.35} />
      <text x={50} y={112} fontSize={10} fill="currentColor" className="text-muted-foreground">Pubic bone</text>
      <path d="M262 28 Q290 100 252 178" fill="none" stroke="currentColor" strokeOpacity={0.35} strokeWidth={10} strokeLinecap="round" />
      <text x={258} y={196} fontSize={10} fill="currentColor" className="text-muted-foreground">Coccyx</text>
      <ellipse cx={136} cy={108 - lift} rx={40} ry={30} fill={`hsl(48 90% 55% / ${0.25 + 0.1 * L})`} stroke="hsl(45 80% 45%)" />
      <text x={136} y={112 - lift} fontSize={11} textAnchor="middle" fill="currentColor">Bladder</text>
      <path d={`M128 ${137 - lift} Q120 ${168 - lift / 2} 110 ${200 - lift / 3}`} fill="none" stroke="hsl(45 80% 45%)" strokeWidth={urethraW} strokeLinecap="round" />
      <text x={66} y={214} fontSize={10} fill="currentColor">Urethra</text>
      <path d={`M168 ${132 - lift * 0.8} Q160 ${170 - lift / 2} 150 ${206 - lift / 3}`} fill="none" stroke="hsl(340 60% 60%)" strokeWidth={9} strokeLinecap="round" opacity={0.8} />
      <text x={150} y={224} fontSize={10} fill="currentColor" textAnchor="middle">Vagina</text>
      <path d={`M218 40 Q232 120 ${212 - 4 * L} ${168 - lift * 0.7} L ${198 - 6 * L} ${208 - lift / 3}`} fill="none" stroke="hsl(25 50% 45%)" strokeWidth={14} strokeLinecap="round" strokeLinejoin="round" opacity={0.7} />
      <text x={236} y={110} fontSize={10} fill="currentColor">Rectum</text>
      <path d={`M96 172 Q${ctrlX} ${ctrlY} 248 176`} fill="none" stroke={L > 0.05 ? RED : 'hsl(0 50% 55% / .6)'} strokeWidth={6 + 3 * L} strokeLinecap="round" />
      <text x={214} y={Math.min(226, ctrlY + 20)} fontSize={10} fill={RED} textAnchor="middle">Levator ani</text>
      {L > 0.3 && (
        <g stroke={RED} fill={RED}>
          <line x1={176} y1={192 - lift} x2={176} y2={176 - lift} strokeWidth={2} />
          <path d={`M171 ${178 - lift} L176 ${170 - lift} L181 ${178 - lift} Z`} />
        </g>
      )}
    </svg>
  );
}

function PfmtCoach() {
  const [hold, setHold] = useState(6);
  const [rest, setRest] = useState(6);
  const [reps, setReps] = useState(10);
  const [fast, setFast] = useState(3);
  const [t, setT] = useState(0);
  const [running, setRunning] = useState(false);
  const [sets, setSets] = useState(0);
  const plan = useMemo(() => ({ hold, rest, reps, fast }), [hold, rest, reps, fast]);
  const total = I.pfmtSetSeconds(plan);
  const ph = I.pfmtPhaseAt(plan, t);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setT((x) => x + 0.1), 100);
    return () => window.clearInterval(id);
  }, [running]);
  useEffect(() => {
    if (running && t >= total) { setRunning(false); setT(total); setSets((s) => Math.min(3, s + 1)); }
  }, [t, total, running]);

  const reset = () => { setRunning(false); setT(0); };
  const change = (f: (v: number) => void) => (v: number) => { f(v); reset(); };
  const label = ph.phase === 'squeeze' ? `Squeeze and lift: hold ${Math.ceil(ph.left)} s` : ph.phase === 'relax' ? `Let go fully: ${Math.ceil(ph.left)} s` : ph.phase === 'fast' ? `Fast contraction ${ph.rep} of ${fast}` : 'Set complete';
  const pct = total > 0 ? Math.min(100, (t / total) * 100) : 0;
  const idle = t === 0 && !running;
  return (
    <Frame id="pfmt-coach" title="Pelvic floor training coach" sub="Paced sets on a trial protocol: near-maximal holds with full release, then fast contractions. Watch the levator ani lift the bladder neck and narrow the urethra." src={['ic-nice-ng123', 'ic-bo-1999', 'ic-cochrane-pfmt', 'ic-niddk-kegel']}>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="min-w-0">
          <div className="rounded-xl border p-2"><PelvicFloor level={idle ? 0 : ph.level} phase={idle ? 'relax' : ph.phase} /></div>
          <div className="mt-2 text-center text-lg font-semibold" aria-live="polite" style={{ color: !idle && (ph.phase === 'squeeze' || ph.phase === 'fast') ? RED : undefined }}>{idle ? 'Press start' : label}</div>
          <div className="text-center text-xs text-muted-foreground">Slow contraction {ph.phase === 'squeeze' || ph.phase === 'relax' ? Math.min(ph.rep, reps) : reps} of {reps} · {Math.round(total)} s per set</div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted" aria-hidden><div className="h-full bg-primary" style={{ width: `${pct}%` }} /></div>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <Button onClick={() => { if (t >= total) setT(0); setRunning((r) => !r); }}>{running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}{running ? 'Pause' : 'Start'}</Button>
            <Button variant="outline" onClick={reset}><RotateCcw className="h-4 w-4" /> Reset</Button>
          </div>
          <div className="mt-3 flex items-center justify-center gap-2 text-sm">
            <span className="text-muted-foreground">Sets today:</span>
            <span className="flex gap-1" aria-label={`${sets} of 3 sets done`}>{[0, 1, 2].map((k) => <span key={k} className={cn('h-4 w-4 rounded-full border', k < sets && 'border-emerald-600 bg-emerald-500')} />)}</span>
            <button type="button" className="text-xs text-muted-foreground underline" onClick={() => setSets(0)}>clear</button>
          </div>
        </div>
        <div className="space-y-3">
          <Slider label="Hold each contraction" value={hold} min={3} max={10} unit=" s" onChange={change(setHold)} hint="Trial protocol 6-8 s; build up from 3 s if needed" />
          <Slider label="Rest between holds" value={rest} min={3} max={12} unit=" s" onChange={change(setRest)} hint="Release fully before the next squeeze" />
          <Slider label="Slow contractions per set" value={reps} min={8} max={12} onChange={change(setReps)} hint="NICE: at least 8 contractions, 3 times a day" />
          <Slider label="Fast contractions after the holds" value={fast} min={0} max={4} onChange={change(setFast)} hint="1 s squeeze, 1 s release" />
          <Verdict tone="info" title="Programme">Three sets a day for at least 3 months, supervised by a pelvic floor physiotherapist where possible. Supervised PFMT: cure 56% vs 6% without treatment.</Verdict>
          <Verdict tone="warn" title="Technique checks">Squeeze only the pelvic floor; keep abdomen and thighs soft and breathe normally. Do not train by stopping the urine stream: repeated interruption can leave urine behind and raise UTI risk.</Verdict>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────────────────── 3. SUI options compared */

const PRIORITIES: { v: I.SuiPriority; l: string }[] = [
  { v: 'success', l: 'Highest success' },
  { v: 'least-invasive', l: 'Least invasive' },
  { v: 'no-mesh', l: 'No mesh' },
  { v: 'fewer-voiding', l: 'Fewest voiding problems' },
  { v: 'less-groin', l: 'Least groin pain' },
];

function SuiOptions() {
  const [pri, setPri] = useState<I.SuiPriority>('success');
  const [open, setOpen] = useState<string | null>('rp');
  const order = useMemo(() => I.rankSui(pri), [pri]);
  const byId = Object.fromEntries(I.SUI_OPTIONS.map((o) => [o.id, o]));
  return (
    <Frame id="sui-options" title="SUI options side by side" sub="Pick what matters most to the patient and the list re-sorts. Bars show the headline success figure from each trial; tap a row for durability, harms and recovery." src={['ic-tomus', 'ic-tomus5', 'ic-sims', 'ic-sister', 'ic-pahg-tvt', 'ic-atlas', 'ic-cochrane-pfmt']}>
      <Segmented label="Patient priority" value={pri} onChange={setPri} options={PRIORITIES} />
      <ol className="mt-3 space-y-2" aria-live="polite">
        {order.map((id, k) => {
          const o = byId[id];
          const isOpen = open === id;
          const sorted = pri === 'fewer-voiding' ? `${o.voiding}% voiding` : pri === 'less-groin' ? `${o.groin}% groin/thigh` : pri === 'least-invasive' ? `invasiveness ${o.invasive}/4` : pri === 'no-mesh' ? (o.mesh ? 'mesh' : 'no mesh') : `${o.success}%`;
          return (
            <li key={id} className={cn('rounded-xl border p-3', k === 0 && 'border-primary bg-primary/5')}>
              <button type="button" className="w-full text-left" onClick={() => setOpen(isOpen ? null : id)} aria-expanded={isOpen}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-semibold">{k + 1}. {o.name}</span>
                  <span className="flex items-center gap-2 text-xs">
                    {o.mesh ? <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-medium text-amber-800 dark:text-amber-200">mesh</span> : <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-medium text-emerald-800 dark:text-emerald-200">no mesh</span>}
                    <span className="tabular-nums text-muted-foreground">{sorted}</span>
                  </span>
                </div>
                <div className="mt-1.5 flex items-center gap-2" aria-hidden>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full" style={{ width: `${o.success}%`, background: `hsl(${150 - o.invasive * 25} 60% 45%)` }} />
                  </div>
                  <span className="flex gap-0.5">{[1, 2, 3, 4].map((d) => <span key={d} className={cn('h-2 w-2 rounded-full', d <= o.invasive ? 'bg-foreground/70' : 'bg-muted')} />)}</span>
                </div>
                <div className="mt-1 text-xs text-muted-foreground">{o.successLabel}</div>
              </button>
              {isOpen && (
                <dl className="fade-in mt-2 grid gap-1 text-sm sm:grid-cols-2">
                  <div><dt className="text-xs text-muted-foreground">Later</dt><dd>{o.late}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Key harms</dt><dd>{o.key}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Recovery</dt><dd>{o.recovery}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Source</dt><dd><Cite ids={o.src} /></dd></div>
                </dl>
              )}
            </li>
          );
        })}
      </ol>
      <p className="mt-2 text-xs text-muted-foreground">Success definitions differ between trials (objective composite, patient-reported, stress-specific): compare within a trial, not across rows. Dots = invasiveness (0 none to 4 abdominal surgery).</p>
    </Frame>
  );
}

/* ───────────────────────── 4. OAB shared-decision walker (AUA/SUFU 2024) */

const OAB_NODES: Record<string, TreeNode> = {
  start: {
    q: 'Is urgency the core symptom?',
    help: 'Urgency = a sudden, compelling desire to void that is difficult to defer.',
    options: [
      { label: 'Yes: urgency, with or without frequency, nocturia, leakage', next: 'ua' },
      { label: 'No: frequency or nocturia without urgency', result: { tone: 'info', title: 'Not OAB as defined', body: 'Without urgency, think polyuria (diabetes, diuretics, high intake), nocturnal polyuria, sleep disorders or habit. A 3-day bladder diary separates these.', src: ['ic-iuga-ics-2026', 'ic-aua-oab'] } },
    ],
  },
  ua: {
    q: 'History, exam and urinalysis done (Statement 1). Urinalysis?',
    options: [
      { label: 'Normal', next: 'pvr' },
      { label: 'Signs of infection', result: { tone: 'warn', title: 'Treat the infection, then reassess', body: 'OAB is diagnosed in the absence of UTI. Culture, treat and re-evaluate the symptoms.', src: ['ic-aua-oab'] } },
      { label: 'Microhematuria', result: { tone: 'stop', title: 'Evaluate the hematuria first', body: 'The urinalysis is there to exclude microhematuria and infection. Microhematuria needs its own risk-based evaluation before the symptoms are called idiopathic OAB.', src: ['ic-aua-oab'] } },
    ],
  },
  pvr: {
    q: 'Voiding symptoms, prior retention, neurologic disease or diagnostic doubt?',
    options: [
      { label: 'None', next: 'goals' },
      { label: 'Yes', result: { tone: 'warn', title: 'Check PVR; consider advanced testing', body: 'Statement 3: PVR may be obtained, especially with voiding symptoms. Statement 6: urodynamics, cystoscopy or imaging when the diagnosis is uncertain. Antimuscarinics are contraindicated in urinary retention.', src: ['ic-aua-oab', 'ic-lbl-soli'] } },
    ],
  },
  goals: {
    q: 'Shared decision (Statement 9). What does the patient want?',
    help: 'No step therapy: options are grouped by invasiveness, and the patient may start in any group.',
    options: [
      { label: 'No treatment for now', result: { tone: 'ok', title: 'A valid choice', body: 'Statement 9 includes no treatment. Offer containment advice (pads, barrier cream; Statement 10) and a route back.', src: ['ic-aua-oab'] } },
      { label: 'Start without medicines', next: 'behav' },
      { label: 'A medicine', next: 'drug' },
      { label: 'Most effective option, or pills failed', next: 'proc' },
    ],
  },
  behav: {
    q: 'Non-invasive therapy',
    options: [
      { label: 'Bladder training', result: { tone: 'ok', title: 'Offer to all (Strong, Grade A)', body: 'Scheduled voiding with gradually longer intervals plus urge suppression. NICE: at least 6 weeks.', src: ['ic-aua-oab', 'ic-nice-ng123'] } },
      { label: 'Lifestyle and pelvic floor', result: { tone: 'ok', title: 'Behavioral therapies for all', body: 'Fluid and caffeine adjustment, pelvic floor contractions to suppress urgency, constipation care. Supplements and herbals: insufficient evidence (Statement 15). Combine with any other therapy.', src: ['ic-aua-oab'] } },
    ],
  },
  drug: {
    q: 'Any of: age 65+, cognitive impairment, glaucoma, retention risk, other anticholinergics?',
    options: [
      { label: 'Yes', result: { tone: 'ok', title: 'Favour a beta-3 agonist', body: 'Antimuscarinics carry dementia risk (RR 1.20), retention risk (RR 3.52) and a Beers "avoid" in dementia. Mirabegron 25 mg (50 mg after 4-8 weeks; not in severe uncontrolled hypertension) or vibegron 75 mg. Use the drug picker to check kidney, liver and interactions.', src: ['ic-aua-oab', 'ic-beers-2023', 'ic-lbl-mirabegron', 'ic-lbl-vibegron'] } },
      { label: 'No', result: { tone: 'ok', title: 'Either class; decide on side effects and cost', body: 'Antimuscarinic or beta-3 agonist (Strong, Grade A). Reassess efficacy and side effects; switch within or between classes, or combine one of each for a partial response (Conditional, Grade B). Discuss dementia risk if an antimuscarinic is chosen.', src: ['ic-aua-oab'] } },
    ],
  },
  proc: {
    q: 'Minimally invasive therapy (Moderate, Grade A). Which fits?',
    options: [
      { label: 'Office injection; can self-catheterize if needed', result: { tone: 'ok', title: 'OnabotulinumtoxinA 100 U', body: '20 x 0.5 mL detrusor injections. PVR before and within 2 weeks after. Catheterization for retention 6.5% vs 0.4%; UTI 18% vs 6% in 12 weeks. Repeat no sooner than 12 weeks.', src: ['ic-lbl-botox', 'ic-aua-oab'] } },
      { label: 'Weekly office visits are fine', result: { tone: 'ok', title: 'Percutaneous tibial nerve stimulation', body: '12 weekly sessions, then maintenance. SUmiT: 54.5% moderately or markedly improved vs 20.9% with sham.', src: ['ic-sumit', 'ic-aua-oab'] } },
      { label: 'Wants an implant, no catheter risk', result: { tone: 'ok', title: 'Sacral or implanted tibial neuromodulation', body: 'SNM: device revision or removal 3% in ROSETTA. Implanted tibial stimulators (eCoin 2022, Revi 2023, Altaviva 2025) treat UUI without weekly visits.', src: ['ic-rosetta', 'ic-fda-ecoin', 'ic-revi', 'ic-fda-altaviva'] } },
      { label: 'Everything failed, severe bother', result: { tone: 'warn', title: 'Invasive options; catheter as last resort', body: 'Augmentation cystoplasty or urinary diversion for severe refractory OAB (Statement 30). Chronic indwelling catheters only when all else is contraindicated, ineffective or unwanted (Statement 31).', src: ['ic-aua-oab'] } },
    ],
  },
};

function OabPathway() {
  return <Tree id="oab-pathway" title="OAB shared-decision walker" sub="AUA/SUFU 2024: confirm OAB, exclude infection and retention, then choose by the patient's goals, not by a ladder." src={['ic-aua-oab']} start="start" nodes={OAB_NODES} />;
}

/* ───────────────────────── 5. OAB drug picker */

type DPreset = 'mci' | 'htn' | 'man' | 'young' | 'ckd';
const D_PRESETS: Record<DPreset, { l: string; p: Partial<I.OabPatient> }> = {
  mci: { l: '82 y, MCI, takes diphenhydramine', p: { age: 82, cognitive: true, otherAnticholinergic: true } },
  htn: { l: '58 y, BP 186/112 mmHg', p: { age: 58, bpHigh: true } },
  man: { l: '71 y man, BPH, past retention', p: { age: 71, retention: true } },
  young: { l: '44 y, healthy, needs generic', p: { age: 44, cost: true } },
  ckd: { l: '69 y, CrCl 25, metoprolol, digoxin', p: { age: 69, crcl: 25, cyp2d6: true, digoxin: true } },
};
const VCOL: Record<I.DrugPick['verdict'], string> = { ok: GREEN, caution: AMBER, avoid: RED };
type BoolKey = 'cognitive' | 'otherAnticholinergic' | 'glaucoma' | 'gastric' | 'retention' | 'bpHigh' | 'cyp2d6' | 'digoxin' | 'cyp3a4' | 'swallowing' | 'cost';

function DrugPicker() {
  const [p, setP] = useState<I.OabPatient>({ ...I.OAB_DEFAULT, ...D_PRESETS.mci.p });
  const [preset, setPreset] = useState<DPreset | undefined>('mci');
  const set = (k: Partial<I.OabPatient>) => { setP({ ...p, ...k }); setPreset(undefined); };
  const res = useMemo(() => I.scoreOabDrugs(p), [p]);
  const tog: { k: BoolKey; l: string; h?: string }[] = [
    { k: 'cognitive', l: 'Dementia, cognitive impairment or delirium risk' },
    { k: 'otherAnticholinergic', l: 'Already on another anticholinergic', h: 'e.g. diphenhydramine, amitriptyline, paroxetine' },
    { k: 'glaucoma', l: 'Uncontrolled narrow-angle glaucoma' },
    { k: 'gastric', l: 'Gastric retention' },
    { k: 'retention', l: 'Urinary retention or high PVR' },
    { k: 'bpHigh', l: 'Severe uncontrolled hypertension', h: 'SBP 180+ and/or DBP 110+ mmHg' },
    { k: 'cyp2d6', l: 'On a narrow-index CYP2D6 drug', h: 'e.g. metoprolol, desipramine' },
    { k: 'digoxin', l: 'On digoxin' },
    { k: 'cyp3a4', l: 'On a strong CYP3A4 inhibitor', h: 'e.g. ketoconazole' },
    { k: 'swallowing', l: 'Trouble swallowing tablets' },
    { k: 'cost', l: 'Needs a generic' },
  ];
  return (
    <Frame id="drug-picker" title="OAB drug picker" sub="Set the patient's features: each drug is scored against its FDA label, the AUA/SUFU 2024 guideline and Beers 2023, with the dose and every reason." src={['ic-aua-oab', 'ic-beers-2023', 'ic-lbl-mirabegron', 'ic-lbl-vibegron', 'ic-lbl-soli', 'ic-lbl-oxyer', 'ic-lbl-feso', 'ic-lbl-tros']}>
      <Chips label="Preset" active={preset} items={Object.entries(D_PRESETS).map(([v, x]) => ({ v: v as DPreset, l: x.l }))} onPick={(v) => { setP({ ...I.OAB_DEFAULT, ...D_PRESETS[v].p }); setPreset(v); }} />
      <div className="mt-3 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <div className="min-w-0 space-y-2">
          <Slider label="Age" value={p.age} min={18} max={100} unit=" y" onChange={(v) => set({ age: v })} />
          <Slider label="Creatinine clearance" value={p.crcl} min={10} max={120} step={5} unit=" mL/min" onChange={(v) => set({ crcl: v })} />
          <Segmented label="Liver (Child-Pugh)" value={p.childPugh} onChange={(v) => set({ childPugh: v })} options={[{ v: 'A', l: 'A or normal' }, { v: 'B', l: 'B' }, { v: 'C', l: 'C' }]} />
          <div className="grid gap-1.5">
            {tog.map((t) => <Toggle key={t.k} label={t.l} hint={t.h} on={p[t.k]} onChange={(v) => set({ [t.k]: v })} />)}
          </div>
        </div>
        <ol className="min-w-0 space-y-2" aria-live="polite">
          {res.map((d, k) => (
            <li key={d.id} className={cn('rounded-xl border p-3', k === 0 && d.verdict !== 'avoid' && 'border-primary bg-primary/5', d.verdict === 'avoid' && 'opacity-75')}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-semibold">{d.name} <span className="text-xs font-normal text-muted-foreground">{d.cls}</span></span>
                <span className="rounded-full px-2 py-0.5 text-xs font-semibold text-white" style={{ background: VCOL[d.verdict] }}>{d.verdict === 'ok' ? 'Suitable' : d.verdict === 'caution' ? 'Caution' : 'Avoid'}</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden><div className="h-full" style={{ width: `${(d.score / 11) * 100}%`, background: VCOL[d.verdict] }} /></div>
              {d.verdict !== 'avoid' && <div className="mt-1 text-sm"><span className="text-muted-foreground">Dose: </span>{d.dose}</div>}
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
                {d.reasons.map((r) => <li key={r}>{r}</li>)}
              </ul>
            </li>
          ))}
        </ol>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Scores rank label and guideline rules only; efficacy is similar across agents. Reassess at 4-8 weeks; combine one drug of each class for a partial response.</p>
    </Frame>
  );
}

/* ───────────────────────── 6. ACB calculator */

const ALT: Record<string, string> = {
  Bladder: 'Bladder antimuscarinics score 3 each: mirabegron and vibegron score 0, and bladder training adds nothing.',
  'Sleep, allergy, nausea': 'First-generation antihistamines score 3: for allergy, loratadine or cetirizine score 1 and fexofenadine was reviewed and left off the list; for sleep, start with non-drug measures.',
  'Mood, psychosis': 'Tricyclics, paroxetine, quetiapine and olanzapine score 3: sertraline is not on the ACB list; review whether the antipsychotic is still needed.',
  'Pain, muscle, gut': 'Muscle relaxants and antispasmodics score 2-3: stop them if possible.',
  'Heart and other': 'Score-1 cardiovascular drugs usually stay; they matter when added to score-3 drugs.',
};
type APreset = 'nh' | 'oab' | 'clean';
const A_PRESETS: Record<APreset, { l: string; ids: string[] }> = {
  nh: { l: 'Nursing-home resident', ids: ['oxybutynin', 'diphenhydramine', 'paroxetine', 'furosemide'] },
  oab: { l: 'Same resident after review', ids: ['mirabegron', 'loratadine', 'furosemide', 'metoprolol'] },
  clean: { l: 'Clear all', ids: [] },
};

function AcbCalc() {
  const [sel, setSel] = useState<string[]>(A_PRESETS.nh.ids);
  const r = I.acbTotal(sel);
  const band = I.acbBand(r.total);
  const classes = [...new Set(I.ACB_DRUGS.map((d) => d.cls))];
  const toggle = (id: string) => setSel(sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]);
  const hiClasses = [...new Set(I.ACB_DRUGS.filter((d) => sel.includes(d.id) && d.score >= 2).map((d) => d.cls))];
  const max = 12;
  const W = 320;
  const x = (v: number) => 10 + (Math.min(max, Math.max(0, v)) / max) * (W - 20);
  return (
    <Frame id="acb-calc" title="Anticholinergic burden calculator" sub="Tap every drug the patient takes. ACB 2012 scores add up; the gauge shows where the total lands and the panel suggests lower-burden swaps." src={['ic-acb-2012', 'ic-fox-2011', 'ic-beers-2023']}>
      <Chips label="Preset" items={Object.entries(A_PRESETS).map(([v, a]) => ({ v: v as APreset, l: a.l }))} onPick={(v) => setSel(A_PRESETS[v].ids)} />
      <div className="mt-3 space-y-2">
        {classes.map((c) => (
          <div key={c}>
            <div className="text-xs font-medium text-muted-foreground">{c}</div>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {I.ACB_DRUGS.filter((d) => d.cls === c).map((d) => {
                const on = sel.includes(d.id);
                return (
                  <button key={d.id} type="button" aria-pressed={on} onClick={() => toggle(d.id)}
                    className={cn('rounded-full border px-2.5 py-1 text-xs transition', on ? 'border-primary bg-primary/10 font-semibold' : 'hover:bg-muted')}>
                    {d.name} <span className="tabular-nums font-semibold" style={{ color: d.score === 3 ? RED : d.score === 2 ? AMBER : d.score === 1 ? BLUE : GREEN }}>{d.score}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <svg viewBox={`0 0 ${W} 64`} className="mt-3 h-auto w-full" role="img" aria-label={`ACB total ${r.total} on a scale to 12`}>
        <rect x={x(0)} y={22} width={x(1) - x(0)} height={14} fill={GREEN} opacity={0.6} />
        <rect x={x(1)} y={22} width={x(3) - x(1)} height={14} fill={AMBER} opacity={0.6} />
        <rect x={x(3)} y={22} width={x(max) - x(3)} height={14} fill={RED} opacity={0.6} />
        {[0, 3, 6, 9, 12].map((v) => <text key={v} x={x(v)} y={50} fontSize={10} textAnchor="middle" fill="currentColor">{v === 12 ? '12+' : v}</text>)}
        <line x1={x(3)} x2={x(3)} y1={16} y2={40} stroke="currentColor" strokeDasharray="3 2" />
        <text x={x(3) + 3} y={13} fontSize={9} fill="currentColor">3+: high burden (study convention)</text>
        <path d={`M${x(r.total) - 6} 6 L${x(r.total) + 6} 6 L${x(r.total)} 20 Z`} fill="currentColor" />
      </svg>
      <div className="mt-2" aria-live="polite">
        <Verdict tone={band === 'high' ? 'stop' : band === 'low' ? 'warn' : 'ok'} title={`ACB total ${r.total}: ${band === 'high' ? 'high burden' : band === 'low' ? 'possible anticholinergic load' : 'no listed anticholinergic'}`}>
          {r.definite} definite (score 2-3) and {r.possible} possible (score 1) anticholinergic{r.definite + r.possible === 1 ? '' : 's'}.
          {r.anticholinergicCount >= 2 && ' Beers 2023: avoid combining two or more anticholinergics (cognitive decline, delirium, falls).'}
          {r.total > 0 && ' Each 1-point rise in the total has been linked to about 0.33 more MMSE points lost over 2 years and 26% higher mortality.'}
        </Verdict>
        {hiClasses.length > 0 && (
          <ul className="mt-2 space-y-1 text-sm">
            {hiClasses.map((c) => <li key={c} className="rounded-lg bg-muted/60 p-2"><b>{c}:</b> {ALT[c]}</li>)}
          </ul>
        )}
      </div>
    </Frame>
  );
}

/* ───────────────────────── 7. UI type classifier */

type UPreset = 'runner' | 'key' | 'man' | 'ward' | 'girl';
const U_PRESETS: Record<UPreset, { l: string; a: I.UiAnswers }> = {
  runner: { l: 'Runner, leaks on jumps', a: { stress: true, urgency: false, predominant: 'equal', emptying: false, barrier: false, continuous: false } },
  key: { l: 'Key-in-door leaks, some cough leaks', a: { stress: true, urgency: true, predominant: 'urgency', emptying: false, barrier: false, continuous: false } },
  man: { l: 'Man, dribbling, weak stream', a: { stress: false, urgency: true, predominant: 'equal', emptying: true, barrier: false, continuous: false } },
  ward: { l: 'Dementia, cannot find toilet', a: { stress: false, urgency: false, predominant: 'equal', emptying: false, barrier: true, continuous: false } },
  girl: { l: 'Girl, damp all day and night', a: { stress: false, urgency: false, predominant: 'equal', emptying: false, barrier: false, continuous: true } },
};
const TYPE_LABEL: Record<I.UiType, string> = { stress: 'Stress UI', urgency: 'Urgency UI', mixed: 'Mixed UI', overflow: 'Overflow UI (chronic retention)', functional: 'Functional UI', continuous: 'Continuous UI', unclear: 'Not classified yet' };
type UKey = 'stress' | 'urgency' | 'emptying' | 'barrier' | 'continuous';

function Mechanism({ t }: { t: I.UiType }) {
  const full = t === 'overflow';
  const squeeze = t === 'urgency' || t === 'mixed';
  const push = t === 'stress' || t === 'mixed';
  const leak = t === 'stress' || t === 'mixed' || t === 'overflow' || t === 'urgency';
  return (
    <svg viewBox="0 0 300 180" className="h-auto w-full" role="img" aria-label={`Mechanism of ${TYPE_LABEL[t]}`}>
      <ellipse cx={120} cy={full ? 78 : 86} rx={full ? 72 : 52} ry={full ? 56 : 42} fill="hsl(48 90% 55% / .25)" stroke={squeeze ? RED : 'hsl(45 80% 45%)'} strokeWidth={squeeze ? 4 : 2} strokeDasharray={squeeze ? '6 4' : undefined} />
      <path d={`M112 ${full ? 132 : 126} L112 160 M128 ${full ? 132 : 126} L128 160`} stroke="hsl(45 80% 45%)" strokeWidth={3} />
      {leak && [0, 1, 2].map((k) => <circle key={k} cx={120} cy={164 + k * 5} r={3 - k * 0.6} fill={BLUE} />)}
      {push && <g stroke={VIOLET} fill={VIOLET}><line x1={120} y1={8} x2={120} y2={32} strokeWidth={3} /><path d="M113 30 L120 40 L127 30 Z" /><text x={132} y={22} fontSize={10} stroke="none">abdominal pressure</text></g>}
      {squeeze && <><text x={182} y={76} fontSize={10} fill={RED}>involuntary detrusor</text><text x={182} y={88} fontSize={10} fill={RED}>contraction</text></>}
      {push && <text x={140} y={150} fontSize={10} fill="currentColor">urethral closure loses</text>}
      {full && <text x={196} y={28} fontSize={10} fill="currentColor">over-full bladder</text>}
      {t === 'functional' && <g><rect x={232} y={100} width={40} height={50} rx={6} fill="none" stroke="currentColor" /><text x={252} y={129} fontSize={9} textAnchor="middle" fill="currentColor">toilet</text><line x1={178} y1={125} x2={228} y2={125} stroke={RED} strokeWidth={2} strokeDasharray="4 3" /><text x={182} y={116} fontSize={9} fill={RED}>barrier</text></g>}
      {t === 'continuous' && <text x={176} y={110} fontSize={10} fill="currentColor">bypass: fistula or ectopic ureter</text>}
    </svg>
  );
}

function UiTypeTool() {
  const [a, setA] = useState<I.UiAnswers>(U_PRESETS.key.a);
  const [preset, setPreset] = useState<UPreset | undefined>('key');
  const set = (k: Partial<I.UiAnswers>) => { setA({ ...a, ...k }); setPreset(undefined); };
  const r = I.classifyUI(a);
  const yn = [{ v: 'n' as const, l: 'No' }, { v: 'y' as const, l: 'Yes' }];
  const q: { k: UKey; l: string }[] = [
    { k: 'stress', l: 'Leaks with cough, sneeze, lifting or exercise?' },
    { k: 'urgency', l: 'Leaks with a sudden, hard-to-defer urge?' },
    { k: 'emptying', l: 'Weak stream, dribbling, incomplete emptying or high PVR?' },
    { k: 'barrier', l: 'Cannot reach or use the toilet in time?' },
    { k: 'continuous', l: 'Constant leakage day and night?' },
  ];
  return (
    <Frame id="ui-type" title="Incontinence type classifier" sub="Answer the history questions: get the type, the reasoning and the first test to order." src={['ic-iuga-ics-2026', 'ic-aafp-2013', 'ic-aua-sui', 'ic-aua-cur']}>
      <Chips label="Preset" active={preset} items={Object.entries(U_PRESETS).map(([v, x]) => ({ v: v as UPreset, l: x.l }))} onPick={(v) => { setA(U_PRESETS[v].a); setPreset(v); }} />
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <div className="min-w-0 space-y-2">
          {q.map((x) => (
            <Segmented key={x.k} label={x.l} value={a[x.k] ? 'y' : 'n'} onChange={(v) => set({ [x.k]: v === 'y' })} options={yn} />
          ))}
          {a.stress && a.urgency && (
            <Segmented label="Which bothers more?" value={a.predominant} onChange={(v) => set({ predominant: v })} options={[{ v: 'stress', l: 'Stress' }, { v: 'equal', l: 'Equal' }, { v: 'urgency', l: 'Urgency' }]} />
          )}
        </div>
        <div className="min-w-0" aria-live="polite">
          <div className="rounded-xl border p-2"><Mechanism t={r.primary} /></div>
          <div className="mt-2 text-lg font-semibold">{TYPE_LABEL[r.primary]}</div>
          {r.also.length > 0 && <div className="text-sm text-muted-foreground">Also: {r.also.map((x) => TYPE_LABEL[x]).join(', ')}</div>}
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{r.why.map((w) => <li key={w}>{w}</li>)}</ul>
          <div className="mt-2 rounded-xl bg-muted/60 p-2 text-sm"><span className="font-semibold">First test: </span>{r.firstTest}</div>
          <p className="mt-2 text-xs text-muted-foreground">In an older adult with new or worse leakage, run DIAPPERS before labelling the type.</p>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────────────────── 8. DIAPPERS sorter */

const DIAPPERS_BUCKETS = [
  { id: 'd', label: 'D Delirium', hue: 0 },
  { id: 'i', label: 'I Infection', hue: 30 },
  { id: 'a', label: 'A Atrophic vaginitis', hue: 330 },
  { id: 'ph', label: 'P Pharmaceuticals', hue: 262 },
  { id: 'ps', label: 'P Psychological', hue: 220 },
  { id: 'e', label: 'E Excess urine output', hue: 195 },
  { id: 'r', label: 'R Restricted mobility', hue: 150 },
  { id: 's', label: 'S Stool impaction', hue: 25 },
];
const DIAPPERS_ITEMS = [
  { text: '86-year-old, new leaks two days after hip surgery; inattentive, alertness fluctuates through the day.', bucket: 'd', why: 'Delirium removes awareness of bladder signals. Find and treat the cause (infection, drugs, pain, retention); the leakage usually settles with it.' },
  { text: 'Nursing-home resident with new dysuria, urgency and a temperature of 38.2 C.', bucket: 'i', why: 'Symptomatic UTI irritates the bladder and triggers urgency leaks. Culture and treat, then reassess continence.' },
  { text: 'Postmenopausal woman with dyspareunia, pale thin vaginal mucosa and frequent urgency.', bucket: 'a', why: 'Atrophic urethritis and vaginitis. Vaginal estrogen may improve UI (Cochrane RR 0.74); systemic estrogen worsens it.' },
  { text: 'Started doxazosin for blood pressure last month; now leaks when she coughs.', bucket: 'ph', why: 'Alpha-1 blockers relax the bladder neck and urethra. Beers 2023: avoid non-selective alpha-1 blockers in women with UI; change the antihypertensive.' },
  { text: 'Takes diphenhydramine every night to sleep; dribbles all day; bladder scan 450 mL.', bucket: 'ph', why: 'A strong anticholinergic (ACB 3) causing retention with overflow. Stop it, recheck the PVR, and treat sleep without drugs.' },
  { text: 'Withdrawn, stopped dressing, no longer bothers to go to the toilet; low mood for months.', bucket: 'ps', why: 'Depression reduces motivation to toilet. Treat the depression; prompted voiding can bridge the gap.' },
  { text: 'Glucose 320 mg/dL, HbA1c 11%, voiding every hour with large volumes.', bucket: 'e', why: 'Hyperglycemia causes osmotic diuresis. Control glucose and the frequency falls.' },
  { text: 'Wakes four times a night to void; ankle edema in the evening that is gone by morning.', bucket: 'e', why: 'Edema fluid returns to the circulation when supine and becomes nighttime urine (nocturnal polyuria). Afternoon leg elevation and earlier diuretic timing help.' },
  { text: 'New walker after a fall; the bathroom is down a dark corridor and she cannot get there in time.', bucket: 'r', why: 'Restricted mobility: the bladder is normal but the toilet is out of reach. Bedside commode, lighting, timed or prompted toileting.' },
  { text: 'On oxycodone after a fracture; no bowel movement for 6 days; new leakage.', bucket: 's', why: 'Stool impaction can obstruct emptying and cause overflow. Disimpact and give a bowel regimen with any opioid.' },
];

function Diappers() {
  return <Sorter id="diappers" title="DIAPPERS: find the reversible cause" sub="Each vignette is an older adult with new or worse leakage. Pick the transient cause; the feedback gives the fix." src={['ic-aafp-2013', 'ic-beers-2023', 'ic-cochrane-estrogen']} buckets={DIAPPERS_BUCKETS} items={DIAPPERS_ITEMS} />;
}

/* ───────────────────────── 9. Medication culprits */

type Organ = 'brain' | 'lung' | 'kidney' | 'detrusor' | 'sphincter' | 'bowel' | 'legs';
interface Culprit { id: string; name: string; organs: Organ[]; type: string; how: string; ex: string; alt: string; src: string[] }
const CULPRITS: Culprit[] = [
  { id: 'alpha', name: 'Alpha-1 blockers', organs: ['sphincter'], type: 'Stress', how: 'Relax smooth muscle at the bladder neck and urethra, lowering closure pressure.', ex: 'Doxazosin, prazosin, terazosin', alt: 'Beers 2023: avoid in women with UI and as routine antihypertensives; choose another class.', src: ['ic-aafp-2013', 'ic-beers-2023'] },
  { id: 'acei', name: 'ACE inhibitors', organs: ['lung', 'sphincter'], type: 'Stress', how: 'Dry cough repeatedly raises abdominal pressure.', ex: 'Lisinopril, enalapril', alt: 'If cough drives the leakage, change the antihypertensive class.', src: ['ic-aafp-2013'] },
  { id: 'diur', name: 'Diuretics', organs: ['kidney', 'detrusor'], type: 'Urgency', how: 'Rapid urine production fills the bladder fast and triggers urgency.', ex: 'Furosemide, hydrochlorothiazide', alt: 'Review need and dose timing; avoid evening doses. Beers: alpha-1 blocker plus loop diuretic in older women, avoid.', src: ['ic-aafp-2013', 'ic-beers-2023'] },
  { id: 'ccb', name: 'Calcium channel blockers', organs: ['detrusor'], type: 'Retention, overflow', how: 'Relax detrusor smooth muscle and weaken emptying.', ex: 'Nifedipine, amlodipine', alt: 'Check PVR if voiding worsens; consider another antihypertensive.', src: ['ic-aafp-2013'] },
  { id: 'opioid', name: 'Opioids', organs: ['detrusor', 'bowel', 'brain'], type: 'Overflow, functional', how: 'Reduce detrusor contraction and sensation, cause constipation and sedation.', ex: 'Oxycodone, morphine, codeine', alt: 'Lowest dose for the shortest time; bowel regimen; check PVR.', src: ['ic-aafp-2013'] },
  { id: 'achol', name: 'Anticholinergics and antihistamines', organs: ['detrusor', 'brain'], type: 'Retention, overflow', how: 'Block muscarinic receptors on the detrusor; sedate and confuse.', ex: 'Diphenhydramine, hydroxyzine, oxybutynin', alt: 'Total the burden with the ACB calculator; Beers: avoid in dementia and avoid combinations.', src: ['ic-aafp-2013', 'ic-beers-2023', 'ic-acb-2012'] },
  { id: 'psych', name: 'Antidepressants, antipsychotics, antiparkinsonian drugs', organs: ['detrusor', 'brain'], type: 'Retention, overflow', how: 'Anticholinergic effects suppress detrusor contraction.', ex: 'Amitriptyline, paroxetine, quetiapine, benztropine', alt: 'Prefer agents with low anticholinergic activity; reassess the indication.', src: ['ic-aafp-2013', 'ic-acb-2012'] },
  { id: 'sed', name: 'Sedative-hypnotics', organs: ['brain', 'legs'], type: 'Functional', how: 'Sedation and slow reactions: the urge is missed or the walk is too slow.', ex: 'Zolpidem, benzodiazepines', alt: 'Taper; non-drug sleep measures.', src: ['ic-aafp-2013'] },
  { id: 'relax', name: 'Skeletal muscle relaxants', organs: ['detrusor', 'brain'], type: 'Retention, overflow', how: 'Suppress detrusor contraction and sedate.', ex: 'Cyclobenzaprine, methocarbamol', alt: 'Stop if possible (ACB 2-3).', src: ['ic-aafp-2013', 'ic-acb-2012'] },
  { id: 'etoh', name: 'Alcohol', organs: ['kidney', 'brain'], type: 'Urgency, overflow', how: 'Diuresis plus reduced central inhibition of the bladder.', ex: 'Evening drinks', alt: 'Reduce, especially in the evening.', src: ['ic-aafp-2013'] },
  { id: 'fluid', name: 'Thiazolidinediones and COX-2 NSAIDs', organs: ['kidney', 'legs'], type: 'Nocturia, functional', how: 'Fluid retained by day becomes urine at night when lying down.', ex: 'Pioglitazone, celecoxib', alt: 'Review the need; afternoon leg elevation.', src: ['ic-aafp-2013'] },
  { id: 'estr', name: 'Oral or transdermal estrogen', organs: ['sphincter'], type: 'Stress, mixed', how: 'Systemic estrogen worsened UI in trials (RR 1.32).', ex: 'Oral conjugated estrogen', alt: 'Beers: do not start systemic estrogen; low-dose vaginal estrogen is acceptable.', src: ['ic-cochrane-estrogen', 'ic-beers-2023'] },
];
const ORGANS: { id: Organ; label: string; x: number; y: number }[] = [
  { id: 'brain', label: 'Brain', x: 150, y: 24 },
  { id: 'lung', label: 'Lungs (cough)', x: 66, y: 70 },
  { id: 'kidney', label: 'Kidneys', x: 234, y: 70 },
  { id: 'detrusor', label: 'Detrusor', x: 150, y: 118 },
  { id: 'sphincter', label: 'Sphincter', x: 150, y: 166 },
  { id: 'bowel', label: 'Bowel', x: 250, y: 152 },
  { id: 'legs', label: 'Mobility', x: 50, y: 160 },
];

function MedCulprits() {
  const [id, setId] = useState('achol');
  const c = CULPRITS.find((x) => x.id === id) ?? CULPRITS[0];
  return (
    <Frame id="med-culprits" title="Which drug breaks which link?" sub="Tap a drug class: the diagram lights the part of the continence chain it disturbs, with the mechanism and the safer move." src={['ic-aafp-2013', 'ic-beers-2023']}>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Drug class">
        {CULPRITS.map((x) => (
          <button key={x.id} type="button" aria-pressed={x.id === id} onClick={() => setId(x.id)}
            className={cn('rounded-full border px-2.5 py-1 text-xs transition', x.id === id ? 'border-primary bg-primary/10 font-semibold' : 'hover:bg-muted')}>{x.name}</button>
        ))}
      </div>
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <svg viewBox="0 0 300 196" className="h-auto w-full" role="img" aria-label={`${c.name} act on: ${c.organs.join(', ')}`}>
          <g stroke="currentColor" strokeOpacity={0.25} strokeWidth={2}>
            <line x1={150} y1={36} x2={150} y2={106} />
            <line x1={150} y1={130} x2={150} y2={154} />
            <line x1={226} y1={80} x2={160} y2={112} />
            <line x1={74} y1={80} x2={140} y2={158} />
            <line x1={240} y1={148} x2={164} y2={124} />
            <line x1={62} y1={158} x2={136} y2={166} />
          </g>
          {ORGANS.map((o) => {
            const lit = c.organs.includes(o.id);
            return (
              <g key={o.id}>
                <circle cx={o.x} cy={o.y} r={lit ? 16 : 12} fill={lit ? 'hsl(0 70% 50% / .25)' : 'hsl(205 60% 50% / .08)'} stroke={lit ? RED : 'currentColor'} strokeOpacity={lit ? 1 : 0.3} strokeWidth={lit ? 2.5 : 1} />
                <text x={o.x} y={o.y > 150 ? o.y + 30 : o.y - 20} fontSize={10} textAnchor="middle" fill="currentColor" fontWeight={lit ? 700 : 400}>{o.label}</text>
              </g>
            );
          })}
        </svg>
        <div className="min-w-0 space-y-2 text-sm" aria-live="polite">
          <div className="text-lg font-semibold">{c.name}</div>
          <div><span className="text-muted-foreground">Leak type: </span><b>{c.type}</b></div>
          <div><span className="text-muted-foreground">How: </span>{c.how}</div>
          <div><span className="text-muted-foreground">Examples: </span>{c.ex}</div>
          <Verdict tone="ok" title="Safer move">{c.alt}</Verdict>
          <Cite ids={c.src} />
        </div>
      </div>
    </Frame>
  );
}

export const TOOLS_INCONT: Record<string, () => ReactElement> = {
  'sui-pathway': () => <SuiPathway />,
  'pfmt-coach': () => <PfmtCoach />,
  'sui-options': () => <SuiOptions />,
  'oab-pathway': () => <OabPathway />,
  'drug-picker': () => <DrugPicker />,
  'acb-calc': () => <AcbCalc />,
  'ui-type': () => <UiTypeTool />,
  'diappers': () => <Diappers />,
  'med-culprits': () => <MedCulprits />,
};
