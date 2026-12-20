import type { SelfTest } from './types';

/* Pure functions for the incontinence domain (SUI, OAB, older adults). No React. */

const fin = (v: number, d = 0) => (Number.isFinite(v) ? v : d);
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, fin(v, lo)));

/* ───────────── Anticholinergic Cognitive Burden (ACB) scale, 2012 update (Aging Brain Care / Regenstrief) */

export interface AcbDrug { id: string; name: string; cls: string; score: 0 | 1 | 2 | 3 }

/** Scores copied from the ACB 2012 list. Score 0 = not on the list (shown for comparison). */
export const ACB_DRUGS: AcbDrug[] = [
  // bladder
  { id: 'oxybutynin', name: 'Oxybutynin', cls: 'Bladder', score: 3 },
  { id: 'tolterodine', name: 'Tolterodine', cls: 'Bladder', score: 3 },
  { id: 'solifenacin', name: 'Solifenacin', cls: 'Bladder', score: 3 },
  { id: 'fesoterodine', name: 'Fesoterodine', cls: 'Bladder', score: 3 },
  { id: 'darifenacin', name: 'Darifenacin', cls: 'Bladder', score: 3 },
  { id: 'trospium', name: 'Trospium', cls: 'Bladder', score: 3 },
  { id: 'mirabegron', name: 'Mirabegron', cls: 'Bladder', score: 0 },
  { id: 'vibegron', name: 'Vibegron', cls: 'Bladder', score: 0 },
  // sleep / allergy / nausea
  { id: 'diphenhydramine', name: 'Diphenhydramine', cls: 'Sleep, allergy, nausea', score: 3 },
  { id: 'hydroxyzine', name: 'Hydroxyzine', cls: 'Sleep, allergy, nausea', score: 3 },
  { id: 'doxylamine', name: 'Doxylamine', cls: 'Sleep, allergy, nausea', score: 3 },
  { id: 'chlorpheniramine', name: 'Chlorpheniramine', cls: 'Sleep, allergy, nausea', score: 3 },
  { id: 'meclizine', name: 'Meclizine', cls: 'Sleep, allergy, nausea', score: 3 },
  { id: 'promethazine', name: 'Promethazine', cls: 'Sleep, allergy, nausea', score: 3 },
  { id: 'cetirizine', name: 'Cetirizine', cls: 'Sleep, allergy, nausea', score: 1 },
  { id: 'loratadine', name: 'Loratadine', cls: 'Sleep, allergy, nausea', score: 1 },
  // mood / psychosis
  { id: 'amitriptyline', name: 'Amitriptyline', cls: 'Mood, psychosis', score: 3 },
  { id: 'nortriptyline', name: 'Nortriptyline', cls: 'Mood, psychosis', score: 3 },
  { id: 'paroxetine', name: 'Paroxetine', cls: 'Mood, psychosis', score: 3 },
  { id: 'quetiapine', name: 'Quetiapine', cls: 'Mood, psychosis', score: 3 },
  { id: 'olanzapine', name: 'Olanzapine', cls: 'Mood, psychosis', score: 3 },
  { id: 'trazodone', name: 'Trazodone', cls: 'Mood, psychosis', score: 1 },
  { id: 'venlafaxine', name: 'Venlafaxine', cls: 'Mood, psychosis', score: 1 },
  { id: 'risperidone', name: 'Risperidone', cls: 'Mood, psychosis', score: 1 },
  { id: 'haloperidol', name: 'Haloperidol', cls: 'Mood, psychosis', score: 1 },
  { id: 'alprazolam', name: 'Alprazolam', cls: 'Mood, psychosis', score: 1 },
  // pain, muscle, seizure, gut
  { id: 'cyclobenzaprine', name: 'Cyclobenzaprine', cls: 'Pain, muscle, gut', score: 2 },
  { id: 'carbamazepine', name: 'Carbamazepine', cls: 'Pain, muscle, gut', score: 2 },
  { id: 'meperidine', name: 'Meperidine', cls: 'Pain, muscle, gut', score: 2 },
  { id: 'methocarbamol', name: 'Methocarbamol', cls: 'Pain, muscle, gut', score: 3 },
  { id: 'hyoscyamine', name: 'Hyoscyamine', cls: 'Pain, muscle, gut', score: 3 },
  { id: 'dicyclomine', name: 'Dicyclomine', cls: 'Pain, muscle, gut', score: 3 },
  { id: 'codeine', name: 'Codeine', cls: 'Pain, muscle, gut', score: 1 },
  { id: 'loperamide', name: 'Loperamide', cls: 'Pain, muscle, gut', score: 1 },
  { id: 'amantadine', name: 'Amantadine', cls: 'Pain, muscle, gut', score: 2 },
  { id: 'benztropine', name: 'Benztropine', cls: 'Pain, muscle, gut', score: 3 },
  // heart, kidney, other
  { id: 'furosemide', name: 'Furosemide', cls: 'Heart and other', score: 1 },
  { id: 'metoprolol', name: 'Metoprolol', cls: 'Heart and other', score: 1 },
  { id: 'atenolol', name: 'Atenolol', cls: 'Heart and other', score: 1 },
  { id: 'digoxin', name: 'Digoxin', cls: 'Heart and other', score: 1 },
  { id: 'warfarin', name: 'Warfarin', cls: 'Heart and other', score: 1 },
  { id: 'nifedipine', name: 'Nifedipine', cls: 'Heart and other', score: 1 },
  { id: 'prednisone', name: 'Prednisone', cls: 'Heart and other', score: 1 },
];

const ACB_BY_ID: Record<string, AcbDrug> = Object.fromEntries(ACB_DRUGS.map((d) => [d.id, d]));

/** Sum of ACB scores for the selected drug ids (unknown ids and duplicates ignored). */
export function acbTotal(ids: string[]) {
  const uniq = [...new Set(ids)].map((i) => ACB_BY_ID[i]).filter((d): d is AcbDrug => !!d);
  const total = uniq.reduce((s, d) => s + d.score, 0);
  const definite = uniq.filter((d) => d.score >= 2).length;
  const possible = uniq.filter((d) => d.score === 1).length;
  const anticholinergicCount = uniq.filter((d) => d.score >= 1).length;
  return { total, definite, possible, anticholinergicCount };
}

/**
 * Teaching band. The ACB scale itself sets no cut-off; studies commonly treat a total of 3 or more as high burden.
 * 0 none, 1-2 low, >=3 high.
 */
export function acbBand(total: number): 'none' | 'low' | 'high' {
  const t = Math.max(0, fin(total));
  if (t === 0) return 'none';
  return t >= 3 ? 'high' : 'low';
}

/* ───────────── OAB drug picker: label- and guideline-based scoring */

export type OabDrugId = 'oxyIR' | 'oxyER' | 'tolt' | 'soli' | 'feso' | 'tros' | 'mira' | 'vibe';
export interface OabPatient {
  age: number;
  cognitive: boolean; // dementia, cognitive impairment or delirium risk
  glaucoma: boolean; // uncontrolled narrow-angle
  gastric: boolean; // gastric retention / impaired gastric emptying
  retention: boolean; // prior urinary retention or high PVR
  bpHigh: boolean; // severe uncontrolled hypertension (SBP >=180 and/or DBP >=110 mmHg)
  crcl: number; // mL/min
  childPugh: 'A' | 'B' | 'C';
  cyp2d6: boolean; // narrow-index CYP2D6 substrate (e.g. metoprolol, desipramine)
  digoxin: boolean;
  cyp3a4: boolean; // strong CYP3A4 inhibitor (e.g. ketoconazole)
  otherAnticholinergic: boolean; // already on >=1 other anticholinergic drug
  swallowing: boolean; // difficulty swallowing tablets
  cost: boolean; // needs a generic
}

export const OAB_DEFAULT: OabPatient = {
  age: 78, cognitive: false, glaucoma: false, gastric: false, retention: false, bpHigh: false,
  crcl: 55, childPugh: 'A', cyp2d6: false, digoxin: false, cyp3a4: false, otherAnticholinergic: false, swallowing: false, cost: false,
};

interface DrugInfo { id: OabDrugId; name: string; cls: 'Antimuscarinic' | 'Beta-3 agonist'; dose: string }
export const OAB_DRUGS: DrugInfo[] = [
  { id: 'oxyIR', name: 'Oxybutynin IR', cls: 'Antimuscarinic', dose: '5 mg 2-3 times daily (max 5 mg 4 times); frail older adult 2.5 mg 2-3 times daily' },
  { id: 'oxyER', name: 'Oxybutynin ER', cls: 'Antimuscarinic', dose: '5 or 10 mg once daily, 5 mg steps about weekly, max 30 mg/day' },
  { id: 'tolt', name: 'Tolterodine IR', cls: 'Antimuscarinic', dose: '2 mg twice daily' },
  { id: 'soli', name: 'Solifenacin', cls: 'Antimuscarinic', dose: '5 mg once daily, may increase to 10 mg' },
  { id: 'feso', name: 'Fesoterodine', cls: 'Antimuscarinic', dose: '4 mg once daily, max 8 mg' },
  { id: 'tros', name: 'Trospium IR', cls: 'Antimuscarinic', dose: '20 mg twice daily, 1 h before meals or on an empty stomach' },
  { id: 'mira', name: 'Mirabegron', cls: 'Beta-3 agonist', dose: '25 mg once daily, may increase to 50 mg after 4-8 weeks' },
  { id: 'vibe', name: 'Vibegron', cls: 'Beta-3 agonist', dose: '75 mg once daily (no titration)' },
];

export interface DrugPick { id: OabDrugId; name: string; cls: string; score: number; verdict: 'avoid' | 'caution' | 'ok'; dose: string; reasons: string[] }

/**
 * Score each drug from 10. A label contraindication, "not recommended" or a Beers "avoid" sets verdict avoid (score 0).
 * Each caution subtracts points and adds a reason. Verdict caution when score < 9 or a dose cap applies.
 */
export function scoreOabDrugs(p: OabPatient): DrugPick[] {
  const age = clamp(p.age, 18, 105);
  const crcl = clamp(p.crcl, 5, 150);
  const out = OAB_DRUGS.map((d) => {
    let score = 10;
    let avoid = false;
    let capped = false;
    let dose = d.dose;
    const reasons: string[] = [];
    const am = d.cls === 'Antimuscarinic';
    const oxy = d.id === 'oxyIR' || d.id === 'oxyER';
    if (am) {
      if (p.glaucoma) { avoid = true; reasons.push('Contraindicated: uncontrolled narrow-angle glaucoma (label).'); }
      if (p.gastric) { avoid = true; reasons.push('Contraindicated: gastric retention (label).'); }
      if (p.retention) { avoid = true; reasons.push('Contraindicated in urinary retention; antimuscarinic retention RR 3.52 vs placebo (AUA 2024).'); }
      if (p.cognitive) { avoid = true; reasons.push('Beers 2023: avoid strong anticholinergics in dementia, cognitive impairment or delirium.'); }
      if (age >= 65) { score -= 2; reasons.push('Age 65+: counsel on dementia risk (AUA 2024 Statement 18; all-cause dementia RR 1.20).'); }
      if (p.otherAnticholinergic) { score -= 2; reasons.push('Beers 2023: avoid two or more anticholinergics (cognitive decline, delirium, falls).'); }
      if (oxy && (age >= 65 || p.cognitive)) { score -= 2; reasons.push('Oxybutynin has the best evidence for cognitive harm (Beers 2023 footnote).'); }
      if (p.cyp3a4 && (d.id === 'soli' || d.id === 'feso' || d.id === 'tolt')) {
        capped = true; score -= 1;
        reasons.push('Strong CYP3A4 inhibitor: dose cap.');
        if (d.id === 'soli') dose = '5 mg once daily (cap with strong CYP3A4 inhibitor)';
        if (d.id === 'feso') dose = '4 mg once daily (cap with strong CYP3A4 inhibitor)';
        if (d.id === 'tolt') dose = '1 mg twice daily (potent CYP3A4 inhibitor)';
      }
      if (crcl < 30) {
        if (d.id === 'soli') { capped = true; dose = '5 mg once daily max (CrCl <30)'; reasons.push('CrCl <30: solifenacin max 5 mg.'); }
        if (d.id === 'feso') { capped = true; dose = '4 mg once daily max (CrCl <30)'; reasons.push('CrCl <30: fesoterodine max 4 mg.'); }
        if (d.id === 'tros') { capped = true; dose = '20 mg once daily at bedtime (CrCl <30)'; reasons.push('CrCl <30: trospium 20 mg at bedtime; renally excreted.'); }
        if (d.id === 'tolt') { capped = true; dose = '1 mg twice daily (significant renal impairment)'; reasons.push('Significant renal impairment: tolterodine 1 mg twice daily.'); }
      }
      if (p.childPugh === 'C' && d.id === 'soli') { avoid = true; reasons.push('Child-Pugh C: solifenacin not recommended.'); }
      if (p.childPugh === 'B' && d.id === 'soli') { capped = true; dose = '5 mg once daily max (Child-Pugh B)'; reasons.push('Child-Pugh B: solifenacin max 5 mg.'); }
      if (p.childPugh !== 'A' && d.id === 'tolt') { capped = true; dose = '1 mg twice daily (significant hepatic impairment)'; reasons.push('Hepatic impairment: tolterodine 1 mg twice daily.'); }
    } else {
      if (p.retention) { score -= 2; reasons.push('Label: retention risk with outlet obstruction; check PVR and monitor.'); }
      if (d.id === 'mira') {
        if (p.bpHigh) { avoid = true; reasons.push('Not recommended in severe uncontrolled hypertension (SBP >=180 and/or DBP >=110 mmHg).'); }
        if (crcl < 15) { avoid = true; reasons.push('eGFR <15 or dialysis: not recommended.'); }
        else if (crcl < 30) { capped = true; dose = '25 mg once daily max (eGFR 15-29)'; reasons.push('eGFR 15-29: max 25 mg.'); }
        if (p.childPugh === 'C') { avoid = true; reasons.push('Child-Pugh C: not recommended.'); }
        else if (p.childPugh === 'B') { capped = true; dose = '25 mg once daily max (Child-Pugh B)'; reasons.push('Child-Pugh B: max 25 mg.'); }
        if (p.cyp2d6) { score -= 2; reasons.push('Moderate CYP2D6 inhibitor: raises levels of metoprolol, desipramine and other CYP2D6 substrates.'); }
        if (p.digoxin) { score -= 1; reasons.push('Digoxin: start the lowest digoxin dose and monitor levels.'); }
        if (p.cost) reasons.push('Generic mirabegron ER available in the US since 2024.');
      }
      if (d.id === 'vibe') {
        if (crcl < 15) { avoid = true; reasons.push('End-stage renal disease: not recommended.'); }
        if (p.childPugh === 'C') { avoid = true; reasons.push('Severe hepatic impairment: not recommended.'); }
        if (p.digoxin) { score -= 1; reasons.push('Digoxin: measure levels before starting.'); }
        if (p.bpHigh) reasons.push('No hypertension warning on the vibegron label; still recheck BP.');
        if (p.swallowing) { score += 1; reasons.push('Tablet may be crushed into about 15 mL applesauce (label).'); }
        if (p.cost) { score -= 2; reasons.push('Brand only in the US at last check; confirm coverage.'); }
      }
      if (age >= 65 || p.cognitive) reasons.push('No anticholinergic burden (not on the ACB or Beers anticholinergic lists).');
    }
    if (avoid) score = 0;
    score = clamp(score, 0, 11);
    const verdict: DrugPick['verdict'] = avoid ? 'avoid' : score < 9 || capped ? 'caution' : 'ok';
    if (!reasons.length) reasons.push('No label contraindication or caution among the features you set.');
    return { id: d.id, name: d.name, cls: d.cls, score, verdict, dose, reasons };
  });
  const rank = { ok: 0, caution: 1, avoid: 2 } as const;
  return out.sort((a, b) => rank[a.verdict] - rank[b.verdict] || b.score - a.score);
}

/* ───────────── UI type classifier */

export interface UiAnswers {
  stress: boolean; // leaks with cough, sneeze, lift, exercise
  urgency: boolean; // leaks with a sudden urge
  predominant: 'stress' | 'urgency' | 'equal';
  emptying: boolean; // weak stream, dribbling, incomplete emptying, palpable bladder or high PVR
  barrier: boolean; // cannot reach or use the toilet in time (mobility, cognition, environment)
  continuous: boolean; // constant leakage day and night
}
export type UiType = 'stress' | 'urgency' | 'mixed' | 'overflow' | 'functional' | 'continuous' | 'unclear';
export interface UiResult { primary: UiType; also: UiType[]; why: string[]; firstTest: string }

export function classifyUI(a: UiAnswers): UiResult {
  const why: string[] = [];
  const also: UiType[] = [];
  if (a.continuous) {
    why.push('Constant leakage day and night is continuous UI: look for a fistula (after pelvic surgery, radiation or obstructed labour) or an ectopic ureter (girl who is never dry).');
    return { primary: 'continuous', also, why, firstTest: 'Speculum exam for a fistula or ectopic ureteric opening, then imaging or cystoscopy as indicated.' };
  }
  if (a.emptying) {
    why.push('Weak stream, dribbling or incomplete emptying points to leakage from a full bladder (outlet obstruction or detrusor underactivity).');
    if (a.stress || a.urgency) also.push(a.stress && a.urgency ? 'mixed' : a.stress ? 'stress' : 'urgency');
    if (a.barrier) also.push('functional');
    return { primary: 'overflow', also, why, firstTest: 'Post-void residual (bladder scan or catheter) and urinalysis; AUA chronic retention = PVR >300 mL on 2 occasions over 6 months.' };
  }
  let primary: UiType = 'unclear';
  if (a.stress && a.urgency) {
    primary = 'mixed';
    why.push('Leakage with effort and with urgency = mixed UI.');
    if (a.predominant === 'stress') why.push('Stress-predominant: treat as SUI first; the AUA/SUFU SUI index patient includes stress-predominant MUI.');
    else if (a.predominant === 'urgency') why.push('Urgency-predominant: start with OAB therapy; AUA/SUFU asks for more evaluation before SUI surgery.');
    else why.push('Equal bother: treat the most bothersome component first and reassess.');
  } else if (a.stress) {
    primary = 'stress';
    why.push('Leakage on effort, cough or sneeze = stress UI (urethral hypermobility or sphincter deficiency).');
  } else if (a.urgency) {
    primary = 'urgency';
    why.push('Leakage with a sudden compelling desire = urgency UI, part of OAB when no infection or other pathology.');
  }
  if (a.barrier) {
    if (primary === 'unclear') { primary = 'functional'; why.push('Leakage because the toilet cannot be reached or used in time, with no bladder symptom = functional UI.'); }
    else { also.push('functional'); why.push('A mobility, cognitive or access barrier adds a functional component.'); }
  }
  const firstTest: Record<UiType, string> = {
    stress: 'Cough stress test with a comfortably full bladder; before surgery add PVR and urinalysis.',
    urgency: 'Urinalysis (infection, microhematuria); bladder diary; PVR if voiding symptoms or retention risk.',
    mixed: 'Bladder diary to count stress vs urgency episodes; cough stress test; urinalysis; PVR.',
    functional: 'Mobility and cognition screen, toilet access review, medication review (DIAPPERS).',
    overflow: '', continuous: '',
    unclear: 'No leakage pattern selected: take a fuller history and a 3-day bladder diary.',
  };
  if (primary === 'unclear') why.push('Pick at least one leakage pattern.');
  return { primary, also, why, firstTest: firstTest[primary] };
}

/* ───────────── PFMT coach: phase at time t for one set */

export interface PfmtPlan { hold: number; rest: number; reps: number; fast: number }
/** Seconds per fast contraction (1 s squeeze + 1 s release). */
export const FAST_S = 2;

const plan = (p: PfmtPlan) => ({
  hold: clamp(p.hold, 1, 20), rest: clamp(p.rest, 1, 30), reps: Math.round(clamp(p.reps, 1, 20)), fast: Math.round(clamp(p.fast, 0, 10)),
});

/** Total seconds for one set: reps x (hold + rest) + fast contractions x 2 s. */
export function pfmtSetSeconds(p: PfmtPlan) {
  const q = plan(p);
  return q.reps * (q.hold + q.rest) + q.fast * FAST_S;
}

export interface PfmtPhase { phase: 'squeeze' | 'relax' | 'fast' | 'done'; rep: number; left: number; level: number }
/** Where in the set the clock is. level = 0 (relaxed) to 1 (full squeeze) for the animation. */
export function pfmtPhaseAt(p: PfmtPlan, t: number): PfmtPhase {
  const { hold, rest, reps, fast } = plan(p);
  const tt = Math.max(0, fin(t));
  const cycle = hold + rest;
  const slow = reps * cycle;
  if (tt < slow) {
    const rep = Math.floor(tt / cycle) + 1;
    const into = tt - (rep - 1) * cycle;
    if (into < hold) return { phase: 'squeeze', rep, left: hold - into, level: Math.min(1, into / 0.6) };
    return { phase: 'relax', rep, left: cycle - into, level: Math.max(0, 1 - (into - hold) / 0.8) };
  }
  const ft = tt - slow;
  if (ft < fast * FAST_S) {
    const k = Math.floor(ft / FAST_S);
    const into = ft - k * FAST_S;
    return { phase: 'fast', rep: k + 1, left: FAST_S - into, level: into < 1 ? 1 : 0 };
  }
  return { phase: 'done', rep: reps, left: 0, level: 0 };
}

/* ───────────── SUI options: ranking by patient priority */

export type SuiPriority = 'success' | 'least-invasive' | 'no-mesh' | 'fewer-voiding' | 'less-groin';
export interface SuiOption {
  id: string; name: string; invasive: number; mesh: boolean;
  /** headline success (%) used for sorting; outcome definitions differ between trials */
  success: number; successLabel: string; late: string; key: string; recovery: string;
  /** voiding dysfunction or retention needing intervention (%), groin/thigh pain (%) */
  voiding: number; groin: number; src: string[];
}
export const SUI_OPTIONS: SuiOption[] = [
  { id: 'pfmt', name: 'Supervised PFMT', invasive: 0, mesh: false, success: 56, successLabel: 'Self-reported cure 56% vs 6% control (end of treatment)', late: 'Long-term effect not well studied', key: 'Adverse events rare and minor', recovery: 'None; at least 3 months of training', voiding: 0, groin: 0, src: ['ic-cochrane-pfmt'] },
  { id: 'pessary', name: 'Continence pessary or insert', invasive: 1, mesh: false, success: 40, successLabel: 'Much or very much better 40% at 3 mo (behavioral 49%)', late: 'Groups equal by 12 mo', key: 'Fitting, discharge, removal for cleaning', recovery: 'None', voiding: 0, groin: 0, src: ['ic-atlas'] },
  { id: 'bulking', name: 'Bulking (polyacrylamide hydrogel)', invasive: 2, mesh: false, success: 60, successLabel: 'Satisfaction VAS >=80 in 59.8% at 1 y; cough test negative 66.4%', late: 'Top-up injections common', key: 'Perioperative complications 3/113 vs 19/111 with TVT', recovery: 'Same day', voiding: 0, groin: 0, src: ['ic-pahg-tvt', 'ic-fda-bulkamid'] },
  { id: 'rp', name: 'Retropubic midurethral sling', invasive: 3, mesh: true, success: 81, successLabel: 'Objective success 80.8% at 12 mo', late: '51.3% at 5 y (strict composite)', key: 'Voiding dysfunction needing surgery 2.7%; more bladder perforation', recovery: 'Day case; light activity for some weeks', voiding: 2.7, groin: 4.0, src: ['ic-tomus', 'ic-tomus5'] },
  { id: 'to', name: 'Transobturator midurethral sling', invasive: 3, mesh: true, success: 78, successLabel: 'Objective success 77.7% at 12 mo', late: '43.4% at 5 y (strict composite)', key: 'Groin/thigh neurologic symptoms 9.4%; voiding surgery 0%', recovery: 'Day case; light activity for some weeks', voiding: 0, groin: 9.4, src: ['ic-tomus', 'ic-tomus5'] },
  { id: 'sis', name: 'Single-incision mini-sling', invasive: 3, mesh: true, success: 79, successLabel: 'Patient-reported success 79.1% at 15 mo', late: '72.0% at 36 mo (standard sling 66.8%)', key: 'Mesh exposure 3.3%; dyspareunia 11.7% vs 4.8%; groin/thigh pain 14.1%', recovery: 'Day case', voiding: 0, groin: 14.1, src: ['ic-sims'] },
  { id: 'afs', name: 'Autologous fascial sling', invasive: 4, mesh: false, success: 66, successLabel: 'Stress-specific success 66% at 24 mo (overall 47%)', late: 'Retreatment 4%', key: 'More UTI, voiding difficulty and urge UI than Burch', recovery: 'Abdominal and vaginal incisions; longer recovery', voiding: 6, groin: 0, src: ['ic-sister', 'ic-aua-sui'] },
  { id: 'burch', name: 'Burch colposuspension', invasive: 4, mesh: false, success: 49, successLabel: 'Stress-specific success 49% at 24 mo (overall 38%)', late: 'Retreatment 13%', key: 'Wound problems; fewer voiding problems than fascial sling', recovery: 'Open or laparoscopic; longer recovery', voiding: 1, groin: 0, src: ['ic-sister', 'ic-aua-sui'] },
];

/** Order options by the priority; ties broken by success. Returns ids. */
export function rankSui(priority: SuiPriority): string[] {
  const o = [...SUI_OPTIONS];
  const by = (f: (x: SuiOption) => number) => o.sort((a, b) => f(a) - f(b) || b.success - a.success);
  if (priority === 'success') o.sort((a, b) => b.success - a.success);
  else if (priority === 'least-invasive') by((x) => x.invasive);
  else if (priority === 'no-mesh') by((x) => (x.mesh ? 1 : 0));
  else if (priority === 'fewer-voiding') by((x) => x.voiding);
  else by((x) => x.groin);
  return o.map((x) => x.id);
}

/* ───────────── Hand-worked checks */

const pick = (p: Partial<OabPatient>) => scoreOabDrugs({ ...OAB_DEFAULT, ...p });
const find = (r: DrugPick[], id: OabDrugId) => r.find((x) => x.id === id)?.score ?? -1;
const typeCode: Record<UiType, number> = { stress: 1, urgency: 2, mixed: 3, overflow: 4, functional: 5, continuous: 6, unclear: 0 };
const ui = (a: Partial<UiAnswers>) => typeCode[classifyUI({ stress: false, urgency: false, predominant: 'equal', emptying: false, barrier: false, continuous: false, ...a }).primary];
const succ = (id: string) => SUI_OPTIONS.find((x) => x.id === id)?.success ?? -1;
const inv = (id: string) => SUI_OPTIONS.find((x) => x.id === id)?.invasive ?? -1;

export const TESTS: SelfTest[] = [
  ['ACB oxybutynin + diphenhydramine + furosemide = 3+3+1', acbTotal(['oxybutynin', 'diphenhydramine', 'furosemide']).total, 7, 0],
  ['ACB duplicates ignored: oxybutynin twice = 3', acbTotal(['oxybutynin', 'oxybutynin']).total, 3, 0],
  ['ACB mirabegron + metoprolol = 0+1', acbTotal(['mirabegron', 'metoprolol']).total, 1, 0],
  ['ACB cyclobenzaprine (2) + trazodone (1): definite count 1', acbTotal(['cyclobenzaprine', 'trazodone']).definite, 1, 0],
  ['ACB band total 3 = high (2)', acbBand(3) === 'high' ? 2 : acbBand(3) === 'low' ? 1 : 0, 2, 0],
  ['Picker: glaucoma -> solifenacin score 0', find(pick({ glaucoma: true }), 'soli'), 0, 0],
  ['Picker: severe uncontrolled HTN age 50 -> mirabegron 0 + vibegron 10', find(pick({ bpHigh: true, age: 50 }), 'mira') + find(pick({ bpHigh: true, age: 50 }), 'vibe'), 10, 0],
  ['Picker: age 78 oxybutynin ER = 10-2-2', find(pick({}), 'oxyER'), 6, 0],
  ['Picker: age 78 + other anticholinergic, solifenacin = 10-2-2', find(pick({ otherAnticholinergic: true }), 'soli'), 6, 0],
  ['Picker: age 50 with dementia -> top pick is a beta-3 (1)', ['mira', 'vibe'].includes(pick({ age: 50, cognitive: true })[0].id) ? 1 : 0, 1, 0],
  ['Picker: CYP2D6 substrate age 50, mirabegron = 10-2', find(pick({ age: 50, cyp2d6: true }), 'mira'), 8, 0],
  ['Classifier: cough leak only = stress (1)', ui({ stress: true }), 1, 0],
  ['Classifier: cough + urge leak = mixed (3)', ui({ stress: true, urgency: true }), 3, 0],
  ['Classifier: dribbling with urge leak = overflow (4)', ui({ urgency: true, emptying: true }), 4, 0],
  ['Classifier: barrier only = functional (5)', ui({ barrier: true }), 5, 0],
  ['Classifier: continuous leak = continuous (6)', ui({ continuous: true, stress: true }), 6, 0],
  ['PFMT set 10 reps x (6+6) + 3 fast x 2 = 126 s', pfmtSetSeconds({ hold: 6, rest: 6, reps: 10, fast: 3 }), 126, 0],
  ['PFMT t = 13 s with hold 6 rest 6 is rep 2', pfmtPhaseAt({ hold: 6, rest: 6, reps: 10, fast: 3 }, 13).rep, 2, 0],
  ['SUI rank by success: first = retropubic (81)', succ(rankSui('success')[0]), 81, 0],
  ['SUI rank least invasive: first = PFMT (invasive 0)', inv(rankSui('least-invasive')[0]), 0, 0],
];
