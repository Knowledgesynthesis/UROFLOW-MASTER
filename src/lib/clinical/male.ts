import type { SelfTest } from './types';

/* Male LUTS / BPH / retention / post-prostatectomy math. Values checked in verified-male.md. */

const clamp = (v: number, lo: number, hi: number) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);

/* ───────── IPSS (AUA-SI 7 items + QoL) */
/** Item order: 0 incomplete emptying, 1 frequency, 2 intermittency, 3 urgency, 4 weak stream, 5 straining, 6 nocturia. */
export const IPSS_STORAGE = [1, 3, 6];
export const IPSS_VOIDING = [0, 2, 4, 5];
export type IpssBand = 'none' | 'mild' | 'moderate' | 'severe';
export function ipss(items: number[]) {
  const v = Array.from({ length: 7 }, (_, i) => Math.round(clamp(items[i] ?? 0, 0, 5)));
  const total = v.reduce((a, b) => a + b, 0);
  const storage = IPSS_STORAGE.reduce((a, i) => a + v[i], 0);
  const voiding = IPSS_VOIDING.reduce((a, i) => a + v[i], 0);
  const band: IpssBand = total === 0 ? 'none' : total <= 7 ? 'mild' : total <= 19 ? 'moderate' : 'severe';
  /** storage share of the total, 0-1 (0 when total 0) */
  const storageShare = total ? storage / total : 0;
  return { total, storage, voiding, band, storageShare };
}

/* ───────── Prostate volume and PSA */
/** Ellipsoid (prolate) volume in mL from three diameters in cm: π/6 × L × W × H. */
export function ellipsoidVolume(lengthCm: number, widthCm: number, heightCm: number) {
  const l = clamp(lengthCm, 0, 20), w = clamp(widthCm, 0, 20), h = clamp(heightCm, 0, 20);
  return (Math.PI / 6) * l * w * h;
}
/** PSA density in ng/mL per mL of prostate; 0 when volume is 0. */
export function psaDensity(psa: number, volumeMl: number) {
  const p = clamp(psa, 0, 1000);
  return volumeMl > 0 ? p / volumeMl : 0;
}
/** PSA corrected for a 5-ARI: after 6 months or more of treatment, double the measured value (finasteride label). */
export function psaOn5ari(measured: number, monthsOnDrug: number) {
  const m = clamp(measured, 0, 1000);
  return monthsOnDrug >= 6 ? m * 2 : m;
}
/** Size category used by the AUA 2026 procedure statements. */
export type SizeCat = 'lt30' | '30to80' | '80to150' | 'gt150';
export function sizeCategory(volumeMl: number): SizeCat {
  if (volumeMl < 30) return 'lt30';
  if (volumeMl <= 80) return '30to80';
  if (volumeMl <= 150) return '80to150';
  return 'gt150';
}
/** 5-ARI eligibility per AUA 2026: volume >30 mL and/or PSA >1.5 ng/mL (palpable enlargement also counts clinically). */
export function fiveAriEligible(volumeMl: number, psa: number) {
  return volumeMl > 30 || psa > 1.5;
}

/* ───────── Procedure catalogue (AUA 2026 Part III, as summarized; see verified rows 14-22) */
export interface Proc {
  key: string; name: string; short: string;
  /** suitable volume range in mL (Infinity = no upper bound) */
  min: number; max: number;
  medianLobeOk: boolean;
  ejaculationSparing: boolean;
  /** listed by AUA for high bleeding risk / anticoagulation */
  anticoagOk: boolean;
  anesthesia: 'local' | 'sedation' | 'general/spinal';
  grade: string;
  data: string;
}
export const PROCS: Proc[] = [
  { key: 'tuip', name: 'Transurethral incision of the prostate', short: 'TUIP', min: 0, max: 30, medianLobeOk: false, ejaculationSparing: false, anticoagOk: false, anesthesia: 'general/spinal', grade: 'Clinical Principle (<30 cc, no median lobe)', data: 'EAU: higher reoperation rate than TURP; no TUR syndrome; negligible transfusion risk.' },
  { key: 'turp', name: 'TURP (monopolar or bipolar)', short: 'TURP', min: 30, max: 80, medianLobeOk: true, ejaculationSparing: false, anticoagOk: false, anesthesia: 'general/spinal', grade: 'Strong, Grade A (no size limit in the AUA statement; EAU sends <30 mL to TUIP and >80 mL to enucleation or open surgery)', data: 'Secondary TURP 2.9% at 1 y, 5.8% at 5 y, 7.4% at 8 y (Austria, 20,671 men). Anejaculation 36% in WATER.' },
  { key: 'holep', name: 'Laser enucleation (HoLEP / ThuLEP)', short: 'HoLEP', min: 0, max: Infinity, medianLobeOk: true, ejaculationSparing: false, anticoagOk: true, anesthesia: 'general/spinal', grade: 'Strong, Grade A (any size)', data: 'RCT at 7.6 y: 0 of 14 re-operated after HoLEP vs 3 of 17 after TURP.' },
  { key: 'pvp', name: 'Photoselective vaporization (PVP)', short: 'PVP', min: 0, max: Infinity, medianLobeOk: true, ejaculationSparing: false, anticoagOk: true, anesthesia: 'general/spinal', grade: 'Strong, Grade B (any size)', data: 'AUA lists PVP for high bleeding risk or anticoagulation (Expert Opinion).' },
  { key: 'aqua', name: 'Robotic waterjet treatment (Aquablation)', short: 'Aquablation', min: 30, max: 150, medianLobeOk: true, ejaculationSparing: true, anticoagOk: false, anesthesia: 'general/spinal', grade: 'Moderate, Grade B (30-80 cc); Expert Opinion (80-150 cc)', data: 'WATER: anejaculation 10% vs 36% after TURP; free of retreatment at 5 y 95% (30-80 cc) and 96.3% (80-150 cc).' },
  { key: 'rezum', name: 'Water vapor thermal therapy (Rezum)', short: 'Rezum', min: 30, max: 80, medianLobeOk: true, ejaculationSparing: true, anticoagOk: false, anesthesia: 'local', grade: 'Moderate, Grade B (30-80 cc)', data: 'Sham RCT: surgical retreatment 4.4% at 5 y; no sustained de novo ED; treats median lobes.' },
  { key: 'pul', name: 'Prostatic urethral lift (UroLift)', short: 'PUL', min: 30, max: 80, medianLobeOk: false, ejaculationSparing: true, anticoagOk: false, anesthesia: 'local', grade: 'Moderate, Grade B (30-80 cc, no obstructing median lobe)', data: 'L.I.F.T.: surgical retreatment 13.6% over 5 y; implants are permanent.' },
  { key: 'tipd', name: 'Temporary implanted prostatic device (iTind)', short: 'TIPD', min: 25, max: 75, medianLobeOk: false, ejaculationSparing: true, anticoagOk: false, anesthesia: 'local', grade: 'Expert Opinion (25-75 cc, no obstructing median lobe)', data: 'Device left 5-7 days; sham RCT IPSS -9.25 at 12 mo; no de novo sexual dysfunction.' },
  { key: 'dcb', name: 'Intraprostatic drug-coated balloon (Optilume BPH)', short: 'DCB', min: 20, max: 80, medianLobeOk: false, ejaculationSparing: true, anticoagOk: false, anesthesia: 'sedation', grade: 'Conditional, Grade C (20-80 cc, urethral length 32-55 mm, no obstructing median lobe)', data: 'New statement in AUA 2026.' },
  { key: 'pae', name: 'Prostate artery embolization', short: 'PAE', min: 50, max: Infinity, medianLobeOk: true, ejaculationSparing: true, anticoagOk: true, anesthesia: 'local', grade: 'Conditional, Grade B (≥50 cc, particle embolics)', data: 'Vs TURP at 12 wk: IPSS -9.2 vs -10.8 (non-inferiority not shown), Qmax +5.2 vs +15.3 mL/s, fewer adverse events (36 vs 70).' },
  { key: 'sp', name: 'Simple prostatectomy (open, laparoscopic, robotic)', short: 'Simple P', min: 80, max: Infinity, medianLobeOk: true, ejaculationSparing: false, anticoagOk: false, anesthesia: 'general/spinal', grade: 'Moderate, Grade B (>80 cc)', data: 'Secondary TURP after open prostatectomy 1.0% at 1 y, 3.4% at 8 y.' },
];
export interface PickInput { volume: number; medianLobe: boolean; ejaculation: boolean; anticoag: boolean; avoidGeneral: boolean }
/** Returns each procedure with a fit verdict and the reasons it does not fit. */
export function pickProcedures(inp: PickInput) {
  const v = clamp(inp.volume, 5, 300);
  return PROCS.map((p) => {
    const reasons: string[] = [];
    if (v < p.min || v > p.max) reasons.push(p.max === Infinity ? `needs ≥${p.min} cc` : `fits ${p.min}-${p.max} cc`);
    if (inp.medianLobe && !p.medianLobeOk) reasons.push('not with an obstructing median lobe');
    if (inp.ejaculation && !p.ejaculationSparing) reasons.push('high rate of ejaculatory dysfunction');
    if (inp.anticoag && !p.anticoagOk) reasons.push('not listed for high bleeding risk');
    if (inp.avoidGeneral && p.anesthesia === 'general/spinal') reasons.push('needs spinal or general anaesthesia');
    return { p, fit: reasons.length === 0, reasons };
  });
}

/* ───────── Medical therapy timeline (schematic shapes anchored to label and trial timings) */
export type Arm = 'ab' | 'ari' | 'combo';
/** Relative symptom relief 0-1 at month t: alpha-blocker acts within weeks; 5-ARI builds over about 6 months; combination adds both. */
export function symptomRelief(arm: Arm, month: number) {
  const t = clamp(month, 0, 48);
  const ab = 1 - Math.exp(-t / 0.4);
  const ari = 1 - Math.exp(-t / 2.5);
  if (arm === 'ab') return 0.6 * ab;
  if (arm === 'ari') return 0.55 * ari;
  return Math.min(1, 0.6 * ab + 0.3 * ari);
}
/** PSA as a fraction of baseline: 5-ARI halves it by about 6 months; alpha-blocker leaves it unchanged. */
export function psaFraction(arm: Arm, month: number) {
  const t = clamp(month, 0, 48);
  if (arm === 'ab') return 1;
  return 0.5 + 0.5 * Math.exp(-t / 1.6);
}

/* ───────── Post-obstructive diuresis */
/** Flags POD: >200 mL/h for 2 consecutive hours, or >3000 mL in the first 24 h. firstFlagHour = index of the 2nd high hour. */
export function podStatus(hourly: number[]) {
  const h = hourly.map((x) => clamp(x, 0, 2000));
  let consecutive = 0;
  let firstFlagHour = -1;
  h.forEach((x, i) => {
    consecutive = x > 200 ? consecutive + 1 : 0;
    if (consecutive >= 2 && firstFlagHour < 0) firstFlagHour = i;
  });
  const total = h.slice(0, 24).reduce((a, b) => a + b, 0);
  const flag = firstFlagHour >= 0 || total > 3000;
  return { flag, firstFlagHour, total };
}
/** IV replacement when oral intake is not possible (Halbgewachs 2015): 75% of the previous hour's output, as 0.45% saline. */
export const replaceNextHour = (prevHourMl: number) => 0.75 * clamp(prevHourMl, 0, 2000);

/* ───────── Chronic urinary retention (AUA white paper) */
export interface CurInput { pvr1: number; pvr2: number; months: number; hydro: boolean; ckd3: boolean; recurrentUti: boolean; stones: boolean; bother: boolean; recentCath: boolean }
export function classifyCur(c: CurInput) {
  const both = c.pvr1 > 300 && c.pvr2 > 300;
  const meets = both && c.months >= 6;
  const highRisk = c.hydro || c.ckd3 || c.recurrentUti || c.stones;
  const symptomatic = c.bother || c.recentCath;
  return { meets, both, highRisk, symptomatic };
}

/* ───────── Post-prostatectomy incontinence severity */
export type PadBand = 'dry' | 'mild' | 'moderate' | 'severe';
export const PAD_BANDS: PadBand[] = ['dry', 'mild', 'moderate', 'severe'];
/** 24-h pad weight bands used in sling series: <100 g mild, 100-400 g moderate, >400 g severe; ≤4 g treated as dry. */
export function padWeightBand(grams: number): PadBand {
  const g = clamp(grams, 0, 3000);
  if (g <= 4) return 'dry';
  if (g < 100) return 'mild';
  if (g <= 400) return 'moderate';
  return 'severe';
}
/** AUA IPT pads/day: mild 1-2, moderate 2-4 (3-4 here to avoid the overlap), severe 5 or more. */
export function padCountBand(pads: number): PadBand {
  const p = Math.round(clamp(pads, 0, 20));
  if (p <= 0) return 'dry';
  if (p <= 2) return 'mild';
  if (p <= 4) return 'moderate';
  return 'severe';
}
/** Sling 1-year success by pad weight band, as cited in a 2023 review (86 / 83 / 40%); 0 for dry. */
export function slingSuccess(band: PadBand) {
  return band === 'severe' ? 40 : band === 'moderate' ? 83 : band === 'mild' ? 86 : 0;
}

export const TESTS: SelfTest[] = [
  ['IPSS total, all items 3', ipss([3, 3, 3, 3, 3, 3, 3]).total, 21, 0],
  ['IPSS storage subscore (frequency 4, urgency 3, nocturia 2)', ipss([1, 4, 0, 3, 1, 0, 2]).storage, 9, 0],
  ['IPSS voiding subscore (1 + 0 + 1 + 0)', ipss([1, 4, 0, 3, 1, 0, 2]).voiding, 2, 0],
  ['Ellipsoid 4 x 5 x 4.5 cm = 47.1 mL', ellipsoidVolume(4, 5, 4.5), 47.12, 0.01],
  ['PSA density 3.0 / 47.12 = 0.064', psaDensity(3.0, ellipsoidVolume(4, 5, 4.5)), 0.0637, 0.0005],
  ['PSA 1.1 on finasteride 12 mo, doubled = 2.2', psaOn5ari(1.1, 12), 2.2, 1e-9],
  ['PSA on 5-ARI for 3 mo is not doubled', psaOn5ari(1.1, 3), 1.1, 1e-9],
  ['Pad weight 250 g = moderate (index 2)', PAD_BANDS.indexOf(padWeightBand(250)), 2, 0],
  ['POD flagged at the 2nd consecutive hour >200 mL (index 3)', podStatus([250, 180, 260, 240]).firstFlagHour, 3, 0],
  ['IV replacement 75% of 400 mL = 300 mL', replaceNextHour(400), 300, 1e-9],
];
