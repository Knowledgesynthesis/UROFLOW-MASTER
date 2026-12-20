/* eslint-disable react-refresh/only-export-components */
import { useMemo, useRef, useState, type PointerEvent, type ReactElement } from 'react';
import { CheckCircle2, RotateCcw, XCircle } from 'lucide-react';
import { Frame, Stat } from './Frame';
import { Order, Sorter, Tree, type TreeNode } from './Kit';
import { Slider, Toggle, Verdict, type Tone } from '@/components/ui/Controls';
import { Plot, type Scale } from '@/components/ui/Plot';
import { Button } from '@/components/ui/Button';
import { pathOf } from '@/lib/plot';
import { cn } from '@/lib/utils';
import * as U from '@/lib/clinical/urodyn';

/* ───────────────────────── shared bits */

const fx = (v: number, d = 0) => (Number.isFinite(v) ? v.toFixed(d) : '–');
const HUE: Record<U.Channel, number> = { pves: 205, pabd: 30, pdet: 0, vol: 150, flow: 265, emg: 320 };
const col = (c: U.Channel) => `hsl(${HUE[c]} 70% 48%)`;
const CH_LABEL: Record<U.Channel, [string, string]> = {
  pves: ['Pves', 'cmH2O'], pabd: ['Pabd', 'cmH2O'], pdet: ['Pdet', 'cmH2O'], vol: ['Vinfus', 'mL'], flow: ['Flow', 'mL/s'], emg: ['EMG', ''],
};
const toneCol: Record<Tone, string> = { ok: 'hsl(150 60% 40%)', warn: 'hsl(38 90% 48%)', stop: 'hsl(0 70% 50%)', info: 'hsl(205 70% 50%)' };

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

/** Converts a pointer position on an SVG into data coordinates, using the plot's own scales. */
function invert(e: PointerEvent<SVGRectElement>, sx: Scale, sy: Scale): [number, number] | null {
  const svg = e.currentTarget.ownerSVGElement;
  const m = svg?.getScreenCTM();
  if (!svg || !m) return null;
  const pt = svg.createSVGPoint();
  pt.x = e.clientX;
  pt.y = e.clientY;
  const p = pt.matrixTransform(m.inverse());
  const kx = sx(1) - sx(0);
  const ky = sy(1) - sy(0);
  if (!kx || !ky) return null;
  return [(p.x - sx(0)) / kx, (p.y - sy(0)) / ky];
}

function KeyTable({ rows }: { rows: { label: string; value: string; flag?: 'high' | 'low' }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-1.5 text-sm sm:grid-cols-3">
      {rows.map((r) => (
        <div key={r.label} className="rounded-lg bg-muted/60 px-2 py-1">
          <dt className="text-xs text-muted-foreground">{r.label}</dt>
          <dd className={cn('font-semibold tabular-nums', r.flag === 'high' && 'text-rose-600 dark:text-rose-400', r.flag === 'low' && 'text-sky-700 dark:text-sky-300')}>
            {r.value}{r.flag === 'high' ? ' ↑' : r.flag === 'low' ? ' ↓' : ''}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/* ───────────────────────── multichannel trace renderer (ICS layout) */

const CHANNELS: U.Channel[] = ['pves', 'pabd', 'pdet', 'vol', 'flow', 'emg'];

function TraceView({ tr, events = true, sel, onSel }: { tr: U.Trace; events?: boolean; sel?: string; onSel?: (id: string) => void }) {
  const W = 680;
  const L = 64;
  const R = 10;
  const lane = 56;
  const gap = 8;
  const top = 18;
  const H = top + CHANNELS.length * (lane + gap) + 22;
  const xs = (t: number) => L + (t / Math.max(1, tr.end)) * (W - L - R);
  const ranges = useMemo(() => {
    const r = {} as Record<U.Channel, [number, number]>;
    for (const c of CHANNELS) {
      const vals = tr.samples.map((s) => s[c]);
      let lo = Math.min(...vals);
      let hi = Math.max(...vals);
      if (c === 'emg') { lo = -0.7; hi = 0.7; } else if (c === 'vol') { lo = 0; hi = Math.max(50, tr.cap); } else if (c === 'flow') { lo = 0; hi = Math.max(10, hi); } else { lo = Math.min(-10, Math.floor(lo / 10) * 10); hi = Math.max(60, Math.ceil(hi / 10) * 10); }
      r[c] = [lo, hi];
    }
    return r;
  }, [tr]);
  const ys = (c: U.Channel, i: number) => (v: number) => {
    const [lo, hi] = ranges[c];
    const y0 = top + i * (lane + gap);
    return y0 + lane - ((v - lo) / (hi - lo || 1)) * lane;
  };
  const tickStep = tr.end > 900 ? 300 : tr.end > 400 ? 120 : 60;
  const ticks: number[] = [];
  for (let t = 0; t <= tr.end; t += tickStep) ticks.push(t);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Multichannel urodynamic trace: vesical, abdominal and detrusor pressure, infused volume, flow and EMG against time">
      <rect x={xs(tr.fillEnd)} y={top - 4} width={Math.max(0, xs(tr.end) - xs(tr.fillEnd))} height={CHANNELS.length * (lane + gap)} fill="hsl(265 60% 55% / .07)" />
      <text x={xs(tr.fillEnd) + 3} y={11} fontSize={10} fill="currentColor" className="text-muted-foreground">{tr.end - tr.fillEnd > 40 ? 'voiding / end of fill' : 'end'}</text>
      <text x={L + 2} y={11} fontSize={10} fill="currentColor" className="text-muted-foreground">filling</text>
      {CHANNELS.map((c, i) => {
        const y = ys(c, i);
        const [lo, hi] = ranges[c];
        const y0 = top + i * (lane + gap);
        const pts = tr.samples.map((s) => `${xs(s.t).toFixed(1)},${y(s[c]).toFixed(1)}`).join(' ');
        return (
          <g key={c}>
            <rect x={L} y={y0} width={W - L - R} height={lane} fill="currentColor" className="text-muted-foreground" fillOpacity={0.05} />
            {c !== 'emg' && c !== 'vol' && c !== 'flow' && lo < 0 && <line x1={L} x2={W - R} y1={y(0)} y2={y(0)} stroke="currentColor" strokeOpacity={0.25} strokeDasharray="2 3" />}
            <text x={4} y={y0 + 16} fontSize={11} fontWeight={700} fill={col(c)}>{CH_LABEL[c][0]}</text>
            <text x={4} y={y0 + 29} fontSize={9} fill="currentColor" className="text-muted-foreground">{CH_LABEL[c][1]}</text>
            {c !== 'emg' && <text x={L - 3} y={y0 + 9} fontSize={8.5} textAnchor="end" fill="currentColor" className="text-muted-foreground">{Math.round(hi)}</text>}
            {c !== 'emg' && <text x={L - 3} y={y0 + lane} fontSize={8.5} textAnchor="end" fill="currentColor" className="text-muted-foreground">{Math.round(lo)}</text>}
            <polyline points={pts} fill="none" stroke={col(c)} strokeWidth={c === 'emg' ? 0.8 : 1.4} strokeLinejoin="round" />
          </g>
        );
      })}
      <g className="text-muted-foreground" fontSize={9}>
        {ticks.map((t) => (
          <text key={t} x={xs(t)} y={H - 6} textAnchor="middle" fill="currentColor">{t < 60 ? `${t}s` : `${Math.round(t / 60)} min`}</text>
        ))}
      </g>
      {events && tr.events.map((e, k) => {
        const x = xs(e.t);
        const on = sel === e.id;
        return (
          <g key={e.id} role="button" tabIndex={0} aria-label={`Event ${k + 1}: ${e.label}`} onClick={() => onSel?.(e.id)}
            onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onSel?.(e.id); } }} className="cursor-pointer focus:outline-none">
            <line x1={x} x2={x} y1={top - 2} y2={H - 22} stroke={toneCol[e.tone]} strokeOpacity={on ? 0.9 : 0.35} strokeDasharray={on ? undefined : '3 3'} strokeWidth={on ? 1.6 : 1} />
            <circle cx={x} cy={top - 2} r={on ? 8 : 6.5} fill={toneCol[e.tone]} />
            <text x={x} y={top + 1} textAnchor="middle" fontSize={8} fontWeight={700} fill="white">{k + 1}</text>
          </g>
        );
      })}
    </svg>
  );
}

/* ───────────────────────── 1. ud-trace: tracing generator */

const SCN_ORDER: U.Scenario[] = ['normal', 'phasic', 'terminal', 'lowcomp', 'sui', 'dsd', 'rectal', 'boo', 'du'];
const SCN_SHORT: Record<U.Scenario, string> = {
  normal: 'Normal', phasic: 'Phasic DO', terminal: 'Terminal DO', lowcomp: 'Low compliance', sui: 'SUI + VLPP', dsd: 'DSD (SCI)', rectal: 'Rectal artifact', boo: 'BOO (man)', du: 'DU + straining',
};
const SCN_STORY: Record<U.Scenario, string> = {
  normal: 'Woman, 52, mixed symptoms before treatment. Stable filling, normal sensations and capacity, sustained detrusor contraction with a bell-shaped flow.',
  phasic: 'Woman, 63, urgency and urgency incontinence refractory to drugs. Waves of rising Pdet with flat Pabd; each wave brings urgency.',
  terminal: 'Man, 78, after stroke. Stable until capacity, then one contraction he cannot hold back.',
  lowcomp: 'Girl, 9, myelomeningocele on clean intermittent catheterisation. Pressure climbs as the bladder fills, with leakage at a high detrusor pressure and no contraction.',
  sui: 'Woman, 48, leaks with cough and running. Stable detrusor; leakage on effort only.',
  dsd: 'Man, 34, C6 spinal cord injury. Involuntary contractions with sphincter EMG bursts, high pressure, interrupted flow. Monitor blood pressure.',
  rectal: 'Woman, 70, frequency. The dips in Pdet come from Pabd, not the bladder.',
  boo: 'Man, 68, weak stream and nocturia, prostate 55 mL, considering surgery. High pressure, low flow.',
  du: 'Man, 74, diabetes, weak stream and incomplete emptying. Late sensation, large capacity, weak contraction, voids by straining.',
};

function UdTrace() {
  const [scn, setScn] = useState<U.Scenario>('phasic');
  const [rate, setRate] = useState(30);
  const tr = useMemo(() => U.generateTrace(scn, rate), [scn, rate]);
  const [sel, setSel] = useState<string>('');
  const ev = tr.events.find((e) => e.id === sel) ?? tr.events.find((e) => e.tone !== 'info') ?? tr.events[0];
  const idx = tr.events.findIndex((e) => e.id === ev?.id);
  const phys = U.maxPhysFill(70);
  return (
    <Frame id="ud-trace" title="Multichannel tracing generator" sub="Pick a patient; tap any numbered marker (or the list) to read what the trace shows and why. Change the fill rate and watch time, pressures and DO change." src={['ud-gup2016', 'ud-ics-male2019', 'ud-mcguire1981', 'ud-aua-nlutd2021']}>
      <Chips label="Patient" active={scn} items={SCN_ORDER.map((v) => ({ v, l: SCN_SHORT[v] }))} onPick={(v) => { setScn(v); setSel(''); }} />
      <p className="mt-2 text-sm text-muted-foreground">{SCN_STORY[scn]}</p>
      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        <Slider label="Fill rate" unit=" mL/min" value={rate} min={5} max={100} step={5} onChange={(v) => { setRate(v); setSel(''); }}
          hint={`ICS: medium fill 25-50 mL/min for routine studies; <25 when poor compliance is feared or neurogenic. Physiological maximum = weight/4 (${fx(phys, 1)} mL/min at 70 kg).`} />
        <div className="text-xs text-muted-foreground">
          <div><b style={{ color: col('pdet') }}>Pdet = Pves - Pabd.</b> Pressures are zeroed to atmosphere with transducers at the upper edge of the symphysis pubis.</div>
          {rate > 50 && <div className="mt-1 text-amber-700 dark:text-amber-300">Fast, non-physiological fill: it can provoke DO and make compliance look worse than it is.</div>}
          {scn === 'lowcomp' && rate > 20 && <div className="mt-1 text-rose-700 dark:text-rose-300">In a low-compliance bladder, slow the fill: pressure here partly reflects the rate, so the leak comes at a smaller volume.</div>}
        </div>
      </div>
      <div className="mt-3 overflow-x-auto rounded-xl border p-1"><div className="min-w-[560px]"><TraceView tr={tr} sel={ev?.id} onSel={setSel} /></div></div>
      {ev && (
        <div className="mt-3">
          <Verdict tone={ev.tone} title={`${idx + 1}. ${ev.label}`}>{ev.why}</Verdict>
        </div>
      )}
      <ol className="mt-3 flex flex-wrap gap-1.5" aria-label="Events on this trace">
        {tr.events.map((e, k) => (
          <li key={e.id}>
            <button type="button" onClick={() => setSel(e.id)} aria-pressed={ev?.id === e.id}
              className={cn('rounded-full border px-2 py-0.5 text-xs transition hover:border-primary', ev?.id === e.id && 'border-primary bg-primary/10')}>
              <span className="font-bold" style={{ color: toneCol[e.tone] }}>{k + 1}</span> {e.label}
            </button>
          </li>
        ))}
      </ol>
      <div className="mt-3"><KeyTable rows={tr.key} /></div>
    </Frame>
  );
}

/* ───────────────────────── 2. compliance-calc */

type CPreset = 'normal' | 'mmc' | 'radiation' | 'sci';
const C_PRESETS: Record<CPreset, { l: string; v1: number; p1: number; v2: number; p2: number; neuro: boolean; child: boolean; age: number }> = {
  normal: { l: 'Normal adult', v1: 0, p1: 3, v2: 450, p2: 9, neuro: false, child: false, age: 40 },
  mmc: { l: 'Spina bifida, age 9', v1: 0, p1: 4, v2: 180, p2: 45, neuro: true, child: true, age: 9 },
  radiation: { l: 'After pelvic radiotherapy', v1: 0, p1: 5, v2: 250, p2: 20, neuro: false, child: false, age: 66 },
  sci: { l: 'SCI on antimuscarinic', v1: 0, p1: 4, v2: 380, p2: 22, neuro: true, child: false, age: 30 },
};

function ComplianceCalc() {
  const [s, setS] = useState(C_PRESETS.mmc);
  const [preset, setPreset] = useState<CPreset | undefined>('mmc');
  const set = (k: Partial<typeof s>) => { setS({ ...s, ...k }); setPreset(undefined); };
  const c = U.compliance(s.v1, s.p1, s.v2, s.p2);
  const band = U.complianceBand(c, s.neuro);
  const v40 = U.volumeAtPressure(s.v1, s.p1, c, 40);
  const ebc = U.ebc(s.age);
  const [f1, f2] = U.childFill(s.age);
  const tone: Tone = c === null ? 'info' : band === 'low' ? 'stop' : band === 'borderline' ? 'warn' : 'ok';
  const xMax = Math.max(200, Math.ceil(Math.max(s.v2, Math.min(v40 ?? 0, 900), s.child ? ebc : 0) / 100) * 100 + 50);
  const yMax = Math.max(60, Math.ceil(Math.max(s.p2, 45) / 10) * 10 + 10);
  const line: [number, number][] = c ? [[s.v1, s.p1], [Math.min(xMax, s.v1 + c * (yMax - s.p1)), Math.min(yMax, s.p1 + (xMax - s.v1) / c)]] : [[s.v1, s.p1], [s.v2, s.p2]];
  return (
    <Frame id="compliance-calc" title="Compliance calculator" sub="Two points on the filling curve give compliance = ΔV/ΔPdet. See where Pdet would cross 40 cmH2O." src={['ud-ics-male2019', 'ud-aua-nlutd2021', 'ud-mcguire1981', 'ud-iccs-uds2015']}>
      <Chips label="Preset" active={preset} items={Object.entries(C_PRESETS).map(([v, x]) => ({ v: v as CPreset, l: x.l }))} onPick={(v) => { setS(C_PRESETS[v]); setPreset(v); }} />
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Slider label="Start volume (V1)" unit=" mL" value={s.v1} min={0} max={300} step={10} onChange={(v) => set({ v1: Math.min(v, s.v2 - 10) })} />
        <Slider label="Pdet at start (P1)" unit=" cmH2O" value={s.p1} min={0} max={40} onChange={(v) => set({ p1: v })} />
        <Slider label="End volume (V2, capacity or before leak/DO)" unit=" mL" value={s.v2} min={20} max={800} step={10} onChange={(v) => set({ v2: Math.max(v, s.v1 + 10) })} />
        <Slider label="Pdet at end (P2)" unit=" cmH2O" value={s.p2} min={0} max={100} onChange={(v) => set({ p2: v })} />
        <Toggle label="Neurogenic bladder" on={s.neuro} onChange={(v) => set({ neuro: v })} hint="Changes the low-compliance threshold (10 vs 30 mL/cmH2O)" />
        <Toggle label="Child" on={s.child} onChange={(v) => set({ child: v })} hint="Shows ICCS expected capacity and fill rate" />
        {s.child && <Slider label="Age" unit=" y" value={s.age} min={0} max={14} onChange={(v) => set({ age: v })} />}
      </div>
      <div className="mt-3 rounded-xl border p-2">
        <Plot w={360} h={220} x={[0, xMax]} y={[0, yMax]} xLabel="Bladder volume (mL)" yLabel="Pdet (cmH2O)" xTicks={Array.from({ length: Math.floor(xMax / 100) + 1 }, (_, i) => i * 100)} yTicks={Array.from({ length: Math.floor(yMax / 20) + 1 }, (_, i) => i * 20)} title="Filling curve: detrusor pressure against volume">
          {(sx, sy) => (
            <g>
              <rect x={sx(0)} y={sy(yMax)} width={sx(xMax) - sx(0)} height={Math.max(0, sy(40) - sy(yMax))} fill="hsl(0 70% 50% / .08)" />
              <line x1={sx(0)} x2={sx(xMax)} y1={sy(40)} y2={sy(40)} stroke="hsl(0 70% 50%)" strokeDasharray="4 3" />
              <text x={sx(xMax) - 2} y={sy(40) - 3} fontSize={9} textAnchor="end" fill="hsl(0 70% 45%)">40 cmH2O: upper-tract risk</text>
              {s.child && <line x1={sx(ebc)} x2={sx(ebc)} y1={sy(0)} y2={sy(yMax)} stroke="hsl(150 60% 40%)" strokeDasharray="3 3" />}
              {s.child && <text x={sx(ebc) + 2} y={sy(yMax) + 10} fontSize={9} fill="hsl(150 60% 35%)">EBC {ebc} mL</text>}
              <path d={pathOf(line, sx, sy)} stroke="currentColor" strokeOpacity={0.35} strokeDasharray="4 3" fill="none" />
              <path d={pathOf([[s.v1, s.p1], [s.v2, s.p2]], sx, sy)} stroke="hsl(0 70% 50%)" strokeWidth={2.5} fill="none" />
              <circle cx={sx(s.v1)} cy={sy(s.p1)} r={5} fill="hsl(205 70% 50%)" />
              <circle cx={sx(s.v2)} cy={sy(s.p2)} r={5} fill="hsl(0 70% 50%)" />
              {v40 !== null && v40 <= xMax && <circle cx={sx(v40)} cy={sy(40)} r={4} fill="none" stroke="hsl(0 70% 45%)" strokeWidth={2} />}
            </g>
          )}
        </Plot>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-live="polite">
        <Stat label="ΔV / ΔPdet" value={c === null ? '–' : `${fx(s.v2 - s.v1)} / ${fx(s.p2 - s.p1)}`} />
        <Stat label="Compliance" value={c === null ? 'n/a' : `${fx(c, 1)}`} tone={toneCol[tone]} />
        <Stat label="Volume at Pdet 40" value={v40 === null ? '–' : `${fx(v40)} mL`} />
        {s.child ? <Stat label="ICCS fill 5-10% EBC" value={`${fx(f1)}-${fx(f2)} mL/min`} /> : <Stat label="Pdet rise" value={`${fx(s.p2 - s.p1)} cmH2O`} />}
      </div>
      <div className="mt-3">
        <Verdict tone={tone} title={c === null ? 'Pdet did not rise: compliance is not measurable (very high)' : `${band === 'low' ? 'Low' : band === 'borderline' ? 'Borderline' : 'Normal'} compliance for a ${s.neuro ? 'neurogenic' : 'non-neurogenic'} bladder`}>
          {c === null
            ? 'If Pdet falls during filling, check the lines first: a negative Pdet is usually technical (rectal activity, displaced catheter).'
            : <>
              ICS 2019 bands (defined in women): low &lt;{s.neuro ? 10 : 30}, normal &gt;{s.neuro ? 30 : 40} mL/cmH2O; values in men and children are not well defined, and the AUA NLUTD guideline notes &lt;12.5 mL/cmH2O has been suggested without an agreed threshold. {v40 !== null && v40 < s.v2 ? `Pdet passes 40 cmH2O at about ${fx(v40)} mL, before this end volume: keep bladder volumes (catheterisation interval) below this, and treat the storage pressure.` : v40 !== null ? `At this compliance Pdet would reach 40 cmH2O only at about ${fx(v40)} mL.` : ''}
              {s.child && ` Capacity ${fx(s.v2)} mL is ${fx((s.v2 / ebc) * 100)}% of the expected ${ebc} mL for age ${s.age}.`}
            </>}
        </Verdict>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Compliance is read between the start of filling and cystometric capacity (or just before a contraction or leak). A fast fill lowers apparent compliance: repeat slowly before acting on a borderline value.</p>
    </Frame>
  );
}

/* ───────────────────────── 3. artifact-hunt */

type Ans = 'rectal' | 'damped-abd' | 'bubble-ves' | 'expelled' | 'level' | 'rectal-balloon' | 'none';
const ANS: { v: Ans; l: string }[] = [
  { v: 'rectal', l: 'Rectal contractions' },
  { v: 'damped-abd', l: 'Pabd line not transmitting' },
  { v: 'bubble-ves', l: 'Damped Pves line (air bubble)' },
  { v: 'expelled', l: 'Vesical catheter expelled' },
  { v: 'level', l: 'Wrong zero or reference level' },
  { v: 'rectal-balloon', l: 'Pabd too high at rest (rectal line)' },
  { v: 'none', l: 'No artifact: real finding' },
];
const PUZZLES: { scn: U.Scenario; flaw: U.Flaw; ans: Ans; clue: string; fix: string }[] = [
  { scn: 'normal', flaw: 'damped-abd', ans: 'damped-abd', clue: 'Every cough makes Pdet spike upward: the cough reaches Pves fully but Pabd only weakly.', fix: 'Flush the abdominal line, check the rectal balloon and catheter position, repeat the cough test until Pves and Pabd responses are nearly equal.' },
  { scn: 'normal', flaw: 'rectal', ans: 'rectal', clue: 'Pabd waves with flat Pves, so Pdet dips below baseline. Pves never moves.', fix: 'Annotate them as rectal contractions; do not call DO or negative Pdet. If frequent, ask about rectal loading and reposition the rectal catheter.' },
  { scn: 'phasic', flaw: 'none', ans: 'none', clue: 'Pdet waves arise from Pves while Pabd stays flat, coughs transmit equally, urgency with each wave.', fix: 'Nothing to fix: this is phasic detrusor overactivity.' },
  { scn: 'normal', flaw: 'bubble-ves', ans: 'bubble-ves', clue: 'Cough spikes are small on Pves and large on Pabd, so Pdet dips sharply on every cough.', fix: 'Flush the vesical line to clear air, re-check with a cough; ICS requires near-equal responses before interpretation.' },
  { scn: 'boo', flaw: 'expelled', ans: 'expelled', clue: 'After voiding, Pves drops and stops responding to the final cough while Pabd still responds.', fix: 'The catheter was voided out. Reinsert and repeat the void if the pressure-flow data matter (ICS-GUP2016: always cough-check after pressure-flow).' },
  { scn: 'normal', flaw: 'level', ans: 'level', clue: 'Resting Pves and Pabd are both below zero in a seated patient: physically implausible.', fix: 'Zero to atmospheric pressure and level the transducers to the upper edge of the symphysis pubis; seated resting values are typically 15-40 cmH2O.' },
  { scn: 'normal', flaw: 'rectal-balloon', ans: 'rectal-balloon', clue: 'Pabd is higher than Pves at rest, so Pdet starts well below zero and stays there.', fix: 'Pdet at rest should be about 0-6 cmH2O. Check the rectal balloon fill, stool loading and line position; re-zero and flush.' },
];

function ArtifactHunt() {
  const [i, setI] = useState(0);
  const [pick, setPick] = useState<Ans | null>(null);
  const [score, setScore] = useState(0);
  const done = i >= PUZZLES.length;
  const P = PUZZLES[Math.min(i, PUZZLES.length - 1)];
  const tr = useMemo(() => U.generateTrace(P.scn, 40, P.flaw), [P]);
  const choose = (a: Ans) => { if (pick) return; setPick(a); if (a === P.ans) setScore((s) => s + 1); };
  return (
    <Frame id="artifact-hunt" title="Spot the artifact" sub="Each trace may hide a technical fault. Name it before you interpret anything; then read the fix." src={['ud-gup2016', 'ud-baus-slides']}>
      {done ? (
        <div className="flex flex-col items-center gap-2 py-4 text-center" aria-live="polite">
          <div className="text-lg font-semibold">{score} / {PUZZLES.length} artifacts named</div>
          <p className="text-sm text-muted-foreground">Rule: check cough transmission, plausible resting pressures and catheter position at the start, during filling, before voiding and after voiding.</p>
          <Button variant="outline" onClick={() => { setI(0); setPick(null); setScore(0); }}><RotateCcw className="h-4 w-4" /> Again</Button>
        </div>
      ) : (
        <>
          <div className="mb-1 flex justify-between text-xs text-muted-foreground"><span>Trace {i + 1} of {PUZZLES.length}</span><span>{score} right</span></div>
          <div className="overflow-x-auto rounded-xl border p-1"><div className="min-w-[560px]"><TraceView tr={tr} events={false} /></div></div>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {ANS.map((a) => {
              const right = pick && a.v === P.ans;
              const wrong = pick === a.v && a.v !== P.ans;
              return (
                <button key={a.v} type="button" disabled={!!pick} onClick={() => choose(a.v)}
                  className={cn('flex items-center gap-2 rounded-xl border p-2 text-left text-sm transition', !pick && 'hover:border-primary hover:bg-primary/5', right && 'border-emerald-500 bg-emerald-500/10', wrong && 'border-rose-500 bg-rose-500/10')}>
                  {right && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden />}
                  {wrong && <XCircle className="h-4 w-4 shrink-0 text-rose-600" aria-hidden />}
                  {a.l}
                </button>
              );
            })}
          </div>
          {pick && (
            <div className="fade-in mt-3 rounded-xl bg-muted/60 p-3 text-sm" aria-live="polite">
              <div><b>{pick === P.ans ? 'Right. ' : `It is: ${ANS.find((a) => a.v === P.ans)?.l}. `}</b>{P.clue}</div>
              <div className="mt-1"><span className="text-muted-foreground">Fix: </span>{P.fix}</div>
              <div className="mt-2 flex justify-end"><Button onClick={() => { setI(i + 1); setPick(null); }}>{i + 1 === PUZZLES.length ? 'Score' : 'Next trace'}</Button></div>
            </div>
          )}
        </>
      )}
    </Frame>
  );
}

/* ───────────────────────── 4. ud-setup: run a study in order */

function UdSetup() {
  return (
    <Order id="ud-setup" title="Run a filling cystometry and pressure-flow study" sub="Tap the steps in the order you would do them." src={['ud-gup2016', 'ud-eau-neuro2026', 'ud-iccs-uds2015']}
      steps={[
        { label: 'Define the urodynamic question', detail: 'What decision will the result change? No question, no study.' },
        { label: 'Free uroflow and PVR first', detail: 'Non-invasive testing precedes invasive urodynamics (ICS-GUP2016; EAU strong).' },
        { label: 'Insert catheters', detail: 'Thinnest possible 6-7 F transurethral double/triple-lumen vesical catheter; rectal (or vaginal) line for Pabd.' },
        { label: 'Zero and level', detail: 'Zero to atmospheric pressure; external transducers at the upper edge of the symphysis pubis.' },
        { label: 'Check resting pressures and cough', detail: 'Plausible Pves/Pabd for the position, Pdet near 0-6 cmH2O, near-equal cough spikes.' },
        { label: 'Fill and record sensations', detail: 'Body-warm saline; medium fill 25-50 mL/min in adults, slower if neurogenic or poor compliance; children 5-10% of EBC/min. Mark FSF, FDV, SDV, urgency.' },
        { label: 'Provoke and cough-check during filling', detail: 'Coughs, Valsalva, position change, running water; regular cough checks keep the subtraction honest.' },
        { label: 'Permission to void (pressure-flow)', detail: 'At strong but not uncomfortable desire; record Pdet, flow and EMG through the void.' },
        { label: 'Cough after voiding, then measure PVR', detail: 'Confirms the vesical catheter stayed in; PVR completes voided volume + PVR = cystometric capacity.' },
        { label: 'Report against the question', detail: 'Pdet with quality notes, artifacts named, indices only where validated.' },
      ]} />
  );
}

/* ───────────────────────── 5. ics-nomogram (men) */

type NPreset = 'normal' | 'boo' | 'equiv' | 'du' | 'booweak';
const N_PRESETS: Record<NPreset, { l: string; q: number; p: number; vv: number; pvr: number }> = {
  normal: { l: 'Unobstructed, normal', q: 18, p: 35, vv: 350, pvr: 20 },
  boo: { l: 'BPH, obstructed', q: 6, p: 85, vv: 260, pvr: 120 },
  equiv: { l: 'Equivocal', q: 9, p: 50, vv: 300, pvr: 60 },
  du: { l: 'Underactive detrusor', q: 5, p: 22, vv: 180, pvr: 300 },
  booweak: { l: 'Obstructed and weak', q: 4, p: 60, vv: 150, pvr: 250 },
};

function IcsNomogram() {
  const [q, setQ] = useState(6);
  const [p, setP] = useState(85);
  const [vv, setVv] = useState(260);
  const [pvr, setPvr] = useState(120);
  const [preset, setPreset] = useState<NPreset | undefined>('boo');
  const drag = useRef(false);
  const bo = U.booi(p, q);
  const bc = U.bci(p, q);
  const z = U.booiZone(bo);
  const cz = U.bciZone(bc);
  const eff = U.bve(vv, pvr);
  const tone: Tone = z === 'obstructed' ? 'stop' : z === 'equivocal' ? 'warn' : cz === 'weak' ? 'warn' : 'ok';
  const move = (e: PointerEvent<SVGRectElement>, sx: Scale, sy: Scale) => {
    const r = invert(e, sx, sy);
    if (!r) return;
    setQ(Math.round(Math.min(30, Math.max(1, r[0]))));
    setP(Math.round(Math.min(150, Math.max(0, r[1]))));
    setPreset(undefined);
  };
  const next = z === 'obstructed'
    ? cz === 'weak' ? 'Obstructed with weak contractility: relieving the obstruction may help less and leave a residual. Counsel accordingly.' : 'Obstruction is proven; an outlet procedure addresses the cause.'
    : z === 'equivocal' ? 'Equivocal: decide on the whole picture (symptoms, prostate size, PVR, trace pattern) and whether an outlet procedure is wanted at all.'
      : cz === 'weak' ? 'Not obstructed and weak: the low flow is detrusor underactivity. An outlet procedure is unlikely to help; think of timed/double voiding or catheterisation if retention.' : 'Neither obstructed nor weak: look elsewhere for the symptoms (storage dysfunction, nocturnal polyuria).';
  return (
    <Frame id="ics-nomogram" title="ICS nomogram with BOOI and BCI (men)" sub="Drag the point or use the sliders. Bands: BOOI 20 and 40 (obstruction), BCI 100 and 150 (contractility)." src={['ud-ics-male2019', 'ud-abrams1999', 'ud-liu2018', 'ud-aua-bph2023']}>
      <Chips label="Preset" active={preset} items={Object.entries(N_PRESETS).map(([v, x]) => ({ v: v as NPreset, l: x.l }))} onPick={(v) => { const x = N_PRESETS[v]; setQ(x.q); setP(x.p); setVv(x.vv); setPvr(x.pvr); setPreset(v); }} />
      <div className="mt-3 grid gap-3 md:grid-cols-[1.3fr_1fr]">
        <div className="touch-none rounded-xl border p-2">
          <Plot w={360} h={300} x={[0, 30]} y={[0, 150]} xLabel="Qmax (mL/s)" yLabel="PdetQmax (cmH2O)" xTicks={[0, 5, 10, 15, 20, 25, 30]} yTicks={[0, 20, 40, 60, 80, 100, 120, 140]} title="ICS provisional nomogram with BOOI and BCI lines">
            {(sx, sy) => (
              <g>
                <path d={`M${sx(0)},${sy(40)} L${sx(30)},${sy(100)} L${sx(30)},${sy(150)} L${sx(0)},${sy(150)} Z`} fill="hsl(0 70% 50% / .12)" />
                <path d={`M${sx(0)},${sy(20)} L${sx(30)},${sy(80)} L${sx(30)},${sy(100)} L${sx(0)},${sy(40)} Z`} fill="hsl(38 90% 50% / .14)" />
                <path d={`M${sx(0)},${sy(0)} L${sx(30)},${sy(0)} L${sx(30)},${sy(80)} L${sx(0)},${sy(20)} Z`} fill="hsl(150 60% 45% / .10)" />
                <path d={pathOf([[0, 40], [30, 100]], sx, sy)} stroke="hsl(0 70% 45%)" strokeWidth={1.5} fill="none" />
                <path d={pathOf([[0, 20], [30, 80]], sx, sy)} stroke="hsl(38 90% 40%)" strokeWidth={1.5} fill="none" />
                <path d={pathOf([[0, 150], [30, 0]], sx, sy)} stroke="hsl(265 60% 55%)" strokeWidth={1.2} strokeDasharray="5 3" fill="none" />
                <path d={pathOf([[0, 100], [20, 0]], sx, sy)} stroke="hsl(265 60% 55%)" strokeWidth={1.2} strokeDasharray="5 3" fill="none" />
                <text x={sx(1)} y={sy(140)} fontSize={10} fontWeight={600} fill="hsl(0 70% 40%)">Obstructed (BOOI &gt;40)</text>
                <text x={sx(17)} y={sy(57)} fontSize={9.5} fill="hsl(38 90% 32%)" transform={`rotate(-17 ${sx(17)} ${sy(57)})`}>Equivocal</text>
                <text x={sx(21)} y={sy(18)} fontSize={10} fontWeight={600} fill="hsl(150 60% 30%)">Unobstructed</text>
                <text x={sx(24.5)} y={sy(30)} fontSize={9} fill="hsl(265 60% 45%)">BCI 150</text>
                <text x={sx(14.5)} y={sy(32)} fontSize={9} fill="hsl(265 60% 45%)">BCI 100</text>
                <line x1={sx(q)} x2={sx(q)} y1={sy(0)} y2={sy(p)} stroke="currentColor" strokeOpacity={0.3} strokeDasharray="2 2" />
                <line x1={sx(0)} x2={sx(q)} y1={sy(p)} y2={sy(p)} stroke="currentColor" strokeOpacity={0.3} strokeDasharray="2 2" />
                <circle cx={sx(q)} cy={sy(p)} r={7} fill={toneCol[tone]} stroke="white" strokeWidth={2} />
                <rect x={sx(0)} y={sy(150)} width={sx(30) - sx(0)} height={sy(0) - sy(150)} fill="transparent" className="cursor-crosshair"
                  onPointerDown={(e) => { drag.current = true; e.currentTarget.setPointerCapture(e.pointerId); move(e, sx, sy); }}
                  onPointerMove={(e) => { if (drag.current) move(e, sx, sy); }}
                  onPointerUp={() => { drag.current = false; }} onPointerCancel={() => { drag.current = false; }} />
              </g>
            )}
          </Plot>
        </div>
        <div className="space-y-3">
          <Slider label="Qmax (pressure-flow)" unit=" mL/s" value={q} min={1} max={30} onChange={(v) => { setQ(v); setPreset(undefined); }} />
          <Slider label="PdetQmax" unit=" cmH2O" value={p} min={0} max={150} onChange={(v) => { setP(v); setPreset(undefined); }} />
          <Slider label="Voided volume" unit=" mL" value={vv} min={0} max={700} step={10} onChange={(v) => { setVv(v); setPreset(undefined); }} />
          <Slider label="Post-void residual" unit=" mL" value={pvr} min={0} max={700} step={10} onChange={(v) => { setPvr(v); setPreset(undefined); }} />
          <div className="grid grid-cols-3 gap-2">
            <Stat label="BOOI" value={bo} tone={toneCol[z === 'obstructed' ? 'stop' : z === 'equivocal' ? 'warn' : 'ok']} />
            <Stat label="BCI" value={bc} tone={toneCol[cz === 'weak' ? 'warn' : 'ok']} />
            <Stat label="BVE" value={`${fx(eff)}%`} />
          </div>
        </div>
      </div>
      <div className="mt-3">
        <Verdict tone={tone} title={`${z[0].toUpperCase()}${z.slice(1)}, ${cz} contractility`}>
          BOOI = {p} - 2×{q} = <b>{bo}</b> ({'<'}20 unobstructed, 20-40 equivocal, {'>'}40 obstructed). BCI = {p} + 5×{q} = <b>{bc}</b> ({'<'}100 weak, 100-150 normal, {'>'}150 strong). BVE = {vv}/({vv}+{pvr}) = {fx(eff)}%. {next}
        </Verdict>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Valid for men with a representative void, using Qmax from the pressure-flow study (not free flow) and PdetQmax at that moment. Straining invalidates it. AUA 2023: consider pressure-flow before BPH intervention when the diagnosis is uncertain; EAU 2026 lists specific indications.</p>
    </Frame>
  );
}

/* ───────────────────────── 6. female-boo */

type FPreset = 'sling' | 'stricture' | 'du' | 'normal' | 'cystocele';
const F_PRESETS: Record<FPreset, { l: string; q: number; p: number }> = {
  sling: { l: 'After midurethral sling', q: 7, p: 45 },
  stricture: { l: 'Urethral stricture', q: 5, p: 62 },
  cystocele: { l: 'Large cystocele', q: 9, p: 32 },
  du: { l: 'Elderly, underactive', q: 6, p: 10 },
  normal: { l: 'Normal', q: 22, p: 18 },
};

function FemaleBoo() {
  const [q, setQ] = useState(7);
  const [p, setP] = useState(45);
  const [preset, setPreset] = useState<FPreset | undefined>('sling');
  const drag = useRef(false);
  const bf = U.booiFemale(p, q);
  const sg = U.sgBand(bf);
  const ch = U.chassagne(q, p);
  const male = U.booiZone(U.booi(p, q));
  const pip = U.pip1(p, q);
  const tone: Tone = sg.band === 'almost certain' ? 'stop' : sg.band === 'likely' ? 'warn' : sg.band === 'possible' ? 'info' : 'ok';
  const move = (e: PointerEvent<SVGRectElement>, sx: Scale, sy: Scale) => {
    const r = invert(e, sx, sy);
    if (!r) return;
    setQ(Math.round(Math.min(35, Math.max(1, r[0]))));
    setP(Math.round(Math.min(100, Math.max(0, r[1]))));
    setPreset(undefined);
  };
  const lineAt = (c: number): [number, number][] => [[0, c], [Math.min(35, (100 - c) / 2.2), Math.min(100, c + 2.2 * 35)]];
  return (
    <Frame id="female-boo" title="Female bladder outlet obstruction" sub="Solomon-Greenwell nomogram (BOOIf = PdetQmax - 2.2 Qmax) with the Chassagne cut-off box. Drag the point." src={['ud-sg2018', 'ud-lindsay2020', 'ud-chassagne1998', 'ud-mytilekas2021', 'ud-bg2000']}>
      <Chips label="Preset" active={preset} items={Object.entries(F_PRESETS).map(([v, x]) => ({ v: v as FPreset, l: x.l }))} onPick={(v) => { setQ(F_PRESETS[v].q); setP(F_PRESETS[v].p); setPreset(v); }} />
      <div className="mt-3 grid gap-3 md:grid-cols-[1.3fr_1fr]">
        <div className="touch-none rounded-xl border p-2">
          <Plot w={360} h={290} x={[0, 35]} y={[0, 100]} xLabel="Qmax (mL/s)" yLabel="PdetQmax (cmH2O)" xTicks={[0, 5, 10, 15, 20, 25, 30, 35]} yTicks={[0, 20, 40, 60, 80, 100]} title="Solomon-Greenwell female BOO nomogram with Chassagne box">
            {(sx, sy) => (
              <g>
                <path d={`M${sx(0)},${sy(18)} L${sx((100 - 18) / 2.2)},${sy(100)} L${sx(0)},${sy(100)} Z`} fill="hsl(0 70% 50% / .12)" />
                <path d={`M${sx(0)},${sy(5)} L${sx((100 - 5) / 2.2)},${sy(100)} L${sx((100 - 18) / 2.2)},${sy(100)} L${sx(0)},${sy(18)} Z`} fill="hsl(38 90% 50% / .14)" />
                <path d={`M${sx(0)},${sy(0)} L${sx(100 / 2.2)},${sy(100)} L${sx((100 - 5) / 2.2)},${sy(100)} L${sx(0)},${sy(5)} Z`} fill="hsl(205 70% 50% / .08)" />
                {[0, 5, 18].map((c) => <path key={c} d={pathOf(lineAt(c), sx, sy)} stroke={c === 18 ? 'hsl(0 70% 45%)' : c === 5 ? 'hsl(38 90% 40%)' : 'hsl(205 70% 45%)'} strokeWidth={1.4} fill="none" />)}
                <rect x={sx(0)} y={sy(100)} width={sx(15) - sx(0)} height={sy(20) - sy(100)} fill="none" stroke="hsl(265 60% 55%)" strokeDasharray="5 3" strokeWidth={1.3} />
                <text x={sx(15) + 2} y={sy(96)} fontSize={9} fill="hsl(265 60% 45%)">Chassagne: Qmax ≤15, Pdet &gt;20</text>
                <text x={sx(1)} y={sy(88)} fontSize={9.5} fontWeight={600} fill="hsl(0 70% 40%)">&gt;18: BOO almost certain (&gt;90%)</text>
                <text x={sx(23)} y={sy(8)} fontSize={9.5} fontWeight={600} fill="hsl(150 60% 30%)">&lt;0: &lt;10%</text>
                <circle cx={sx(q)} cy={sy(p)} r={7} fill={toneCol[tone]} stroke="white" strokeWidth={2} />
                <rect x={sx(0)} y={sy(100)} width={sx(35) - sx(0)} height={sy(0) - sy(100)} fill="transparent" className="cursor-crosshair"
                  onPointerDown={(e) => { drag.current = true; e.currentTarget.setPointerCapture(e.pointerId); move(e, sx, sy); }}
                  onPointerMove={(e) => { if (drag.current) move(e, sx, sy); }}
                  onPointerUp={() => { drag.current = false; }} onPointerCancel={() => { drag.current = false; }} />
              </g>
            )}
          </Plot>
        </div>
        <div className="space-y-3">
          <Slider label="Qmax (pressure-flow)" unit=" mL/s" value={q} min={1} max={35} onChange={(v) => { setQ(v); setPreset(undefined); }} />
          <Slider label="PdetQmax" unit=" cmH2O" value={p} min={0} max={100} onChange={(v) => { setP(v); setPreset(undefined); }} />
          <div className="grid grid-cols-2 gap-2">
            <Stat label="BOOIf" value={fx(bf, 1)} tone={toneCol[tone]} />
            <Stat label="P(BOO), SG" value={sg.prob} />
            <Stat label="Chassagne" value={ch ? 'BOO' : 'No'} />
            <Stat label="PIP1 (PdetQmax+Qmax)" value={pip} />
          </div>
        </div>
      </div>
      <div className="mt-3">
        <Verdict tone={tone} title={`BOO ${sg.band} (BOOIf ${fx(bf, 1)})`}>
          BOOIf = {p} - 2.2×{q} = {fx(bf, 1)}. SG bands: &lt;0 = &lt;10% probability, &gt;5 = likely (50%), &gt;18 = almost certain (&gt;90%). Chassagne criteria {ch ? 'are met' : 'are not met'} (sensitivity 74%, specificity 91%). The male BOOI would call this &quot;{male}&quot;: women void at lower pressures, so the male nomogram under-calls female obstruction.
          {p < 15 && q < 10 ? ' Low pressure with low flow points to detrusor underactivity or abdominal voiding rather than obstruction; check Pabd for straining.' : ''}
        </Verdict>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">No ICS/IUGA urodynamic definition of female BOO exists. Fluoroscopy (video-urodynamics) shows where the narrowing is. The Blaivas-Groutz nomogram uses free-flow Qmax and voiding Pdet.max; its mild zone over-calls obstruction (most such women prove underactive), so it is described here, not drawn.</p>
    </Frame>
  );
}

/* ───────────────────────── 7. ud-decision: when do urodynamics change management? */

const DEC_NODES: Record<string, TreeNode> = {
  who: {
    q: 'Who is in front of you?',
    options: [
      { label: 'Woman with stress urinary incontinence, planning surgery', next: 'sui' },
      { label: 'Overactive bladder or urgency incontinence', next: 'oab' },
      { label: 'Man with LUTS considering an invasive treatment', next: 'men' },
      { label: 'Adult with a neurological condition', next: 'neuro' },
      { label: 'Child with spina bifida or other neurogenic bladder', result: { tone: 'stop', title: 'Urodynamics are central', body: 'Children with neurogenic bladder need urodynamics to measure storage pressure, compliance and leak point; DLPP >40 cmH2O predicted VUR (68%) and ureteral dilatation (81%) in McGuire 1981. ICCS technique: transurethral 6-7 F catheter, body-warm saline, slow fill 5-10% of EBC per minute, EBC = 30 × (age + 1) mL, avoid general anaesthesia.', src: ['ud-iccs-uds2015', 'ud-mcguire1981'] } },
    ],
  },
  sui: {
    q: 'Is it an index patient: SUI clearly demonstrated on exam, no prior SUI surgery, no significant urgency, no voiding dysfunction or raised PVR, no prolapse beyond the hymen, no neurogenic disease?',
    options: [
      { label: 'Yes, uncomplicated and demonstrated', result: { tone: 'ok', title: 'Urodynamics can be omitted', body: 'AUA/SUFU 2023: may omit UDS in the index patient when SUI is clearly demonstrated. NICE NG123 1.3.15: do not perform cystometry before primary surgery for clinically diagnosed SUI or stress-predominant MUI. VALUE trial: success 76.9% with UDS vs 77.2% without (non-inferior).', src: ['ud-aua-sui2023', 'ud-nice-ng123', 'ud-value2012'] } },
      { label: 'No: complicated or not demonstrated', result: { tone: 'warn', title: 'Urodynamics are reasonable', body: 'AUA/SUFU: UDS may be done in non-index patients (prior surgery, mismatch between symptoms and exam, urgency, voiding dysfunction, elevated PVR, SUI not shown, neurogenic). NICE 1.3.16 lists urge-predominant or unclear MUI, voiding symptoms, anterior/apical prolapse and previous SUI surgery. If SUI is not seen with the catheter in, repeat the stress test with it removed; with high-grade prolapse, test with the prolapse reduced.', src: ['ud-aua-sui2023', 'ud-nice-ng123', 'ud-aua-uds2012'] } },
    ],
  },
  oab: {
    q: 'Has first-line and drug treatment failed, with an invasive option (onabotulinumtoxinA, sacral neuromodulation) now on the table?',
    options: [
      { label: 'No, still on conservative or drug treatment', result: { tone: 'ok', title: 'No urodynamics needed', body: 'Diagnose OAB clinically (history, exam, urinalysis, PVR, diary). Urodynamics do not guide first-line therapy.', src: ['ud-aua-uds2012'] } },
      { label: 'Yes, refractory OAB, invasive treatment planned', result: { tone: 'info', title: 'Optional: weigh the FUTURE trial', body: 'AUA/SUFU 2012: may perform cystometry when knowing about DO or compliance matters before invasive treatment; one study without DO does not exclude it. FUTURE (Lancet 2025, 1099 women): adding UDS did not improve success (23.6% vs 22.7%) and was not cost-effective. NICE 1.4.45 allows botulinum toxin even when UDS showed no DO. Do UDS when the answer will change the plan (suspected low compliance, voiding dysfunction, prior surgery).', src: ['ud-aua-uds2012', 'ud-future2025', 'ud-nice-ng123'] } },
    ],
  },
  men: {
    q: 'Which applies?',
    options: [
      { label: 'Typical BPH picture, clear diagnosis', result: { tone: 'ok', title: 'Pressure-flow not routinely needed', body: 'UPSTREAM (820 men): UDS was non-inferior for IPSS but did not reduce surgery (38% vs 36%); at 5 years still no difference. AUA 2023: PVR before intervention, consider uroflow; pressure-flow when the diagnosis is uncertain.', src: ['ud-upstream2020', 'ud-upstream5y2025', 'ud-aua-bph2023'] } },
      { label: 'Uncertain: Qmax >10 mL/s, cannot void >150 mL, age <50 or >80, failed prior surgery, retention with suspected weak detrusor', result: { tone: 'warn', title: 'Do a pressure-flow study', body: 'EAU 2026 (weak): UDS before invasive treatment in men who cannot void >150 mL, with predominantly voiding LUTS and Qmax >10 mL/s, aged >80 or <50, or after failed invasive treatment; non-invasive tests cannot replace PFS for diagnosing BOO (strong). AUA 2012 (standard): PFS when knowing about obstruction matters before invasive therapy. Video-urodynamics for suspected primary bladder neck obstruction or dysfunctional voiding in young men.', src: ['ud-eau-mluts2026', 'ud-aua-uds2012'] } },
    ],
  },
  neuro: {
    q: 'What is the risk profile?',
    options: [
      { label: 'Spinal cord injury, spina bifida, MS, transverse myelitis, or unknown risk', result: { tone: 'stop', title: 'Multichannel (video) urodynamics at baseline', body: 'AUA/SUFU NLUTD 2021: unknown-risk patients get upper-tract imaging, renal function and multichannel UDS; high-risk findings are poor compliance, VUR and high storage pressure with DO and DSD. EAU 2026 (strong): video-urodynamics, physiological fill, body-warm saline, BP monitoring if at risk of autonomic dysreflexia (SCI at T6 or above), repeat at regular intervals in high-risk patients.', src: ['ud-aua-nlutd2021', 'ud-eau-neuro2026'] } },
      { label: 'Low risk: stable, voiding with low PVR, normal upper tracts (e.g. many after stroke or with Parkinson disease)', result: { tone: 'ok', title: 'Not routinely', body: 'AUA/SUFU NLUTD 2021: do not routinely obtain UDS, upper-tract imaging or renal function in low-risk patients; re-evaluate if symptoms or risk change.', src: ['ud-aua-nlutd2021'] } },
    ],
  },
};

function UdDecision() {
  return <Tree id="ud-decision" title="When do urodynamics change management?" sub="Walk the guideline logic: AUA/SUFU, EAU 2026, NICE and the RCTs that tested urodynamics." src={['ud-aua-uds2012', 'ud-eau-mluts2026', 'ud-nice-ng123']} start="who" nodes={DEC_NODES} />;
}

/* ───────────────────────── 8. ud-pattern: classify voiding patterns */

function UdPattern() {
  return (
    <Sorter id="ud-pattern" title="Name the voiding pattern" sub="Each card is a pressure-flow finding. Sort it." src={['ud-ics-male2019', 'ud-ics-uab2018', 'ud-abrams1999']}
      buckets={[
        { id: 'boo', label: 'Obstruction', hue: 0, hint: 'high Pdet, low flow' },
        { id: 'du', label: 'Underactivity', hue: 205, hint: 'low Pdet, low flow' },
        { id: 'sph', label: 'Sphincter not relaxing', hue: 320, hint: 'EMG active in void' },
        { id: 'ok', label: 'Normal', hue: 150 },
      ]}
      items={[
        { text: 'Man, Qmax 6 mL/s, PdetQmax 90 cmH2O, EMG quiet', bucket: 'boo', why: 'BOOI = 90 - 12 = 78 (>40): obstructed.' },
        { text: 'Man, Qmax 5 mL/s, PdetQmax 20 cmH2O, flow in bursts with Pabd peaks', bucket: 'du', why: 'BCI = 20 + 25 = 45 (<100), BOOI 10 (<20): weak detrusor; straining makes the bursts.' },
        { text: 'C5 SCI, involuntary contraction to 90 cmH2O, EMG rises with it, interrupted flow', bucket: 'sph', why: 'Detrusor-sphincter dyssynergia: neurological cause, striated sphincter contracts during the detrusor contraction.' },
        { text: 'Girl, 8, no neurological disease, staccato flow with EMG bursts during voiding', bucket: 'sph', why: 'Dysfunctional voiding: the same sphincter overactivity in a neurologically normal person. Treat with urotherapy and biofeedback, not alpha-blockers for a striated sphincter.' },
        { text: 'Man, Qmax 18 mL/s, PdetQmax 35 cmH2O, PVR 20 mL', bucket: 'ok', why: 'BOOI -1 (unobstructed), BCI 125 (normal).' },
        { text: 'Man, no detrusor pressure rise at all during attempted void', bucket: 'du', why: 'Acontractile detrusor: cannot be shown to contract during the study (ICS).' },
        { text: 'Woman after sling, Qmax 7 mL/s, PdetQmax 45 cmH2O', bucket: 'boo', why: 'BOOIf = 45 - 15.4 = 29.6 (>18): obstruction almost certain; sling obstruction.' },
        { text: 'Woman, 50, Qmax 24 mL/s, PdetQmax 18 cmH2O, PVR 10 mL', bucket: 'ok', why: 'Women void at low pressure with high flow; BOOIf below 0.' },
      ]} />
  );
}

export const TOOLS_URODYN: Record<string, () => ReactElement> = {
  'ud-trace': () => <UdTrace />,
  'compliance-calc': () => <ComplianceCalc />,
  'artifact-hunt': () => <ArtifactHunt />,
  'ud-setup': () => <UdSetup />,
  'ics-nomogram': () => <IcsNomogram />,
  'female-boo': () => <FemaleBoo />,
  'ud-decision': () => <UdDecision />,
  'ud-pattern': () => <UdPattern />,
};
