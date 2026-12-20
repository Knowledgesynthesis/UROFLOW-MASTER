// Urodynamics math: pressure-flow indices, compliance, pediatric capacity and a multichannel trace generator.
// Pure functions, no React. Sources: ICS-GUP2016 (Rosier), ICS male terminology 2019 (D'Ancona), Abrams 1999,
// Solomon-Greenwell 2018, Chassagne 1998, ICCS urodynamics 2015 (Bauer), McGuire 1981. See verified-urodyn.md.
import type { SelfTest } from './types';

const fin = (v: number, d = 0) => (Number.isFinite(v) ? v : d);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, fin(v, lo)));
const r1 = (v: number) => Math.round(v * 10) / 10;

/* ───────────── basic pressure algebra */

/** Pdet = Pves - Pabd (cmH2O). */
export const pdetOf = (pves: number, pabd: number) => fin(pves) - fin(pabd);

/* ───────────── male pressure-flow indices (Abrams 1999; ICS 2019 male terminology) */

/** Bladder outlet obstruction index = PdetQmax - 2 Qmax (cmH2O). */
export const booi = (pdetQmax: number, qmax: number) => fin(pdetQmax) - 2 * fin(qmax);
/** Bladder contractility index = PdetQmax + 5 Qmax. */
export const bci = (pdetQmax: number, qmax: number) => fin(pdetQmax) + 5 * fin(qmax);

export type BooZone = 'unobstructed' | 'equivocal' | 'obstructed';
/** ICS: BOOI <20 unobstructed, 20-40 equivocal, >40 obstructed. */
export function booiZone(v: number): BooZone {
  if (v > 40) return 'obstructed';
  if (v >= 20) return 'equivocal';
  return 'unobstructed';
}
export type BciZone = 'weak' | 'normal' | 'strong';
/** BCI >150 strong, 100-150 normal, <100 weak. */
export function bciZone(v: number): BciZone {
  if (v > 150) return 'strong';
  if (v >= 100) return 'normal';
  return 'weak';
}

/** Bladder voiding efficiency (%) = VV / (VV + PVR) x 100. Returns 0 when both are 0. */
export function bve(vv: number, pvr: number) {
  const v = Math.max(0, fin(vv));
  const p = Math.max(0, fin(pvr));
  return v + p > 0 ? (v / (v + p)) * 100 : 0;
}

/* ───────────── female BOO */

/** Solomon-Greenwell female BOO index = PdetQmax - 2.2 Qmax. */
export const booiFemale = (pdetQmax: number, qmax: number) => fin(pdetQmax) - 2.2 * fin(qmax);
export type SgBand = 'unlikely' | 'possible' | 'likely' | 'almost certain';
/** SG bands: <0 (<10% probability of BOO), 0-5, >5 (about 50%), >18 (>90%). */
export function sgBand(v: number): { band: SgBand; prob: string } {
  if (v > 18) return { band: 'almost certain', prob: '>90%' };
  if (v > 5) return { band: 'likely', prob: 'about 50-90%' };
  if (v >= 0) return { band: 'possible', prob: 'about 10-50%' };
  return { band: 'unlikely', prob: '<10%' };
}
/** Chassagne 1998: Qmax <=15 mL/s AND PdetQmax >20 cmH2O (sens 74.3%, spec 91.1%). */
export const chassagne = (qmax: number, pdetQmax: number) => fin(qmax) <= 15 && fin(pdetQmax) > 20;
/** Projected isovolumetric pressure PIP1 = PdetQmax + Qmax (contractility estimate in women). */
export const pip1 = (pdetQmax: number, qmax: number) => fin(pdetQmax) + fin(qmax);

/* ───────────── compliance */

/** Compliance (mL/cmH2O) = dV / dPdet. Returns null when dPdet <= 0 or dV <= 0 (not computable). */
export function compliance(v1: number, p1: number, v2: number, p2: number): number | null {
  const dv = fin(v2) - fin(v1);
  const dp = fin(p2) - fin(p1);
  if (dp <= 0 || dv <= 0) return null;
  return dv / dp;
}
export type CompBand = 'low' | 'borderline' | 'normal';
/** ICS 2019 (values defined in women): low <10 neurogenic / <30 non-neurogenic; normal >30 neurogenic / >=40 non-neurogenic. */
export function complianceBand(c: number | null, neurogenic: boolean): CompBand {
  if (c === null) return 'normal';
  const [low, ok] = neurogenic ? [10, 30] : [30, 40];
  if (c < low) return 'low';
  if (c < ok) return 'borderline';
  return 'normal';
}
/** Volume (mL) at which Pdet reaches the target, extrapolating linearly from (v1, p1) with compliance c. */
export function volumeAtPressure(v1: number, p1: number, c: number | null, target = 40) {
  if (c === null || !(c > 0)) return null;
  return Math.max(0, fin(v1) + c * (target - fin(p1)));
}

/* ───────────── fill rates and pediatric capacity */

/** ICS-GUP2016 maximum physiological fill rate (mL/min) = body weight (kg) / 4. */
export const maxPhysFill = (kg: number) => Math.max(0, fin(kg)) / 4;
/** ICCS expected bladder capacity (mL) = 30 x (age in years + 1). */
export const ebc = (ageY: number) => 30 * (Math.max(0, fin(ageY)) + 1);
/** ICCS slow fill: 5-10% of EBC per minute. */
export const childFill = (ageY: number): [number, number] => [ebc(ageY) * 0.05, ebc(ageY) * 0.1];

/* ───────────── multichannel trace generator (ICS layout) */

export type Scenario = 'normal' | 'phasic' | 'terminal' | 'lowcomp' | 'sui' | 'dsd' | 'rectal' | 'boo' | 'du';
export type Channel = 'pves' | 'pabd' | 'pdet' | 'vol' | 'flow' | 'emg';
export type Flaw = 'none' | 'rectal' | 'expelled' | 'damped-abd' | 'bubble-ves' | 'level' | 'rectal-balloon';

export interface Sample { t: number; pves: number; pabd: number; pdet: number; vol: number; flow: number; emg: number }
export interface TraceEvent { id: string; t: number; channel: Channel; label: string; why: string; tone: 'ok' | 'warn' | 'stop' | 'info' }
export interface Trace {
  samples: Sample[];
  events: TraceEvent[];
  fillEnd: number;
  end: number;
  cap: number;
  /** key values for the summary table */
  key: { label: string; value: string; flag?: 'high' | 'low' }[];
}

interface Spike { t: number; amp: number; w: number; target: 'both' | 'abd' }
interface Wave { t: number; amp: number; dur: number; leak?: number; emg?: number }
interface ScnDef {
  name: string;
  cap: number;
  base: { pabd: number; pdet: number };
  /** passive detrusor pressure rise (cmH2O) at bladder volume v (mL) and fill rate (mL/min) */
  passive: (v: number, rate: number) => number;
  sensations?: [number, string, string][];
  /** DO contractions; t is given in mL of filling and converted to seconds */
  waves?: (rate: number) => Wave[];
  stress?: { v: number; amp: number; kind: 'cough' | 'valsalva'; leak: boolean }[];
  rectal?: number[];
  /** detrusor leak point pressure: passive leak once Pdet reaches this */
  leakAtPdet?: number;
  void: null | { pdetQ: number; qmax: number; pvr: number; pattern: 'bell' | 'plateau' | 'strain' | 'dsd' };
  emgFill: number;
}

const noise = (t: number, k = 1) => {
  const x = Math.sin(t * 12.9898 * k + 78.233) * 43758.5453;
  return x - Math.floor(x) - 0.5;
};
const gauss = (t: number, c: number, w: number) => Math.exp(-((t - c) * (t - c)) / (2 * w * w));
const bump = (x: number) => (x <= 0 || x >= 1 ? 0 : Math.sin(Math.PI * x) ** 2);

export const SCENARIOS: Record<Scenario, ScnDef> = {
  normal: {
    name: 'Normal study', cap: 480, base: { pabd: 30, pdet: 2 },
    passive: (v) => v / 80,
    sensations: [[160, 'FSF', 'First sensation of filling: the person first notices the bladder filling.'], [270, 'FDV', 'First desire to void: would pass urine at the next convenient moment, but can wait.'], [430, 'SDV', 'Strong desire to void: persistent desire without fear of leakage. Filling ends at a "strong but not uncomfortable" need to void.']],
    void: { pdetQ: 38, qmax: 22, pvr: 10, pattern: 'bell' },
    emgFill: 0.25,
  },
  phasic: {
    name: 'Phasic detrusor overactivity', cap: 320, base: { pabd: 30, pdet: 2 },
    passive: (v) => v / 70,
    sensations: [[90, 'FSF', 'First sensation of filling, early.']],
    waves: (rate) => {
      const k = rate > 50 ? 0.85 : 1; // non-physiological fill provokes DO earlier
      return [{ t: 130 * k, amp: 14, dur: 22 }, { t: 190 * k, amp: 22, dur: 26 }, { t: 245 * k, amp: 30, dur: 28 }, { t: 295 * k, amp: 38, dur: 30, leak: 4 }];
    },
    void: { pdetQ: 45, qmax: 18, pvr: 20, pattern: 'bell' },
    emgFill: 0.3,
  },
  terminal: {
    name: 'Terminal DO with incontinence', cap: 260, base: { pabd: 30, pdet: 3 },
    passive: (v) => v / 60,
    sensations: [[110, 'FSF', 'First sensation of filling.'], [200, 'FDV', 'First desire to void.']],
    void: null,
    emgFill: 0.3,
  },
  lowcomp: {
    name: 'Low compliance with detrusor leak point', cap: 220, base: { pabd: 25, pdet: 4 },
    passive: (v, rate) => 41 * (v / 180) ** 1.7 * (rate > 20 ? 1 + (rate - 20) / 120 : 1),
    leakAtPdet: 45,
    void: null,
    emgFill: 0.35,
  },
  sui: {
    name: 'Urodynamic stress incontinence', cap: 420, base: { pabd: 32, pdet: 2 },
    passive: (v) => v / 90,
    sensations: [[150, 'FSF', 'First sensation of filling.'], [290, 'FDV', 'First desire to void.'], [400, 'SDV', 'Strong desire to void.']],
    stress: [{ v: 180, amp: 40, kind: 'cough', leak: false }, { v: 235, amp: 65, kind: 'cough', leak: true }, { v: 265, amp: 50, kind: 'valsalva', leak: true }],
    void: { pdetQ: 22, qmax: 26, pvr: 10, pattern: 'bell' },
    emgFill: 0.2,
  },
  dsd: {
    name: 'Neurogenic DO with DSD (cervical SCI)', cap: 240, base: { pabd: 22, pdet: 3 },
    passive: (v) => v / 45,
    waves: () => [{ t: 140, amp: 45, dur: 30, leak: 3, emg: 1 }, { t: 205, amp: 70, dur: 40, leak: 5, emg: 1 }],
    void: { pdetQ: 85, qmax: 6, pvr: 150, pattern: 'dsd' },
    emgFill: 0.25,
  },
  rectal: {
    name: 'Rectal contractions (artifact)', cap: 450, base: { pabd: 30, pdet: 2 },
    passive: (v) => v / 80,
    sensations: [[170, 'FSF', 'First sensation of filling.'], [290, 'FDV', 'First desire to void.'], [420, 'SDV', 'Strong desire to void.']],
    rectal: [140, 250, 340],
    void: { pdetQ: 40, qmax: 20, pvr: 15, pattern: 'bell' },
    emgFill: 0.25,
  },
  boo: {
    name: 'Bladder outlet obstruction (man, BPH)', cap: 380, base: { pabd: 30, pdet: 3 },
    passive: (v) => v / 55,
    sensations: [[120, 'FSF', 'First sensation of filling.'], [230, 'FDV', 'First desire to void.'], [360, 'SDV', 'Strong desire to void.']],
    waves: () => [{ t: 280, amp: 18, dur: 22 }],
    void: { pdetQ: 85, qmax: 7, pvr: 120, pattern: 'plateau' },
    emgFill: 0.25,
  },
  du: {
    name: 'Detrusor underactivity with straining', cap: 600, base: { pabd: 30, pdet: 2 },
    passive: (v) => v / 120,
    sensations: [[300, 'FSF', 'Late first sensation: reduced bladder sensation.'], [480, 'FDV', 'First desire to void.'], [580, 'SDV', 'Strong desire to void at a large volume.']],
    void: { pdetQ: 16, qmax: 6, pvr: 300, pattern: 'strain' },
    emgFill: 0.2,
  },
};

/**
 * Generates a multichannel cystometry + pressure-flow trace.
 * rate = fill rate (mL/min), clamped 5-120. flaw adds a technical artifact (artifact-hunt game).
 */
export function generateTrace(scn: Scenario, rateIn: number, flaw: Flaw = 'none'): Trace {
  const S = SCENARIOS[scn];
  const rate = clamp(rateIn, 5, 120);
  const mlPerS = rate / 60;
  const tOf = (v: number) => v / mlPerS;
  const fillEnd = tOf(S.cap);
  const events: TraceEvent[] = [];
  const spikes: Spike[] = [];
  const key: Trace['key'] = [];

  let pabd0 = S.base.pabd;
  let pves0 = S.base.pabd + S.base.pdet;
  if (flaw === 'level') { pabd0 = -6; pves0 = -4; }
  if (flaw === 'rectal-balloon') { pabd0 = 48; pves0 = 32; }

  // standard cough checks: start, mid fill, before void
  [6, fillEnd * 0.5, fillEnd - 8].forEach((t, i) => {
    spikes.push({ t, amp: 60, w: 0.6, target: 'both' });
    events.push({ id: `c${i}`, t, channel: 'pves', label: i === 0 ? 'Cough test before filling' : i === 1 ? 'Cough check during filling' : 'Cough check before voiding', why: 'A cough should give near-equal spikes in Pves and Pabd and only a small biphasic blip in Pdet. Unequal spikes mean one line is not transmitting: fix it before interpreting anything.', tone: 'info' });
  });

  const waves = (S.waves?.(rate) ?? []).map((w) => ({ ...w, t: tOf(w.t) }));
  const stress = (S.stress ?? []).map((s) => ({ ...s, t: tOf(s.v) }));
  stress.forEach((s) => { if (s.kind === 'cough') spikes.push({ t: s.t, amp: s.amp, w: 0.6, target: 'both' }); });
  const rectal = (S.rectal ?? []).map(tOf);

  // detrusor leak point (low compliance): first volume where passive pressure reaches leakAtPdet
  let dlppT: number | null = null;
  let dlppVol: number | null = null;
  if (S.leakAtPdet) {
    for (let v = 0; v <= S.cap; v += 1) {
      if (S.base.pdet + S.passive(v, rate) >= S.leakAtPdet) { dlppT = tOf(v); dlppVol = v; break; }
    }
  }

  const V = S.void;
  const vv = V ? Math.max(0, S.cap - V.pvr) : 0;
  const avgFrac = V ? (V.pattern === 'bell' ? 0.62 : V.pattern === 'plateau' ? 0.78 : 0.45) : 1;
  const flowDur = V && V.qmax > 0 ? vv / (V.qmax * avgFrac) : 0;
  const tVoid0 = fillEnd + 10;
  const tFlow0 = tVoid0 + 6;
  const tFlowEnd = tFlow0 + flowDur;
  const end = V ? tFlowEnd + 25 : fillEnd + (scn === 'terminal' ? 45 : 30);
  if (V) spikes.push({ t: end - 8, amp: 60, w: 0.6, target: flaw === 'expelled' ? 'abd' : 'both' });
  if (flaw === 'expelled' && !V) spikes.push({ t: end - 8, amp: 60, w: 0.6, target: 'abd' });

  // sample times: uniform grid plus dense windows around short events
  const N = 520;
  const ts = new Set<number>();
  for (let i = 0; i <= N; i++) ts.add(r1((end * i) / N));
  spikes.forEach((s) => { for (let d = -2; d <= 2; d += 0.25) ts.add(r1(s.t + d)); });
  stress.filter((s) => s.kind === 'valsalva').forEach((s) => { for (let d = -2; d <= 10; d += 0.5) ts.add(r1(s.t + d)); });
  const times = [...ts].filter((t) => t >= 0 && t <= end).sort((a, b) => a - b);

  const flowAt = (t: number): number => {
    if (!V || t < tFlow0 || t > tFlowEnd || flowDur <= 0) return 0;
    const x = (t - tFlow0) / flowDur;
    switch (V.pattern) {
      case 'bell': return V.qmax * Math.sin(Math.PI * x) ** 1.1;
      case 'plateau': return V.qmax * Math.min(1, x * 8, (1 - x) * 6);
      case 'strain': return V.qmax * Math.max(0, Math.sin(Math.PI * x * 4)) ** 0.8;
      case 'dsd': return V.qmax * Math.max(0, Math.sin(Math.PI * x * 5)) ** 1.5;
      default: return 0;
    }
  };
  const voidPdet = (t: number): number => {
    if (!V || t < tVoid0) return 0;
    if (V.pattern === 'strain') {
      const on = Math.min(1, (t - tVoid0) / 6) * Math.max(0, Math.min(1, (tFlowEnd + 6 - t) / 8));
      return V.pdetQ * on;
    }
    const on = Math.min(1, (t - tVoid0) / 7);
    const off = Math.max(0, Math.min(1, (tFlowEnd + 8 - t) / 10));
    let p = V.pdetQ * on * off;
    if (V.pattern === 'dsd') p *= 1 + 0.25 * Math.max(0, Math.sin(Math.PI * ((t - tFlow0) / Math.max(1, flowDur)) * 5 + Math.PI));
    return p;
  };

  const samples: Sample[] = [];
  let voided = 0;
  let prevT = 0;
  let vlpp: number | null = null;
  for (const t of times) {
    const infused = Math.min(S.cap, t * mlPerS);
    const inBladder = Math.max(0, infused - voided);
    // abdominal pressure: baseline, breathing, coughs, Valsalva, straining
    let pabd = pabd0 + 0.8 * Math.sin(t / 2.2) + 0.6 * noise(t);
    let abdOnly = 0;
    let spikeSum = 0;
    for (const s of spikes) {
      const g = s.amp * gauss(t, s.t, s.w);
      if (s.target === 'both') { pabd += g; spikeSum += g; } else abdOnly += g;
    }
    for (const s of stress) if (s.kind === 'valsalva') pabd += s.amp * bump((t - s.t + 1) / 9);
    for (const r of rectal) abdOnly += 16 * bump((t - r) / 22);
    if (flaw === 'rectal') [0.28, 0.55, 0.78].forEach((f) => { abdOnly += 15 * bump((t - fillEnd * f) / 20); });
    if (V?.pattern === 'strain' && t > tVoid0 && t < tFlowEnd + 4) pabd += 45 * Math.max(0, Math.sin(Math.PI * ((t - tVoid0) / Math.max(1, tFlowEnd - tVoid0)) * 4)) ** 0.7;

    // detrusor: passive + DO + voiding contraction
    let det = S.base.pdet + S.passive(Math.min(inBladder, S.cap), rate) * (t <= fillEnd ? 1 : Math.max(0, 1 - (t - fillEnd) / 12));
    let leakFlow = 0;
    let emgA = S.emgFill * (0.6 + 0.4 * Math.min(1, infused / S.cap));
    for (const w of waves) {
      const b = bump((t - w.t + w.dur / 2) / w.dur);
      det += w.amp * b;
      if (w.leak && b > 0.45) leakFlow += w.leak * b;
      if (w.emg) emgA += 0.9 * b;
    }
    if (dlppT !== null && t >= dlppT) {
      det = Math.min(det, (S.leakAtPdet ?? 45) + 1.5 * Math.sin(t / 3));
      leakFlow += 3 + 1.5 * Math.sin(t / 4);
    }
    if (scn === 'terminal' && t > fillEnd - 18) {
      const x = Math.min(1, (t - (fillEnd - 18)) / 10);
      det = Math.max(det, 3 + 55 * x * Math.max(0, Math.min(1, (end - t) / 15)));
      if (x > 0.5) leakFlow = Math.max(leakFlow, 14 * Math.max(0, Math.min(1, (end - 5 - t) / 12)));
    }
    det += voidPdet(t);
    let flow = flowAt(t) + leakFlow;
    for (const s of stress) {
      if (!s.leak) continue;
      flow += s.kind === 'cough' ? 6 * gauss(t, s.t + 0.4, 0.5) : 5 * bump((t - s.t - 2) / 5);
    }
    if (V && t > tFlow0 && t < tFlowEnd) emgA = V.pattern === 'dsd' ? 0.95 : 0.05;
    else if (V && t >= tFlowEnd) emgA = S.emgFill;
    for (const s of spikes) emgA += 0.5 * gauss(t, s.t, 0.8); // guarding reflex on cough

    // record channels, with technical flaws
    let pabdRec = pabd + abdOnly;
    let pvesRec = pves0 - pabd0 - S.base.pdet + pabd + det;
    if (flaw === 'damped-abd') pabdRec = pabd0 + 0.8 * Math.sin(t / 2.2) + 0.3 * spikeSum;
    if (flaw === 'bubble-ves') pvesRec -= 0.65 * spikeSum;
    if (flaw === 'expelled' && t > (V ? tFlowEnd : fillEnd + 5)) pvesRec = pabd0 - 6 + 0.5 * noise(t, 3);
    const pdet = pvesRec - pabdRec;

    if (V && t > tFlow0) voided += flowAt(t) * (t - prevT);
    prevT = t;
    const emg = clamp(emgA, 0, 1.2) * (0.5 + noise(t * 3.7, 2));
    samples.push({ t, pves: r1(pvesRec), pabd: r1(pabdRec), pdet: r1(pdet), vol: Math.round(infused), flow: r1(Math.max(0, flow)), emg });
  }

  (S.sensations ?? []).forEach(([v, l, why]) => {
    if (v <= S.cap) events.push({ id: `s${l}`, t: tOf(v), channel: 'vol', label: `${l} at ${v} mL`, why, tone: 'info' });
  });
  waves.forEach((w, i) => {
    const pk = samples.reduce((m, s) => (Math.abs(s.t - w.t) < w.dur / 2 && s.pdet > m ? s.pdet : m), 0);
    events.push({
      id: `do${i}`, t: w.t, channel: 'pdet',
      label: w.emg ? `Neurogenic DO + sphincter EMG burst (Pdet ${Math.round(pk)})` : `Phasic DO wave ${i + 1} (Pdet ${Math.round(pk)})`,
      why: w.emg
        ? 'Involuntary detrusor contraction with a simultaneous rise in sphincter EMG: detrusor-sphincter dyssynergia, the pattern of suprasacral spinal cord lesions. Pressure builds against a closed outlet, the upper-tract danger. In SCI at T6 or above, monitor blood pressure: bladder distension can trigger autonomic dysreflexia.'
        : `Pdet rises while Pabd stays flat, so the rise is detrusor in origin. ICS sets no minimum amplitude; correlate with what the person reports (urgency${w.leak ? ', here with leakage' : ''}).`,
      tone: 'warn',
    });
  });
  if (scn === 'terminal') events.push({ id: 'term', t: fillEnd - 12, channel: 'pdet', label: 'Terminal DO with leakage', why: 'A single involuntary contraction at cystometric capacity that the person cannot suppress, ending in leakage (detrusor overactivity incontinence). There is no voluntary void to analyse.', tone: 'warn' });
  stress.forEach((s, i) => {
    const near = samples.filter((x) => Math.abs(x.t - s.t) < (s.kind === 'valsalva' ? 6 : 1));
    const maxV = near.reduce((m, x) => Math.max(m, x.pves), 0);
    if (s.leak && vlpp === null && s.kind === 'valsalva') vlpp = Math.round(maxV);
    events.push({
      id: `st${i}`, t: s.t, channel: 'flow',
      label: `${s.kind === 'cough' ? 'Cough' : 'Valsalva'} at ${s.v} mL: ${s.leak ? 'leak' : 'no leak'} (Pves ${Math.round(maxV)})`,
      why: s.leak
        ? 'Leakage with raised abdominal pressure and no detrusor contraction = urodynamic stress incontinence. The lowest pressure that produced leakage is the abdominal (Valsalva) leak point pressure. LPP <60 cmH2O has been used to label intrinsic sphincter deficiency; AUA calls urethral function testing controversial, and it does not choose the operation.'
        : 'Pves and Pabd rise together, Pdet stays flat, no leak: this effort was below the leak point. Escalate the effort.',
      tone: s.leak ? 'stop' : 'info',
    });
  });
  rectal.forEach((t, i) => events.push({ id: `r${i}`, t, channel: 'pabd', label: 'Rectal contraction', why: 'Pabd rises with no change in Pves, so the subtraction makes Pdet dip below baseline. This is a rectal contraction, not detrusor activity. Do not report it as DO or as a negative detrusor pressure.', tone: 'info' }));
  if (dlppT !== null) {
    events.push({ id: 'dlpp', t: dlppT, channel: 'pdet', label: `Leak at Pdet ${S.leakAtPdet} cmH2O with no contraction (DLPP)`, why: `Leakage driven by passive detrusor pressure, without a contraction or straining: the detrusor leak point pressure. Above 40 cmH2O the upper tracts are at risk (McGuire 1981: VUR in 68% and ureteral dilatation in 81% when leak pressure was >40 cmH2O; no VUR when it was <=40). Volume at leak: ${dlppVol ?? '-'} mL.`, tone: 'stop' });
  }
  if (V) {
    events.push({ id: 'ptv', t: tVoid0, channel: 'pdet', label: 'Permission to void', why: 'Filling stops at strong desire; the person voids with catheters in place. The pressure-flow study begins.', tone: 'info' });
    const qs = samples.filter((s) => s.t >= tFlow0 && s.t <= tFlowEnd);
    const qmaxS = qs.reduce((m, s) => (s.flow > m.flow ? s : m), qs[0] ?? samples[0]);
    const qm = Math.round(qmaxS.flow);
    const pq = Math.round(qmaxS.pdet);
    const bo = booi(pq, qm);
    const bc = bci(pq, qm);
    const whyQ = V.pattern === 'strain'
      ? `Low Pdet with low flow; the flow bursts follow abdominal straining (Pabd peaks), not detrusor work. BCI ${bc} = weak; BOOI ${bo} = not obstructed. This is detrusor underactivity. Read Pdet, not Pves: straining makes Pves look strong.`
      : V.pattern === 'dsd'
        ? 'High Pdet with interrupted low flow while sphincter EMG stays active: dyssynergic voiding. In a neurological patient this is DSD; the same picture in a neurologically normal person is dysfunctional voiding.'
        : `PdetQmax ${pq} cmH2O at Qmax ${qm} mL/s. BOOI = ${pq} - 2x${qm} = ${bo} (${booiZone(bo)}); BCI = ${pq} + 5x${qm} = ${bc} (${bciZone(bc)} contractility). BOOI and BCI are validated in men only.`;
    events.push({ id: 'qmax', t: qmaxS.t, channel: 'flow', label: `Qmax ${qm} mL/s, PdetQmax ${pq}`, why: whyQ, tone: V.pattern === 'bell' ? 'ok' : 'warn' });
    key.push({ label: 'Qmax', value: `${qm} mL/s`, flag: qm < 10 ? 'low' : undefined }, { label: 'PdetQmax', value: `${pq} cmH2O`, flag: pq > 60 ? 'high' : undefined }, { label: 'BOOI / BCI', value: `${bo} / ${bc}` }, { label: 'Voided / PVR', value: `${Math.round(vv)} / ${V.pvr} mL`, flag: V.pvr > 100 ? 'high' : undefined }, { label: 'BVE', value: `${Math.round(bve(vv, V.pvr))}%`, flag: bve(vv, V.pvr) < 80 ? 'low' : undefined });
  }
  if (V || flaw === 'expelled') {
    events.push({ id: 'cpost', t: end - 8, channel: 'pves', label: V ? 'Cough after voiding' : 'Final cough check', why: flaw === 'expelled' ? 'The cough appears on Pabd but not on Pves: the vesical catheter has come out into the urethra. Data after the displacement cannot be trusted. ICS-GUP2016: a cough check of catheter position is always required after the pressure-flow study.' : 'The cough still registers equally on Pves and Pabd, confirming the vesical catheter stayed in the bladder through voiding (required by ICS-GUP2016).', tone: flaw === 'expelled' ? 'stop' : 'info' });
  }
  const vEnd = dlppVol ?? S.cap;
  const cmp = compliance(0, S.base.pdet, vEnd, S.base.pdet + S.passive(vEnd, rate));
  key.unshift({ label: 'Cystometric capacity', value: `${S.cap} mL`, flag: S.cap < 300 ? 'low' : S.cap > 550 ? 'high' : undefined }, { label: 'Compliance', value: cmp === null ? 'not measurable' : `${Math.round(cmp)} mL/cmH2O`, flag: cmp !== null && cmp < 30 ? 'low' : undefined });
  if (vlpp !== null) key.push({ label: 'Valsalva LPP', value: `${vlpp} cmH2O` });
  if (S.leakAtPdet) key.push({ label: 'DLPP', value: `${S.leakAtPdet} cmH2O`, flag: 'high' });

  events.sort((a, b) => a.t - b.t);
  return { samples, events, fillEnd, end, cap: S.cap, key };
}

/* ───────────── self-tests (hand-worked) */
const T = generateTrace('boo', 30);
const qT = T.samples.reduce((m, s) => (s.flow > m.flow ? s : m), T.samples[0]);

export const TESTS: SelfTest[] = [
  ['BOOI 80 cmH2O at 6 mL/s = 68', booi(80, 6), 68, 0],
  ['BCI 80 cmH2O at 6 mL/s = 110', bci(80, 6), 110, 0],
  ['BVE 300 mL voided, 100 mL PVR = 75%', bve(300, 100), 75, 0.001],
  ['Compliance 0->180 mL, Pdet 4->45 = 4.39 mL/cmH2O', compliance(0, 4, 180, 45) ?? -1, 4.39, 0.01],
  ['Female BOOI 45 cmH2O at 7 mL/s = 29.6', booiFemale(45, 7), 29.6, 0.001],
  ['PIP1 30 + 10 = 40', pip1(30, 10), 40, 0],
  ['ICCS EBC age 5 = 180 mL', ebc(5), 180, 0],
  ['Max physiological fill 70 kg = 17.5 mL/min', maxPhysFill(70), 17.5, 0],
  ['Volume to Pdet 40 at C 10 from (0 mL, 5 cmH2O) = 350 mL', volumeAtPressure(0, 5, 10, 40) ?? -1, 350, 0],
  ['Generated BOO trace Qmax about 7 mL/s', qT.flow, 7, 0.6],
  ['Generated BOO trace PdetQmax about 85 cmH2O', qT.pdet, 85, 5],
  ['BVE guard 0/0 = 0', bve(0, 0), 0, 0],
];
