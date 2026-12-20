import type { SelfTest } from './types';

/* Neuro-urology math and models. Values checked in /mnt/project-files/uroflow-work/verified-neuro.md. */

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));

/* ───────────────────────── Lesion site -> predicted lower urinary tract pattern */

export type Site = 'cortex' | 'basal' | 'pons' | 'cervical' | 'upperThoracic' | 'lowerThoracic' | 'conus' | 'cauda' | 'peripheral';
export type Detrusor = 'NDO' | 'normal' | 'acontractile' | 'DU';
export type Sphincter = 'synergic' | 'DSD' | 'weak' | 'non-relaxing';

export interface Pattern {
  group: 'suprapontine' | 'suprasacral' | 'sacral' | 'infrasacral';
  detrusor: Detrusor;
  sphincter: Sphincter;
  sensation: 'preserved' | 'reduced' | 'absent';
  pvr: 'low' | 'raised' | 'retention';
  compliance: 'normal' | 'may fall';
  pressure: 'low' | 'high';
  adRisk: boolean;
}

const SPINAL: Site[] = ['pons', 'cervical', 'upperThoracic', 'lowerThoracic'];

/** Textbook pattern by lesion site (EAU 2026 Figure 1, ICS ANLUTD 2018). Spinal shock overrides cord sites. */
export function patternOf(site: Site, shock = false): Pattern {
  const ad = site === 'cervical' || site === 'upperThoracic';
  if (shock && (SPINAL.includes(site) || site === 'conus')) {
    return { group: site === 'conus' ? 'sacral' : 'suprasacral', detrusor: 'acontractile', sphincter: 'weak', sensation: 'absent', pvr: 'retention', compliance: 'normal', pressure: 'low', adRisk: ad };
  }
  switch (site) {
    case 'cortex':
    case 'basal':
      return { group: 'suprapontine', detrusor: 'NDO', sphincter: 'synergic', sensation: 'preserved', pvr: 'low', compliance: 'normal', pressure: 'low', adRisk: false };
    case 'pons':
    case 'cervical':
    case 'upperThoracic':
    case 'lowerThoracic':
      return { group: 'suprasacral', detrusor: 'NDO', sphincter: 'DSD', sensation: 'reduced', pvr: 'raised', compliance: 'normal', pressure: 'high', adRisk: ad };
    case 'conus':
      return { group: 'sacral', detrusor: 'acontractile', sphincter: 'weak', sensation: 'absent', pvr: 'retention', compliance: 'may fall', pressure: 'low', adRisk: false };
    case 'cauda':
      return { group: 'infrasacral', detrusor: 'acontractile', sphincter: 'weak', sensation: 'reduced', pvr: 'retention', compliance: 'may fall', pressure: 'low', adRisk: false };
    case 'peripheral':
    default:
      return { group: 'infrasacral', detrusor: 'DU', sphincter: 'synergic', sensation: 'reduced', pvr: 'raised', compliance: 'normal', pressure: 'low', adRisk: false };
  }
}

/* ───────────────────────── Mini urodynamic trace generator */

export interface MiniSample { t: number; vol: number; pdet: number; flow: number; emg: number }
export interface MiniTrace { samples: MiniSample[]; fillEnd: number; end: number; cap: number; leaks: number[] }

/**
 * Schematic filling + voiding trace for a pattern.
 * Fills at `rate` mL/s to `cap` mL; compliance C (mL/cmH2O) sets the passive pressure rise.
 * NDO: phasic contractions from 40% of capacity (leak marks when the sphincter is synergic).
 * DSD: EMG bursts with the contractions and interrupted flow. Acontractile: no pressure rise and no flow on the voiding attempt.
 */
export function miniTrace(p: Pattern, cap = 400, compliance = 40, rate = 0.5): MiniTrace {
  const capS = clamp(cap, 100, 800);
  const C = clamp(compliance, 2, 200);
  const r = clamp(rate, 0.1, 2);
  const fillEnd = Math.round(capS / r);
  const voidLen = 70;
  const end = fillEnd + voidLen;
  const step = Math.max(2, Math.round(end / 220));
  const samples: MiniSample[] = [];
  const leaks: number[] = [];
  const ndo = p.detrusor === 'NDO';
  const contractile = p.detrusor !== 'acontractile';
  const peakVoid = p.detrusor === 'DU' ? 15 : p.sphincter === 'DSD' ? 70 : 38;
  const waveStart = fillEnd * 0.4;
  const period = Math.max(40, fillEnd / 5);
  const waveAmp = p.sphincter === 'DSD' ? 45 : 25;
  for (let t = 0; t <= end; t += step) {
    const vol = Math.min(capS, t * r);
    let pdet = 2 + vol / C;
    let emg = 0.06 * Math.sin(t * 2.7);
    let flow = 0;
    if (t < fillEnd) {
      if (ndo && t > waveStart) {
        const ph = ((t - waveStart) % period) / period;
        const w = ph < 0.35 ? Math.sin((ph / 0.35) * Math.PI) : 0;
        pdet += waveAmp * w;
        if (p.sphincter === 'DSD' && w > 0.2) emg += 0.45 * w * (0.6 + 0.4 * Math.sin(t * 1.9));
        const k = Math.round(waveStart + Math.floor((t - waveStart) / period) * period + period * 0.175);
        if (p.sphincter !== 'DSD' && w > 0.8 && !leaks.includes(k)) leaks.push(k);
      }
    } else if (contractile) {
      const v = (t - fillEnd) / voidLen;
      const env = Math.sin(Math.min(1, v) * Math.PI);
      pdet += peakVoid * env;
      if (p.sphincter === 'DSD') {
        const burst = Math.max(0, Math.sin(t * 0.45));
        emg += 0.55 * burst * env;
        flow = Math.max(0, env * 9 * (1 - burst));
      } else if (p.sphincter === 'non-relaxing') {
        emg += 0.3 * env;
        flow = env * 5;
      } else {
        emg = 0.03 * Math.sin(t * 2.7);
        flow = env * (p.detrusor === 'DU' ? 6 : 18);
      }
    }
    samples.push({ t, vol, pdet: Math.round(pdet * 10) / 10, flow: Math.round(flow * 10) / 10, emg });
  }
  return { samples, fillEnd, end, cap: capS, leaks };
}

/* ───────────────────────── AUA/SUFU 2021 NLUTD risk stratification (Table 3, Statements 1-6, 13-15) */

export type Risk = 'low' | 'moderate' | 'high' | 'unknown';
export interface RiskInput {
  lesion: 'suprapontine' | 'spinal' | 'peripheral';
  /** renal function and upper-tract imaging done */
  assessed: boolean;
  renalAbnormal: boolean;
  /** hydronephrosis, new scarring, parenchymal loss, staghorn or large stone burden */
  imagingAbnormal: boolean;
  /** voiding patients: PVR elevated (the AUA sets no number) */
  pvrHigh: boolean;
  /** multichannel urodynamics done */
  uds: boolean;
  poorCompliance: boolean;
  vur: boolean;
  highPressureDoDsd: boolean;
  retentionOrDoIncomplete: boolean;
}
export interface RiskOut { risk: Risk; reasons: string[]; plan: string[] }

export const PLAN: Record<Risk, string[]> = {
  low: ['No routine upper-tract imaging, renal function or multichannel urodynamics, at baseline or in surveillance (Statements 5, 13)', 'Teach the warning signs; re-evaluate and re-stratify with new symptoms, complications or renal decline (Statements 12, 16)'],
  unknown: ['Obtain upper-tract imaging, renal function and multichannel urodynamics (Statement 6)', 'Monitor blood pressure during urodynamics if the lesion is at or above T6 (Statement 9)', 'Then re-stratify into low, moderate or high risk'],
  moderate: ['Annual focused history, examination and symptom review', 'Annual renal function', 'Upper-tract imaging every 1-2 years (Statement 14)', 'Multichannel urodynamics may be repeated with a change in status (Statement 17)'],
  high: ['Annual focused history, examination and symptom review', 'Annual renal function', 'Annual upper-tract imaging', 'Multichannel urodynamics, with or without fluoroscopy, repeated when clinically indicated (Statement 15)', 'Treat to lower storage pressure and protect the kidneys'],
};

export function auaRisk(i: RiskInput): RiskOut {
  const reasons: string[] = [];
  if (i.assessed && i.renalAbnormal) reasons.push('Abnormal or unstable renal function');
  if (i.assessed && i.imagingAbnormal) reasons.push('Upper-tract imaging: hydronephrosis, new scarring, parenchymal loss or large stone burden');
  if (i.uds && i.poorCompliance) reasons.push('Urodynamics: poor compliance');
  if (i.uds && i.vur) reasons.push('Urodynamics: vesicoureteral reflux');
  if (i.uds && i.highPressureDoDsd) reasons.push('Urodynamics: high storage pressure with DO and DSD');
  if (reasons.length) return { risk: 'high', reasons, plan: PLAN.high };
  const needsWork = i.lesion === 'spinal' || i.pvrHigh;
  if (needsWork && (!i.assessed || !i.uds)) {
    const why = i.lesion === 'spinal' ? 'Suprasacral spinal lesion (SCI, MS, transverse myelitis, spina bifida): DO and DSD are common and not predictable from the history' : 'Elevated PVR in a voiding patient';
    return { risk: 'unknown', reasons: [why, !i.assessed ? 'Renal function and upper-tract imaging not yet done' : 'Multichannel urodynamics not yet done'], plan: PLAN.unknown };
  }
  const mod: string[] = [];
  if (i.pvrHigh) mod.push('Elevated PVR with normal renal function and imaging');
  if (i.uds && i.retentionOrDoIncomplete) mod.push('Urodynamics: neurogenic retention or DO with incomplete emptying');
  if (mod.length) return { risk: 'moderate', reasons: mod, plan: PLAN.moderate };
  const low = [i.lesion === 'suprapontine' ? 'Suprapontine lesion (stroke, PD, dementia, NPH) with low PVR' : 'Low PVR with normal renal function and imaging'];
  if (i.uds) low.push('Synergic voiding on urodynamics');
  return { risk: 'low', reasons: low, plan: PLAN.low };
}

/* ───────────────────────── Storage pressure model (upper-tract risk) */

/** Detrusor pressure at volume V for a linear compliance model: Pdet = P0 + V / C. */
export function pdetAt(vol: number, p0: number, C: number) {
  return clamp(p0, -10, 100) + clamp(vol, 0, 2000) / clamp(C, 0.5, 500);
}
/** Volume at which Pdet reaches `limit` (default 40 cmH2O): the pressure-safe capacity. */
export function volAtPressure(p0: number, C: number, limit = 40) {
  const p = clamp(p0, -10, 100);
  if (p >= limit) return 0;
  return (limit - p) * clamp(C, 0.5, 500);
}
/** Compliance = dV / dPdet, NaN when either is not positive. */
export function compliance(dV: number, dP: number) {
  if (!(dP > 0) || !(dV > 0)) return NaN;
  return dV / dP;
}

export interface UtInput { endP: number; leak: boolean; C: number; dsd: boolean; vur: boolean; hydro: boolean; febUti: boolean; renal: boolean; child: boolean }
export interface UtOut { tone: 'ok' | 'warn' | 'stop'; title: string; reasons: { text: string; weight: 'high' | 'mod' }[] }
export function upperTractRisk(i: UtInput): UtOut {
  const reasons: UtOut['reasons'] = [];
  const C = Number.isFinite(i.C) ? i.C : 0;
  const hiP = i.endP >= 40;
  if (i.leak && i.endP > 40) reasons.push({ text: `Detrusor leak point pressure ${Math.round(i.endP)} cmH2O, above 40: McGuire's line (myelodysplasia: 68% VUR, 81% ureteral dilatation)`, weight: 'high' });
  else if (hiP) reasons.push({ text: `End-filling pressure ${Math.round(i.endP)} cmH2O: storage at or above 40 cmH2O (UMPIRE high risk with poor compliance)`, weight: 'high' });
  if (C < 10) reasons.push({ text: `Compliance ${C.toFixed(1)} mL/cmH2O: below 10 (ICS low, neurogenic) and below the 12.5 the AUA notes`, weight: 'high' });
  else if (C < 12.5) reasons.push({ text: `Compliance ${C.toFixed(1)} mL/cmH2O: below the 12.5 the AUA notes as suggested abnormal`, weight: 'mod' });
  if (i.vur) reasons.push({ text: 'Vesicoureteral reflux on video-urodynamics', weight: 'high' });
  if (i.hydro) reasons.push({ text: 'Hydronephrosis or new renal scarring on imaging', weight: 'high' });
  if (i.renal) reasons.push({ text: 'Abnormal or falling renal function', weight: 'high' });
  if (i.dsd) reasons.push({ text: hiP || C < 12.5 ? 'DSD with high storage pressure: the AUA high-risk combination' : 'DSD: raises voiding pressure; watch storage pressure closely', weight: hiP || C < 12.5 ? 'high' : 'mod' });
  if (i.febUti) reasons.push({ text: 'Recurrent febrile UTI: image the upper tracts; cystoscopy, and urodynamics if those are unremarkable', weight: 'mod' });
  if (reasons.some((r) => r.weight === 'high')) return { tone: 'stop', title: 'High risk to the upper tracts', reasons };
  if (reasons.length) return { tone: 'warn', title: 'Watch closely', reasons };
  return { tone: 'ok', title: 'No high-risk feature on these inputs', reasons: [{ text: `End-filling pressure ${Math.round(i.endP)} cmH2O and compliance ${C.toFixed(1)} mL/cmH2O${i.child ? '; no normal compliance value is defined for children' : ''}`, weight: 'mod' }] };
}

/* ───────────────────────── Intermittent catheterisation planner */

/** ICCS expected bladder capacity, mL (formula valid 4-12 years; capped at 12 y = 390 mL). */
export const ebc = (age: number) => 30 * (clamp(age, 0, 12) + 1);

export interface CicIn { output: number; nightFrac: number; safeCap: number; waking: number; age?: number }
export interface CicOut { target: number; ceiling: number; dayCaths: number; nightCaths: number; total: number; interval: number; dayVol: number; nightVol: number; warnings: string[] }
/**
 * Volume per catheterisation = the lower of the pressure-safe capacity and 500 mL in adults (EAU: should not exceed 400-500 mL)
 * or expected bladder capacity in children. Day catheterisations include the bedtime one; the morning one drains the night.
 */
export function cicPlan(i: CicIn): CicOut {
  const output = clamp(i.output, 200, 6000);
  const frac = clamp(i.nightFrac, 0, 0.8);
  const waking = clamp(i.waking, 8, 20);
  const child = i.age !== undefined && i.age < 13;
  const ceiling = child ? ebc(i.age ?? 0) : 500;
  const safe = clamp(i.safeCap, 50, 1000);
  const target = Math.min(safe, ceiling);
  const night = output * frac;
  const day = output - night;
  const dayCaths = Math.max(1, Math.ceil(day / target));
  const nightCaths = Math.max(0, Math.ceil(night / target) - 1);
  const total = dayCaths + 1 + nightCaths;
  const interval = waking / dayCaths;
  const warnings: string[] = [];
  if (safe < ceiling) warnings.push(`The pressure-safe capacity (${Math.round(safe)} mL) sets the limit, below the ${child ? 'expected bladder capacity' : '500 mL ceiling'}.`);
  if (total > 8) warnings.push(`${total} catheterisations a day is a heavy burden: lower storage pressure (drugs, botulinum toxin, augmentation) or reduce output.`);
  if (total < 4 && !child) warnings.push('Fewer than 4 a day: check that the diary output is complete; the average is 4-6 a day.');
  if (nightCaths > 0) warnings.push(`Night output ${Math.round(night)} mL exceeds the safe volume: ${nightCaths} catheterisation${nightCaths > 1 ? 's' : ''} overnight, or lower night output.`);
  if (interval < 2.5) warnings.push(`A ${interval.toFixed(1)} h interval is short; ask whether output can fall or capacity rise.`);
  return { target, ceiling, dayCaths, nightCaths, total, interval, dayVol: day / dayCaths, nightVol: night / (nightCaths + 1), warnings };
}

/* ───────────────────────── Autonomic dysreflexia thresholds (PVA consortium CPG; EAU 2026) */

export type AgeBand = 'adult' | 'adolescent' | 'child6' | 'under6';
/** SBP rise over baseline that defines AD: >20 mmHg adults and adolescents, >15 mmHg children. */
export const adRise = (a: AgeBand) => (a === 'child6' || a === 'under6' ? 15 : 20);
/** SBP at or above which a short-acting antihypertensive is considered: 150 adults, 140 adolescents, 130 at 6-12 y, 120 under 6 y. */
export const adDrug = (a: AgeBand) => (a === 'adult' ? 150 : a === 'adolescent' ? 140 : a === 'child6' ? 130 : 120);
export function adStatus(sbp: number, baseline: number, a: AgeBand) {
  const rise = sbp - baseline;
  return { rise, ad: rise > adRise(a), drug: sbp >= adDrug(a) };
}

/* ───────────────────────── Self-tests (hand-worked) */

const plan1 = cicPlan({ output: 1800, nightFrac: 0.25, safeCap: 400, waking: 16 });
const plan2 = cicPlan({ output: 1200, nightFrac: 0.2, safeCap: 400, waking: 14, age: 8 });

export const TESTS: SelfTest[] = [
  ['neuro: Pdet at 300 mL, P0 5, C 10 = 35 cmH2O', pdetAt(300, 5, 10), 35, 0.01],
  ['neuro: volume at 40 cmH2O, P0 5, C 8 = 280 mL', volAtPressure(5, 8), 280, 0.01],
  ['neuro: compliance 180 mL / 41 cmH2O = 4.39', compliance(180, 41), 4.39, 0.01],
  ['neuro: EBC age 8 = 270 mL', ebc(8), 270, 0],
  ['neuro: CIC 1800 mL, 25% night, safe 400 -> day 1350/400 = 4, night 450 -> 1, +1 = 6', plan1.total, 6, 0],
  ['neuro: CIC same plan, 16 waking h / 4 = 4 h interval', plan1.interval, 4, 0.001],
  ['neuro: CIC child 8 y, safe 400 -> target EBC 270 mL', plan2.target, 270, 0],
  ['neuro: CIC child 1200 mL, 20% night: day 960/270 -> 4, night 240 -> 0, +1 = 5', plan2.total, 5, 0],
  ['neuro: AD adult baseline 100, SBP 125 -> rise 25 = AD (1)', adStatus(125, 100, 'adult').ad ? 1 : 0, 1, 0],
  ['neuro: AD child baseline 95, SBP 108 -> rise 13 = not AD (0)', adStatus(108, 95, 'child6').ad ? 1 : 0, 0, 0],
  ['neuro: drug threshold age 6-12 = 130 mmHg', adDrug('child6'), 130, 0],
  ['neuro: P0 already 45 cmH2O -> safe volume 0 mL', volAtPressure(45, 20), 0, 0],
];
