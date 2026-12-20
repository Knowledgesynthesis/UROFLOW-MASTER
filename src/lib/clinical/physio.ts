import type { SelfTest } from './types';

/* Physiology, LUTS language and urine tests. Sources: Fowler 2008 / de Groat 2015 (neural control),
   Fowler 2006 (sensation landmarks), EAU Neuro-Urology 2026 (lesion patterns), ICS male terminology 2019,
   Brown 2006 (3IQ), AUA/SUFU microhematuria 2025 amendment, Devillé 2004 via Giesen 2010 (adult dipstick),
   Williams 2010 (paediatric rapid tests), IDSA 2019 (ASB), KDIGO 2024, SGLT2 inhibitor label. */

const fin = (v: number, d = 0) => (Number.isFinite(v) ? v : d);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, fin(v, lo)));

/* ───────────── Bayes: likelihood ratios and post-test probability */

/** LR+ = sens / (1 - spec); spec is capped below 1 so the ratio stays finite. */
export function lrPos(sens: number, spec: number): number {
  return clamp(sens, 0, 1) / (1 - clamp(spec, 0, 0.999));
}
/** LR- = (1 - sens) / spec. */
export function lrNeg(sens: number, spec: number): number {
  return (1 - clamp(sens, 0, 1)) / clamp(spec, 0.001, 1);
}
/** Post-test probability (0-1) from pre-test probability (0-1) and a likelihood ratio. */
export function postTest(pre: number, lr: number): number {
  const p = clamp(pre, 0.001, 0.999);
  const odds = (p / (1 - p)) * clamp(lr, 0.0001, 10000);
  return odds / (1 + odds);
}

export type Pop = 'adult' | 'child';
export interface Strategy { id: string; label: string; lrP: number; lrN: number; sens?: number; spec?: number; note: string }
/** Rapid urine test strategies with published accuracy. Adult LRs: Devillé 2004 as tabulated by Giesen 2010.
 *  Child sensitivity/specificity: Williams 2010 meta-analysis (95 studies, 95,703 children). */
export const STRATEGIES: Record<Pop, Strategy[]> = {
  adult: [
    { id: 'nit', label: 'Nitrite alone', lrP: 4.42, lrN: 0.53, note: 'Specific but insensitive: a positive helps, a negative does little.' },
    { id: 'le', label: 'Leukocyte esterase alone', lrP: 1.36, lrN: 0.36, note: 'Marks pyuria: sensitive, but vaginal contamination and other inflammation make it non-specific.' },
    { id: 'either', label: 'LE or nitrite (either positive)', lrP: 2.57, lrN: 0.15, note: 'Both negative is the most useful result; a positive needs a clinical decision or culture.' },
  ],
  child: [
    { id: 'nit', label: 'Nitrite alone', sens: 0.49, spec: 0.98, lrP: lrPos(0.49, 0.98), lrN: lrNeg(0.49, 0.98), note: 'Specific but insensitive in children: a negative nitrite rules nothing out. AAP 2026 dropped nitrite from its algorithm because it does not separate UTI from bacteriuria.' },
    { id: 'either', label: 'LE or nitrite (either positive)', sens: 0.88, spec: 0.79, lrP: lrPos(0.88, 0.79), lrN: lrNeg(0.88, 0.79), note: 'Negative in about 1 in 10 children with UTI: a negative strip does not replace culture in a febrile infant.' },
    { id: 'wbc', label: 'Microscopy: white cells', sens: 0.74, spec: 0.86, lrP: lrPos(0.74, 0.86), lrN: lrNeg(0.74, 0.86), note: 'No better than the dipstick (Williams 2010), slower and needs a laboratory.' },
    { id: 'gram', label: 'Microscopy: Gram-stained bacteria', sens: 0.91, spec: 0.96, lrP: lrPos(0.91, 0.96), lrN: lrNeg(0.91, 0.96), note: 'The most accurate rapid test when a laboratory can do it.' },
  ],
};

/* ───────────── 3 Incontinence Questions (Brown 2006) */

export type IQ3 = 'activity' | 'urge' | 'neither' | 'equal';
export type IQType = 'none' | 'stress' | 'urge' | 'mixed' | 'other';
/** The type of UI is set by question 3 alone; a 'no' to question 1 ends the questionnaire. */
export function threeIQ(leaked: boolean, q3: IQ3 | null): IQType {
  if (!leaked) return 'none';
  switch (q3) {
    case 'activity': return 'stress';
    case 'urge': return 'urge';
    case 'equal': return 'mixed';
    case 'neither': return 'other';
    default: return 'none';
  }
}
/** Published accuracy against an extended specialist evaluation (301 women over 40). */
export const IQ_ACC = {
  urge: { sens: 0.75, spec: 0.77, lr: 3.29 },
  stress: { sens: 0.86, spec: 0.6, lr: 2.13 },
} as const;

/* ───────────── IPSS (7 symptom items 0-5, plus a QoL item 0-6 that is not added) */

export type IpssBand = 'none' | 'mild' | 'moderate' | 'severe';
export function ipss(items: number[]): { total: number; band: IpssBand } {
  const total = items.slice(0, 7).reduce((a, b) => a + clamp(Math.round(b), 0, 5), 0);
  const band: IpssBand = total === 0 ? 'none' : total <= 7 ? 'mild' : total <= 19 ? 'moderate' : 'severe';
  return { total, band };
}
/** Storage (frequency, urgency, nocturia) versus voiding (stream, hesitancy, intermittency) plus incomplete emptying (post-micturition) subscores. Item order: AUA-SI. */
export const IPSS_GROUP = ['post', 'storage', 'voiding', 'storage', 'voiding', 'voiding', 'storage'] as const;

/* ───────────── AUA/SUFU microhematuria risk (2025 amendment; 2020 for comparison) */

export type Sex = 'F' | 'M';
export type Tier = 'not-mh' | 'low' | 'intermediate' | 'high';
export interface MhInput {
  sex: Sex; age: number; packYears: number; rbc: number;
  grossHx: boolean;
  /** any additional urothelial-cancer risk factor (guideline Table 3) */
  extraRisk: boolean;
  /** previously low/negligible risk, never evaluated, microhematuria again on the repeat urinalysis */
  lowRepeatPositive: boolean;
}
export interface MhResult { tier: Tier; reasons: string[] }

/** A patient takes the highest tier that any single criterion reaches; low/negligible needs every low criterion. */
export function mhRisk(x: MhInput, version: 2020 | 2025 = 2025): MhResult {
  const age = clamp(x.age, 18, 110);
  const py = clamp(x.packYears, 0, 200);
  const rbc = clamp(x.rbc, 0, 1000);
  if (rbc < 3) return { tier: 'not-mh', reasons: ['Fewer than 3 RBC/HPF on microscopy is not microhematuria.'] };
  const high: string[] = [];
  const mid: string[] = [];
  if (rbc > 25) high.push(`${Math.round(rbc)} RBC/HPF (> 25)`);
  else if (rbc >= 11) mid.push(`${Math.round(rbc)} RBC/HPF (11-25)`);
  if (x.grossHx) high.push('History of gross hematuria');
  if (py > 30) high.push(`${Math.round(py)} pack-years (> 30)`);
  else if (py >= 10) mid.push(`${Math.round(py)} pack-years (10-30)`);
  if (x.sex === 'M') {
    if (age >= 60) high.push(`Man aged ${Math.round(age)} (≥ 60)`);
    else if (age >= 40) mid.push(`Man aged ${Math.round(age)} (40-59)`);
  } else if (version === 2025) {
    if (age >= 60) mid.push(`Woman aged ${Math.round(age)} (≥ 60; age alone never makes a woman high risk)`);
  } else if (age >= 60) high.push(`Woman aged ${Math.round(age)} (≥ 60 in the 2020 table)`);
  else if (age >= 50) mid.push(`Woman aged ${Math.round(age)} (50-59 in the 2020 table)`);
  if (x.extraRisk) mid.push('Additional urothelial cancer risk factor');
  if (x.lowRepeatPositive) mid.push('Previously low risk, never evaluated, microhematuria again on repeat UA');
  if (high.length) return { tier: 'high', reasons: high };
  if (mid.length) return { tier: 'intermediate', reasons: mid };
  return { tier: 'low', reasons: ['3-10 RBC/HPF', x.sex === 'F' ? (version === 2025 ? 'Woman under 60' : 'Woman under 50') : 'Man under 40', 'Never smoker or < 10 pack-years', 'No additional risk factor'] };
}
export const TIER_NUM: Record<Tier, number> = { 'not-mh': 0, low: 1, intermediate: 2, high: 3 };
/** Malignancy risk per tier (2020 system, kept in the 2025 table). */
export const TIER_RISK: Record<Exclude<Tier, 'not-mh'>, string> = { low: '0-0.4%', intermediate: '0.2-3.1%', high: '1.3-6.3%' };

/* ───────────── Urinalysis interpreter */

export type Grade = 0 | 1 | 2 | 3 | 4; // negative, trace, 1+, 2+, 3+
export type Casts = 'none' | 'hyaline' | 'rbc' | 'wbc' | 'granular';
export interface UaInput {
  pop: Pop; symptoms: boolean; pregnant: boolean; procedure: boolean;
  sg: number; ph: number; le: Grade; nitrite: boolean; blood: Grade; protein: Grade; glucose: Grade; ketones: Grade;
  rbc: number; wbc: number; sqEpi: number; casts: Casts; dysmorphic: boolean; sglt2: boolean;
}
export type UaTone = 'ok' | 'warn' | 'stop' | 'info';
export interface UaFinding { tone: UaTone; title: string; why: string; next: string }

export function interpretUa(u: UaInput): UaFinding[] {
  const out: UaFinding[] = [];
  const rbc = clamp(u.rbc, 0, 500);
  const wbc = clamp(u.wbc, 0, 500);
  const sq = clamp(u.sqEpi, 0, 100);
  if (sq > 5) out.push({ tone: 'warn', title: 'Possibly contaminated specimen', why: `${Math.round(sq)} squamous epithelial cells/HPF point to skin or vaginal contamination; LE, white and red cell counts become unreliable.`, next: 'Repeat a properly collected midstream clean-catch specimen; AUA advises catheterisation when vaginal contamination is likely.' });
  const pyuria = wbc >= 5 || u.le >= 2;
  const positive = u.nitrite || pyuria;
  if (positive && u.symptoms) {
    out.push({ tone: 'stop', title: 'Findings fit a symptomatic UTI', why: `${u.nitrite ? 'Nitrite positive' : 'Nitrite negative'}; ${pyuria ? 'pyuria present' : 'no pyuria'}. With symptoms, a positive strip raises the probability; the diagnosis rests on the clinical picture plus culture.`, next: u.pop === 'child' ? 'Culture a catheter or clean-catch specimen before antibiotics. AAP 2026 counts 10,000 CFU/mL on a catheter specimen (100,000 clean catch) with inflammation on urinalysis.' : 'Culture if pyelonephritis is suspected, symptoms persist or recur within 4 weeks, the picture is atypical, resistance risk is high or the patient is pregnant (EAU).' });
  } else if (positive && !u.symptoms) {
    if (u.pregnant || u.procedure) out.push({ tone: 'warn', title: 'Possible asymptomatic bacteriuria in a group that is screened', why: u.pregnant ? 'Pregnancy is one of the two settings in which IDSA 2019 recommends screening for and treating ASB.' : 'Before an endourologic procedure that breaches mucosa, IDSA 2019 recommends screening for and treating ASB.', next: u.pregnant ? 'Culture; treat ≥ 10^5 CFU/mL for 4-7 days.' : 'Culture; give a 1-2 dose targeted course starting 30-60 min before the procedure.' });
    else out.push({ tone: 'info', title: 'Positive strip, no symptoms: do not treat', why: 'Pyuria and nitrite do not separate asymptomatic bacteriuria from infection. IDSA 2019 advises against screening for or treating ASB in children, healthy women, diabetes, spinal cord injury, catheters, and older adults with falls or delirium without local or systemic signs.', next: 'No culture and no antibiotic unless symptoms develop; look for another cause of delirium or falls.' });
  } else if (u.symptoms) {
    out.push({ tone: 'info', title: 'LE and nitrite negative', why: u.pop === 'adult' ? 'Both negative has an LR of about 0.15 in adults: it lowers a high pre-test probability only part of the way.' : 'Rapid tests are negative in about 10% of children with UTI.', next: u.pop === 'child' ? 'If a febrile infant has no other source, still send a culture.' : 'Dysuria plus frequency without vaginal discharge keeps the probability high; decide on the history or culture.' });
  }
  if (u.blood >= 1 && rbc < 3) out.push({ tone: 'warn', title: 'Dipstick blood without red cells', why: 'The strip detects haem peroxidase activity: myoglobin, free hemoglobin, dehydration, exercise, menstrual blood and povidone-iodine all turn it positive without red cells.', next: 'Do not call this microhematuria. Repeat microscopy; think of myoglobinuria (check CK) or hemolysis.' });
  if (rbc >= 3) {
    if (positive && u.symptoms) out.push({ tone: 'info', title: `${Math.round(rbc)} RBC/HPF during infection`, why: 'Infection causes hematuria; evaluating it during the infection overcalls microhematuria.', next: 'Treat, then repeat the urinalysis at least 3 weeks and no more than 3 months after the infection resolves; evaluate if hematuria persists.' });
    else if (u.pop === 'adult') out.push({ tone: 'stop', title: `Microhematuria: ${Math.round(rbc)} RBC/HPF`, why: '≥ 3 RBC/HPF on microscopy of one properly collected specimen defines microhematuria (AUA/SUFU 2025). The risk tier, not the count alone, sets the work-up.', next: 'Stratify risk (low/negligible, intermediate, high) with the hematuria walker; check creatinine and blood pressure.' });
    else out.push({ tone: 'warn', title: `${Math.round(rbc)} RBC/HPF in a child`, why: 'The AUA/SUFU microhematuria guideline covers adults (≥ 18 y) only.', next: 'Repeat; check blood pressure, creatinine and a urine protein/creatinine ratio; refer to pediatric nephrology if it persists or comes with proteinuria.' });
  }
  if (u.dysmorphic || u.casts === 'rbc' || (u.protein >= 2 && rbc >= 3)) {
    const bits = [u.casts === 'rbc' ? 'Red cell casts form only in the tubule.' : '', u.dysmorphic ? 'Dysmorphic red cells point to glomerular bleeding.' : '', u.protein >= 2 && rbc >= 3 ? 'Proteinuria with hematuria suggests medical renal disease.' : ''].filter(Boolean);
    out.push({ tone: 'stop', title: 'Glomerular pattern', why: bits.join(' '), next: 'Refer to nephrology (AUA St 8); in adults, still complete the risk-based urologic evaluation.' });
  }
  if (u.casts === 'wbc') out.push({ tone: 'warn', title: 'White cell casts', why: 'Casts form in the tubule, so white cell casts place the inflammation in the kidney (pyelonephritis or interstitial nephritis).', next: 'Assess for pyelonephritis (fever, flank pain); culture; review drugs for interstitial nephritis.' });
  if (u.casts === 'hyaline') out.push({ tone: 'info', title: 'Hyaline casts', why: 'Tamm-Horsfall protein casts appear in concentrated urine, after exercise and with diuretics; on their own they are not a sign of disease.', next: 'No action by themselves.' });
  if (u.casts === 'granular') out.push({ tone: 'warn', title: 'Granular casts', why: 'Degenerating cells in casts suggest tubular injury (for example acute tubular necrosis).', next: 'Check creatinine and the clinical setting for acute kidney injury.' });
  if (u.protein >= 1) out.push({ tone: 'warn', title: 'Dipstick protein', why: 'The strip mainly detects albumin and varies with concentration, hematuria, exercise, menstruation and infection.', next: 'Quantify with a first-morning albumin/creatinine ratio (A2 30-300 mg/g, A3 > 300 mg/g); persistence over 3 months is needed to call it CKD.' });
  if (u.glucose >= 1) out.push(u.sglt2
    ? { tone: 'info', title: 'Glucosuria on an SGLT2 inhibitor', why: 'SGLT2 inhibitors block proximal glucose reabsorption: glucosuria is the expected drug effect.', next: 'Do not monitor glycaemic control with urine glucose. Watch for genital mycotic infection and UTI, both raised on these drugs.' }
    : { tone: 'warn', title: 'Glucosuria', why: 'Without an SGLT2 inhibitor, glucosuria means the filtered glucose load exceeds tubular reabsorption (hyperglycaemia) or, less often, a tubular defect.', next: 'Check plasma glucose or HbA1c; if normal, consider renal glucosuria or a proximal tubulopathy.' });
  if (u.ketones >= 2) out.push({ tone: 'warn', title: 'Ketonuria', why: 'Fasting, vomiting, a low-carbohydrate diet or ketoacidosis.', next: u.glucose >= 1 ? 'Ketones with glucose: check blood glucose and blood ketones now (DKA, including euglycaemic DKA on SGLT2 inhibitors).' : 'Correlate with intake and hydration.' });
  const sg = clamp(u.sg, 1.0, 1.04);
  if (sg <= 1.005) out.push({ tone: 'info', title: `Dilute urine (SG ${sg.toFixed(3)})`, why: 'Dilute urine lowers every concentration on the strip and can lyse red cells, so small blood or protein readings can understate the truth.', next: 'Read negatives with care; repeat on a first-morning specimen if it matters.' });
  if (clamp(u.ph, 4, 9) >= 7.5 && u.nitrite) out.push({ tone: 'info', title: 'Alkaline urine with infection', why: 'pH ≥ 7.5 with infection raises the question of a urease-producing organism such as Proteus, linked to struvite stones.', next: 'Culture; image if stones are suspected.' });
  if (!out.length) out.push({ tone: 'ok', title: 'Unremarkable urinalysis', why: 'No pyuria, nitrite, hematuria, proteinuria or glucosuria on this specimen.', next: 'Nothing further from the urine; the symptoms need their own explanation (diary, PVR, examination).' });
  return out;
}

/* ───────────── Fill-void cycle generator (teaching model, not patient data) */

export type CycleMode = 'normal' | 'do' | 'lowc' | 'dsd' | 'acontractile';
export interface CycleParams { capacity: number; fill: number; compliance: number; mode: CycleMode; pdetVoid: number }
export interface CycleTrace {
  t: number[]; vol: number[]; pves: number[]; pabd: number[]; pdet: number[]; emg: number[]; q: number[];
  marks: { fsf: number; fdv: number; sdv: number; capacity: number; voidStart: number };
  pdetEndFill: number; voided: number; pvr: number; qmax: number; pdetQmax: number;
}
export const PABD_REST = 30; // cmH2O, seated, illustrative

/** Detrusor pressure rise over filling = volume / compliance (mL ÷ mL/cmH2O = cmH2O). */
export function pdetFromCompliance(volume: number, compliance: number): number {
  return clamp(volume, 0, 2000) / clamp(compliance, 1, 500);
}

/** Synthetic storage + voiding cycle. Sensation landmarks at 40 / 60 / 90% of capacity (Fowler 2006). */
export function cycle(p: CycleParams): CycleTrace {
  const cap = clamp(p.capacity, 100, 800);
  const fill = clamp(p.fill, 10, 100);
  const comp = p.mode === 'lowc' ? Math.min(clamp(p.compliance, 1, 200), 8) : clamp(p.compliance, 1, 200);
  const fillT = (cap / fill) * 60;
  const step = Math.max(1, Math.round(fillT / 300));
  const t: number[] = []; const vol: number[] = []; const pves: number[] = []; const pabd: number[] = [];
  const pdet: number[] = []; const emg: number[] = []; const q: number[] = [];
  const doEvents = p.mode === 'do' ? [0.45, 0.62, 0.8] : [];
  const coughAt = fillT * 0.3;
  for (let s = 0; s <= fillT; s += step) {
    const v = (s / 60) * fill;
    const frac = v / cap;
    let d = v / comp;
    for (const e of doEvents) { const c = e * fillT; const w = fillT * 0.02; d += 35 * Math.exp(-((s - c) ** 2) / (2 * w * w)); }
    const cough = Math.abs(s - coughAt) < step ? 45 : 0;
    const pa = PABD_REST + cough + Math.sin(s / 7) * 0.8;
    t.push(s); vol.push(v); pabd.push(pa); pdet.push(d); pves.push(pa + d);
    emg.push(Math.min(1, 0.15 + 0.55 * frac + (cough ? 0.3 : 0))); // guarding reflex: sphincter activity rises with filling
    q.push(0);
  }
  const pdetEndFill = pdet.length ? pdet[pdet.length - 1] : 0;
  let v = cap;
  const t0 = fillT;
  const acont = p.mode === 'acontractile';
  const dsd = p.mode === 'dsd';
  const strength = acont ? 2 : clamp(p.pdetVoid, 10, 150);
  const dt = 0.5;
  let s = 0;
  let voided = 0;
  let qmax = 0;
  let pdetQmax = 0;
  while (s < 120 && v > 0.5) {
    const rise = Math.min(1, s / 4);
    const fade = dsd ? Math.max(0, 1 - Math.max(0, s - 22) / 8) : 1; // a dyssynergic contraction gives up before the bladder is empty
    let d = (pdetEndFill * (1 - rise) + strength * rise) * fade;
    let pa = PABD_REST;
    const closing = dsd ? Math.max(0, Math.sin(s * 0.9)) : 0;
    if (dsd) d += 30 * closing * fade; // the detrusor pushes against a closing sphincter: pressure spikes, flow stops
    if (acont) pa = s < 40 ? PABD_REST + 50 * Math.max(0, Math.sin(s * 0.45)) : PABD_REST; // straining bursts, then the patient gives up
    const resist = dsd ? 1.1 + 4 * closing : acont ? 1.4 : 0.55;
    const drive = Math.max(0, d + (pa - PABD_REST) - 10); // opening pressure about 10 cmH2O
    let flow = drive > 0 ? Math.min(45, (Math.sqrt(drive) * 2) / resist) : 0;
    if (dsd && closing > 0.6) flow = 0;
    flow = Math.min(flow, v / dt);
    v -= flow * dt; voided += flow * dt;
    if (flow > qmax) { qmax = flow; pdetQmax = d; }
    t.push(t0 + s); vol.push(Math.max(0, v)); pabd.push(pa); pdet.push(d); pves.push(pa + d);
    emg.push(dsd ? Math.min(1, 0.25 + 0.7 * closing) : 0.03); // synergic voiding: the sphincter falls silent
    q.push(flow);
    s += dt;
    if (!dsd && !acont && flow < 0.5 && s > 8) break;
    if ((dsd && s > 32) || (acont && s > 44)) break;
  }
  const tEnd = t0 + s;
  for (let k = 1; k <= 12; k++) { t.push(tEnd + k); vol.push(Math.max(0, v)); pabd.push(PABD_REST); pdet.push(2); pves.push(PABD_REST + 2); emg.push(0.15); q.push(0); }
  return {
    t, vol, pves, pabd, pdet, emg, q,
    marks: { fsf: 0.4 * cap, fdv: 0.6 * cap, sdv: 0.9 * cap, capacity: cap, voidStart: t0 },
    pdetEndFill, voided, pvr: Math.max(0, v), qmax, pdetQmax,
  };
}

/** Bladder contractility index (men): PdetQmax + 5 Qmax; > 150 strong, 100-150 normal, < 100 weak. */
export const bci = (pdetQmax: number, qmax: number) => fin(pdetQmax) + 5 * fin(qmax);
/** Bladder outlet obstruction index (men): PdetQmax - 2 Qmax; < 20 unobstructed, 20-40 equivocal, > 40 obstructed. */
export const booi = (pdetQmax: number, qmax: number) => fin(pdetQmax) - 2 * fin(qmax);

/* ───────────── Lesion level -> expected pattern (EAU Neuro-Urology 2026; Fowler 2008) */

export type Lesion = 'none' | 'suprapontine' | 'spinal' | 'sacral' | 'pudendal';
export interface LesionPattern { label: string; storage: string; voiding: string; pvr: string; uds: string; why: string; examples: string }
export const LESION: Record<Lesion, LesionPattern> = {
  none: { label: 'Intact', storage: 'Low-pressure filling; sensation at about 40/60/90% of capacity', voiding: 'Voluntary; the sphincter relaxes just before the detrusor contracts', pvr: 'Negligible', uds: 'Stable detrusor, synergic voiding', why: 'The prefrontal cortex holds the PAG-PMC switch off until a suitable moment, then lets it flip fully on.', examples: 'Healthy adult' },
  suprapontine: { label: 'Above the pons', storage: 'Predominantly storage symptoms: urgency, frequency, urgency incontinence', voiding: 'Synergic: the PMC still relaxes the sphincter', pvr: 'Insignificant', uds: 'Detrusor overactivity', why: 'Loss of tonic cortical inhibition of the PAG lets the reflex fire early; the pons is intact, so coordination survives.', examples: 'Stroke, dementia, Parkinson disease, frontal tumour' },
  spinal: { label: 'Pons to sacral cord', storage: 'Storage and voiding symptoms; reflex voiding without warning', voiding: 'Detrusor-sphincter dyssynergia: the sphincter contracts with the detrusor', pvr: 'Usually raised', uds: 'Detrusor overactivity + DSD; high storage pressures endanger the kidneys', why: 'The cut spinobulbospinal loop cannot deliver the pontine order to relax the sphincter. A segmental sacral reflex driven by sensitised C fibres takes over. Lesions at or above T6 add autonomic dysreflexia.', examples: 'Traumatic SCI, MS, transverse myelitis, myelomeningocele (mixed)' },
  sacral: { label: 'Sacral cord / cauda equina', storage: 'Reduced or absent sensation; overflow leakage from an over-full bladder', voiding: 'Predominantly voiding symptoms: weak or absent contraction, straining', pvr: 'Raised', uds: 'Hypocontractile or acontractile detrusor; compliance may fall', why: 'The conus (sacral segments S2-S4) ends near vertebral L1 (range T12 to L3); conus or cauda lesions cut the parasympathetic motor supply and the afferents.', examples: 'Cauda equina syndrome, conus injury, pelvic plexus injury after radical pelvic surgery' },
  pudendal: { label: 'Pudendal nerve', storage: 'Stress leakage: the striated sphincter and pelvic floor cannot close hard enough', voiding: 'Detrusor intact; voiding usually preserved', pvr: 'Usually low', uds: 'Low urethral closure; denervation on sphincter EMG', why: 'Somatic motor neurons in Onuf nucleus (S2-S4) reach the rhabdosphincter through the pudendal nerve; injury weakens only the striated outlet.', examples: 'Stretch injury in a difficult vaginal delivery, pelvic fracture' },
};

/* ───────────── Self-tests (hand-worked) */

const base: MhInput = { sex: 'F', age: 45, packYears: 0, rbc: 5, grossHx: false, extraRisk: false, lowRepeatPositive: false };
const normalCycle = cycle({ capacity: 500, fill: 50, compliance: 50, mode: 'normal', pdetVoid: 40 });

export const TESTS: SelfTest[] = [
  ['LR+ for sens 0.88 / spec 0.79 = 4.19', lrPos(0.88, 0.79), 4.19, 0.01],
  ['LR- for sens 0.88 / spec 0.79 = 0.152', lrNeg(0.88, 0.79), 0.152, 0.001],
  ['Post-test: 50% pre-test x LR 4.42 = 81.6%', postTest(0.5, 4.42) * 100, 81.55, 0.05],
  ['Post-test: 50% pre-test x LR 0.15 = 13.0%', postTest(0.5, 0.15) * 100, 13.04, 0.05],
  ['Post-test: 10% pre-test x LR 24.5 = 73.1%', postTest(0.1, 24.5) * 100, 73.13, 0.05],
  ['3IQ: leaked, most often with activity = stress (1)', threeIQ(true, 'activity') === 'stress' ? 1 : 0, 1, 0],
  ['3IQ: leaked about equally with activity and urge = mixed (1)', threeIQ(true, 'equal') === 'mixed' ? 1 : 0, 1, 0],
  ['3IQ: no leak in 3 months = none (1)', threeIQ(false, 'urge') === 'none' ? 1 : 0, 1, 0],
  ['MH: woman 45, never smoker, 5 RBC/HPF = low (1)', TIER_NUM[mhRisk(base).tier], 1, 0],
  ['MH: woman 65, never smoker, 5 RBC/HPF = intermediate in 2025 (2)', TIER_NUM[mhRisk({ ...base, age: 65 }).tier], 2, 0],
  ['MH: same woman in the 2020 table = high (3)', TIER_NUM[mhRisk({ ...base, age: 65 }, 2020).tier], 3, 0],
  ['MH: woman 55 = intermediate 2020 + low 2025 (sum 3)', TIER_NUM[mhRisk({ ...base, age: 55 }, 2020).tier] + TIER_NUM[mhRisk({ ...base, age: 55 }).tier], 3, 0],
  ['MH: man 62, 5 RBC/HPF = high (3)', TIER_NUM[mhRisk({ ...base, sex: 'M', age: 62 }).tier], 3, 0],
  ['MH: man 35, 40 pack-years = high (3)', TIER_NUM[mhRisk({ ...base, sex: 'M', age: 35, packYears: 40 }).tier], 3, 0],
  ['MH: woman 30, 18 RBC/HPF = intermediate (2)', TIER_NUM[mhRisk({ ...base, age: 30, rbc: 18 }).tier], 2, 0],
  ['MH: 2 RBC/HPF = not microhematuria (0)', TIER_NUM[mhRisk({ ...base, rbc: 2 }).tier], 0, 0],
  ['IPSS items 3,3,2,1,2,2,2 = 15', ipss([3, 3, 2, 1, 2, 2, 2]).total, 15, 0],
  ['Pdet rise at 400 mL, compliance 40 mL/cmH2O = 10 cmH2O', pdetFromCompliance(400, 40), 10, 0],
  ['Cycle: first desire at 60% of 500 mL = 300 mL', normalCycle.marks.fdv, 300, 0],
  ['Cycle: normal void empties 500 mL (PVR < 5 mL)', normalCycle.pvr < 5 ? 1 : 0, 1, 0],
  ['BCI: PdetQmax 40, Qmax 20 = 140', bci(40, 20), 140, 0],
  ['BOOI: PdetQmax 80, Qmax 8 = 64', booi(80, 8), 64, 0],
  ['Cycle: DSD leaves a residual (1)', cycle({ capacity: 450, fill: 50, compliance: 50, mode: 'dsd', pdetVoid: 40 }).pvr > 50 ? 1 : 0, 1, 0],
];
