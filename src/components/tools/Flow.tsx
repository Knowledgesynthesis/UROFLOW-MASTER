/* eslint-disable react-refresh/only-export-components */
import { useMemo, useState, type ReactElement } from 'react';
import { Plus, RotateCcw, Shuffle, Trash2 } from 'lucide-react';
import { Frame, Stat } from './Frame';
import { Slider, Toggle, Segmented, Verdict, type Tone } from '@/components/ui/Controls';
import { Plot } from '@/components/ui/Plot';
import { Button } from '@/components/ui/Button';
import { pathOf } from '@/lib/plot';
import { cn } from '@/lib/utils';
import * as F from '@/lib/clinical/flow';

/* ───────────────────────── shared bits */

const f0 = (v: number) => (Number.isFinite(v) ? Math.round(v).toLocaleString() : '–');
const f1 = (v: number) => (Number.isFinite(v) ? v.toFixed(1) : '–');
const r10 = (v: number) => (Number.isFinite(v) ? Math.round(v / 10) * 10 : 0);

const TEAL = 'hsl(175 70% 40%)';
const BLUE = 'hsl(215 75% 55%)';
const RED = 'hsl(0 70% 52%)';
const GREEN = 'hsl(150 60% 40%)';
const AMBER = 'hsl(38 92% 50%)';
const VIOLET = 'hsl(265 60% 58%)';
const INDIGO = 'hsl(235 55% 58%)';
const CYAN = 'hsl(195 85% 45%)';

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

const niceMax = (v: number, step: number) => Math.max(step, Math.ceil((Number.isFinite(v) ? v : step) / step) * step);
const ticks = (max: number, step: number) => Array.from({ length: Math.floor(max / step) + 1 }, (_, i) => i * step);

/** Downsampled polyline points from a trace. */
function pts(t: number[], q: number[], maxPts = 500): [number, number][] {
  const step = Math.max(1, Math.floor(t.length / maxPts));
  const out: [number, number][] = [];
  for (let i = 0; i < t.length; i += step) out.push([t[i], q[i]]);
  if (t.length) out.push([t[t.length - 1], q[q.length - 1]]);
  return out;
}

interface Trace { t: number[]; q: number[]; s: number[]; m: F.FlowMetrics }

/** The ICS uroflow figure: raw trace with area = voided volume, optional measurement overlay and 2-s smoothed line. */
function FlowPlot({ c, overlay = true, smooth = false, ref25, marks, picked, truth, title }: {
  c: Trace; overlay?: boolean; smooth?: boolean; ref25?: number; marks?: number[]; picked?: number | null; truth?: number; title: string;
}) {
  const tEnd = c.t.length ? c.t[c.t.length - 1] : 10;
  const xStep = tEnd > 100 ? 20 : 10;
  const xMax = niceMax(tEnd, xStep);
  const yTop = Math.max(5, ref25 ?? 0, ...c.q);
  const yStep = yTop > 30 ? 10 : 5;
  const yMax = niceMax(yTop * 1.15, yStep);
  const m = c.m;
  const raw = pts(c.t, c.q);
  const sm = pts(c.t, c.s);
  const dt = c.t.length > 1 ? c.t[1] - c.t[0] : 0.1;
  const qAt = (time: number) => c.q[Math.max(0, Math.min(c.q.length - 1, Math.round(time / dt)))] ?? 0;
  const showPick = picked !== null && picked !== undefined;
  return (
    <Plot w={360} h={230} x={[0, xMax]} y={[0, yMax]} xTicks={ticks(xMax, xStep)} yTicks={ticks(yMax, yStep)} xLabel="Time (s)" yLabel="Flow (mL/s)" title={title}>
      {(sx, sy) => (
        <g>
          <path d={`${pathOf(raw, sx, sy)} L${sx(tEnd).toFixed(1)},${sy(0).toFixed(1)} L${sx(0).toFixed(1)},${sy(0).toFixed(1)} Z`} fill="hsl(175 70% 45% / .18)" />
          <path d={pathOf(raw, sx, sy)} fill="none" stroke={TEAL} strokeWidth={1.6} />
          {smooth && <path d={pathOf(sm, sx, sy)} fill="none" stroke={AMBER} strokeWidth={2} strokeDasharray="5 3" />}
          {ref25 !== undefined && ref25 > 0 && (
            <g>
              <line x1={sx(0)} x2={sx(xMax)} y1={sy(ref25)} y2={sy(ref25)} stroke={BLUE} strokeDasharray="2 3" strokeWidth={1.2} />
              <text x={sx(xMax) - 2} y={sy(ref25) - 3} textAnchor="end" fontSize={9} fill={BLUE}>Liverpool 25th centile {f0(ref25)}</text>
            </g>
          )}
          {overlay && m.flowTime > 0 && (
            <g fontSize={9}>
              <line x1={sx(m.onset)} x2={sx(m.onset + m.voidTime)} y1={sy(m.qave)} y2={sy(m.qave)} stroke={VIOLET} strokeDasharray="4 3" />
              <text x={Math.min(sx(m.onset + m.voidTime) + 2, 330)} y={sy(m.qave) + 3} fill={VIOLET}>Qave</text>
              <line x1={sx(m.tAtQmax)} x2={sx(m.tAtQmax)} y1={sy(0)} y2={sy(m.qmax)} stroke={RED} strokeOpacity={0.5} />
              <circle cx={sx(m.tAtQmax)} cy={sy(m.qmax)} r={4} fill={RED} />
              <text x={sx(m.tAtQmax) + 6} y={sy(m.qmax) - 4} fill={RED} fontWeight={600}>Qmax {f0(m.qmax)}</text>
              <g transform={`translate(0 ${sy(0) - 8})`}>
                <line x1={sx(m.onset)} x2={sx(m.tAtQmax)} y1={0} y2={0} stroke={RED} strokeWidth={2} />
                <text x={(sx(m.onset) + sx(m.tAtQmax)) / 2} y={-3} textAnchor="middle" fill={RED}>tQmax</text>
              </g>
              <g transform={`translate(0 ${sy(0) - 20})`} className="text-muted-foreground">
                <line x1={sx(m.onset)} x2={sx(m.onset + m.voidTime)} y1={0} y2={0} stroke="currentColor" strokeOpacity={0.6} />
                <line x1={sx(m.onset)} x2={sx(m.onset)} y1={-3} y2={3} stroke="currentColor" />
                <line x1={sx(m.onset + m.voidTime)} x2={sx(m.onset + m.voidTime)} y1={-3} y2={3} stroke="currentColor" />
                <text x={(sx(m.onset) + sx(m.onset + m.voidTime)) / 2} y={-3} textAnchor="middle" fill="currentColor">voiding time {f0(m.voidTime)} s</text>
              </g>
            </g>
          )}
          {marks?.map((mk, i) => {
            const y = qAt(mk);
            const isPick = picked === i;
            const isTruth = showPick && truth === i;
            const col = isTruth ? GREEN : isPick ? RED : 'currentColor';
            return (
              <g key={`mk${i}`} className="text-foreground">
                <circle cx={sx(mk)} cy={Math.max(12, sy(y) - 12)} r={9} fill="hsl(var(--background))" stroke={col} strokeWidth={isPick || isTruth ? 2.5 : 1.2} />
                <text x={sx(mk)} y={Math.max(12, sy(y) - 12) + 3.5} textAnchor="middle" fontSize={10} fontWeight={700} fill={col}>{String.fromCharCode(65 + i)}</text>
              </g>
            );
          })}
        </g>
      )}
    </Plot>
  );
}

const SHAPE_INFO: Record<F.ShapeKey, { name: string; adult: string; child: string; tone: Tone }> = {
  bell: { name: 'Bell (normal)', adult: 'Smooth arc, high amplitude, no rapid changes, peak in the first part of the void: normal voiding.', child: 'ICCS: the healthy child\'s curve at any age, sex or volume.', tone: 'ok' },
  tower: { name: 'Tower (superflow)', adult: 'Tall, short, explosive. Men with detrusor overactivity had the highest flows in the Liverpool data; a very high Qmax is not obstruction.', child: 'ICCS: sudden, high-amplitude, short curve of an overactive bladder.', tone: 'info' },
  compressive: { name: 'Compressive (flattened, slow tail)', adult: 'Flattened, asymmetric, slowly declining end: benign prostatic obstruction, or a weak detrusor, which makes the same shape. Only a pressure-flow study separates them.', child: 'Not an ICCS category; read a low, prolonged child curve with the plateau description and the Qmax² rule.', tone: 'warn' },
  plateau: { name: 'Plateau (flat top)', adult: 'Fast rise to a flat top held for most of the void, Qave close to Qmax: constrictive obstruction, typically a urethral stricture. Image the urethra.', child: 'ICCS: flattened, low, prolonged curve of outlet obstruction.', tone: 'stop' },
  fluctuating: { name: 'Fluctuating, continuous', adult: 'Multiple peaks without stopping: straining, variable detrusor contraction or variable outlet; abnormal but not specific.', child: 'ICCS staccato: continuous but irregular flow from sphincter activity during voiding (dysfunctional voiding).', tone: 'warn' },
  interrupted: { name: 'Interrupted (intermittent)', adult: 'Flow stops and starts; voiding time exceeds flow time. Abnormal voiding, often abdominal straining with a weak detrusor.', child: 'ICCS interrupted: discrete peaks with zero flow between, suggesting an underactive bladder.', tone: 'stop' },
};

/* ───────────────────────── 1. Uroflow generator (showpiece) */

type GenPreset = 'normal' | 'bpo' | 'stricture' | 'du' | 'super' | 'small';
const GEN_PRESETS: Record<GenPreset, { l: string; p: F.FlowIn }> = {
  normal: { l: 'Man 30 y, normal', p: { vv: 400, age: 30, detrusor: 1, outlet: 'normal', resistance: 0.05, strain: false, intermittent: false } },
  bpo: { l: 'Man 70 y, prostatic obstruction', p: { vv: 250, age: 70, detrusor: 0.95, outlet: 'compressive', resistance: 0.7, strain: false, intermittent: false } },
  stricture: { l: 'Man 40 y, stricture', p: { vv: 300, age: 40, detrusor: 1, outlet: 'constrictive', resistance: 0.8, strain: false, intermittent: false } },
  du: { l: 'Man 75 y, weak detrusor + straining', p: { vv: 220, age: 75, detrusor: 0.4, outlet: 'normal', resistance: 0.1, strain: false, intermittent: true } },
  super: { l: 'Superflow (overactive bladder)', p: { vv: 250, age: 30, detrusor: 1.45, outlet: 'normal', resistance: 0, strain: false, intermittent: false } },
  small: { l: 'Man 60 y, 90 mL void', p: { vv: 90, age: 60, detrusor: 1, outlet: 'normal', resistance: 0.1, strain: false, intermittent: false } },
};

function UroflowGenerator() {
  const [p, setP] = useState<F.FlowIn>(GEN_PRESETS.bpo.p);
  const [preset, setPreset] = useState<GenPreset | undefined>('bpo');
  const [seed, setSeed] = useState(7);
  const [overlay, setOverlay] = useState(true);
  const c = useMemo(() => F.generateFlow({ ...p, seed }), [p, seed]);
  const set = (k: Partial<F.FlowIn>) => { setP({ ...p, ...k }); setPreset(undefined); };
  const m = c.m;
  const cent = F.liverpoolCentile(m.qmax, m.vv, p.age);
  const ref25 = F.liverpoolCentileLine(m.vv, p.age, 25);
  const mean = F.liverpoolMean(m.vv, p.age);
  const info = SHAPE_INFO[c.shape];
  const ratio = m.qmax > 0 ? m.qave / m.qmax : 0;
  const lowVol = m.vv < 150;
  return (
    <Frame id="uroflow-generator" title="Uroflow generator" sub="Set volume, age, detrusor strength and outlet; get the trace, the ICS measurements on it, its centile and what the shape means." src={['uf-ics-gup2002', 'uf-ics-male2019', 'uf-eau-luts', 'uf-iccs2016']}>
      <Chips label="Preset" active={preset} items={Object.entries(GEN_PRESETS).map(([v, x]) => ({ v: v as GenPreset, l: x.l }))} onPick={(v) => { setP(GEN_PRESETS[v].p); setPreset(v); }} />
      <div className="mt-3 grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <div className="min-w-0 space-y-3">
          <Slider label="Voided volume" value={p.vv} min={50} max={600} step={10} unit=" mL" onChange={(v) => set({ vv: v })} hint="Interpret male flows above 150 mL (EAU)" />
          <Slider label="Age" value={p.age} min={18} max={90} unit=" y" onChange={(v) => set({ age: v })} hint="Sets the Liverpool reference (men)" />
          <Slider label="Detrusor strength" value={p.detrusor} min={0.3} max={1.5} step={0.05} unit="×" onChange={(v) => set({ detrusor: v })} hint="1 = typical; below 0.6 behaves like underactivity" />
          <Segmented label="Outlet" value={p.outlet} onChange={(v) => set({ outlet: v })} options={[{ v: 'normal', l: 'Normal' }, { v: 'compressive', l: 'Prostate (compressive)' }, { v: 'constrictive', l: 'Stricture (constrictive)' }]} />
          <Slider label="Outlet resistance" value={p.resistance} min={0} max={1} step={0.05} onChange={(v) => set({ resistance: v })} />
          <div className="grid gap-2 sm:grid-cols-2">
            <Toggle label="Fluctuating flow" hint="Straining or sphincter activity" on={p.strain} onChange={(v) => set({ strain: v, intermittent: v ? false : p.intermittent })} />
            <Toggle label="Intermittent flow" hint="Flow stops between bursts" on={p.intermittent} onChange={(v) => set({ intermittent: v, strain: v ? false : p.strain })} />
          </div>
        </div>
        <div className="min-w-0">
          <div className="rounded-xl border p-2">
            <FlowPlot c={c} overlay={overlay} ref25={ref25} title={`Uroflow trace, ${info.name}, Qmax ${f0(m.qmax)} mL/s`} />
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setSeed((s) => (s % 997) + 1)}><Shuffle className="h-4 w-4" /> Another void, same patient</Button>
            <Button variant="ghost" onClick={() => setOverlay((o) => !o)} aria-pressed={overlay}>{overlay ? 'Hide' : 'Show'} measurements</Button>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3" aria-live="polite">
            <Stat label="Qmax (2-s smoothed)" value={`${f0(m.qmax)} mL/s`} tone={RED} />
            <Stat label="Qave = VV / flow time" value={`${f1(m.qave)} mL/s`} tone={VIOLET} />
            <Stat label="Voided volume" value={`${r10(m.vv)} mL`} />
            <Stat label="Flow time" value={`${f0(m.flowTime)} s`} />
            <Stat label="Voiding time" value={`${f0(m.voidTime)} s`} />
            <Stat label="Time to Qmax" value={`${f0(m.tQmax)} s`} />
          </div>
        </div>
      </div>
      <div className="mt-3 grid gap-2 md:grid-cols-2">
        <Verdict tone={info.tone} title={`Shape: ${info.name}`}>
          <p><span className="font-medium">Adult: </span>{info.adult}</p>
          <p className="mt-1"><span className="font-medium">Child: </span>{info.child}</p>
        </Verdict>
        <Verdict tone={lowVol ? 'warn' : cent < 25 ? 'stop' : 'ok'} title={lowVol ? `Voided volume ${r10(m.vv)} mL: below 150 mL` : `Liverpool centile ${f0(cent)} (men, ${p.age} y)`}>
          {lowVol
            ? <p>Low volume alone lowers Qmax. Repeat with a typical, fuller void before interpreting (EAU).</p>
            : <p>Predicted mean for {r10(m.vv)} mL at {p.age} y: {f0(mean)} mL/s; 25th centile (suggested lower limit): {f0(ref25)} mL/s. {cent < 25 ? 'Below it: obstruction or a weak detrusor; flow cannot tell which.' : 'At or above it: no flow evidence of voiding dysfunction, but a strong detrusor can hide obstruction.'}</p>}
          <p className="mt-1">Qave/Qmax = {ratio.toFixed(2)}{ratio > 0.8 ? ' (flat: plateau-like)' : ''}{m.voidTime - m.flowTime > 0.5 ? `; voiding time exceeds flow time by ${f0(m.voidTime - m.flowTime)} s (interruptions)` : ''}.</p>
        </Verdict>
      </div>
      <p className="mt-2 rounded-lg bg-muted/60 px-3 py-2 font-mono text-sm" aria-live="polite">VOID: {f0(m.qmax)}/{r10(m.vv)}/— (add the PVR and its method)</p>
      <p className="mt-2 text-xs text-muted-foreground">Teaching model: the peak is the Liverpool mean for this volume and age, scaled by detrusor strength and outlet; the shape follows the ICS and ICCS descriptions. Shaded area = voided volume.</p>
    </Frame>
  );
}

/* ───────────────────────── 2. Artefacts: find the true Qmax */

const ART_INFO: Record<F.ArtKey, { name: string; why: string }> = {
  knock: { name: 'Knock artefact', why: 'A spike lasting about a third of a second: the stream or the patient hit the flowmeter. A 2-s sliding average flattens it, so it is not Qmax.' },
  wag: { name: 'Stream wag', why: 'Rapid oscillation while the stream swept across the funnel. Smoothing averages the crests away; the true Qmax is the peak of the smooth curve.' },
  squeeze: { name: 'Squeeze and release', why: 'A dip, then a spike: the patient pinched the urethra and let go, and the trapped urine burst out. Not detrusor-driven flow; smoothing removes it.' },
  strain: { name: 'Abdominal straining', why: 'These humps last several seconds and survive smoothing: real flow, driven by abdominal pressure. Qmax sits on a strain hump. Report it, and note that the patient strained, because the detrusor alone did not produce it.' },
};
const ART_KEYS = Object.keys(ART_INFO) as F.ArtKey[];

function FlowArtifacts() {
  const [kind, setKind] = useState<F.ArtKey>('knock');
  const [seed, setSeed] = useState(2);
  const [pick, setPick] = useState<number | null>(null);
  const tr = useMemo(() => F.artefactTrace(kind, seed), [kind, seed]);
  const info = ART_INFO[kind];
  const right = pick !== null && pick === tr.truth;
  const next = () => {
    setKind(ART_KEYS[Math.floor(Math.random() * ART_KEYS.length)]);
    setSeed(1 + Math.floor(Math.random() * 400));
    setPick(null);
  };
  return (
    <Frame id="flow-artifacts" title="Find the true Qmax" sub="The machine printed the highest raw point. Tap the letter that marks the Qmax you would report under the ICS 2-s rule." src={['uf-ics-gup2002', 'uf-gammie-drake']}>
      <Chips label="Artefact" active={kind} items={ART_KEYS.map((k) => ({ v: k, l: ART_INFO[k].name }))} onPick={(k) => { setKind(k); setPick(null); }} />
      <div className="mt-3 rounded-xl border p-2">
        <FlowPlot c={tr} overlay={false} smooth={pick !== null} marks={tr.marks} picked={pick} truth={tr.truth} title="Raw flow trace with candidate peaks" />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2" role="group" aria-label="Choose the true Qmax">
        <span className="text-sm text-muted-foreground">True Qmax at:</span>
        {tr.marks.map((_, i) => (
          <Button key={`b${i}`} variant={pick === i ? 'primary' : 'outline'} disabled={pick !== null} onClick={() => setPick(i)} aria-label={`Peak ${String.fromCharCode(65 + i)}`}>{String.fromCharCode(65 + i)}</Button>
        ))}
        <Button variant="soft" onClick={next}><Shuffle className="h-4 w-4" /> New trace</Button>
      </div>
      {pick !== null && (
        <div className="mt-3 space-y-2">
          <Verdict tone={right ? 'ok' : 'stop'} title={right ? `Right: peak ${String.fromCharCode(65 + tr.truth)}` : `Not quite: the smoothed maximum is at ${String.fromCharCode(65 + tr.truth)}`}>
            <p>{info.why}</p>
          </Verdict>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="Qmax.raw (printout)" value={`${f0(tr.m.qmaxRaw)} mL/s`} tone={RED} />
            <Stat label="Qmax, 2-s smoothed" value={`${f0(tr.m.qmax)} mL/s`} tone={GREEN} />
            <Stat label="Overcall" value={`${f0(tr.m.qmaxRaw - tr.m.qmax)} mL/s`} />
            <Stat label="Voided volume" value={`${r10(tr.m.vv)} mL`} />
          </div>
          <p className="text-xs text-muted-foreground">Amber dashed line: the 2-s sliding average (ICS GUP2002). Report smoothed values rounded to whole mL/s; label any unsmoothed value Qmax.raw.</p>
        </div>
      )}
    </Frame>
  );
}

/* ───────────────────────── 3. Nomogram: Liverpool (men) and ICCS (children) */

type NomoPreset = 'old' | 'small' | 'young';
const NOMO_PRESETS: Record<NomoPreset, { l: string; q: number; vv: number; age: number }> = {
  old: { l: 'Man 68 y: 9 mL/s at 280 mL', q: 9, vv: 280, age: 68 },
  small: { l: 'Man 55 y: 10 mL/s at 110 mL', q: 10, vv: 110, age: 55 },
  young: { l: 'Man 30 y: 28 mL/s at 400 mL', q: 28, vv: 400, age: 30 },
};
const NOMO_LINES = [10, 25, 50, 75, 90];
const NOMO_X = Array.from({ length: 56 }, (_, i) => 50 + i * 10);

function FlowNomogram() {
  const [mode, setMode] = useState<'man' | 'child'>('man');
  const [q, setQ] = useState(9);
  const [vv, setVv] = useState(280);
  const [age, setAge] = useState(68);
  const [preset, setPreset] = useState<NomoPreset | undefined>('old');
  const [cAge, setCAge] = useState(8);
  const [cVv, setCVv] = useState(160);
  const [cQ, setCQ] = useState(13);
  const cent = F.liverpoolCentile(q, vv, age);
  const ebc = F.ebc(cAge);
  const pctEbc = ebc > 0 ? (cVv / ebc) * 100 : 0;
  const sqOk = cQ * cQ >= cVv;
  return (
    <Frame id="flow-nomogram" title="Flow nomograms" sub="Plot Qmax against voided volume: Liverpool centiles for men, the ICCS Qmax² rule for children." src={['uf-ics-male2019', 'uf-haylen', 'uf-girman', 'uf-iccs2016', 'uf-eau-luts']}>
      <Segmented label="Patient" value={mode} onChange={setMode} options={[{ v: 'man', l: 'Man (Liverpool)' }, { v: 'child', l: 'Child 4-12 y (ICCS)' }]} />
      {mode === 'man' ? (
        <>
          <div className="mt-3"><Chips label="Preset" active={preset} items={Object.entries(NOMO_PRESETS).map(([v, x]) => ({ v: v as NomoPreset, l: x.l }))} onPick={(v) => { const x = NOMO_PRESETS[v]; setQ(x.q); setVv(x.vv); setAge(x.age); setPreset(v); }} /></div>
          <div className="mt-3 grid gap-4 lg:grid-cols-[1fr_1.4fr]">
            <div className="min-w-0 space-y-3">
              <Slider label="Qmax (smoothed)" value={q} min={2} max={45} unit=" mL/s" onChange={(v) => { setQ(v); setPreset(undefined); }} />
              <Slider label="Voided volume" value={vv} min={50} max={600} step={10} unit=" mL" onChange={(v) => { setVv(v); setPreset(undefined); }} />
              <Slider label="Age" value={age} min={18} max={90} unit=" y" onChange={(v) => { setAge(v); setPreset(undefined); }} />
              <div className="grid grid-cols-2 gap-2" aria-live="polite">
                <Stat label="Centile" value={f0(cent)} tone={cent < 25 ? RED : GREEN} />
                <Stat label="25th centile at this VV" value={`${f0(F.liverpoolCentileLine(vv, age, 25))} mL/s`} />
              </div>
            </div>
            <div className="min-w-0 rounded-xl border p-2">
              <Plot w={360} h={250} x={[0, 600]} y={[0, 50]} xTicks={[0, 100, 200, 300, 400, 500, 600]} yTicks={[0, 10, 20, 30, 40, 50]} xLabel="Voided volume (mL)" yLabel="Qmax (mL/s)" title={`Liverpool nomogram for a man aged ${age}, patient at centile ${f0(cent)}`}>
                {(sx, sy) => (
                  <g>
                    <rect x={sx(0)} y={sy(50)} width={sx(150) - sx(0)} height={sy(0) - sy(50)} fill="hsl(38 92% 50% / .08)" />
                    <text x={sx(75)} y={sy(47)} textAnchor="middle" fontSize={9} fill={AMBER}>VV &lt;150 mL</text>
                    {[10, 15].map((th) => (
                      <g key={`th${th}`}>
                        <line x1={sx(0)} x2={sx(600)} y1={sy(th)} y2={sy(th)} stroke={RED} strokeOpacity={0.35} strokeDasharray="1 3" />
                        <text x={sx(160)} y={sy(th) - 2} fontSize={8.5} fill={RED} opacity={0.8}>{th} mL/s</text>
                      </g>
                    ))}
                    {NOMO_LINES.map((pc) => {
                      const line: [number, number][] = NOMO_X.map((x) => [x, Math.min(50, F.liverpoolCentileLine(x, age, pc))]);
                      const last = line[line.length - 1];
                      const main = pc === 25;
                      return (
                        <g key={`c${pc}`} className={main ? '' : 'text-muted-foreground'}>
                          <path d={pathOf(line, sx, sy)} fill="none" stroke={main ? BLUE : 'currentColor'} strokeWidth={main ? 2.2 : 1} strokeDasharray={pc === 50 || main ? undefined : '4 3'} />
                          <text x={sx(last[0]) - 2} y={sy(last[1]) - 3} textAnchor="end" fontSize={9} fill={main ? BLUE : 'currentColor'}>{pc}th</text>
                        </g>
                      );
                    })}
                    <circle cx={sx(vv)} cy={sy(Math.min(q, 50))} r={6} fill={cent < 25 ? RED : GREEN} stroke="hsl(var(--background))" strokeWidth={2} />
                  </g>
                )}
              </Plot>
            </div>
          </div>
          <div className="mt-3 space-y-2">
            <Verdict tone={vv < 150 ? 'warn' : cent < 25 ? 'stop' : 'ok'} title={vv < 150 ? 'Volume too small to judge' : cent < 25 ? `Below the 25th centile (${f0(cent)}th)` : `At or above the 25th centile (${f0(cent)}th)`}>
              {vv < 150
                ? `At ${vv} mL even a normal man flows slowly: the 50th centile here is only ${f0(F.liverpoolCentileLine(vv, age, 50))} mL/s. Repeat with a typical void above 150 mL.`
                : cent < 25
                  ? 'The Liverpool authors took the 25th centile as the lower limit of normal: low flow from obstruction or detrusor underactivity. A pressure-flow study tells which.'
                  : 'Normal for volume and age. A strong detrusor can still hide obstruction (Qmax >15 mL/s does not exclude BOO).'}
            </Verdict>
            <p className="text-xs text-muted-foreground">Why volume matters: at {age} y the 25th centile is {f0(F.liverpoolCentileLine(150, age, 25))} mL/s at 150 mL and {f0(F.liverpoolCentileLine(400, age, 25))} mL/s at 400 mL; fixed thresholds (10 and 15 mL/s, red dotted) ignore this. Lines come from the Liverpool equation printed by the ICS (√Qmax = 2.37 + 0.18√VV − 0.014 × age, RMSE 0.727), assuming normal residuals; other nomograms (Siroky, Bristol) differ.</p>
          </div>
        </>
      ) : (
        <>
          <div className="mt-3 grid gap-4 lg:grid-cols-[1fr_1.4fr]">
            <div className="min-w-0 space-y-3">
              <Slider label="Age" value={cAge} min={4} max={12} unit=" y" onChange={setCAge} />
              <Slider label="Voided volume" value={cVv} min={20} max={500} step={5} unit=" mL" onChange={setCVv} />
              <Slider label="Qmax (peak held >2 s)" value={cQ} min={2} max={40} unit=" mL/s" onChange={setCQ} />
              <div className="grid grid-cols-2 gap-2" aria-live="polite">
                <Stat label="EBC = 30 × (age + 1)" value={`${ebc} mL`} />
                <Stat label="VV as % of EBC" value={`${f0(pctEbc)}%`} tone={pctEbc < 50 ? AMBER : undefined} />
                <Stat label="Qmax²" value={f0(cQ * cQ)} tone={sqOk ? GREEN : RED} />
                <Stat label="Voided volume" value={`${cVv} mL`} />
              </div>
            </div>
            <div className="min-w-0 rounded-xl border p-2">
              <Plot w={360} h={250} x={[0, 500]} y={[0, 40]} xTicks={[0, 100, 200, 300, 400, 500]} yTicks={[0, 10, 20, 30, 40]} xLabel="Voided volume (mL)" yLabel="Qmax (mL/s)" title="ICCS child uroflow check: Qmax squared against voided volume">
                {(sx, sy) => {
                  const curve: [number, number][] = Array.from({ length: 51 }, (_, i) => [i * 10, Math.sqrt(i * 10)]);
                  const area = `${pathOf(curve, sx, sy)} L${sx(500)},${sy(40)} L${sx(0)},${sy(40)} Z`;
                  const half = Math.min(ebc * 0.5, 500);
                  const full = Math.min(ebc, 500);
                  return (
                    <g>
                      <path d={area} fill="hsl(150 60% 45% / .10)" />
                      <path d={pathOf(curve, sx, sy)} fill="none" stroke={GREEN} strokeWidth={2} />
                      <text x={sx(480)} y={sy(Math.sqrt(480)) + 12} textAnchor="end" fontSize={9} fill={GREEN}>Qmax² = VV</text>
                      <text x={sx(30)} y={sy(36)} fontSize={9} fill={GREEN}>normal Qmax probable</text>
                      <line x1={sx(half)} x2={sx(half)} y1={sy(0)} y2={sy(40)} stroke={AMBER} strokeDasharray="4 3" />
                      <text x={sx(half) + 3} y={sy(30)} fontSize={9} fill={AMBER}>50% EBC</text>
                      <line x1={sx(full)} x2={sx(full)} y1={sy(0)} y2={sy(40)} stroke={BLUE} strokeDasharray="2 3" />
                      <text x={sx(full) + 3} y={sy(25)} fontSize={9} fill={BLUE}>EBC</text>
                      <circle cx={sx(Math.min(cVv, 500))} cy={sy(Math.min(cQ, 40))} r={6} fill={sqOk ? GREEN : RED} stroke="hsl(var(--background))" strokeWidth={2} />
                    </g>
                  );
                }}
              </Plot>
            </div>
          </div>
          <div className="mt-3">
            <Verdict tone={pctEbc < 50 ? 'warn' : sqOk ? 'ok' : 'stop'} title={pctEbc < 50 ? `Voided volume ${f0(pctEbc)}% of expected capacity: below 50%` : sqOk ? 'Normal Qmax probable' : 'Qmax low for this volume'}>
              {pctEbc < 50
                ? 'ICCS: curves change when the voided volume is under 50% of expected bladder capacity. Repeat with a fuller bladder.'
                : sqOk
                  ? `${cQ}² = ${cQ * cQ} ≥ ${cVv} mL. Now read the curve shape and the PVR (within 5 min).`
                  : `${cQ}² = ${cQ * cQ} < ${cVv} mL. Check the shape (plateau suggests obstruction, interrupted an underactive bladder) and the PVR; repeat the flow.`}
            </Verdict>
          </div>
        </>
      )}
    </Frame>
  );
}

/* ───────────────────────── 4. Curve reader quiz */

const QUIZ_SHAPES: F.ShapeKey[] = ['bell', 'tower', 'compressive', 'plateau', 'fluctuating', 'interrupted'];

function quizParams(shape: F.ShapeKey, seed: number): F.FlowIn {
  const r = F.rng(seed * 31 + 5);
  const u = (a: number, b: number) => a + (b - a) * r();
  const base = { strain: false, intermittent: false, seed };
  switch (shape) {
    case 'tower': return { ...base, vv: Math.round(u(200, 320)), age: Math.round(u(20, 40)), detrusor: u(1.3, 1.5), outlet: 'normal', resistance: 0 };
    case 'compressive': return { ...base, vv: Math.round(u(220, 350)), age: Math.round(u(65, 80)), detrusor: u(0.85, 1), outlet: 'compressive', resistance: u(0.55, 0.8) };
    case 'plateau': return { ...base, vv: Math.round(u(250, 380)), age: Math.round(u(30, 55)), detrusor: 1, outlet: 'constrictive', resistance: u(0.7, 0.9) };
    case 'fluctuating': return { ...base, vv: Math.round(u(200, 350)), age: Math.round(u(30, 60)), detrusor: u(0.8, 1), outlet: 'normal', resistance: 0.1, strain: true };
    case 'interrupted': return { ...base, vv: Math.round(u(180, 300)), age: Math.round(u(60, 80)), detrusor: u(0.4, 0.6), outlet: 'normal', resistance: 0.1, intermittent: true };
    default: return { ...base, vv: Math.round(u(300, 450)), age: Math.round(u(25, 55)), detrusor: u(0.9, 1.1), outlet: 'normal', resistance: u(0, 0.15) };
  }
}

function CurveReader() {
  const [round, setRound] = useState<{ shape: F.ShapeKey; seed: number }>({ shape: 'plateau', seed: 4 });
  const [pick, setPick] = useState<F.ShapeKey | null>(null);
  const [score, setScore] = useState({ right: 0, n: 0 });
  const p = useMemo(() => quizParams(round.shape, round.seed), [round]);
  const c = useMemo(() => F.generateFlow(p), [p]);
  const truth = c.shape;
  const choose = (s: F.ShapeKey) => {
    if (pick) return;
    setPick(s);
    setScore((x) => ({ right: x.right + (s === truth ? 1 : 0), n: x.n + 1 }));
  };
  const next = () => {
    const others = QUIZ_SHAPES.filter((s) => s !== round.shape);
    setRound({ shape: others[Math.floor(Math.random() * others.length)], seed: 1 + Math.floor(Math.random() * 900) });
    setPick(null);
  };
  const info = SHAPE_INFO[truth];
  return (
    <Frame id="curve-reader" title="Curve reader" sub="Name the shape of an unlabelled flow curve, then see what it means in adults and in children." src={['uf-ics-gup2002', 'uf-iccs2016']}>
      <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground"><span>Voided volume {r10(c.m.vv)} mL{pick ? `; man ${p.age} y` : ''}</span><span aria-live="polite">{score.right} / {score.n} right</span></div>
      <div className="rounded-xl border p-2">
        <FlowPlot c={c} overlay={!!pick} title="Unlabelled uroflow curve" />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label="Pick the curve shape">
        {QUIZ_SHAPES.map((s) => {
          const ok = pick && s === truth;
          const bad = pick === s && s !== truth;
          return (
            <button key={s} type="button" disabled={!!pick} onClick={() => choose(s)}
              className={cn('rounded-xl border p-2 text-left text-sm font-medium transition', !pick && 'hover:border-primary hover:bg-primary/5', ok && 'ring-2 ring-emerald-500', bad && 'ring-2 ring-rose-500')}>
              {SHAPE_INFO[s].name}
            </button>
          );
        })}
      </div>
      {pick && (
        <div className="mt-3 space-y-2">
          <Verdict tone={pick === truth ? 'ok' : 'stop'} title={pick === truth ? `Right: ${info.name}` : `It is ${info.name}`}>
            <p><span className="font-medium">Adult: </span>{info.adult}</p>
            <p className="mt-1"><span className="font-medium">Child (ICCS): </span>{info.child}</p>
            <p className="mt-1">Qmax {f0(c.m.qmax)} mL/s, Qave {f1(c.m.qave)} mL/s, flow time {f0(c.m.flowTime)} s, voiding time {f0(c.m.voidTime)} s.</p>
          </Verdict>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => { setScore({ right: 0, n: 0 }); next(); }}><RotateCcw className="h-4 w-4" /> Reset score</Button>
            <Button onClick={next}>Next curve</Button>
          </div>
        </div>
      )}
    </Frame>
  );
}

/* ───────────────────────── 5. PVR scanner */

type PvrCtx = 'man' | 'woman' | 'oab' | 'botox' | 'child';
type Coef = '0.52' | '0.7' | '0.9';

function BladderDrawing({ l, w, h }: { l: number; w: number; h: number }) {
  const scale = 7; // px per cm
  const view = (cx: number, a: number, b: number, label: string, la: string, lb: string) => (
    <g>
      <ellipse cx={cx} cy={78} rx={(a * scale) / 2} ry={(b * scale) / 2} fill="hsl(205 70% 50% / .15)" stroke={BLUE} strokeWidth={1.6} />
      <line x1={cx - (a * scale) / 2} x2={cx + (a * scale) / 2} y1={78} y2={78} stroke={RED} strokeDasharray="3 2" />
      <line x1={cx} x2={cx} y1={78 - (b * scale) / 2} y2={78 + (b * scale) / 2} stroke={AMBER} strokeDasharray="3 2" />
      <text x={cx} y={156} textAnchor="middle" fontSize={10} fill="currentColor">{label}</text>
      <text x={cx + (a * scale) / 2 - 2} y={74} textAnchor="end" fontSize={9} fill={RED}>{la}</text>
      <text x={cx + 3} y={78 - (b * scale) / 2 + 10} fontSize={9} fill={AMBER}>{lb}</text>
    </g>
  );
  return (
    <svg viewBox="0 0 340 162" className="h-auto w-full text-foreground" role="img" aria-label={`Ultrasound drawing of the bladder: length ${l} cm, width ${w} cm, height ${h} cm`}>
      {view(85, l, h, 'Sagittal view', `L ${l}`, `H ${h}`)}
      {view(255, w, h, 'Transverse view', `W ${w}`, `H ${h}`)}
    </svg>
  );
}

function PvrScanner() {
  const [l, setL] = useState(8);
  const [w, setW] = useState(6);
  const [h, setH] = useState(5);
  const [coef, setCoef] = useState<Coef>('0.52');
  const [scan, setScan] = useState(150);
  const [vv, setVv] = useState(250);
  const [ctx, setCtx] = useState<PvrCtx>('man');
  const [ascites, setAscites] = useState(false);
  const [doubleVoid, setDoubleVoid] = useState(false);
  const [chronic, setChronic] = useState(false);
  const [cAge, setCAge] = useState(7);
  const [repeated, setRepeated] = useState(false);
  const vol = F.ellipsoidVolume(l, w, h, Number(coef));
  const vol052 = F.ellipsoidVolume(l, w, h, 0.52);
  const vol07 = F.ellipsoidVolume(l, w, h, 0.7);
  const diff = vol > 0 ? ((scan - vol) / vol) * 100 : 0;
  const eff = F.voidingEfficiency(vv, vol);
  const child = F.childPvr(cAge, vv, vol, repeated);
  const items: { tone: Tone; title: string; body: string }[] = [];
  if (Math.abs(diff) > 25 || ascites) {
    items.push({ tone: 'warn', title: `Scanner ${f0(scan)} mL vs imaged ${f0(vol)} mL (${diff > 0 ? '+' : ''}${f0(diff)}%)`, body: ascites ? 'Non-imaging scanners can count ascites or a pelvic fluid collection as bladder. Trust the imaged bladder outline or a catheter.' : 'More than 25% apart, beyond the reported error of ultrasound estimates. Check the bladder outline (irregular shapes need other coefficients) and repeat; confirm with a catheter if the decision depends on it.' });
  }
  if (vol < 50) items.push({ tone: 'info', title: 'Small volume', body: 'Below 50 mL, ultrasound false negatives were common; treat small values as approximate.' });
  if (ctx === 'child') {
    items.push({ tone: child.elevated ? 'stop' : 'ok', title: child.elevated ? `Elevated for ${cAge} y (${repeated ? 'repeated' : 'single'} limit >${child.lim.ml} mL or >${child.lim.pct}%)` : `Within ICCS limits for ${cAge} y`, body: `PVR ${f0(vol)} mL = ${f0(child.pct)}% of bladder capacity ${f0(child.bc)} mL (VV + PVR). ${repeated ? '' : 'Repeat to confirm; the repeated limits are lower. '}Measure within 5 min of voiding.` });
    items.push({ tone: child.fillOk ? 'ok' : 'warn', title: `Bladder at ${f0(child.fillPct)}% of expected capacity (${child.ebc} mL)`, body: child.fillOk ? 'Inside the ICCS 50-115% window, so the PVR is interpretable.' : 'Outside the 50-115% window: an under- or overfilled bladder makes the PVR unreliable. Repeat at a normal desire to void.' });
  } else {
    items.push({ tone: 'info', title: 'No universal normal PVR', body: 'Community men without LUTS: upper limits 10-30 mL, age dependent. EAU 2026: no PVR threshold for treatment decisions; test-retest variability is large; PVR is not necessarily obstruction.' });
    if (vol > 50 && doubleVoid) items.push({ tone: 'warn', title: 'Above 50 mL after double voiding', body: 'ICS consensus: may suggest voiding dysfunction. Repeat, then look for obstruction or detrusor underactivity.' });
    if (ctx === 'oab') items.push({ tone: vol >= 150 ? 'stop' : 'ok', title: vol >= 150 ? 'In the range OAB drug trials excluded' : 'Below the trial exclusion range', body: 'AUA/SUFU 2024: no accepted threshold; most OAB drug trials excluded PVR 150-200 mL; use caution with OAB drugs when the PVR is raised.' });
    if (ctx === 'botox') items.push({ tone: 'info', title: 'Baseline PVR is required', body: 'AUA/SUFU 2024 Statement 26: measure PVR before intradetrusor botulinum toxin; Statement 27: repeat it if symptoms fail to improve or worsen.' });
    if (ctx === 'woman') items.push({ tone: 'info', title: 'Indication and method (NICE)', body: 'Measure PVR in women with voiding symptoms or recurrent UTI; prefer a bladder scan to a catheter.' });
    if (ctx === 'man' && vol >= 350) items.push({ tone: 'warn', title: 'PVR 350 mL or more', body: 'Associated with symptom progression in MTOPS and ALTESS (EAU).' });
    if (vol > 300) items.push({ tone: chronic ? 'stop' : 'warn', title: chronic ? 'Meets the chronic retention definition' : 'Above 300 mL once', body: chronic ? 'PVR >300 mL on 2 or more occasions over at least 6 months. Stratify: high risk if hydronephrosis, CKD stage 3, or recurrent culture-proven UTI or urosepsis.' : 'Chronic retention needs >300 mL on two or more occasions over at least 6 months (AUA white paper). Repeat and track.' });
  }
  return (
    <Frame id="pvr-scanner" title="PVR scanner" sub="Measure the bladder on ultrasound, compute the ellipsoid volume, compare it with a scanner reading, and interpret the residual in context." src={['uf-alfuraih', 'uf-bih', 'uf-hakenberg', 'uf-bis', 'uf-ics-male2019', 'uf-eau-luts', 'uf-aua-oab', 'uf-aua-cur', 'uf-iccs2016', 'uf-nice-ng123']}>
      <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
        <div className="min-w-0 space-y-3">
          <Slider label="Length (sagittal)" value={l} min={1} max={15} step={0.5} unit=" cm" onChange={setL} />
          <Slider label="Width (transverse)" value={w} min={1} max={15} step={0.5} unit=" cm" onChange={setW} />
          <Slider label="Height (antero-posterior)" value={h} min={1} max={12} step={0.5} unit=" cm" onChange={setH} />
          <Segmented label="Coefficient" value={coef} onChange={setCoef} options={[{ v: '0.52', l: '0.52 (π/6)' }, { v: '0.7', l: '0.7 (Bih)' }, { v: '0.9', l: '0.9 (child)' }]} />
          <Slider label="Bladder-scanner reading" value={scan} min={0} max={800} step={10} unit=" mL" onChange={setScan} />
          <Slider label="Voided volume just before" value={vv} min={0} max={600} step={10} unit=" mL" onChange={setVv} />
        </div>
        <div className="min-w-0">
          <div className="rounded-xl border p-2"><BladderDrawing l={l} w={w} h={h} /></div>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3" aria-live="polite">
            <Stat label={`L × W × H × ${coef}`} value={`${f0(vol)} mL`} tone={BLUE} />
            <Stat label="With 0.52 / 0.7" value={`${f0(vol052)} / ${f0(vol07)}`} />
            <Stat label="Voiding efficiency" value={`${f0(eff)}%`} />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{l} × {w} × {h} = {f1(l * w * h)} cm³. The 0.52 formula underestimated full bladders by 28-37% in a 2025 study; Bih found 0.7 most accurate (0.89 cuboid, 0.81 ellipsoid, 0.66 triangular bladders); in children with a normal outline, 0.9.</p>
        </div>
      </div>
      <div className="mt-3 space-y-3">
        <Segmented label="Context" value={ctx} onChange={setCtx} options={[{ v: 'man', l: 'Man with LUTS' }, { v: 'woman', l: 'Woman' }, { v: 'oab', l: 'Before OAB drug' }, { v: 'botox', l: 'Before botulinum toxin' }, { v: 'child', l: 'Child' }]} />
        {ctx === 'child' ? (
          <div className="grid gap-2 sm:grid-cols-2">
            <Slider label="Child's age" value={cAge} min={4} max={12} unit=" y" onChange={setCAge} />
            <Toggle label="Repeated measurement" hint="ICCS repeated limits are lower" on={repeated} onChange={setRepeated} />
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-3">
            <Toggle label="Ascites or pelvic fluid" on={ascites} onChange={setAscites} />
            <Toggle label="Measured after double voiding" on={doubleVoid} onChange={setDoubleVoid} />
            <Toggle label=">300 mL on ≥2 occasions over ≥6 months" on={chronic} onChange={setChronic} />
          </div>
        )}
        <div className="space-y-2">
          {items.map((it) => <Verdict key={it.title} tone={it.tone} title={it.title}>{it.body}</Verdict>)}
        </div>
      </div>
    </Frame>
  );
}

/* ───────────────────────── 6. Bladder diary analyser */

interface Row { id: number; time: string; ml: number }
interface DiaryPreset { l: string; d: F.DiaryIn; note: string }

const DIARY_PRESETS: Record<string, DiaryPreset> = {
  normal: {
    l: 'Normal', note: 'Five daytime voids of 250-320 mL, no night voids, first morning void the largest.',
    d: { wake: '07:00', sleep: '23:00', weightKg: 75, ageBand: 'middle',
      voids: [{ time: '09:30', ml: 300 }, { time: '12:30', ml: 280 }, { time: '15:30', ml: 320 }, { time: '18:30', ml: 300 }, { time: '22:30', ml: 250 }, { time: '07:00', ml: 400 }],
      drinks: [{ time: '07:30', ml: 250 }, { time: '10:00', ml: 250 }, { time: '12:30', ml: 300 }, { time: '15:00', ml: 300 }, { time: '18:00', ml: 400 }, { time: '20:00', ml: 300 }] },
  },
  oab: {
    l: 'Overactive bladder', note: 'Fourteen voids of 120-200 mL day and night; normal 24-h output; small maximum voided volume.',
    d: { wake: '07:00', sleep: '23:00', weightKg: 68, ageBand: 'middle',
      voids: [{ time: '08:15', ml: 150 }, { time: '09:30', ml: 120 }, { time: '10:45', ml: 140 }, { time: '12:00', ml: 160 }, { time: '13:15', ml: 130 }, { time: '14:30', ml: 150 }, { time: '16:00', ml: 170 }, { time: '17:30', ml: 140 }, { time: '19:00', ml: 160 }, { time: '20:30', ml: 150 }, { time: '22:15', ml: 130 }, { time: '02:00', ml: 150 }, { time: '04:30', ml: 140 }, { time: '07:00', ml: 200 }],
      drinks: [{ time: '07:30', ml: 300 }, { time: '10:00', ml: 300 }, { time: '12:30', ml: 350 }, { time: '15:00', ml: 300 }, { time: '18:00', ml: 400 }, { time: '20:30', ml: 250 }] },
  },
  np: {
    l: 'Nocturnal polyuria (heart failure)', note: 'Man 74 y, 80 kg: modest daytime voids, two large night voids and a large first morning void.',
    d: { wake: '07:00', sleep: '23:00', weightKg: 80, ageBand: 'older',
      voids: [{ time: '10:00', ml: 250 }, { time: '14:00', ml: 300 }, { time: '18:00', ml: 250 }, { time: '22:00', ml: 200 }, { time: '01:00', ml: 350 }, { time: '03:30', ml: 330 }, { time: '07:00', ml: 380 }],
      drinks: [{ time: '07:30', ml: 250 }, { time: '10:30', ml: 250 }, { time: '13:00', ml: 300 }, { time: '16:00', ml: 250 }, { time: '18:30', ml: 300 }, { time: '21:00', ml: 300 }] },
  },
  global: {
    l: 'Global polyuria', note: 'Woman 40 y, 60 kg: large voids around the clock, about 4 L in 24 h.',
    d: { wake: '07:00', sleep: '23:00', weightKg: 60, ageBand: 'middle',
      voids: [{ time: '08:30', ml: 400 }, { time: '10:30', ml: 380 }, { time: '12:30', ml: 420 }, { time: '14:30', ml: 400 }, { time: '16:30', ml: 380 }, { time: '18:30', ml: 420 }, { time: '20:30', ml: 400 }, { time: '22:30', ml: 380 }, { time: '03:00', ml: 420 }, { time: '07:00', ml: 450 }],
      drinks: [{ time: '07:30', ml: 500 }, { time: '09:30', ml: 500 }, { time: '11:30', ml: 500 }, { time: '13:30', ml: 500 }, { time: '15:30', ml: 500 }, { time: '17:30', ml: 500 }, { time: '19:30', ml: 500 }, { time: '21:30', ml: 400 }] },
  },
  lowcap: {
    l: 'Reduced nocturnal capacity', note: 'Man 61 y: normal daytime voids (up to 380 mL) but three small night voids.',
    d: { wake: '07:00', sleep: '23:00', weightKg: 82, ageBand: 'middle',
      voids: [{ time: '09:00', ml: 350 }, { time: '12:30', ml: 380 }, { time: '16:00', ml: 320 }, { time: '19:30', ml: 300 }, { time: '22:30', ml: 300 }, { time: '00:30', ml: 120 }, { time: '02:30', ml: 110 }, { time: '04:30', ml: 100 }, { time: '07:00', ml: 150 }],
      drinks: [{ time: '07:30', ml: 300 }, { time: '10:00', ml: 300 }, { time: '13:00', ml: 350 }, { time: '16:00', ml: 300 }, { time: '19:00', ml: 400 }, { time: '21:30', ml: 250 }] },
  },
};
const DIARY_KEYS = Object.keys(DIARY_PRESETS);

const KIND_COL: Record<F.VoidKind, string> = { day: TEAL, night: INDIGO, fmv: VIOLET };
const OFF_LABEL: Record<string, string> = {
  nocturia: 'No nocturia',
  global: 'No global polyuria (40 mL/kg/24 h or less)',
  np: 'NPi within the age cut-off',
  ni: 'Night output fits in one bladderful (Ni 1 or less)',
  lowcap: 'Nocturnal capacity not reduced (NBCi 0 or less)',
  small: 'No small-volume frequent pattern',
};

/** 24-h chart: void bars by kind, sleep shading, optional drinks and cumulative lines. */
function DiaryChart({ d, out, showDrinks = false, cumulative = false }: { d: F.DiaryIn; out: F.DiaryOut; showDrinks?: boolean; cumulative?: boolean }) {
  const maxV = Math.max(500, ...out.rows.map((r) => r.ml));
  const yMax = niceMax(maxV * 1.15, 100);
  const drinks = (d.drinks ?? []).map((x) => ({ h: F.hoursFromWake(x.time, d.wake), ml: Math.max(0, x.ml) })).filter((x) => Number.isFinite(x.h)).sort((a, b) => a.h - b.h);
  const cum = (list: { h: number; ml: number }[]): [number, number][] => {
    let s = 0;
    const p: [number, number][] = [[0, 0]];
    for (const x of list) { p.push([x.h, s]); s += x.ml; p.push([x.h, s]); }
    p.push([24.5, s]);
    return p;
  };
  const totalMax = Math.max(out.v24, drinks.reduce((s, x) => s + x.ml, 0), 1);
  const scale = (list: [number, number][]) => list.map(([a, b]) => [a, (b / totalMax) * yMax * 0.9] as [number, number]);
  return (
    <Plot w={360} h={230} x={[0, 24.5]} y={[0, yMax]} xTicks={[0, 3, 6, 9, 12, 15, 18, 21, 24]} yTicks={ticks(yMax, yMax > 600 ? 200 : 100)} xLabel={`Hours after waking (${d.wake})`} yLabel="Voided volume (mL)" title={`24-hour frequency-volume chart: ${out.freq24} voids, ${f0(out.v24)} mL`}>
      {(sx, sy) => (
        <g>
          <rect x={sx(out.sleepH)} y={sy(yMax)} width={Math.max(0, sx(24) - sx(out.sleepH))} height={sy(0) - sy(yMax)} fill="hsl(235 50% 50% / .10)" />
          <text x={(sx(out.sleepH) + sx(24)) / 2} y={sy(yMax) + 11} textAnchor="middle" fontSize={9} fill={INDIGO}>main sleep period</text>
          {out.mvv > 0 && (
            <g>
              <line x1={sx(0)} x2={sx(24.5)} y1={sy(out.mvv)} y2={sy(out.mvv)} stroke={AMBER} strokeDasharray="4 3" />
              <text x={sx(0.2)} y={sy(out.mvv) - 3} fontSize={9} fill={AMBER}>MVV {f0(out.mvv)}</text>
            </g>
          )}
          {cumulative && (
            <g>
              <path d={pathOf(scale(cum(out.rows.map((r) => ({ h: r.h, ml: r.ml })))), sx, sy)} fill="none" stroke={TEAL} strokeWidth={2} strokeOpacity={0.8} />
              <path d={pathOf(scale(cum(drinks)), sx, sy)} fill="none" stroke={CYAN} strokeWidth={2} strokeDasharray="5 3" strokeOpacity={0.8} />
            </g>
          )}
          {out.rows.map((r, i) => (
            <rect key={`v${r.idx}-${i}`} x={sx(r.h) - 4} y={sy(r.ml)} width={8} height={Math.max(0, sy(0) - sy(r.ml))} rx={2} fill={KIND_COL[r.kind]} opacity={0.9}>
              <title>{`${r.time}: ${r.ml} mL (${r.kind === 'fmv' ? 'first morning void' : r.kind})`}</title>
            </rect>
          ))}
          {showDrinks && drinks.map((x, i) => (
            <circle key={`d${i}`} cx={sx(x.h)} cy={sy(yMax) + 24} r={Math.max(2.5, Math.sqrt(x.ml) / 4)} fill="hsl(195 85% 50% / .45)" stroke={CYAN} />
          ))}
        </g>
      )}
    </Plot>
  );
}

function DiaryLegend({ drinks = false, cumulative = false }: { drinks?: boolean; cumulative?: boolean }) {
  const dot = (c: string, l: string) => <span key={l} className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: c }} />{l}</span>;
  return (
    <div className="mt-1 flex flex-wrap gap-3 text-xs text-muted-foreground">
      {dot(TEAL, 'Day void')}{dot(INDIGO, 'Night void (nocturia)')}{dot(VIOLET, 'First morning void')}{dot(AMBER, 'Maximum voided volume')}
      {drinks && dot(CYAN, 'Drink (dot size = volume)')}
      {cumulative && <span>Lines: cumulative output (solid) and intake (dashed), scaled to the larger total</span>}
    </div>
  );
}

function DiaryAnalyzer() {
  const start = DIARY_PRESETS.np.d;
  const [presetKey, setPresetKey] = useState<string | undefined>('np');
  const [wake, setWake] = useState(start.wake);
  const [sleep, setSleep] = useState(start.sleep);
  const [weight, setWeight] = useState(start.weightKg);
  const [band, setBand] = useState<F.AgeBand>(start.ageBand);
  const [rows, setRows] = useState<Row[]>(start.voids.map((v, i) => ({ id: i + 1, ...v })));
  const [nextId, setNextId] = useState(100);
  const load = (k: string) => {
    const d = DIARY_PRESETS[k].d;
    setWake(d.wake); setSleep(d.sleep); setWeight(d.weightKg); setBand(d.ageBand);
    setRows(d.voids.map((v, i) => ({ id: nextId + i, ...v })));
    setNextId((n) => n + d.voids.length + 1);
    setPresetKey(k);
  };
  const d: F.DiaryIn = { wake, sleep, weightKg: weight, ageBand: band, voids: rows.map((r) => ({ time: r.time, ml: r.ml })) };
  const out = F.analyzeDiary(d);
  const kindOf = new Map(out.rows.map((r) => [r.idx, r.kind]));
  const edit = (id: number, k: Partial<Row>) => { setRows(rows.map((r) => (r.id === id ? { ...r, ...k } : r))); setPresetKey(undefined); };
  const tone: Tone = out.flags.some((f) => f.on && f.key !== 'nocturia' && f.key !== 'ni') ? 'warn' : out.anv > 0 ? 'info' : 'ok';
  return (
    <Frame id="diary-analyzer" title="Bladder diary analyser" sub="Enter one 24-h cycle: start after the first morning void, end with the next morning's first void. Get the ICS volumes and indices and the nocturia mechanism, with the reason." src={['uf-ics-noct2019', 'uf-ics-male2019', 'uf-weiss1999', 'uf-weiss-ics2013', 'uf-monaghan']}>
      <Chips label="Preset" active={presetKey} items={DIARY_KEYS.map((v) => ({ v, l: DIARY_PRESETS[v].l }))} onPick={load} />
      {presetKey && <p className="mt-1 text-xs text-muted-foreground">{DIARY_PRESETS[presetKey].note}</p>}
      <div className="mt-3 grid gap-4 lg:grid-cols-[1fr_1.3fr]">
        <div className="min-w-0 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <label className="text-sm font-medium">Woke (to rise)
              <input type="time" value={wake} onChange={(e) => { if (e.target.value) { setWake(e.target.value); setPresetKey(undefined); } }} className="mt-1 w-full rounded-lg border bg-background px-2 py-1" />
            </label>
            <label className="text-sm font-medium">Fell asleep
              <input type="time" value={sleep} onChange={(e) => { if (e.target.value) { setSleep(e.target.value); setPresetKey(undefined); } }} className="mt-1 w-full rounded-lg border bg-background px-2 py-1" />
            </label>
          </div>
          <Slider label="Body weight" value={weight} min={20} max={150} unit=" kg" onChange={(v) => { setWeight(v); setPresetKey(undefined); }} />
          <Segmented label="Age band (NPi cut-off)" value={band} onChange={(v) => { setBand(v); setPresetKey(undefined); }} options={[{ v: 'young', l: 'Younger (20%)' }, { v: 'middle', l: 'Middle (20-33%)' }, { v: 'older', l: 'Over 65 (33%)' }]} />
          <div className="max-h-72 overflow-y-auto rounded-xl border">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-muted text-xs text-muted-foreground"><tr><th className="px-2 py-1 text-left">Time</th><th className="px-2 py-1 text-left">mL</th><th className="px-2 py-1 text-left">Counts as</th><th className="px-1 py-1"><span className="sr-only">Remove</span></th></tr></thead>
              <tbody>
                {rows.map((r, i) => {
                  const kd = kindOf.get(i);
                  return (
                    <tr key={r.id} className="border-t">
                      <td className="px-2 py-1"><input type="time" aria-label={`Void ${i + 1} time`} value={r.time} onChange={(e) => { if (e.target.value) edit(r.id, { time: e.target.value }); }} className="w-[6.5rem] rounded border bg-background px-1" /></td>
                      <td className="px-2 py-1"><input type="number" aria-label={`Void ${i + 1} volume in mL`} min={0} max={1500} step={10} value={r.ml} onChange={(e) => edit(r.id, { ml: Math.min(1500, Math.max(0, Number(e.target.value) || 0)) })} className="w-20 rounded border bg-background px-1" /></td>
                      <td className="px-2 py-1 text-xs font-medium" style={{ color: kd ? KIND_COL[kd] : undefined }}>{kd === 'fmv' ? 'First morning void' : kd === 'night' ? 'Night (nocturia)' : kd === 'day' ? 'Day' : '—'}</td>
                      <td className="px-1 py-1 text-right"><button type="button" aria-label={`Remove void ${i + 1}`} onClick={() => { setRows(rows.filter((x) => x.id !== r.id)); setPresetKey(undefined); }} className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"><Trash2 className="h-4 w-4" /></button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Button variant="outline" disabled={rows.length >= 30} onClick={() => { setRows([...rows, { id: nextId, time: '12:00', ml: 200 }]); setNextId(nextId + 1); setPresetKey(undefined); }}><Plus className="h-4 w-4" /> Add void</Button>
          <p className="text-xs text-muted-foreground">A void within 30 min after the wake time is read as the next morning's first void: it closes the 24 h, counts in NUV and is not nocturia. Voids after the sleep time are night voids.</p>
        </div>
        <div className="min-w-0">
          <div className="rounded-xl border p-2"><DiaryChart d={d} out={out} /></div>
          <DiaryLegend />
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3" aria-live="polite">
            <Stat label="24-h voided volume" value={`${f0(out.v24)} mL`} />
            <Stat label="Per kg" value={`${f0(out.perKg)} mL/kg`} tone={out.perKg > 40 ? RED : undefined} />
            <Stat label="Daytime / nocturia" value={`${out.dayFreq} / ${out.anv}`} tone={out.anv >= 2 ? RED : undefined} />
            <Stat label="MVV" value={`${f0(out.mvv)} mL`} />
            <Stat label="NUV (with first morning)" value={`${f0(out.nuv)} mL`} />
            <Stat label="NPi" value={`${f0(out.npi * 100)}%`} tone={out.npi > out.npiCut ? RED : undefined} />
            <Stat label="Ni = NUV / MVV" value={out.ni.toFixed(2)} tone={out.ni > 1.5 ? RED : undefined} />
            <Stat label="PNV / NBCi" value={`${out.pnv} / ${out.nbci}`} tone={out.nbci > 0 && out.anv > 0 ? RED : undefined} />
            <Stat label="Night production" value={`${f0(out.nup)} mL/h`} tone={out.nup > 90 ? AMBER : undefined} />
          </div>
        </div>
      </div>
      <div className="mt-3">
        <Verdict tone={tone} title={out.verdict}>
          {!out.hasFmv && out.rows.length > 0 && <p className="mb-1">No first morning void entered: NUV and the 24-h volume are incomplete. Enter it at the wake time.</p>}
          <ul className="space-y-1">
            {out.flags.map((f) => (
              <li key={f.key} className={cn(!f.on && 'opacity-60')}>
                <span className="font-medium">{f.on ? '● ' : '○ '}{f.on ? f.label : OFF_LABEL[f.key]}</span>
                {f.on && <span className="block text-xs opacity-90">{f.why}</span>}
              </li>
            ))}
          </ul>
        </Verdict>
      </div>
    </Frame>
  );
}

/* ───────────────────────── 7. Frequency-volume chart patterns */

const FVC_SPOT: Record<string, string[]> = {
  normal: ['Daytime voids of similar size, no night voids', 'First morning void is the largest: the bladder fills overnight without waking', 'Output tracks intake'],
  oab: ['Many small voids day and night; mean volume about 150 mL', 'Normal 24-h output: the problem is capacity, not urine production', 'Ni is above 1 only because MVV is small; NPi is normal'],
  np: ['Daytime voids modest; night voids and first morning void large', 'NPi above the over-65 cut-off; night production above 90 mL/h', 'Output keeps climbing overnight while intake has stopped'],
  global: ['Large voids around the clock', '24-h output above 40 mL/kg; intake matches', 'Frequency comes from production: ask about intake, check glucose'],
  lowcap: ['Daytime voids normal (MVV 380 mL)', 'Night voids small (100-120 mL) despite that capacity: NBCi 2', 'Not polyuria (NPi normal): look for night-time storage problems or poor sleep'],
};

function FvcPlot() {
  const [k, setK] = useState('np');
  const [cumulative, setCumulative] = useState(true);
  const p = DIARY_PRESETS[k];
  const out = F.analyzeDiary(p.d);
  return (
    <Frame id="fvc-plot" title="Frequency-volume chart patterns" sub="Switch between the classic diary patterns and see how voids, drinks and sleep line up over 24 h." src={['uf-ics-noct2019', 'uf-ics-male2019', 'uf-weiss1999']}>
      <Segmented label="Pattern" value={k} onChange={setK} options={DIARY_KEYS.map((v) => ({ v, l: DIARY_PRESETS[v].l }))} />
      <div className="mt-3 rounded-xl border p-2"><DiaryChart d={p.d} out={out} showDrinks cumulative={cumulative} /></div>
      <DiaryLegend drinks cumulative={cumulative} />
      <div className="mt-2"><Toggle label="Cumulative intake and output lines" on={cumulative} onChange={setCumulative} /></div>
      <div className="mt-3 grid gap-3 md:grid-cols-[1.2fr_1fr]">
        <div className="rounded-xl bg-muted/60 p-3 text-sm" aria-live="polite">
          <div className="mb-1 font-semibold">What to see</div>
          <ul className="list-disc space-y-1 pl-5">{FVC_SPOT[k].map((s) => <li key={s}>{s}</li>)}</ul>
          <p className="mt-2 text-xs text-muted-foreground">{p.note} Wake {p.d.wake}, sleep {p.d.sleep}.</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Stat label="24-h output" value={`${f0(out.v24)} mL`} />
          <Stat label="Intake" value={`${f0(out.intake)} mL`} />
          <Stat label="Voids day / night" value={`${out.dayFreq} / ${out.anv}`} />
          <Stat label="NPi / NBCi" value={`${f0(out.npi * 100)}% / ${out.nbci}`} />
        </div>
      </div>
    </Frame>
  );
}

export const TOOLS_FLOW: Record<string, () => ReactElement> = {
  'uroflow-generator': () => <UroflowGenerator />,
  'flow-artifacts': () => <FlowArtifacts />,
  'flow-nomogram': () => <FlowNomogram />,
  'curve-reader': () => <CurveReader />,
  'pvr-scanner': () => <PvrScanner />,
  'diary-analyzer': () => <DiaryAnalyzer />,
  'fvc-plot': () => <FvcPlot />,
};
