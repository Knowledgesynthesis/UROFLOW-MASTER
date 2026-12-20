import type { SelfTest } from './types';

/* Pure functions for the flow domain: uroflow curve model, ICS smoothing and metrics,
   Liverpool nomogram, bladder diary indices, ultrasound PVR. No React. */

const fin = (v: number, d = 0) => (Number.isFinite(v) ? v : d);
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, fin(v, lo)));

/* ───────────── Normal distribution helpers (for nomogram centiles) */

/** Standard normal CDF (Abramowitz-Stegun 7.1.26 erf, |error| < 1.5e-7). */
export function normCdf(z: number) {
  const x = Math.abs(fin(z)) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return z >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}

export const Z: Record<number, number> = { 5: -1.6449, 10: -1.2816, 25: -0.6745, 50: 0, 75: 0.6745, 90: 1.2816, 95: 1.6449 };

/* ───────────── Liverpool nomogram for men (Haylen 1989; equation as printed in ICS D'Ancona 2019)
   sqrt(Qmax) = 2.37 + 0.18 * sqrt(VV) - 0.014 * age ; root mean square error 0.727 on the sqrt scale. */

export const LIVERPOOL_RMSE = 0.727;

/** Mean predicted sqrt(Qmax) for a man of this age and voided volume. */
export function liverpoolSqrt(vv: number, age: number) {
  return 2.37 + 0.18 * Math.sqrt(clamp(vv, 0, 1000)) - 0.014 * clamp(age, 15, 100);
}

/** Predicted mean Qmax (mL/s). */
export function liverpoolMean(vv: number, age: number) {
  const s = Math.max(0, liverpoolSqrt(vv, age));
  return s * s;
}

/** Qmax at centile p (5, 10, 25, 50, 75, 90, 95), assuming normal residuals on the sqrt scale. */
export function liverpoolCentileLine(vv: number, age: number, p: number) {
  const s = liverpoolSqrt(vv, age) + (Z[p] ?? 0) * LIVERPOOL_RMSE;
  return s > 0 ? s * s : 0;
}

/** Centile (0-100) of an observed Qmax for this volume and age. */
export function liverpoolCentile(qmax: number, vv: number, age: number) {
  const z = (Math.sqrt(Math.max(0, fin(qmax))) - liverpoolSqrt(vv, age)) / LIVERPOOL_RMSE;
  return clamp(normCdf(z) * 100, 0, 100);
}

/* ───────────── Children (ICCS 2016, Austin et al.) */

/** Expected bladder capacity (mL) = 30 x (age + 1); defined for 4-12 years. */
export function ebc(ageYears: number) {
  return 30 * (clamp(ageYears, 0, 18) + 1);
}

/** ICCS elevated-PVR limits for a child: 4-6 y and 7-12 y, single or repeated measurement. */
export function childPvrLimit(ageYears: number, repeated: boolean) {
  if (ageYears < 7) return repeated ? { ml: 20, pct: 10 } : { ml: 30, pct: 21 };
  return repeated ? { ml: 10, pct: 6 } : { ml: 20, pct: 15 };
}

/** Child PVR judgement. Bladder capacity = voided volume + PVR. */
export function childPvr(ageYears: number, vv: number, pvr: number, repeated: boolean) {
  const lim = childPvrLimit(ageYears, repeated);
  const v = Math.max(0, fin(vv));
  const p = Math.max(0, fin(pvr));
  const bc = v + p;
  const pct = bc > 0 ? (p / bc) * 100 : 0;
  const e = ebc(ageYears);
  const fill = e > 0 ? (bc / e) * 100 : 0;
  return { lim, bc, pct, ebc: e, fillPct: fill, elevated: p > lim.ml || pct > lim.pct, fillOk: fill >= 50 && fill <= 115 };
}

/* ───────────── PVR by ultrasound */

/** Ellipsoid volume (mL) from three diameters in cm and a coefficient (pi/6 = 0.52 for an ideal ellipsoid). */
export function ellipsoidVolume(lengthCm: number, widthCm: number, heightCm: number, k = 0.52) {
  return Math.max(0, fin(lengthCm)) * Math.max(0, fin(widthCm)) * Math.max(0, fin(heightCm)) * Math.max(0, fin(k));
}

/** Voiding efficiency (%) = VV / (VV + PVR) x 100 (ICS GUP2016 "Void%"). */
export function voidingEfficiency(vv: number, pvr: number) {
  const a = Math.max(0, fin(vv));
  const b = Math.max(0, fin(pvr));
  return a + b > 0 ? (a / (a + b)) * 100 : 0;
}

/* ───────────── Uroflow curve model (schematic teaching model, not a physiological solver) */

export type Outlet = 'normal' | 'compressive' | 'constrictive';
export type ShapeKey = 'bell' | 'tower' | 'compressive' | 'plateau' | 'fluctuating' | 'interrupted';

export interface FlowIn {
  vv: number; // voided volume, mL
  age: number; // years (Liverpool reference)
  detrusor: number; // 0.3 (weak) .. 1.5 (strong)
  outlet: Outlet;
  resistance: number; // 0 .. 1
  strain: boolean; // abdominal straining / fluctuating flow
  intermittent: boolean; // flow stops between bursts
  seed?: number;
}

export interface FlowMetrics {
  vv: number; qmax: number; qmaxRaw: number; qave: number; flowTime: number; voidTime: number; tQmax: number; onset: number; tAtQmax: number;
}

export interface FlowCurve { dt: number; t: number[]; q: number[]; s: number[]; m: FlowMetrics; shape: ShapeKey }

/** Deterministic PRNG (mulberry32). */
export function rng(seed: number) {
  let a = (Math.floor(fin(seed, 1)) >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const bell = (a: number, b: number) => {
  const um = a / (a + b);
  const peak = Math.pow(um, a) * Math.pow(1 - um, b);
  return (u: number) => (u <= 0 || u >= 1 ? 0 : (Math.pow(u, a) * Math.pow(1 - u, b)) / peak);
};
const smooth = (x: number) => { const c = clamp(x, 0, 1); return c * c * (3 - 2 * c); };

/** Which ICS/ICCS shape the inputs produce. */
export function shapeOf(p: FlowIn): ShapeKey {
  if (p.intermittent) return 'interrupted';
  if (p.strain) return 'fluctuating';
  if (p.outlet === 'constrictive' && p.resistance >= 0.25) return 'plateau';
  if ((p.outlet === 'compressive' && p.resistance >= 0.25) || p.detrusor < 0.6) return 'compressive';
  if (p.detrusor >= 1.25 && p.resistance < 0.25) return 'tower';
  return 'bell';
}

/** Unit shape (peak about 1 on u in [0,1]) and the positions (fractions of flow time) where flow stops. */
function unitShape(shape: ShapeKey, r: () => number): { f: (u: number) => number; gaps: number[] } {
  switch (shape) {
    case 'tower': { const b = bell(1.3, 2.1); return { f: (u) => Math.pow(b(u), 1.4), gaps: [] }; }
    case 'compressive': { const b = bell(0.95, 2.9); return { f: (u) => Math.pow(b(u), 0.6), gaps: [] }; }
    case 'plateau': return { f: (u) => smooth(u / 0.07) * smooth((1 - u) / 0.09), gaps: [] };
    case 'fluctuating': {
      const b = bell(1.1, 1.9);
      const n = 4 + Math.floor(r() * 3);
      const ph = r() * Math.PI;
      return { f: (u) => b(u) * (0.62 + 0.38 * Math.pow(Math.abs(Math.sin(Math.PI * n * u + ph)), 1.5)), gaps: [] };
    }
    case 'interrupted': {
      const k = 3 + Math.floor(r() * 2);
      const amps = Array.from({ length: k }, (_, i) => 0.75 + 0.25 * r() - 0.08 * i);
      const top = Math.max(...amps);
      const b = bell(1.2, 1.6);
      return {
        f: (u) => { const x = clamp(u, 0, 0.99999) * k; const i = Math.floor(x); return (amps[i] / top) * b(x - i); },
        gaps: Array.from({ length: k - 1 }, (_, i) => (i + 1) / k),
      };
    }
    default: return { f: bell(1.4, 2.6), gaps: [] };
  }
}

/** Target peak flow (mL/s): Liverpool mean for VV and age x detrusor x outlet factor, clamped 2-55. */
export function targetPeak(p: FlowIn) {
  const base = liverpoolMean(clamp(p.vv, 30, 700), clamp(p.age, 15, 95));
  const r = clamp(p.resistance, 0, 1);
  const of = p.outlet === 'normal' ? 1 - 0.3 * r : p.outlet === 'compressive' ? 1 - 0.65 * r : 1 - 0.8 * r;
  const boost = p.strain || p.intermittent ? 1.1 : 1;
  return clamp(base * clamp(p.detrusor, 0.2, 1.6) * of * boost, 2, 55);
}

/** Centred moving average over `w` seconds (ICS GUP2002: a 2-s sliding average removes spikes). */
export function slidingAverage(q: number[], dt: number, w = 2) {
  const n = Math.max(1, Math.round(w / Math.max(dt, 1e-3)));
  const half = Math.floor(n / 2);
  const pre: number[] = [0];
  let sum = 0;
  for (let i = 0; i < q.length; i++) { sum += fin(q[i]); pre.push(sum); }
  const out = new Array<number>(q.length);
  for (let i = 0; i < q.length; i++) {
    const a = Math.max(0, i - half);
    const b = Math.min(q.length, i - half + n);
    out[i] = (pre[b] - pre[a]) / n;
  }
  return out;
}

/** ICS metrics from a sampled trace. Qmax from the 2-s smoothed trace; Qmax.raw from the raw one. */
export function flowMetrics(q: number[], dt: number, thresh = 0.1): FlowMetrics {
  const s = slidingAverage(q, dt, 2);
  let first = -1;
  let last = -1;
  let on = 0;
  let vol = 0;
  let raw = 0;
  for (let i = 0; i < q.length; i++) {
    const v = fin(q[i]);
    vol += v * dt;
    if (v > raw) raw = v;
    if (v > thresh) { on++; if (first < 0) first = i; last = i; }
  }
  let im = 0;
  for (let i = 0; i < s.length; i++) if (s[i] > s[im]) im = i;
  const flowTime = on * dt;
  const onset = first < 0 ? 0 : first * dt;
  return {
    vv: vol,
    qmax: s.length ? s[im] : 0,
    qmaxRaw: raw,
    qave: flowTime > 0 ? vol / flowTime : 0,
    flowTime,
    voidTime: first < 0 ? 0 : (last - first + 1) * dt,
    tQmax: Math.max(0, im * dt - onset),
    onset,
    tAtQmax: im * dt,
  };
}

/** Generate a uroflow trace (dt 0.1 s) whose area equals the voided volume. */
export function generateFlow(p: FlowIn, dt = 0.1): FlowCurve {
  const r = rng(p.seed ?? 7);
  const shape = shapeOf(p);
  const vv = clamp(p.vv, 30, 700);
  const target = targetPeak(p);
  const { f, gaps } = unitShape(shape, r);
  const N = 400;
  let I = 0;
  for (let i = 0; i < N; i++) I += f((i + 0.5) / N) / N;
  I = Math.max(I, 0.05);
  const T = clamp(vv / (target * I), 4, 400); // flow time, s
  const gapS = shape === 'interrupted' ? 1.5 + r() * 1.5 : 0;
  const q: number[] = [];
  const zeros = (sec: number) => { for (let k = 0; k < Math.round(sec / dt); k++) q.push(0); };
  zeros(1);
  let g = 0;
  const steps = Math.round(T / dt);
  for (let i = 0; i < steps; i++) {
    const x = i * dt;
    while (g < gaps.length && x >= gaps[g] * T) { zeros(gapS); g++; }
    q.push(target * f(x / T) * (1 + 0.035 * (r() * 2 - 1)));
  }
  zeros(2);
  let area = 0;
  for (const v of q) area += v * dt;
  const k = area > 0 ? vv / area : 0;
  for (let i = 0; i < q.length; i++) q[i] = Math.max(0, q[i] * k);
  const t = q.map((_, i) => i * dt);
  return { dt, t, q, s: slidingAverage(q, dt, 2), m: flowMetrics(q, dt), shape };
}

/* ───────────── Artefact traces for the "find the true Qmax" drill */

export type ArtKey = 'knock' | 'wag' | 'strain' | 'squeeze';
export interface ArtTrace { dt: number; t: number[]; q: number[]; s: number[]; m: FlowMetrics; marks: number[]; truth: number }

/**
 * A void with one artefact superimposed. `marks` = times (s) of candidate peaks shown to the learner (sorted);
 * `truth` = index in marks of the true (2-s smoothed) Qmax.
 */
export function artefactTrace(kind: ArtKey, seed = 3): ArtTrace {
  const weak = kind === 'strain';
  const base = generateFlow({ vv: weak ? 260 : 360, age: weak ? 72 : 45, detrusor: weak ? 0.55 : 0.85, outlet: 'normal', resistance: 0.1, strain: false, intermittent: false, seed }, 0.1);
  const { dt, t } = base;
  const q = base.q.slice();
  const art: number[] = [];
  const add = (center: number, width: number, amp: number) => {
    for (let i = 0; i < q.length; i++) {
      const d = (t[i] - center) / width;
      if (Math.abs(d) < 3 && q[i] > 0) q[i] += amp * Math.exp(-d * d);
    }
    art.push(center);
  };
  const on = base.m.onset;
  const span = base.m.voidTime;
  const early = seed % 2 === 1; // odd seeds put the artefact before the true peak
  if (kind === 'knock') add(on + span * (early ? 0.2 : 0.66), 0.12, 15);
  if (kind === 'squeeze') {
    const c = on + span * (early ? 0.22 : 0.6);
    for (let i = 0; i < q.length; i++) if (t[i] > c - 1.4 && t[i] < c - 0.25) q[i] *= 0.12;
    add(c, 0.2, 13);
  }
  if (kind === 'wag') {
    const c = base.m.tAtQmax + (early ? -6 : 6);
    for (let i = 0; i < q.length; i++) {
      const d = t[i] - c;
      if (Math.abs(d) < 2.5 && q[i] > 0) q[i] += 10 * Math.sin((2 * Math.PI * d) / 0.9) * Math.cos((Math.PI * d) / 5);
    }
    // the tallest wag crest
    let best = -1;
    for (let i = 0; i < q.length; i++) if (Math.abs(t[i] - c) < 2.5 && (best < 0 || q[i] > q[best])) best = i;
    if (best >= 0) art.push(t[best]);
  }
  if (kind === 'strain') {
    add(on + span * 0.5, 1.5, 9);
    add(on + span * 0.78, 1.2, 5);
  }
  for (let i = 0; i < q.length; i++) q[i] = Math.max(0, q[i]);
  const m = flowMetrics(q, dt);
  // candidate marks: artefact peaks + the smoothed maximum (+ the base bell peak for strain/knock decoys)
  const cand = [...art, m.tAtQmax];
  if (kind !== 'wag') cand.push(base.m.tAtQmax);
  const uniq: number[] = [];
  for (const c of cand.sort((a, b) => a - b)) if (!uniq.some((u) => Math.abs(u - c) < 1.2)) uniq.push(c);
  let truth = 0;
  uniq.forEach((u, i) => { if (Math.abs(u - m.tAtQmax) < Math.abs(uniq[truth] - m.tAtQmax)) truth = i; });
  return { dt, t, q, s: slidingAverage(q, dt, 2), m, marks: uniq, truth };
}

/* ───────────── Bladder diary (ICS 2019 terminology) */

export interface DiaryVoid { time: string; ml: number }
export type AgeBand = 'young' | 'middle' | 'older';
export interface DiaryIn { wake: string; sleep: string; weightKg: number; ageBand: AgeBand; voids: DiaryVoid[]; drinks?: DiaryVoid[] }
export type VoidKind = 'day' | 'night' | 'fmv';
export interface DiaryRow { time: string; ml: number; h: number; kind: VoidKind; idx: number }

/** "HH:MM" -> minutes after midnight (NaN if malformed). */
export function toMin(hhmm: string) {
  const m = /^(\d{1,2}):(\d{2})$/.exec((hhmm ?? '').trim());
  if (!m) return NaN;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h > 23 || mi > 59) return NaN;
  return h * 60 + mi;
}

/** Hours from the wake time (0..24) of a clock time. */
export function hoursFromWake(time: string, wake: string) {
  const tm = toMin(time);
  const w = toMin(wake);
  if (!Number.isFinite(tm) || !Number.isFinite(w)) return NaN;
  return ((((tm - w) % 1440) + 1440) % 1440) / 60;
}

/** Hour (after wake) at which the main sleep period starts. */
export function sleepStartH(d: Pick<DiaryIn, 'wake' | 'sleep'>) {
  const h = hoursFromWake(d.sleep, d.wake);
  return Number.isFinite(h) && h > 0 ? h : 16;
}

/**
 * Classify each void. The diary covers 24 h starting after the first void of day 1 (that void is not entered).
 * A void within 30 min after the wake time is the next morning's first void (FMV): it closes the 24 h, its volume
 * belongs to the nocturnal urine volume, and it is not a nocturia episode. Voids after the sleep time are night voids.
 */
export function classify(d: DiaryIn): DiaryRow[] {
  const sleepH = sleepStartH(d);
  const rows: DiaryRow[] = [];
  d.voids.forEach((v, idx) => {
    const h = hoursFromWake(v.time, d.wake);
    if (!Number.isFinite(h)) return;
    const ml = Math.max(0, fin(v.ml));
    if (h < 0.5) rows.push({ time: v.time, ml, h: 24 + h, kind: 'fmv', idx });
    else if (h >= sleepH) rows.push({ time: v.time, ml, h, kind: 'night', idx });
    else rows.push({ time: v.time, ml, h, kind: 'day', idx });
  });
  return rows.sort((a, b) => a.h - b.h);
}

export interface DiaryFlag { key: string; on: boolean; label: string; why: string }
export interface DiaryOut {
  rows: DiaryRow[]; sleepH: number; sleepHours: number;
  v24: number; dayFreq: number; anv: number; freq24: number; mvv: number; avv: number; nuv: number;
  npi: number; ni: number; pnv: number; nbci: number; nup: number; perKg: number; hasFmv: boolean; intake: number;
  npiCut: number; flags: DiaryFlag[]; verdict: string;
}

/** ICS 2019 NPi cut-offs: >20% younger, 20-33% middle age (the tool uses 33%), >33% older (>65 y). */
export const NPI_CUT: Record<AgeBand, number> = { young: 0.2, middle: 0.33, older: 0.33 };

export function analyzeDiary(d: DiaryIn): DiaryOut {
  const rows = classify(d);
  const sleepH = sleepStartH(d);
  const sleepHours = Math.max(0.5, 24 - sleepH);
  const v24 = rows.reduce((s, r) => s + r.ml, 0);
  const night = rows.filter((r) => r.kind === 'night');
  const fmv = rows.find((r) => r.kind === 'fmv');
  const anv = night.length;
  const dayFreq = rows.filter((r) => r.kind === 'day').length + (fmv ? 1 : 0);
  const freq24 = rows.length;
  const mvv = rows.reduce((m, r) => Math.max(m, r.ml), 0);
  const avv = rows.length ? v24 / rows.length : 0;
  const nuv = night.reduce((s, r) => s + r.ml, 0) + (fmv ? fmv.ml : 0);
  const npi = v24 > 0 ? nuv / v24 : 0;
  const ni = mvv > 0 ? nuv / mvv : 0;
  const pnv = Math.max(0, Math.ceil(ni - 1 - 1e-9));
  const nbci = anv - pnv;
  const nup = nuv / sleepHours;
  const perKg = d.weightKg > 0 ? v24 / d.weightKg : 0;
  const intake = (d.drinks ?? []).reduce((s, x) => s + Math.max(0, fin(x.ml)), 0);
  const npiCut = NPI_CUT[d.ageBand] ?? 0.33;
  const global = perKg > 40;
  const noctPoly = v24 > 0 && npi > npiCut;
  const lowCap = anv > 0 && nbci > 0;
  const smallFreq = !global && dayFreq >= 8 && avv < 200;
  const flags: DiaryFlag[] = [
    { key: 'nocturia', on: anv >= 1, label: `Nocturia: ${anv} void${anv === 1 ? '' : 's'} in the main sleep period`, why: 'ICS 2019: every void in the main sleep period that is followed by sleep counts; the first morning void does not. Bother usually starts at two or more a night.' },
    { key: 'global', on: global, label: `Global polyuria: ${Math.round(perKg)} mL/kg/24 h`, why: '24-h voided volume above 40 mL/kg (ICS). Look at intake and at causes of high urine output, such as hyperglycaemia, before treating the bladder.' },
    { key: 'np', on: noctPoly, label: `Nocturnal polyuria: NPi ${(npi * 100).toFixed(0)}% (cut-off ${(npiCut * 100).toFixed(0)}%)`, why: `NPi = NUV / 24-h volume above the age cut-off (>33% over 65 y, >20% younger): too large a share of the day's urine is made at night. Night production here is ${Math.round(nup)} mL/h (>90 mL/h in men also suggests it).` },
    { key: 'ni', on: ni > 1, label: `Night output exceeds the largest void: Ni ${ni.toFixed(2)}`, why: 'Ni = NUV / MVV. Above 1, the night\'s urine cannot fit in one bladderful, so at least one night void is predicted. Above 1.5 Weiss called it nocturnal polyuria, but a small MVV (overactive bladder) also raises Ni, so read it with NPi and MVV.' },
    { key: 'lowcap', on: lowCap, label: `Reduced nocturnal bladder capacity: NBCi ${nbci}`, why: `NBCi = ANV - PNV = ${anv} - ${pnv}. Above 0 means voiding at night at volumes below the maximum voided volume; above 1.3 deserves investigation (Weiss).` },
    { key: 'small', on: smallFreq, label: `Small, frequent voids: ${dayFreq} daytime, mean ${Math.round(avv)} mL`, why: 'Many small voids with normal 24-h output: a storage pattern (OAB, bladder pain, habit). Eight or more voids in 24 h is a research convention, not the ICS definition of frequency.' },
  ];
  const parts: string[] = [];
  if (global) parts.push('global polyuria');
  if (noctPoly && !global) parts.push('nocturnal polyuria');
  if (lowCap) parts.push('reduced nocturnal bladder capacity');
  if (smallFreq) parts.push('small-volume frequent voiding');
  const verdict = rows.length === 0
    ? 'Enter at least one void.'
    : anv === 0
      ? (parts.length ? `No nocturia; the diary shows ${parts.join(' and ')}.` : 'No nocturia and no polyuria: a normal diary.')
      : parts.length ? `Nocturia from ${parts.join(' plus ')}.` : 'Nocturia without polyuria or reduced capacity: look for a sleep problem (waking for another reason, then voiding).';
  return { rows, sleepH, sleepHours, v24, dayFreq, anv, freq24, mvv, avv, nuv, npi, ni, pnv, nbci, nup, perKg, hasFmv: !!fmv, intake, npiCut, flags, verdict };
}

/* ───────────── Self-tests (hand-worked) */

const selfCurve = generateFlow({ vv: 400, age: 35, detrusor: 1, outlet: 'normal', resistance: 0, strain: false, intermittent: false, seed: 11 });
const spike = slidingAverage([...new Array(40).fill(0), ...new Array(5).fill(20), ...new Array(40).fill(0)], 0.1, 2);
const selfDiary = analyzeDiary({
  wake: '07:00', sleep: '23:00', weightKg: 80, ageBand: 'older',
  voids: [{ time: '10:00', ml: 250 }, { time: '14:00', ml: 300 }, { time: '18:00', ml: 250 }, { time: '22:00', ml: 200 }, { time: '01:00', ml: 350 }, { time: '03:30', ml: 330 }, { time: '07:00', ml: 380 }],
});
const lowCapDiary = analyzeDiary({
  wake: '07:00', sleep: '23:00', weightKg: 82, ageBand: 'middle',
  voids: [{ time: '09:00', ml: 350 }, { time: '12:30', ml: 380 }, { time: '16:00', ml: 320 }, { time: '19:30', ml: 300 }, { time: '22:30', ml: 300 }, { time: '00:30', ml: 120 }, { time: '02:30', ml: 110 }, { time: '04:30', ml: 100 }, { time: '07:00', ml: 150 }],
});

export const TESTS: SelfTest[] = [
  ['flow Qave = 400 mL / 20 s', 400 / 20, 20, 1e-9],
  ['flow Liverpool mean age 35 VV 400 = 5.48^2', liverpoolMean(400, 35), 30.0304, 1e-3],
  ['flow Liverpool mean age 60 VV 200 = 4.0756^2', liverpoolMean(200, 60), 16.611, 1e-2],
  ['flow Liverpool centile at the mean = 50', liverpoolCentile(liverpoolMean(250, 50), 250, 50), 50, 1e-3],
  ['flow Liverpool 25th centile age 60 VV 200 = (4.0756-0.4904)^2', liverpoolCentileLine(200, 60, 25), 12.854, 2e-2],
  ['flow generated curve area = 400 mL', selfCurve.m.vv, 400, 0.5],
  ['flow generated Qave = VV / flow time', selfCurve.m.qave, selfCurve.m.vv / selfCurve.m.flowTime, 1e-9],
  ['flow 2-s smoothing: 0.5-s spike of 20 mL/s -> 5 mL/s', Math.max(...spike), 5, 1e-9],
  ['flow ellipsoid 10 x 8 x 6 cm x 0.52 = 249.6 mL', ellipsoidVolume(10, 8, 6, 0.52), 249.6, 1e-9],
  ['flow voiding efficiency 300/(300+100) = 75%', voidingEfficiency(300, 100), 75, 1e-9],
  ['flow EBC age 7 = 240 mL', ebc(7), 240, 0],
  ['flow diary 24-h volume = 2060 mL', selfDiary.v24, 2060, 0],
  ['flow diary NPi = 1060/2060', selfDiary.npi, 0.51456, 1e-4],
  ['flow diary Ni = 1060/380', selfDiary.ni, 2.7895, 1e-3],
  ['flow diary NBCi = 2 - ceil(1.79) = 0', selfDiary.nbci, 0, 0],
  ['flow diary NBCi low capacity = 3 - ceil(0.26) = 2', lowCapDiary.nbci, 2, 0],
  ['flow polyuria 2060 mL / 80 kg = 25.75 mL/kg', selfDiary.perKg, 25.75, 1e-9],
  ['flow child 8 y single PVR 25 mL (11%) is elevated (>20 mL)', childPvr(8, 200, 25, false).elevated ? 1 : 0, 1, 0],
];
