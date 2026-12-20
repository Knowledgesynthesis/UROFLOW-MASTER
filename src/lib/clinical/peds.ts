import type { SelfTest } from './types';

/* Pediatric LUT math. Sources: ICCS terminology (Austin 2016), ICCS enuresis (Neveus 2020),
   UTD classification (Nguyen 2014), Rome IV pediatric criteria, DDAVP and VESIcare LS labels. */

const fin = (v: number, d = 0) => (Number.isFinite(v) ? v : d);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, fin(v, lo)));

/* ───────────── Expected bladder capacity */

/** ICCS expected bladder capacity, mL: 30 x (age in years + 1). Formula is valid 4-12 y (390 mL at 12 y). */
export function ebc(ageY: number): number {
  return 30 * (clamp(ageY, 0, 18) + 1);
}
export const ebcValid = (ageY: number) => ageY >= 4 && ageY <= 12;

/** Volume as percent of EBC for age. */
export function pctEbc(volMl: number, ageY: number): number {
  const e = ebc(ageY);
  return e > 0 ? (Math.max(0, fin(volMl)) / e) * 100 : 0;
}

/** Newer nocturnal polyuria cut-off quoted by ICCS 2016: 20 x (age + 9) mL. */
export const npAlt = (ageY: number) => 20 * (clamp(ageY, 0, 18) + 9);

export type DiaryPattern = 'normal' | 'small' | 'np' | 'both';
export interface DiaryResult {
  ebc: number; mvvPct: number; nupPct: number;
  small: boolean; large: boolean; np: boolean; pattern: DiaryPattern;
}
/** Classify a frequency-volume chart: MVV (largest daytime void; first morning void excluded) and nocturnal urine production (diaper weight + first morning void). */
export function diary(ageY: number, mvv: number, nup: number): DiaryResult {
  const e = ebc(ageY);
  const mvvPct = pctEbc(mvv, ageY);
  const nupPct = pctEbc(nup, ageY);
  const small = mvvPct < 65;
  const large = mvvPct > 150;
  const np = nupPct > 130;
  const pattern: DiaryPattern = small && np ? 'both' : small ? 'small' : np ? 'np' : 'normal';
  return { ebc: e, mvvPct, nupPct, small, large, np, pattern };
}

/* ───────────── PVR in children (ICCS 2016) */

export interface PvrResult { bc: number; pct: number; limitMl: number; limitPct: number; elevated: boolean; band: '4-6 y' | '7-12 y' | 'outside 4-12 y' }
/** Bladder capacity = voided volume + PVR. Thresholds differ for a single vs a repeated measurement. */
export function pvrCheck(ageY: number, vv: number, pvr: number, repeated: boolean): PvrResult {
  const v = Math.max(0, fin(vv));
  const r = Math.max(0, fin(pvr));
  const bc = v + r;
  const pct = bc > 0 ? (r / bc) * 100 : 0;
  const young = ageY < 7;
  const limitMl = young ? (repeated ? 20 : 30) : (repeated ? 10 : 20);
  const limitPct = young ? (repeated ? 10 : 21) : (repeated ? 6 : 15);
  const band = ageY < 4 || ageY > 12 ? 'outside 4-12 y' : young ? '4-6 y' : '7-12 y';
  return { bc, pct, limitMl, limitPct, elevated: r > limitMl || pct > limitPct, band };
}

/** ICCS: a flow curve is interpretable only if voided volume >= 50% EBC. */
export const flowValid = (vv: number, ageY: number) => pctEbc(vv, ageY) >= 50;
/** ICCS rule of thumb: if Qmax^2 [(mL/s)^2] >= voided volume (mL), Qmax is probably normal. */
export const qmaxSquareOk = (qmax: number, vv: number) => fin(qmax) ** 2 >= fin(vv);

/* ───────────── Pediatric uroflow curve shapes with pelvic-floor EMG */

export type FlowShape = 'bell' | 'tower' | 'staccato' | 'interrupted' | 'plateau';
export interface FlowSim { pts: [number, number][]; emg: [number, number][]; qmax: number; vv: number; tq: number; dur: number }

/** Deterministic teaching curves (time s, flow mL/s) scaled to a target voided volume; EMG is relative activity 0-1. */
export function flowCurve(shape: FlowShape, vvTarget: number): FlowSim {
  const vv0 = clamp(vvTarget, 30, 600);
  const dur = { bell: 18, tower: 8, staccato: 26, interrupted: 34, plateau: 45 }[shape];
  const n = 240;
  const raw: [number, number][] = [];
  const emg: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * (dur + 4);
    const u = t / dur;
    let q = 0;
    let e = 0.06;
    if (u <= 1) {
      if (shape === 'bell') q = Math.sin(Math.PI * u) ** 1.6;
      if (shape === 'tower') q = Math.sin(Math.PI * u) ** 3;
      if (shape === 'staccato') {
        const env = Math.sin(Math.PI * u) ** 0.8;
        const ripple = 0.55 + 0.45 * Math.cos(2 * Math.PI * 4.5 * u);
        q = env * ripple;
        e = 0.2 + 0.7 * (1 - ripple);
      }
      if (shape === 'interrupted') {
        const seg = [[0, 0.27], [0.37, 0.62], [0.72, 1]];
        const s = seg.find(([a, b]) => u >= a && u <= b);
        q = s ? Math.sin(Math.PI * ((u - s[0]) / (s[1] - s[0]))) ** 1.4 : 0;
        e = s ? 0.1 : 0.35;
      }
      if (shape === 'plateau') q = Math.min(1, u / 0.12, (1 - u) / 0.12);
    }
    raw.push([t, Math.max(0, q)]);
    emg.push([t, Math.min(1, e)]);
  }
  let area = 0;
  for (let i = 1; i < raw.length; i++) area += ((raw[i][1] + raw[i - 1][1]) / 2) * (raw[i][0] - raw[i - 1][0]);
  const k = area > 0 ? vv0 / area : 0;
  const pts = raw.map(([t, q]) => [t, q * k] as [number, number]);
  const qmax = pts.reduce((m, p) => Math.max(m, p[1]), 0);
  const tq = pts.find((p) => p[1] >= qmax - 1e-9)?.[0] ?? 0;
  return { pts, emg, qmax, vv: vv0, tq, dur };
}

/* ───────────── Rome IV functional constipation (pediatric) */

export const ROME_OLD = [
  { id: 'freq', l: '<=2 defecations in the toilet per week' },
  { id: 'fi', l: '>=1 episode of fecal incontinence per week' },
  { id: 'ret', l: 'Retentive posturing or excessive volitional stool retention' },
  { id: 'pain', l: 'Painful or hard bowel movements' },
  { id: 'mass', l: 'Large fecal mass in the rectum' },
  { id: 'big', l: 'Large-diameter stools that can obstruct the toilet' },
] as const;
export const ROME_YOUNG = [
  { id: 'freq', l: '<=2 defecations per week' },
  { id: 'ret', l: 'Excessive stool retention' },
  { id: 'pain', l: 'Painful or hard bowel movements' },
  { id: 'big', l: 'Large-diameter stools' },
  { id: 'mass', l: 'Large fecal mass in the rectum' },
] as const;
export const ROME_YOUNG_TT = [
  { id: 'fi', l: '>=1 episode of incontinence per week (toilet-trained only)' },
  { id: 'obst', l: 'Large-diameter stools that may obstruct the toilet (toilet-trained only)' },
] as const;

export interface RomeIn { ageY: number; toiletTrained: boolean; items: string[]; weeks: number; explained: boolean }
export interface RomeOut { met: boolean; count: number; allowed: number; durationOk: boolean; set: string; reasons: string[] }
/** Rome IV: >=2 items for >=1 month (and, at developmental age >=4 y, at least weekly), not fully explained by another condition. */
export function romeIV(x: RomeIn): RomeOut {
  const old = x.ageY >= 4;
  const allowed: string[] = old ? ROME_OLD.map((i) => i.id) : [...ROME_YOUNG.map((i) => i.id), ...(x.toiletTrained ? ROME_YOUNG_TT.map((i) => i.id) : [])];
  const count = new Set(x.items.filter((i) => allowed.includes(i))).size;
  const durationOk = fin(x.weeks) >= 4;
  const reasons = [
    `${count} of ${allowed.length} criteria present (2 needed)`,
    durationOk ? 'Duration at least 1 month' : 'Duration under 1 month',
  ];
  if (x.explained) reasons.push('Symptoms fully explained by another condition: Rome IV excludes this');
  return { met: count >= 2 && durationOk && !x.explained, count, allowed: allowed.length, durationOk, set: old ? 'Developmental age 4 y or older' : 'Infant or toddler under 4 y', reasons };
}

/* ───────────── Desmopressin dose bands (ICCS 2020; US DDAVP tablet label) */

export type DesmoForm = 'tablet' | 'melt';
/** step 0 = starting dose, 1 = upper ICCS dose, 2 = US tablet label ceiling (tablet only). Returns mcg. */
export function desmoDose(form: DesmoForm, step: number): number {
  const s = Math.round(clamp(step, 0, 2));
  if (form === 'melt') return s === 0 ? 120 : 240;
  return [200, 400, 600][s];
}

/* ───────────── UTD classification (Nguyen 2014) */

export type Calyx = 'none' | 'central' | 'peripheral';
export interface UtdIn {
  phase: 'antenatal' | 'postnatal'; ga: number; apd: number; calyx: Calyx;
  parenchyma: boolean; ureter: boolean; bladder: boolean; oligo: boolean;
}
export type UtdCat = 'Normal' | 'A1' | 'A2-3' | 'P1' | 'P2' | 'P3' | 'Too early';
export interface UtdOut { cat: UtdCat; risk: string; reasons: string[]; plan: string[] }

/** Numeric code for self-tests: Normal 0, A1 1, A2-3 2, P1 11, P2 12, P3 13, Too early -1. */
export const utdCode = (c: UtdCat) => ({ Normal: 0, A1: 1, 'A2-3': 2, P1: 11, P2: 12, P3: 13, 'Too early': -1 })[c];

export function utd(x: UtdIn): UtdOut {
  const apd = Math.max(0, fin(x.apd));
  const r: string[] = [];
  if (x.phase === 'antenatal') {
    const ga = fin(x.ga, 20);
    if (ga < 16) return { cat: 'Too early', risk: 'Not classifiable', reasons: ['Antenatal UTD thresholds start at 16 weeks'], plan: ['Rescan from 16 weeks'] };
    const late = ga >= 28;
    const lo = late ? 7 : 4;
    const hi = late ? 10 : 7;
    const win = late ? '>=28 weeks' : '16-27 weeks';
    const flags: string[] = [];
    if (apd >= hi) flags.push(`APRPD ${apd} mm, at or above ${hi} mm at ${win}`);
    if (x.calyx === 'peripheral') flags.push('Peripheral calyceal dilation');
    if (x.parenchyma) flags.push('Abnormal parenchymal thickness or appearance');
    if (x.ureter) flags.push('Dilated ureter');
    if (x.bladder) flags.push('Abnormal bladder');
    if (x.oligo) flags.push('Unexplained oligohydramnios (suspected urinary cause)');
    if (flags.length) {
      return {
        cat: 'A2-3', risk: 'Increased risk', reasons: flags,
        plan: ['Repeat US in 4-6 weeks', 'Postnatal US after 48 h and before 1 month (sooner if PUV or bilateral disease suspected)', 'Prenatal pediatric urology or nephrology consultation if surgery or renal compromise is a real risk'],
      };
    }
    if (apd >= lo || x.calyx === 'central') {
      if (apd >= lo) r.push(`APRPD ${apd} mm, in the ${lo} to <${hi} mm band at ${win}`);
      if (x.calyx === 'central') r.push('Central calyceal dilation only');
      return { cat: 'A1', risk: 'Low risk', reasons: r, plan: ['Repeat prenatal US at 32 weeks or later', 'If dilation persists: 2 postnatal US (after 48 h and before 1 month, then 1-6 months later)'] };
    }
    return { cat: 'Normal', risk: 'Normal', reasons: [`APRPD ${apd} mm, below ${lo} mm, and no other finding`], plan: ['No UTD follow-up'] };
  }
  if (x.parenchyma || x.bladder) {
    if (x.parenchyma) r.push('Abnormal parenchyma (thinning, echogenicity or lost corticomedullary differentiation)');
    if (x.bladder) r.push('Abnormal bladder (wall thickening, ureterocele or dilated posterior urethra)');
    return { cat: 'P3', risk: 'High risk', reasons: r, plan: ['US within 1 month', 'VCUG recommended', 'Prophylactic antibiotics recommended', 'Functional scan (MAG3 or DMSA) at clinician discretion'] };
  }
  if (apd >= 15 || x.calyx === 'peripheral' || x.ureter) {
    if (apd >= 15) r.push(`APRPD ${apd} mm, at or above 15 mm`);
    if (x.calyx === 'peripheral') r.push('Peripheral calyceal dilation');
    if (x.ureter) r.push('Dilated ureter');
    return { cat: 'P2', risk: 'Intermediate risk', reasons: r, plan: ['US in 1-3 months', 'VCUG, antibiotics and functional scan at clinician discretion'] };
  }
  if (apd >= 10 || x.calyx === 'central') {
    if (apd >= 10) r.push(`APRPD ${apd} mm, in the 10 to <15 mm band`);
    if (x.calyx === 'central') r.push('Central calyceal dilation');
    return { cat: 'P1', risk: 'Low risk', reasons: r, plan: ['US in 1-6 months', 'VCUG and antibiotics at clinician discretion'] };
  }
  return { cat: 'Normal', risk: 'Normal', reasons: [`APRPD ${apd} mm, below 10 mm; calyces, parenchyma, ureter and bladder normal`], plan: ['No UTD follow-up'] };
}

/* ───────────── Solifenacin oral suspension 1 mg/mL (VESIcare LS), mg once daily by weight */
export function solifenacinBand(kg: number): { start: number; max: number } | null {
  const w = fin(kg);
  if (w < 9) return null;
  if (w <= 15) return { start: 2, max: 4 };
  if (w <= 30) return { start: 3, max: 5 };
  if (w <= 45) return { start: 3, max: 6 };
  if (w <= 60) return { start: 4, max: 8 };
  return { start: 5, max: 10 };
}

/* ───────────── Hand-worked checks */
const base: UtdIn = { phase: 'postnatal', ga: 30, apd: 0, calyx: 'none', parenchyma: false, ureter: false, bladder: false, oligo: false };
const bellArea = (() => {
  const s = flowCurve('bell', 200);
  let a = 0;
  for (let i = 1; i < s.pts.length; i++) a += ((s.pts[i][1] + s.pts[i - 1][1]) / 2) * (s.pts[i][0] - s.pts[i - 1][0]);
  return a;
})();

export const TESTS: SelfTest[] = [
  ['EBC 7 y = 240 mL', ebc(7), 240, 0],
  ['EBC 12 y = 390 mL', ebc(12), 390, 0],
  ['MVV 120 mL at 9 y = 40% EBC', pctEbc(120, 9), 40, 0.01],
  ['Night output 420 mL at 8 y = 155.6% EBC', pctEbc(420, 8), 155.56, 0.01],
  ['Diary 8 y, MVV 150, night 420: small capacity and NP (1)', diary(8, 150, 420).pattern === 'both' ? 1 : 0, 1, 0],
  ['Alternative NP cut-off at 10 y = 380 mL', npAlt(10), 380, 0],
  ['PVR 5 y, VV 100 + PVR 25 single: 20% BC, not elevated (0)', pvrCheck(5, 100, 25, false).elevated ? 1 : 0, 0, 0],
  ['PVR 9 y, VV 150 + PVR 30 single: elevated (1)', pvrCheck(9, 150, 30, false).elevated ? 1 : 0, 1, 0],
  ['Qmax 15 mL/s, VV 200 mL: square rule met (1)', qmaxSquareOk(15, 200) ? 1 : 0, 1, 0],
  ['Flow at 6 y, VV 100 mL = 47.6% EBC: invalid (0)', flowValid(100, 6) ? 1 : 0, 0, 0],
  ['Bell curve area scales to 200 mL', bellArea, 200, 0.5],
  ['UTD antenatal 22 wk APRPD 5 mm = A1', utdCode(utd({ ...base, phase: 'antenatal', ga: 22, apd: 5 }).cat), 1, 0],
  ['UTD antenatal 30 wk APRPD 12 mm = A2-3', utdCode(utd({ ...base, phase: 'antenatal', ga: 30, apd: 12 }).cat), 2, 0],
  ['UTD antenatal 30 wk APRPD 8 mm + oligohydramnios = A2-3', utdCode(utd({ ...base, phase: 'antenatal', ga: 30, apd: 8, oligo: true }).cat), 2, 0],
  ['UTD postnatal APRPD 12 mm, central calyces = P1', utdCode(utd({ ...base, apd: 12, calyx: 'central' }).cat), 11, 0],
  ['UTD postnatal APRPD 8 mm, peripheral calyces = P2', utdCode(utd({ ...base, apd: 8, calyx: 'peripheral' }).cat), 12, 0],
  ['UTD postnatal APRPD 18 mm + thin parenchyma = P3', utdCode(utd({ ...base, apd: 18, parenchyma: true }).cat), 13, 0],
  ['UTD postnatal APRPD 6 mm, nothing else = Normal', utdCode(utd({ ...base, apd: 6 }).cat), 0, 0],
  ['Rome IV 6 y, hard BM + retention 8 wk: met (1)', romeIV({ ageY: 6, toiletTrained: true, items: ['pain', 'ret'], weeks: 8, explained: false }).met ? 1 : 0, 1, 0],
  ['Rome IV 6 y, one item: not met (0)', romeIV({ ageY: 6, toiletTrained: true, items: ['pain'], weeks: 8, explained: false }).met ? 1 : 0, 0, 0],
  ['Rome IV 2 y not toilet-trained: incontinence item not counted (count 1)', romeIV({ ageY: 2, toiletTrained: false, items: ['fi', 'pain'], weeks: 6, explained: false }).count, 1, 0],
  ['Rome IV 6 y, 2 items for 3 weeks: not met (0)', romeIV({ ageY: 6, toiletTrained: true, items: ['pain', 'mass'], weeks: 3, explained: false }).met ? 1 : 0, 0, 0],
  ['Desmopressin tablet start 200 mcg', desmoDose('tablet', 0), 200, 0],
  ['Desmopressin melt upper dose 240 mcg', desmoDose('melt', 1), 240, 0],
  ['Desmopressin tablet US label ceiling 600 mcg', desmoDose('tablet', 2), 600, 0],
  ['Solifenacin suspension 20 kg start 3 mg', solifenacinBand(20)?.start ?? -1, 3, 0],
];
