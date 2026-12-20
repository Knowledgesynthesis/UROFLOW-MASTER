/* eslint-disable react-refresh/only-export-components */
import { useMemo, useState, type ReactElement } from 'react';
import { Frame, Stat } from './Frame';
import { Sorter, Tree, type TreeNode } from './Kit';
import { Slider, Toggle, Segmented, Verdict, type Tone } from '@/components/ui/Controls';
import { Plot } from '@/components/ui/Plot';
import { Cite } from '@/components/ui/Cite';
import { pathOf } from '@/lib/plot';
import { cn } from '@/lib/utils';
import * as P from '@/lib/clinical/peds';

/* ───────────────────────── shared bits */

const f0 = (v: number) => (Number.isFinite(v) ? Math.round(v).toLocaleString() : '–');
const f1 = (v: number) => (Number.isFinite(v) ? v.toFixed(1) : '–');
const BLUE = 'hsl(205 75% 50%)';
const RED = 'hsl(0 72% 52%)';
const GREEN = 'hsl(150 60% 40%)';
const AMBER = 'hsl(38 92% 50%)';
const PURPLE = 'hsl(275 60% 55%)';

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

function Check({ on, label, onChange, hint }: { on: boolean; label: string; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <button type="button" role="checkbox" aria-checked={on} onClick={() => onChange(!on)}
      className={cn('flex w-full items-start gap-2 rounded-xl border px-3 py-2 text-left text-sm transition', on ? 'border-primary bg-primary/10' : 'hover:bg-muted')}>
      <span className={cn('mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] font-bold', on ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/50')}>{on ? '✓' : ''}</span>
      <span>
        <span className="font-medium">{label}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
    </button>
  );
}

/* ───────────────────────── 1. Enuresis pathway (ICCS 2020) */

const EN_SRC = ['pd-iccs-enuresis-2020', 'pd-iccs-2016'];
const ENURESIS_NODES: Record<string, TreeNode> = {
  start: {
    q: 'Where is this child in care?',
    options: [
      { label: 'New child who wets the bed', next: 'age' },
      { label: 'Still wet after alarm and desmopressin (alone and combined)', result: {
        tone: 'warn', title: 'Therapy-resistant enuresis: re-evaluate, then add a third line',
        body: (<ul className="list-disc space-y-1 pl-5">
          <li>Repeat the diary (48-h frequency-volume chart, 7 wet nights with diaper weights). Check adherence and how the alarm or drug was used.</li>
          <li>Look again for constipation (treat ex juvantibus if resistant), snoring or apnea (ENT), daytime symptoms, and psychiatric comorbidity such as ADHD.</li>
          <li>Add an anticholinergic to desmopressin 1 h before bed: oxybutynin 2.5-5 mg, tolterodine 2-4 mg, fesoterodine 4-8 mg or solifenacin 5-10 mg. Exclude residual urine and constipation first; review at 1-2 months; measure PVR. Only oxybutynin is labeled for children. No anticholinergic monotherapy (EAU).</li>
          <li>Expert only: imipramine 25-50 mg (50 mg if older than 9 y) 1 h before bed, review at 1 month; get an ECG first if there is unexplained syncope, palpitations or a family history of sudden cardiac death. 30-50% of resistant children respond.</li>
        </ul>), src: ['pd-iccs-enuresis-2020', 'pd-eau-enuresis'],
      } },
    ],
  },
  age: {
    q: 'How old is the child?',
    help: 'ICCS: incontinence (including enuresis) needs a minimum age of 5 years.',
    options: [
      { label: 'Under 5 years', result: { tone: 'info', title: 'Not enuresis by definition', body: 'Below 5 years night wetting is not called enuresis. Give general advice (regular daytime drinking and voiding, voiding before sleep). NICE adds: do not exclude a younger child from management on age alone if the family is troubled.', src: ['pd-iccs-2016', 'pd-nice-cg111'] } },
      { label: '5 years', next: 'warn' },
      { label: '6 years or older', next: 'warn' },
    ],
  },
  warn: {
    q: 'Any warning sign in history or examination?',
    help: 'ICCS 2020 Table 1. Without one, no blood tests, imaging or urodynamics are needed.',
    options: [
      { label: 'Excessive thirst, drinks at night, or weight loss / poor growth', result: { tone: 'stop', title: 'Rule out polyuric and renal disease first', body: 'Check urine glucose, serum creatinine and fluid intake; consider morning urine osmolality. Diabetes mellitus, diabetes insipidus and CKD present this way, and desmopressin is unsafe with habitual polydipsia.', src: EN_SRC } },
      { label: 'Weak stream, straining or dribbling', result: { tone: 'stop', title: 'Voiding difficulty: uroflow and residual urine', body: 'Measure uroflow and PVR. Think of outlet obstruction (in boys, posterior urethral valves or stricture), dysfunctional voiding and occult neurogenic bladder (look at the lower back and lower-limb neurology).', src: EN_SRC } },
      { label: 'Loud snoring or witnessed apneas', result: { tone: 'warn', title: 'Refer to ENT, then treat as usual', body: 'About half of enuretic children with sleep-disordered breathing become dry after adenotonsillectomy. Continue the standard work-up meanwhile.', src: EN_SRC } },
      { label: 'Recent-onset secondary enuresis (dry >6 months before)', result: { tone: 'warn', title: 'Secondary enuresis: dipstick and context', body: 'Dipstick the urine (glucose, leukocytes, nitrite), ask about constipation, stressors and new daytime symptoms. Then manage like primary enuresis.', src: EN_SRC } },
      { label: 'None', next: 'day' },
    ],
  },
  day: {
    q: 'Any daytime LUT symptom?',
    help: 'Urgency, daytime incontinence, frequency 8 or more or 3 or fewer voids a day, holding maneuvers, interrupted or weak stream. Nocturia does not count.',
    options: [
      { label: 'Yes: non-monosymptomatic enuresis (NMNE)', next: 'bowelN' },
      { label: 'No: monosymptomatic enuresis (MNE)', next: 'bowelM' },
    ],
  },
  bowelN: {
    q: 'Constipation by Rome IV (or rectal diameter >30 mm on ultrasound)?',
    options: [
      { label: 'Yes', result: { tone: 'warn', title: 'Treat constipation first, then daytime symptoms, then the nights', body: 'In NMNE, constipation is treated on the slightest suspicion, and enuresis treatment should not start before it is ruled out or treated. Then urotherapy for daytime symptoms (regular drinking and timed voiding, correct posture). Only then alarm or desmopressin as for MNE.', src: EN_SRC } },
      { label: 'No', result: { tone: 'warn', title: 'Urotherapy for the daytime problem first', body: 'Give basic advice on drinking and voiding habits and treat daytime incontinence. If the child is still wet at night, use the MNE first-line options: alarm or desmopressin.', src: EN_SRC } },
    ],
  },
  bowelM: {
    q: 'Constipation by Rome IV?',
    options: [
      { label: 'Yes', result: { tone: 'warn', title: 'Treat constipation, then reassess', body: 'Constipation is a key comorbidity. Treat it, then start alarm or desmopressin if still wet.', src: EN_SRC } },
      { label: 'No', next: 'diary' },
    ],
  },
  diary: {
    q: 'What does the diary show?',
    help: 'Small capacity: maximum voided volume <65% of expected bladder capacity. Nocturnal polyuria: night urine (diaper weights + first morning void) >130% EBC.',
    options: [
      { label: 'Nocturnal polyuria, normal capacity', result: { tone: 'ok', title: 'Desmopressin fits best', body: 'Desmopressin melt 120-240 mcg or tablet 0.2-0.4 mg, 1 h before bed; no more than 200 mL in the last hour and no drinks overnight. Stop if no benefit after 1-2 weeks. About one-third are dry while on it, one-third improve, one-third do not respond. Interrupt during vomiting, diarrhea or fever.', src: ['pd-iccs-enuresis-2020', 'pd-ddavp-label', 'pd-eau-enuresis'] } },
      { label: 'Small capacity, normal night output', result: { tone: 'ok', title: 'Alarm fits best', body: 'Alarm every night; contact the family after 1-3 weeks; stop if no progress at 6 weeks; continue until 14 consecutive dry nights. Success 50-70%, with fewer relapses than desmopressin (EAU: relapse OR 0.25). Needs a motivated family who wake the child.', src: ['pd-iccs-enuresis-2020', 'pd-eau-enuresis'] } },
      { label: 'Both', result: { tone: 'ok', title: 'Alarm or desmopressin; consider combining', body: 'Either first-line option is reasonable. Combination desmopressin + alarm can be considered when nocturnal polyuria and reduced capacity coexist.', src: EN_SRC } },
      { label: 'Neither', result: { tone: 'ok', title: 'Alarm or desmopressin by family choice', body: 'Both are first line. The alarm gives more lasting cure in motivated families (NICE offers it first); desmopressin works faster and suits families who cannot use an alarm.', src: ['pd-iccs-enuresis-2020', 'pd-nice-cg111', 'pd-eau-enuresis'] } },
    ],
  },
};

function EnuresisPathway() {
  return <Tree id="enuresis-pathway" title="Enuresis pathway (ICCS 2020)" sub="Walk a child from first visit to therapy-resistant care. Tap an earlier answer to change it." src={['pd-iccs-enuresis-2020', 'pd-iccs-2016', 'pd-nice-cg111']} start="start" nodes={ENURESIS_NODES} />;
}

/* ───────────────────────── 2. Expected bladder capacity and diary */

const DIARY_PRESETS = {
  np: { l: 'Deep sleeper, big nights', age: 8, mvv: 230, nup: 420 },
  small: { l: 'Small bladder', age: 9, mvv: 140, nup: 260 },
  both: { l: 'Both', age: 7, mvv: 120, nup: 380 },
  normal: { l: 'Normal chart', age: 10, mvv: 300, nup: 280 },
} as const;
type DiaryKey = keyof typeof DIARY_PRESETS;

function EbcCalc() {
  const [age, setAge] = useState(8);
  const [mvv, setMvv] = useState(230);
  const [nup, setNup] = useState(420);
  const [pre, setPre] = useState<DiaryKey | undefined>('np');
  const d = P.diary(age, mvv, nup);
  const alt = P.npAlt(age);
  const pick = (k: DiaryKey) => { const p = DIARY_PRESETS[k]; setAge(p.age); setMvv(p.mvv); setNup(p.nup); setPre(k); };
  const verdict: Record<P.DiaryPattern, { tone: Tone; title: string; body: string }> = {
    normal: { tone: 'ok', title: 'Normal capacity, no nocturnal polyuria', body: 'The arousal problem dominates. Alarm or desmopressin are both first line; the alarm gives more lasting dryness in motivated families.' },
    small: { tone: 'warn', title: 'Small maximum voided volume', body: 'MVV under 65% EBC predicts a poor desmopressin response; the alarm is the better first choice. Look for daytime symptoms (this may be NMNE) and constipation.' },
    np: { tone: 'info', title: 'Nocturnal polyuria', body: 'Night urine output above 130% EBC with normal capacity predicts a good desmopressin response.' },
    both: { tone: 'warn', title: 'Nocturnal polyuria and small capacity', body: 'Either first-line option; consider desmopressin plus alarm together. Recheck for daytime symptoms and constipation.' },
  };
  const v = verdict[d.pattern];
  const bars = [
    { l: 'Max voided volume', pct: d.mvvPct, ml: mvv, c: d.small ? AMBER : d.large ? PURPLE : GREEN },
    { l: 'Night urine output', pct: d.nupPct, ml: nup, c: d.np ? BLUE : GREEN },
  ];
  const maxPct = 220;
  const sx = (p: number) => 120 + (Math.min(p, maxPct) / maxPct) * 220;
  const curve: [number, number][] = Array.from({ length: 9 }, (_, i) => [4 + i, P.ebc(4 + i)]);
  return (
    <Frame id="ebc-calc" title="Expected bladder capacity and the enuresis diary" sub="EBC = 30 x (age + 1) mL. Enter the diary numbers to see which mechanism drives the wetting." src={['pd-iccs-2016', 'pd-iccs-enuresis-2020']}>
      <Chips label="Preset" active={pre} items={(Object.keys(DIARY_PRESETS) as DiaryKey[]).map((k) => ({ v: k, l: DIARY_PRESETS[k].l }))} onPick={pick} />
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <Slider label="Age" value={age} min={4} max={12} unit=" y" onChange={(x) => { setAge(x); setPre(undefined); }} hint="EBC formula valid 4-12 y" />
        <Slider label="Max voided volume (day)" value={mvv} min={30} max={500} step={10} unit=" mL" onChange={(x) => { setMvv(x); setPre(undefined); }} hint="Largest void on the 48-h chart; not the first morning void" />
        <Slider label="Night urine output" value={nup} min={50} max={800} step={10} unit=" mL" onChange={(x) => { setNup(x); setPre(undefined); }} hint="Diaper weight gain + first morning void" />
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Stat label="EBC for age" value={`${f0(d.ebc)} mL`} />
        <Stat label="MVV % EBC" value={`${f0(d.mvvPct)}%`} tone={d.small ? AMBER : undefined} />
        <Stat label="Night output % EBC" value={`${f0(d.nupPct)}%`} tone={d.np ? BLUE : undefined} />
      </div>
      <div className="mt-3 rounded-xl border p-2">
        <svg viewBox="0 0 360 104" className="h-auto w-full" role="img" aria-label={`Maximum voided volume ${f0(d.mvvPct)} percent and night output ${f0(d.nupPct)} percent of expected bladder capacity`}>
          {[{ p: 65, l: '65%' }, { p: 100, l: 'EBC' }, { p: 130, l: '130%' }, { p: 150, l: '150%' }].map((m) => (
            <g key={m.l} className="text-muted-foreground">
              <line x1={sx(m.p)} x2={sx(m.p)} y1={12} y2={88} stroke="currentColor" strokeDasharray="3 3" strokeOpacity={0.6} />
              <text x={sx(m.p)} y={9} fontSize={9} textAnchor="middle" fill="currentColor">{m.l}</text>
            </g>
          ))}
          {bars.map((b, i) => (
            <g key={b.l}>
              <text x={4} y={34 + i * 36} fontSize={10} fill="currentColor">{b.l}</text>
              <rect x={120} y={22 + i * 36} width={220} height={18} rx={4} fill="currentColor" opacity={0.08} />
              <rect x={120} y={22 + i * 36} width={Math.max(2, sx(b.pct) - 120)} height={18} rx={4} fill={b.c} opacity={0.85} />
              <text x={Math.min(sx(b.pct) + 4, 300)} y={35 + i * 36} fontSize={10} fontWeight={600} fill="currentColor">{f0(b.ml)} mL</text>
            </g>
          ))}
          <text x={4} y={100} fontSize={8.5} fill="currentColor" opacity={0.7}>MVV small &lt;65%, large &gt;150% EBC; nocturnal polyuria &gt;130% EBC</text>
        </svg>
      </div>
      <div className="mt-3"><Verdict tone={v.tone} title={v.title}>{v.body}</Verdict></div>
      <details className="mt-3 rounded-xl border p-3 text-sm">
        <summary className="cursor-pointer font-medium">EBC by age, and a second nocturnal polyuria cut-off</summary>
        <Plot w={340} h={170} x={[4, 12]} y={[0, 420]} xTicks={[4, 6, 8, 10, 12]} yTicks={[0, 100, 200, 300, 400]} xLabel="Age (y)" yLabel="EBC (mL)">
          {(sx2, sy2) => (
            <g>
              <path d={pathOf(curve, sx2, sy2)} fill="none" stroke={BLUE} strokeWidth={2} />
              <circle cx={sx2(age)} cy={sy2(P.ebc(age))} r={4} fill={RED} />
              <text x={sx2(age) + 6} y={sy2(P.ebc(age)) - 6} fontSize={10} fill="currentColor">{f0(P.ebc(age))} mL</text>
            </g>
          )}
        </Plot>
        <p className="mt-1 text-muted-foreground">ICCS 2016 also quotes a newer nocturnal polyuria cut-off of 20 x (age + 9) mL: {f0(alt)} mL at {age} y ({nup > alt ? 'exceeded' : 'not exceeded'} by this child). Adult capacity (about 400 mL) is reached in the early teens, so the formula stops at 12 y.</p>
      </details>
    </Frame>
  );
}

/* ───────────────────────── 3. Desmopressin planner */

const HOLD = [
  { id: 'ill', l: 'Fever, systemic infection, vomiting or diarrhea today', stop: true },
  { id: 'heat', l: 'Extreme heat or vigorous exercise with heavy drinking', stop: true },
  { id: 'poly', l: 'Habitual or psychogenic polydipsia', stop: true },
  { id: 'hypo', l: 'Hyponatremia now or in the past', stop: true },
  { id: 'renal', l: 'Creatinine clearance <50 mL/min', stop: true },
  { id: 'cf', l: 'Cystic fibrosis or other fluid/electrolyte disorder', stop: false },
] as const;

function DesmoPlanner() {
  const [form, setForm] = useState<P.DesmoForm>('melt');
  const [step, setStep] = useState(0);
  const [bed, setBed] = useState(20.5);
  const [flags, setFlags] = useState<string[]>([]);
  const [resp, setResp] = useState<'none' | 'partial' | 'dry'>('partial');
  const maxStep = form === 'tablet' ? 2 : 1;
  const s = Math.min(step, maxStep);
  const dose = P.desmoDose(form, s);
  const doseT = bed - 1;
  const hh = (h: number) => { const t = ((h % 24) + 24) % 24; const H = Math.floor(t); const M = Math.round((t - H) * 60); return `${String(H).padStart(2, '0')}:${String(M).padStart(2, '0')}`; };
  const x0 = 17;
  const x1 = 33;
  const sx = (h: number) => 70 + ((h - x0) / (x1 - x0)) * 280;
  const rows: { l: string; a: number; b: number; note: string; c: string; b2?: number; note2?: string }[] = [
    { l: 'ICCS 2020', a: bed - 1, b: bed, note: '<=200 mL in last hour', c: AMBER, b2: x1 - 1, note2: 'nothing overnight' },
    { l: 'NICE', a: doseT - 1, b: doseT + 8, note: 'restrict 1 h before to 8 h after dose', c: BLUE },
    { l: 'US label', a: doseT - 1, b: x1 - 1, note: 'minimal from 1 h before dose to morning', c: PURPLE },
  ];
  const holdOn = HOLD.filter((h) => flags.includes(h.id));
  const stop = holdOn.some((h) => h.stop);
  const toggle = (id: string) => setFlags(flags.includes(id) ? flags.filter((f) => f !== id) : [...flags, id]);
  const respV: Record<typeof resp, { tone: Tone; title: string; body: string }> = {
    none: { tone: 'warn', title: 'No benefit after 1-2 weeks: stop', body: 'ICCS: no justification to continue beyond 1-2 weeks without benefit. Check the diary (small capacity predicts non-response), adherence and fluid timing; switch to the alarm.' },
    partial: { tone: 'info', title: 'Partial response: optimise', body: s < maxStep ? `Raise to ${P.desmoDose(form, s + 1)} mcg, recheck evening fluids, or add the alarm. Partial response = 50-99% fewer wet nights (ICCS).` : 'At the top dose: add the alarm, or an anticholinergic if the diary suggests nocturnal detrusor overactivity.' },
    dry: { tone: 'ok', title: 'Dry: continue, then withdraw gradually', body: 'Continue for about 3 months, then pause to see whether it is still needed (NICE; UK licence: reassess every 3 months). Stopping gradually rather than abruptly gave slightly better continued dryness in some studies.' },
  };
  return (
    <Frame id="desmo-planner" title="Desmopressin planner" sub="Dose by form, the fluid window on a clock, when to hold a dose, and what to do at the 2-week review." src={['pd-iccs-enuresis-2020', 'pd-ddavp-label', 'pd-nice-cg111', 'pd-fda-desmo-2007']}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Segmented label="Form" value={form} onChange={(v) => { setForm(v); setStep(0); }} options={[{ v: 'melt', l: 'Melt (lyophilisate)' }, { v: 'tablet', l: 'Tablet' }]} />
        <Slider label="Dose step" value={s} min={0} max={maxStep} onChange={setStep} hint={form === 'tablet' ? '0.2 then 0.4 mg (ICCS); 0.6 mg = US label ceiling' : '120 then 240 mcg (ICCS)'} />
        <Slider label="Bedtime (h)" value={bed} min={19} max={22.5} step={0.5} onChange={setBed} hint={`Bed ${hh(bed)}; dose at ${hh(doseT)}`} />
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Stat label="Dose" value={`${dose} mcg`} tone={BLUE} />
        <Stat label="Give at" value={hh(doseT)} />
        <Stat label="Route" value={form === 'melt' ? 'Under tongue' : 'Swallow'} />
      </div>
      {form === 'tablet' && s === 2 && <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">0.6 mg is the US DDAVP tablet label maximum for primary nocturnal enuresis (age 6 y and older); ICCS uses 0.2-0.4 mg.</p>}
      <div className="mt-3 overflow-x-auto rounded-xl border p-2">
        <svg viewBox="0 0 360 150" className="h-auto w-full min-w-[320px]" role="img" aria-label={`Fluid restriction windows: dose at ${hh(doseT)}, bedtime ${hh(bed)}`}>
          {[18, 20, 22, 24, 26, 28, 30, 32].map((h) => (
            <g key={h} className="text-muted-foreground">
              <line x1={sx(h)} x2={sx(h)} y1={18} y2={128} stroke="currentColor" strokeOpacity={0.15} />
              <text x={sx(h)} y={142} fontSize={9} textAnchor="middle" fill="currentColor">{hh(h)}</text>
            </g>
          ))}
          <rect x={sx(bed)} y={18} width={sx(x1 - 2) - sx(bed)} height={110} fill={BLUE} opacity={0.06} />
          <text x={sx(bed) + 4} y={14} fontSize={9} fill="currentColor">asleep</text>
          {rows.map((r, i) => (
            <g key={r.l}>
              <text x={2} y={44 + i * 32} fontSize={9.5} fontWeight={600} fill="currentColor">{r.l}</text>
              <rect x={sx(r.a)} y={34 + i * 32} width={Math.max(2, sx(r.b) - sx(r.a))} height={14} rx={3} fill={r.c} opacity={0.75} />
              {r.b2 !== undefined && <rect x={sx(r.b)} y={34 + i * 32} width={Math.max(0, sx(r.b2) - sx(r.b))} height={14} rx={3} fill={r.c} opacity={0.35} />}
              <text x={sx(r.a) + 3} y={58 + i * 32} fontSize={8.5} fill="currentColor" opacity={0.8}>{r.note}{r.note2 ? `, then ${r.note2}` : ''}</text>
            </g>
          ))}
          <line x1={sx(doseT)} x2={sx(doseT)} y1={18} y2={128} stroke={RED} strokeWidth={2} />
          <text x={sx(doseT)} y={26} fontSize={9} textAnchor="middle" fontWeight={700} fill={RED}>dose</text>
        </svg>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">Fluid restriction belongs to desmopressin therapy, not to enuresis care in general: NICE advises against restricting fluids as a treatment on its own.</p>
      <div className="mt-3 text-sm font-medium">Hold the dose tonight?</div>
      <div className="mt-1 grid gap-2 sm:grid-cols-2">
        {HOLD.map((h) => <Check key={h.id} on={flags.includes(h.id)} label={h.l} onChange={() => toggle(h.id)} />)}
      </div>
      <div className="mt-2">
        {stop ? (
          <Verdict tone="stop" title="Do not give desmopressin">{holdOn.filter((h) => h.stop).map((h) => h.l).join('; ')}. Water retention plus intake risks hyponatremia: headache, nausea and vomiting, then seizures, coma or respiratory arrest. The FDA removed the enuresis indication from nasal sprays in 2007 after such cases.</Verdict>
        ) : holdOn.length ? (
          <Verdict tone="warn" title="Use with caution">Fluid and electrolyte disorders such as cystic fibrosis need careful supervision.</Verdict>
        ) : (
          <Verdict tone="ok" title="No reason to hold tonight">Give 1 h before bed and keep to the fluid window.</Verdict>
        )}
      </div>
      <div className="mt-3">
        <Segmented label="Review after 1-2 weeks" value={resp} onChange={setResp} options={[{ v: 'none', l: 'No change' }, { v: 'partial', l: 'Fewer wet nights' }, { v: 'dry', l: 'Dry' }]} />
        <div className="mt-2"><Verdict tone={respV[resp].tone} title={respV[resp].title}>{respV[resp].body}</Verdict></div>
      </div>
    </Frame>
  );
}

/* ───────────────────────── 4. BBD sorter (ICCS 2016 conditions) */

const BBD_BUCKETS = [
  { id: 'oab', label: 'OAB / urgency incontinence', hue: 0 },
  { id: 'post', label: 'Voiding postponement', hue: 30 },
  { id: 'dv', label: 'Dysfunctional voiding', hue: 270 },
  { id: 'uab', label: 'Underactive bladder', hue: 200 },
  { id: 'vr', label: 'Vaginal reflux', hue: 320 },
  { id: 'gig', label: 'Giggle incontinence', hue: 55 },
  { id: 'edf', label: 'Extraordinary daytime frequency', hue: 150 },
];
const BBD_ITEMS = [
  { text: 'Girl, 6 y: sudden urges, squats with her heel pressed into the perineum, small damp patches, voids 10 times a day. Uroflow tower-shaped.', bucket: 'oab', why: 'Urgency with frequency and holding maneuvers (squatting on the heel) defines OAB; a tower curve fits an overactive detrusor.' },
  { text: 'Boy, 8 y, plays video games for hours, voids 3 times a day, dances and crosses his legs, then leaks large amounts at home.', bucket: 'post', why: 'Habitual postponement of micturition with holding maneuvers and low voiding frequency is voiding postponement.' },
  { text: 'Girl, 9 y, recurrent febrile UTIs. Uroflow staccato with EMG bursts during the void; PVR 35 mL.', bucket: 'dv', why: 'Habitual contraction of the sphincter or pelvic floor during voiding in a neurologically intact child is dysfunctional voiding; staccato flow plus EMG activity is its signature.' },
  { text: 'Girl, 10 y, voids 3 times a day, has to strain to start and keep the stream going; interrupted uroflow with quiet EMG; normal spine MRI.', bucket: 'uab', why: 'Needing to raise abdominal pressure to initiate, maintain or complete voiding defines underactive bladder; EMG quiet between segments separates it from dysfunctional voiding.' },
  { text: 'Girl, 7 y, dry until a few minutes after each void, then a moderate leak in her underwear; she sits with knees together on the toilet.', bucket: 'vr', why: 'Leak shortly after voiding from urine trapped in the introitus after voiding with adducted legs is vaginal reflux. Teach voiding with legs apart.' },
  { text: 'Girl, 11 y, normal voiding diary, but empties her whole bladder when she laughs hard with friends.', bucket: 'gig', why: 'Extensive emptying during or right after laughter with otherwise normal LUT function is giggle incontinence, a rare condition.' },
  { text: 'Boy, 5 y, toilet-trained, suddenly voids every 20-30 minutes, small volumes (about 15% of EBC), no leaking, no dysuria, sleeps through, urine dipstick normal.', bucket: 'edf', why: 'At least hourly daytime voids with average volume below 50% EBC (typically 10-15%) in a continent child is extraordinary daytime urinary frequency.' },
  { text: 'Boy, 6 y, urgency incontinence every afternoon, nocturnal enuresis, voids 9 times a day, no straining, normal flow.', bucket: 'oab', why: 'Urgency with daytime incontinence and frequency of 8 or more voids a day is OAB; nocturnal enuresis here is non-monosymptomatic.' },
  { text: 'Girl, 8 y, wet several times a week; diary: 4 voids/day, holds until she leaks at school; hard stools every 4 days.', bucket: 'post', why: 'Holding with infrequent voids is voiding postponement; the constipation makes it bladder and bowel dysfunction (BBD), which needs bowel treatment too.' },
];
function BbdSorter() {
  return <Sorter id="bbd-sorter" title="Name the daytime LUT condition" sub="ICCS 2016 terms. Read the vignette, pick the condition, read why." src={['pd-iccs-2016']} buckets={BBD_BUCKETS} items={BBD_ITEMS} />;
}

/* ───────────────────────── 5. Pediatric uroflow with EMG and PVR */

const SHAPES: { v: P.FlowShape; l: string; c: string; meaning: string; emg: string }[] = [
  { v: 'bell', l: 'Bell', c: GREEN, meaning: 'Normal at any age, either sex, any adequate volume.', emg: 'EMG quiet during flow: the sphincter relaxes before and during the void.' },
  { v: 'tower', l: 'Tower', c: RED, meaning: 'Sudden, high-amplitude curve of short duration: suggests an overactive bladder (explosive detrusor contraction).', emg: 'EMG quiet. The problem is the detrusor, not the sphincter.' },
  { v: 'staccato', l: 'Staccato', c: PURPLE, meaning: 'Irregular, fluctuating flow that never reaches zero.', emg: 'EMG bursts with each dip: the sphincter contracts during the void. Repeated staccato with EMG activity = dysfunctional voiding (neurologically intact child).' },
  { v: 'interrupted', l: 'Interrupted', c: BLUE, meaning: 'Separate peaks with zero-flow segments between them.', emg: 'Activity between segments reflects abdominal straining. Suggests underactive bladder: the child raises abdominal pressure to start and keep voiding.' },
  { v: 'plateau', l: 'Plateau', c: AMBER, meaning: 'Flattened, low-amplitude, prolonged curve: suggests bladder outlet obstruction.', emg: 'EMG quiet: anatomic obstruction (e.g. urethral stricture, valve remnant). If the EMG were tonically active, think of tonic sphincter contraction instead.' },
];

function PedsFlow() {
  const [shape, setShape] = useState<P.FlowShape>('staccato');
  const [vv, setVv] = useState(180);
  const [age, setAge] = useState(8);
  const [emgOn, setEmgOn] = useState(true);
  const [pvr, setPvr] = useState(25);
  const [rep, setRep] = useState(false);
  const sim = useMemo(() => P.flowCurve(shape, vv), [shape, vv]);
  const meta = SHAPES.find((s) => s.v === shape) ?? SHAPES[0];
  const pct = P.pctEbc(vv, age);
  const valid = P.flowValid(vv, age);
  const sq = P.qmaxSquareOk(sim.qmax, vv);
  const pv = P.pvrCheck(age, vv, pvr, rep);
  const tMax = Math.max(12, sim.dur + 4);
  const yMax = Math.max(10, Math.ceil(sim.qmax / 5) * 5 + 5);
  return (
    <Frame id="peds-flow" title="Pediatric uroflow with pelvic-floor EMG" sub="The five ICCS curve shapes, the validity rule, the Qmax-squared check and age-specific PVR limits." src={['pd-iccs-2016', 'pd-eau-daytime']}>
      <Segmented label="Curve shape" value={shape} onChange={setShape} options={SHAPES.map((s) => ({ v: s.v, l: s.l }))} />
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <Slider label="Age" value={age} min={4} max={12} unit=" y" onChange={setAge} />
        <Slider label="Voided volume" value={vv} min={40} max={400} step={10} unit=" mL" onChange={setVv} hint={`EBC ${f0(P.ebc(age))} mL; need >=50% (${f0(P.ebc(age) / 2)} mL)`} />
        <Toggle label="Show perineal EMG" on={emgOn} onChange={setEmgOn} hint="Surface electrodes over the pelvic floor" />
      </div>
      <div className="mt-3 rounded-xl border p-2">
        <Plot w={360} h={emgOn ? 250 : 200} x={[0, tMax]} y={[emgOn ? -yMax * 0.45 : 0, yMax]} xTicks={Array.from({ length: Math.floor(tMax / 10) + 1 }, (_, i) => i * 10)} yTicks={[0, Math.round(yMax / 2), yMax]} xLabel="Time (s)" yLabel="Flow (mL/s)" title={`${meta.l} uroflow curve`}>
          {(sx, sy) => (
            <g>
              <path d={`${pathOf(sim.pts, sx, sy)} L${sx(sim.pts[sim.pts.length - 1][0])},${sy(0)} L${sx(0)},${sy(0)} Z`} fill={meta.c} opacity={0.15} />
              <path d={pathOf(sim.pts, sx, sy)} fill="none" stroke={meta.c} strokeWidth={2.2} />
              <circle cx={sx(sim.tq)} cy={sy(sim.qmax)} r={3.5} fill={meta.c} />
              <text x={sx(sim.tq) + 5} y={sy(sim.qmax) - 4} fontSize={9.5} fill="currentColor">Qmax {f1(sim.qmax)}</text>
              {emgOn && (
                <g>
                  <text x={sx(0) + 2} y={sy(-yMax * 0.05)} fontSize={9} fill="currentColor" opacity={0.7}>EMG</text>
                  <path d={sim.emg.map(([t, e], i) => { const jitter = ((i * 7919) % 13) / 13 - 0.5; const amp = e * 20 * (1 + 0.5 * jitter); return `${i ? 'L' : 'M'}${sx(t).toFixed(1)},${(sy(-yMax * 0.25) + (i % 2 ? amp : -amp)).toFixed(1)}`; }).join(' ')} fill="none" stroke="hsl(330 70% 50%)" strokeWidth={0.8} />
                </g>
              )}
            </g>
          )}
        </Plot>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Qmax" value={`${f1(sim.qmax)} mL/s`} />
        <Stat label="Voided volume" value={`${f0(vv)} mL`} />
        <Stat label="% of EBC" value={`${f0(pct)}%`} tone={valid ? undefined : AMBER} />
        <Stat label="Qmax² vs VV" value={`${f0(sim.qmax ** 2)} ${sq ? '>=' : '<'} ${f0(vv)}`} tone={sq ? GREEN : AMBER} />
      </div>
      <div className="mt-3 space-y-2" aria-live="polite">
        {!valid && <Verdict tone="warn" title="Not interpretable: volume too small">Voided volume is {f0(pct)}% of EBC. ICCS: curves change shape when the void is under 50% EBC, so repeat with a full bladder (at a normal desire to void).</Verdict>}
        <Verdict tone={shape === 'bell' ? 'ok' : 'info'} title={`${meta.l}: ${meta.meaning}`}>{emgOn ? meta.emg : 'Turn on the EMG to see the pelvic floor during the void.'} {sq ? 'Qmax squared is at least the voided volume, so the Qmax itself is probably normal.' : 'Qmax squared is below the voided volume: low Qmax for this volume.'}</Verdict>
      </div>
      <div className="mt-4 rounded-xl border p-3">
        <div className="text-sm font-semibold">Post-void residual (ICCS, ultrasound right after the void)</div>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          <Slider label="PVR" value={pvr} min={0} max={150} step={5} unit=" mL" onChange={setPvr} />
          <Toggle label="Repeated measurement" on={rep} onChange={setRep} hint="Thresholds are lower for a repeated PVR" />
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2">
          <Stat label="Bladder capacity" value={`${f0(pv.bc)} mL`} />
          <Stat label="PVR % capacity" value={`${f0(pv.pct)}%`} />
          <Stat label={`Limit (${pv.band})`} value={`${pv.limitMl} mL / ${pv.limitPct}%`} />
        </div>
        <div className="mt-2"><Verdict tone={pv.elevated ? 'warn' : 'ok'} title={pv.elevated ? 'Elevated PVR' : 'PVR within the ICCS limit'}>Bladder capacity = voided volume + PVR. {age < 7 ? 'Age 4-6 y: single >30 mL or >21%, repeated >20 mL or >10% is elevated.' : 'Age 7-12 y: single >20 mL or >15%, repeated >10 mL or >6% is elevated.'} {pv.elevated ? 'Repeat it, look for dysfunctional voiding, underactive bladder or obstruction, and treat constipation.' : ''}</Verdict></div>
      </div>
    </Frame>
  );
}

/* ───────────────────────── 6. Rome IV + Bristol */

const BRISTOL: { t: number; l: string }[] = [
  { t: 1, l: 'Separate hard lumps, like nuts (hard to pass)' },
  { t: 2, l: 'Sausage-shaped but lumpy' },
  { t: 3, l: 'Like a sausage with cracks on the surface' },
  { t: 4, l: 'Like a sausage or snake, smooth and soft' },
  { t: 5, l: 'Soft blobs with clear-cut edges (passed easily)' },
  { t: 6, l: 'Fluffy pieces with ragged edges, mushy' },
  { t: 7, l: 'Watery, no solid pieces, entirely liquid' },
];
function StoolIcon({ t }: { t: number }) {
  const c = 'hsl(25 45% 38%)';
  const shapes: Record<number, ReactElement> = {
    1: <g>{[[14, 18], [28, 14], [42, 20], [22, 30], [38, 31]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={5.5} fill={c} />)}</g>,
    2: <g>{[10, 20, 30, 40, 50].map((x, i) => <circle key={i} cx={x} cy={24} r={7} fill={c} />)}</g>,
    3: <g><rect x={6} y={17} width={50} height={14} rx={7} fill={c} />{[16, 26, 36, 46].map((x) => <line key={x} x1={x} x2={x + 3} y1={17} y2={23} stroke="hsl(0 0% 100% / .6)" strokeWidth={1.3} />)}</g>,
    4: <path d="M6 28 C16 14, 30 34, 42 22 S58 18, 58 24" stroke={c} strokeWidth={10} strokeLinecap="round" fill="none" />,
    5: <g>{[[14, 22], [30, 26], [46, 21]].map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx={8} ry={6} fill={c} />)}</g>,
    6: <path d="M8 26 q4 -10 10 -2 q5 -9 10 0 q6 -10 11 0 q5 -8 9 1 q4 6 -3 9 q-8 4 -16 1 q-10 3 -18 0 q-6 -3 -3 -9z" fill={c} />,
    7: <path d="M6 28 q8 -8 16 0 t16 0 t16 0" stroke={c} strokeWidth={4} fill="none" opacity={0.7} />,
  };
  return <svg viewBox="0 0 64 44" className="h-10 w-14" aria-hidden>{shapes[t]}</svg>;
}

function RomeBristol() {
  const [age, setAge] = useState(6);
  const [tt, setTt] = useState(true);
  const [items, setItems] = useState<string[]>(['pain', 'ret']);
  const [weeks, setWeeks] = useState(8);
  const [expl, setExpl] = useState(false);
  const [rect, setRect] = useState(34);
  const [stool, setStool] = useState(2);
  const old = age >= 4;
  const list = old ? [...P.ROME_OLD] : [...P.ROME_YOUNG, ...(tt ? P.ROME_YOUNG_TT : [])];
  const r = P.romeIV({ ageY: age, toiletTrained: tt, items, weeks, explained: expl });
  const tog = (id: string) => setItems(items.includes(id) ? items.filter((x) => x !== id) : [...items, id]);
  const st = stool <= 2 ? { tone: 'warn' as Tone, t: 'Hard stool (types 1-2)', b: 'Slow transit; supports the "painful or hard bowel movements" criterion.' } : stool <= 4 ? { tone: 'ok' as Tone, t: 'Normal form (types 3-4)', b: 'Normal stool form does not exclude constipation: retention, a rectal mass or large stools can still meet Rome IV.' } : { tone: 'info' as Tone, t: 'Loose stool (types 5-7)', b: 'Fast transit. Stool form alone neither makes nor excludes Rome IV constipation: check the other items, and feel or scan for a rectal mass.' };
  return (
    <Frame id="rome-bristol" title="Rome IV constipation check + Bristol stool chart" sub="Constipation drives BBD, UTI recurrence and treatment failure in enuresis. Check it in every wetting child." src={['pd-rome-child', 'pd-rome-infant', 'pd-bristol', 'pd-iccs-enuresis-2020']}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Slider label="Developmental age" value={age} min={0} max={17} unit=" y" onChange={setAge} hint={old ? 'Child/adolescent criteria (Hyams 2016)' : 'Infant/toddler criteria (Benninga 2016)'} />
        <Slider label="Symptom duration" value={weeks} min={1} max={26} unit=" wk" onChange={setWeeks} hint="Rome IV needs at least 1 month" />
        {!old ? <Toggle label="Toilet-trained" on={tt} onChange={(v) => { setTt(v); setItems(items.filter((i) => i !== 'fi' && i !== 'obst')); }} hint="Adds 2 criteria" /> : <Toggle label="Fully explained by another condition" on={expl} onChange={setExpl} />}
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {list.map((i) => <Check key={i.id} on={items.includes(i.id)} label={i.l} onChange={() => tog(i.id)} />)}
      </div>
      {!old && <div className="mt-2"><Toggle label="Fully explained by another condition" on={expl} onChange={setExpl} /></div>}
      <div className="mt-3" aria-live="polite">
        <Verdict tone={r.met ? 'warn' : 'ok'} title={r.met ? 'Functional constipation (Rome IV)' : 'Rome IV not met'}>
          {r.set}: {r.reasons.join('; ')}.{old ? ' Each item must occur at least once a week.' : ''} {r.met ? 'Treat it before or together with any bladder treatment: wetting often resists therapy until the bowel is treated.' : ''}
        </Verdict>
      </div>
      <div className="mt-3 rounded-xl border p-3">
        <Slider label="Rectal diameter behind the bladder (ultrasound)" value={rect} min={10} max={60} unit=" mm" onChange={setRect} hint="Measured on the bladder scan" />
        <p className={cn('mt-1 text-sm', rect > 30 ? 'text-amber-700 dark:text-amber-300' : 'text-muted-foreground')}>{rect > 30 ? `${rect} mm is above 30 mm: suggests rectal impaction (ICCS 2020).` : `${rect} mm: not suggestive of impaction (cut-off 30 mm).`}</p>
      </div>
      <div className="mt-3 text-sm font-medium">Bristol stool form scale: tap the stool the child describes</div>
      <div className="mt-1 grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Bristol stool type">
        {BRISTOL.map((b) => (
          <button key={b.t} type="button" role="radio" aria-checked={stool === b.t} onClick={() => setStool(b.t)}
            className={cn('flex items-center gap-2 rounded-xl border p-2 text-left text-xs transition', stool === b.t ? 'border-primary bg-primary/10' : 'hover:bg-muted')}>
            <StoolIcon t={b.t} />
            <span><b>Type {b.t}</b><span className="block text-muted-foreground">{b.l}</span></span>
          </button>
        ))}
      </div>
      <div className="mt-2"><Verdict tone={st.tone} title={st.t}>{st.b}</Verdict></div>
    </Frame>
  );
}

/* ───────────────────────── 7. VUR grades (International Reflux Study) */

const VUR = [
  { g: 1, dil: 0, uw: 3, amp: 0, horn: 6, pap: 5, size: 8, fill: 'ureter' },
  { g: 2, dil: 0, uw: 3.5, amp: 0, horn: 6, pap: 5, size: 8, fill: 'all' },
  { g: 3, dil: 5, uw: 6, amp: 3, horn: 2.5, pap: 4, size: 10, fill: 'all' },
  { g: 4, dil: 10, uw: 9, amp: 8, horn: 0, pap: 3, size: 13, fill: 'all' },
  { g: 5, dil: 17, uw: 14, amp: 15, horn: 0, pap: -5, size: 17, fill: 'all' },
] as const;
const VUR_TEXT = [
  'Reflux into the ureter only; it does not reach the renal pelvis.',
  'Reflux reaches pelvis and calyces with no dilatation; fornices stay sharp.',
  'Mild to moderate dilatation of ureter and collecting system; fornices normal or slightly blunted.',
  'Moderate dilatation and tortuosity; fornices completely blunted, but papillary impressions still visible in most calyces.',
  'Gross dilatation and tortuosity of the ureter; marked calyceal dilatation; papillary impressions no longer visible.',
];

function calyxPath(cx: number, cy: number, ang: number, s: number, horn: number, pap: number) {
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  const T = (u: number, v: number) => `${(cx + u * ca - v * sa).toFixed(1)},${(cy + u * sa + v * ca).toFixed(1)}`;
  return `M${T(0, -2.5)} L${T(s * 0.45, -s * 0.55)} L${T(s + horn, -s * 0.6)} Q${T(s - 2 * pap, 0)} ${T(s + horn, s * 0.6)} L${T(s * 0.45, s * 0.55)} L${T(0, 2.5)} Z`;
}

function VurGrades() {
  const [g, setG] = useState(3);
  const [bbd, setBbd] = useState(false);
  const v = VUR[g - 1];
  const contrast = BLUE;
  const pc = { x: 150, y: 96 };
  const calyces = [{ a: (-145 * Math.PI) / 180 }, { a: Math.PI }, { a: (145 * Math.PI) / 180 }];
  const L = 32;
  const showUpper = v.fill === 'all';
  const ureterPts: [number, number][] = Array.from({ length: 41 }, (_, i) => {
    const t = i / 40;
    const x = pc.x + 6 + (178 - pc.x - 6) * t + v.amp * Math.sin(t * Math.PI * 3) * Math.sin(t * Math.PI);
    const y = pc.y + 12 + v.dil * 0.5 + (238 - pc.y - 12 - v.dil * 0.5) * t;
    return [x, y];
  });
  const urePath = (from: number) => ureterPts.slice(Math.round(from * 40)).map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const resol = g <= 2 ? 'about 80%' : '30-50%';
  const advice = (() => {
    if (g <= 2 && !bbd) return 'Low grade without BBD: AAP 2026 advises against routine continuous prophylaxis; observe, treat any UTI promptly. EAU: CAP benefit is minimal in low-grade reflux.';
    if (bbd) return 'BBD present: treat it first (urotherapy, constipation). In RIVUR, prophylaxis helped most in children with BBD (HR 0.21); with BBD + VUR and no prophylaxis 51% had a recurrence.';
    if (g <= 4) return 'Grades III-IV: shared decision on continuous prophylaxis (RIVUR included grades I-IV: recurrences halved, scarring unchanged, more resistant organisms). EAU treats all symptomatic infants in the first year with CAP.';
    return 'Grade V: lowest spontaneous resolution; pediatric urology care and prophylaxis. Reimplantation (92-98% success) beats endoscopic injection for high grades (51% after one injection for grade V).';
  })();
  const bars = [{ l: 'VUR + BBD', v: 51, c: RED }, { l: 'BBD alone', v: 35, c: AMBER }, { l: 'Neither', v: 32, c: 'hsl(0 0% 55%)' }, { l: 'VUR alone', v: 20, c: BLUE }];
  return (
    <Frame id="vur-grades" title="VUR grades I-V (International Reflux Study)" sub="Tap a grade to draw the voiding cystourethrogram it describes, then see what it means for prophylaxis and surgery." src={['pd-irs-1985', 'pd-eau-vur', 'pd-rivur', 'pd-cutie', 'pd-aap-uti-2026']}>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="VUR grade">
        {[1, 2, 3, 4, 5].map((k) => (
          <button key={k} type="button" role="radio" aria-checked={g === k} onClick={() => setG(k)}
            className={cn('h-10 w-12 rounded-xl border text-sm font-bold transition', g === k ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted')}>{['I', 'II', 'III', 'IV', 'V'][k - 1]}</button>
        ))}
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-[1fr_1fr]">
        <div className="min-w-0 rounded-xl border p-2">
          <svg viewBox="0 0 260 290" className="h-auto w-full" role="img" aria-label={`Grade ${g} reflux: ${VUR_TEXT[g - 1]}`}>
            <ellipse cx={112} cy={100} rx={62} ry={84} fill="currentColor" opacity={0.06} stroke="currentColor" strokeOpacity={0.35} />
            <text x={60} y={200} fontSize={9} fill="currentColor" opacity={0.6}>kidney</text>
            {calyces.map((c, i) => {
              const bx = pc.x + L * Math.cos(c.a);
              const by = pc.y + L * Math.sin(c.a);
              return (
                <g key={i} opacity={showUpper ? 1 : 0.18}>
                  <line x1={pc.x} y1={pc.y} x2={bx} y2={by} stroke={contrast} strokeWidth={3 + v.dil * 0.35} strokeLinecap="round" />
                  <path d={calyxPath(bx, by, c.a, v.size, v.horn, v.pap)} fill={contrast} />
                </g>
              );
            })}
            <ellipse cx={pc.x} cy={pc.y + 2} rx={9 + v.dil} ry={7 + v.dil * 0.8} fill={contrast} opacity={showUpper ? 1 : 0.18} />
            <path d={urePath(0)} fill="none" stroke={contrast} strokeOpacity={0.15} strokeWidth={v.uw} strokeLinecap="round" />
            <path d={urePath(showUpper ? 0 : 0.45)} fill="none" stroke={contrast} strokeWidth={v.uw} strokeLinecap="round" strokeLinejoin="round" />
            <ellipse cx={185} cy={258} rx={52} ry={26} fill={contrast} opacity={0.85} />
            <text x={185} y={262} fontSize={10} textAnchor="middle" fill="white" fontWeight={600}>bladder</text>
            <text x={250} y={20} fontSize={22} textAnchor="end" fontWeight={800} fill="currentColor">{['I', 'II', 'III', 'IV', 'V'][g - 1]}</text>
            {g >= 2 && (
              <text x={196} y={60} fontSize={8.5} fill="currentColor" opacity={0.8}>{v.horn > 3 ? 'sharp fornices' : v.pap > 0 ? (v.horn > 0 ? 'slightly blunted' : 'blunted, papillae seen') : 'ballooned, no papillae'}</text>
            )}
          </svg>
        </div>
        <div className="min-w-0 space-y-2 text-sm">
          <Verdict tone={g <= 2 ? 'ok' : g <= 4 ? 'warn' : 'stop'} title={`Grade ${['I', 'II', 'III', 'IV', 'V'][g - 1]}`}>{VUR_TEXT[g - 1]}</Verdict>
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Resolution in 4-5 y (EAU)" value={resol} />
            <Stat label="Endoscopic success, 1 injection" value={g <= 2 ? '78.5%' : g === 5 ? '51%' : '–'} />
          </div>
          <Toggle label="Bladder and bowel dysfunction present" on={bbd} onChange={setBbd} hint="Constipation, holding, daytime wetting" />
          <Verdict tone="info" title="What it means now">{advice}</Verdict>
        </div>
      </div>
      <div className="mt-3 rounded-xl border p-2">
        <div className="px-1 text-xs font-medium">Recurrent UTI over 2 years without prophylaxis (RIVUR + CUTIE, toilet-trained children)</div>
        <svg viewBox="0 0 360 110" className="h-auto w-full" role="img" aria-label="Recurrence: VUR plus BBD 51 percent, BBD alone 35, neither 32, VUR alone 20">
          {bars.map((b, i) => (
            <g key={b.l}>
              <text x={4} y={22 + i * 24} fontSize={10} fill="currentColor">{b.l}</text>
              <rect x={90} y={11 + i * 24} width={(b.v / 60) * 240} height={15} rx={3} fill={b.c} opacity={0.85} />
              <text x={95 + (b.v / 60) * 240} y={22 + i * 24} fontSize={10} fontWeight={700} fill="currentColor">{b.v}%</text>
            </g>
          ))}
        </svg>
      </div>
    </Frame>
  );
}

/* ───────────────────────── 8. UTD classifier */

const UTD_PRESETS: Record<string, { l: string; x: P.UtdIn }> = {
  a1: { l: '22 wk, APRPD 5 mm', x: { phase: 'antenatal', ga: 22, apd: 5, calyx: 'none', parenchyma: false, ureter: false, bladder: false, oligo: false } },
  puv: { l: '30 wk boy, thick bladder, oligohydramnios', x: { phase: 'antenatal', ga: 30, apd: 12, calyx: 'peripheral', parenchyma: false, ureter: true, bladder: true, oligo: true } },
  p1: { l: 'Day 5, APRPD 12 mm', x: { phase: 'postnatal', ga: 39, apd: 12, calyx: 'central', parenchyma: false, ureter: false, bladder: false, oligo: false } },
  p3: { l: 'Day 3, APRPD 22 mm, thin cortex', x: { phase: 'postnatal', ga: 39, apd: 22, calyx: 'peripheral', parenchyma: true, ureter: false, bladder: false, oligo: false } },
};

function UtdClassifier() {
  const [x, setX] = useState<P.UtdIn>(UTD_PRESETS.p1.x);
  const [pre, setPre] = useState<string | undefined>('p1');
  const set = (k: Partial<P.UtdIn>) => { setX({ ...x, ...k }); setPre(undefined); };
  const r = P.utd(x);
  const ante = x.phase === 'antenatal';
  const late = x.ga >= 28;
  const bands = ante ? [{ a: 0, b: late ? 7 : 4, l: 'normal', c: GREEN }, { a: late ? 7 : 4, b: late ? 10 : 7, l: 'A1', c: AMBER }, { a: late ? 10 : 7, b: 40, l: 'A2-3', c: RED }] : [{ a: 0, b: 10, l: 'normal', c: GREEN }, { a: 10, b: 15, l: 'P1', c: AMBER }, { a: 15, b: 40, l: 'P2 (P3 if parenchyma/bladder)', c: RED }];
  const sx = (mm: number) => 10 + (Math.min(40, Math.max(0, mm)) / 40) * 340;
  const tone: Tone = r.cat === 'Normal' ? 'ok' : r.cat === 'A1' || r.cat === 'P1' ? 'info' : r.cat === 'P2' ? 'warn' : r.cat === 'Too early' ? 'info' : 'stop';
  return (
    <Frame id="utd-classifier" title="Urinary tract dilation (UTD) classifier" sub="2014 multidisciplinary UTD system: six ultrasound findings, graded by gestation; the worst finding on the worse side decides." src={['pd-utd-2014']}>
      <Chips label="Preset" active={pre} items={Object.entries(UTD_PRESETS).map(([v, p]) => ({ v, l: p.l }))} onPick={(v) => { setX(UTD_PRESETS[v].x); setPre(v); }} />
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Segmented label="When" value={x.phase} onChange={(v) => set({ phase: v })} options={[{ v: 'antenatal', l: 'Antenatal' }, { v: 'postnatal', l: 'Postnatal (>48 h)' }]} />
        {ante ? <Slider label="Gestational age" value={x.ga} min={14} max={40} unit=" wk" onChange={(v) => set({ ga: v })} /> : <p className="self-end text-xs text-muted-foreground">Scan after 48 hours of life: earlier scans may underestimate dilation. Repeat the scan to confirm before acting.</p>}
        <Slider label="Anterior-posterior renal pelvic diameter" value={x.apd} min={0} max={40} unit=" mm" onChange={(v) => set({ apd: v })} hint="Transverse plane, at the renal hilum" />
        <Segmented label="Calyceal dilation" value={x.calyx} onChange={(v) => set({ calyx: v })} options={[{ v: 'none', l: 'None' }, { v: 'central', l: 'Central' }, { v: 'peripheral', l: 'Peripheral' }]} />
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <Check on={x.parenchyma} label="Abnormal parenchyma" hint="Thin, echogenic or lost corticomedullary differentiation" onChange={(v) => set({ parenchyma: v })} />
        <Check on={x.ureter} label="Dilated ureter" onChange={(v) => set({ ureter: v })} />
        <Check on={x.bladder} label="Abnormal bladder" hint="Thick wall, ureterocele, dilated posterior urethra" onChange={(v) => set({ bladder: v })} />
        {ante && <Check on={x.oligo} label="Unexplained oligohydramnios" onChange={(v) => set({ oligo: v })} />}
      </div>
      <div className="mt-3 rounded-xl border p-2">
        <svg viewBox="0 0 360 58" className="h-auto w-full" role="img" aria-label={`APRPD ${x.apd} millimetres on the ${ante ? 'antenatal' : 'postnatal'} scale`}>
          {bands.map((b) => (
            <g key={b.l}>
              <rect x={sx(b.a)} y={14} width={sx(b.b) - sx(b.a)} height={16} fill={b.c} opacity={0.25} />
              <text x={(sx(b.a) + sx(b.b)) / 2} y={26} fontSize={9} textAnchor="middle" fill="currentColor">{b.l}</text>
            </g>
          ))}
          {[0, 4, 7, 10, 15, 20, 30, 40].map((m) => <text key={m} x={sx(m)} y={44} fontSize={8.5} textAnchor="middle" fill="currentColor" opacity={0.7}>{m}</text>)}
          <path d={`M${sx(x.apd)},12 l-5,-8 h10 z`} fill="currentColor" />
          <line x1={sx(x.apd)} x2={sx(x.apd)} y1={12} y2={32} stroke="currentColor" strokeWidth={2} />
          <text x={355} y={55} fontSize={8.5} textAnchor="end" fill="currentColor" opacity={0.7}>APRPD (mm)</text>
        </svg>
      </div>
      <div className="mt-3" aria-live="polite">
        <Verdict tone={tone} title={`UTD ${r.cat}: ${r.risk}`}>
          <div>Why: {r.reasons.join('; ')}.</div>
          <ul className="mt-1 list-disc pl-5">{r.plan.map((p) => <li key={p}>{p}</li>)}</ul>
        </Verdict>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">UTD leaves VCUG and antibiotic prophylaxis to clinician discretion in P1 and P2 and recommends both in P3. Classify by the worse kidney.</p>
    </Frame>
  );
}

/* ───────────────────────── 9. Spina bifida urology timeline */

const SB_STEPS = [
  { k: 'birth', t: 'Birth', what: 'Renal and bladder ultrasound. Start intermittent catheterisation soon after birth in all newborns (may be delayed only with a clearly underactive sphincter and no detrusor overactivity). Latex-free gloves and catheters from the start.', why: 'The neurogenic bladder is present from birth; a high-pressure bladder damages kidneys silently before the first urodynamic study.' },
  { k: 'early', t: 'First weeks', what: 'Start an anticholinergic early if detrusor overactivity is suspected: oral oxybutynin 0.1-0.2 mg/kg three times daily.', why: 'Lowering storage pressure early protects the upper tracts; proactive management replaced "wait for hydronephrosis".' },
  { k: 'uds', t: '2-3 months', what: 'First urodynamic study (video-UDS, or UDS with VCUG to look for reflux).', why: 'Defines the risk: detrusor leak point pressure or end-filling pressure of 40 cmH2O or more, or poor compliance, predicts upper tract deterioration.' },
  { k: 'year1', t: 'First year', what: 'Baseline DMSA scan; ultrasound repeated; adjust CIC and drug to the UDS.', why: 'A baseline for scarring lets later scans show change, especially after UTI or with reflux.' },
  { k: 'yearly', t: 'Every year', what: 'Ultrasound at least annually; urodynamics about annually or when anything changes (new hydronephrosis, UTIs, new incontinence, tethered cord signs).', why: 'Bladder behaviour changes with growth and spinal cord tethering; surveillance catches it before renal damage.' },
  { k: 'refr', t: 'If refractory', what: 'Intradetrusor onabotulinumtoxinA (most used dose 8 U/kg, max 200 U); bladder augmentation for therapy-resistant overactivity, small capacity or poor compliance. Pediatric NDO drugs: oxybutynin XL (6 y and older), solifenacin suspension (2 y and older), mirabegron (3 y and older).', why: 'When anticholinergics fail, toxin and then surgery keep pressures safe and give continence.' },
  { k: 'bowel', t: 'Bowel', what: 'Regular fluids, diet and mild laxatives; then transanal irrigation; then antegrade continence enema (ACE/MACE) stoma.', why: 'Neurogenic bowel causes incontinence and worsens bladder function; bowel continence matters as much as bladder continence.' },
  { k: 'life', t: 'Lifelong', what: 'Renal function follow-up for life; structured transition to adult urology; annual cystoscopy can be considered years after enterocystoplasty.', why: 'Upper tract damage is silent until late, and bowel-segment augmentation carries a late malignancy risk.' },
];

function SbTimeline() {
  const [k, setK] = useState('birth');
  const [efp, setEfp] = useState(45);
  const [cap, setCap] = useState(90);
  const [prenatal, setPrenatal] = useState(false);
  const s = SB_STEPS.find((x) => x.k === k) ?? SB_STEPS[0];
  const idx = SB_STEPS.indexOf(s);
  const high = efp >= 40;
  const compliance = efp > 0 ? cap / efp : 0;
  const fill: [number, number][] = Array.from({ length: 31 }, (_, i) => { const v = (i / 30) * cap; const p = 3 + (efp - 3) * Math.pow(i / 30, 2.2); return [v, p]; });
  return (
    <Frame id="sb-timeline" title="Spina bifida: newborn-to-school urology timeline" sub="Proactive care (EAU/ESPU 2025): what to do, when, and why. Then read the first urodynamic study." src={['pd-eau-sb-2025', 'pd-moms-30mo', 'pd-moms-school']}>
      <div className="overflow-x-auto pb-1">
        <ol className="flex min-w-[560px] items-start gap-1" aria-label="Timeline">
          {SB_STEPS.map((x, i) => (
            <li key={x.k} className="flex flex-1 flex-col items-center">
              <button type="button" onClick={() => setK(x.k)} aria-pressed={k === x.k} aria-label={x.t}
                className={cn('flex h-9 w-9 items-center justify-center rounded-full border-2 text-xs font-bold transition', k === x.k ? 'border-primary bg-primary text-primary-foreground' : i < idx ? 'border-primary/60 bg-primary/10' : 'hover:bg-muted')}>{i + 1}</button>
              <span className="mt-1 text-center text-[11px] leading-tight">{x.t}</span>
            </li>
          ))}
        </ol>
      </div>
      <div className="fade-in mt-3 rounded-xl border p-3" aria-live="polite">
        <div className="font-semibold">{s.t}</div>
        <p className="mt-1 text-sm">{s.what}</p>
        <p className="mt-1 text-sm text-muted-foreground"><b>Why:</b> {s.why}</p>
      </div>
      <div className="mt-4 rounded-xl border p-3">
        <div className="text-sm font-semibold">Read the first urodynamic study</div>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          <Slider label="End-filling (or leak point) detrusor pressure" value={efp} min={5} max={80} unit=" cmH2O" onChange={setEfp} />
          <Slider label="Capacity at that pressure" value={cap} min={20} max={300} step={5} unit=" mL" onChange={setCap} />
        </div>
        <Plot w={360} h={190} x={[0, Math.max(100, cap)]} y={[0, 85]} yTicks={[0, 20, 40, 60, 80]} xTicks={[0, Math.round(Math.max(100, cap) / 2), Math.max(100, cap)]} xLabel="Infused volume (mL)" yLabel="Pdet (cmH2O)" title="Filling cystometry: detrusor pressure against volume">
          {(sx, sy) => (
            <g>
              <rect x={sx(0)} y={sy(85)} width={sx(Math.max(100, cap)) - sx(0)} height={sy(40) - sy(85)} fill={RED} opacity={0.08} />
              <line x1={sx(0)} x2={sx(Math.max(100, cap))} y1={sy(40)} y2={sy(40)} stroke={RED} strokeDasharray="4 3" />
              <text x={sx(2)} y={sy(41)} fontSize={9} fill={RED}>40 cmH2O</text>
              <path d={pathOf(fill, sx, sy)} fill="none" stroke={high ? RED : GREEN} strokeWidth={2.2} />
              <circle cx={sx(cap)} cy={sy(efp)} r={4} fill={high ? RED : GREEN} />
            </g>
          )}
        </Plot>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Stat label="Pressure" value={`${efp} cmH2O`} tone={high ? RED : GREEN} />
          <Stat label="Compliance (volume / pressure)" value={`${f1(compliance)} mL/cmH2O`} />
        </div>
        <div className="mt-2">
          <Verdict tone={high ? 'stop' : 'ok'} title={high ? 'High-risk bladder' : 'Pressure below 40 cmH2O'}>{high ? 'DLPP or end-filling pressure of 40 cmH2O or more predicts upper tract damage (UMPIRE high-risk definition, with poor compliance). Ensure regular CIC, maximise anticholinergic, consider overnight drainage, then onabotulinumtoxinA or augmentation if pressure stays high.' : 'Continue CIC and surveillance. Low pressure today does not end follow-up: tethering and growth change the bladder.'} No single pediatric compliance cut-off is applied here; read compliance with the pressure.</Verdict>
        </div>
      </div>
      <div className="mt-3">
        <Toggle label="Closed before birth (fetal repair, MOMS)" on={prenatal} onChange={setPrenatal} />
        <p className="mt-2 text-sm text-muted-foreground">{prenatal ? 'MOMS school-age follow-up: CIC 62% after prenatal vs 87% after postnatal repair; volitional voiding 24% vs 4%. At 30 months the need for CIC did not differ significantly (38% vs 51%), with less trabeculation. Most children still need bladder management, so the timeline above applies unchanged.' : 'Postnatal repair: in MOMS 87% used CIC at school age. Fetal repair is not done for urological benefit; the EAU/ESPU panel judges the evidence too weak.'}</p>
        <Cite ids={['pd-moms-school', 'pd-moms-30mo']} className="mt-1" />
      </div>
    </Frame>
  );
}

export const TOOLS_PEDS: Record<string, () => ReactElement> = {
  'enuresis-pathway': () => <EnuresisPathway />,
  'ebc-calc': () => <EbcCalc />,
  'desmo-planner': () => <DesmoPlanner />,
  'bbd-sorter': () => <BbdSorter />,
  'peds-flow': () => <PedsFlow />,
  'rome-bristol': () => <RomeBristol />,
  'vur-grades': () => <VurGrades />,
  'utd-classifier': () => <UtdClassifier />,
  'sb-timeline': () => <SbTimeline />,
};
