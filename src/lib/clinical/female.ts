import type { SelfTest } from './types';

/* Female pelvic medicine: POP-Q staging, pessary fitting logic, rUTI definitions, prophylaxis arithmetic,
   vaginal-therapy dose calendars, bladder-diary simulation and PPS cumulative dose.
   Every rule is checked in /mnt/project-files/uroflow-work/verified-female.md. */

const clamp = (v: number, lo: number, hi: number) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);
const r1 = (v: number) => Math.round(v * 10) / 10;

/* ───────────────────────── POP-Q (Bump 1996; staging as on the NIDDK SISTEr/TOMUS POP-Q forms) */

export interface PopQ {
  Aa: number; Ba: number; C: number;
  gh: number; pb: number; tvl: number;
  Ap: number; Bp: number; D: number | null; // D omitted after hysterectomy
}
export type PopPoint = 'Aa' | 'Ba' | 'C' | 'D' | 'Ap' | 'Bp';
export interface PopStage { stage: 0 | 1 | 2 | 3 | 4; leading: number; leadingPoints: PopPoint[]; compartment: string; rule: string }

export const POINT_INFO: Record<PopPoint | 'gh' | 'pb' | 'tvl', { name: string; where: string; range: string }> = {
  Aa: { name: 'Point Aa', where: 'Anterior wall, 3 cm proximal to the hymen (about the urethrovesical crease)', range: '-3 to +3 cm' },
  Ba: { name: 'Point Ba', where: 'Most distal position of the upper anterior wall between Aa and the apex', range: '-3 to +TVL; -3 when no prolapse' },
  C: { name: 'Point C', where: 'Most distal edge of the cervix, or the vaginal cuff after hysterectomy', range: '-TVL to +TVL' },
  D: { name: 'Point D', where: 'Posterior fornix (level of uterosacral attachment); omitted after hysterectomy', range: '-TVL to +TVL' },
  Ap: { name: 'Point Ap', where: 'Posterior wall, 3 cm proximal to the hymen', range: '-3 to +3 cm' },
  Bp: { name: 'Point Bp', where: 'Most distal position of the upper posterior wall between Ap and the apex', range: '-3 to +TVL; -3 when no prolapse' },
  gh: { name: 'Genital hiatus (gh)', where: 'Middle of the external urethral meatus to the posterior hymen', range: '> 0 cm' },
  pb: { name: 'Perineal body (pb)', where: 'Posterior margin of the genital hiatus to the mid-anal opening', range: '> 0 cm' },
  tvl: { name: 'Total vaginal length (tvl)', where: 'Greatest depth of the vagina with C or D reduced to its normal position', range: '> 0 cm' },
};

const COMPARTMENT: Record<PopPoint, string> = { Aa: 'anterior', Ba: 'anterior', C: 'apical', D: 'apical', Ap: 'posterior', Bp: 'posterior' };

export function fmt(v: number) { const x = r1(v); return x > 0 ? `+${x}` : `${x}`; }

/** Leading edge = most distal (largest) value among the six points. */
export function popqLeading(p: PopQ): { value: number; points: PopPoint[] } {
  const pts: [PopPoint, number][] = [['Aa', p.Aa], ['Ba', p.Ba], ['C', p.C], ['Ap', p.Ap], ['Bp', p.Bp]];
  if (p.D !== null) pts.push(['D', p.D]);
  const value = Math.max(...pts.map(([, v]) => v));
  return { value, points: pts.filter(([, v]) => v === value).map(([k]) => k) };
}

/** POP-Q stage with the rule that fired. */
export function popqStage(p: PopQ): PopStage {
  const tvl = Math.max(1, p.tvl);
  const lead = popqLeading(p);
  const comps = [...new Set(lead.points.map((k) => COMPARTMENT[k]))].join(' + ');
  const cOk = p.C <= -(tvl - 2);
  const dOk = p.D !== null && p.D <= -(tvl - 2);
  if (p.Aa === -3 && p.Ap === -3 && p.Ba === -3 && p.Bp === -3 && (cOk || dOk)) {
    return { stage: 0, leading: lead.value, leadingPoints: lead.points, compartment: 'none', rule: `Aa, Ap, Ba and Bp all at -3 cm and ${cOk ? 'C' : 'D'} at or above -(TVL-2) = ${-(tvl - 2)} cm` };
  }
  const L = lead.value;
  if (L < -1) return { stage: 1, leading: L, leadingPoints: lead.points, compartment: comps, rule: `Stage 0 criteria not met and the leading edge (${fmt(L)} cm) is more than 1 cm above the hymen (< -1)` };
  if (L <= 1) return { stage: 2, leading: L, leadingPoints: lead.points, compartment: comps, rule: `Leading edge (${fmt(L)} cm) lies within 1 cm of the hymen (-1 to +1)` };
  if (L < tvl - 2) return { stage: 3, leading: L, leadingPoints: lead.points, compartment: comps, rule: `Leading edge (${fmt(L)} cm) is more than 1 cm beyond the hymen but less than +(TVL-2) = +${tvl - 2} cm` };
  return { stage: 4, leading: L, leadingPoints: lead.points, compartment: comps, rule: `Leading edge (${fmt(L)} cm) reaches at least +(TVL-2) = +${tvl - 2} cm: essentially complete eversion` };
}

/** Impossible or implausible POP-Q combinations: errors break the definitions, warnings are anatomically unlikely. */
export function popqCheck(p: PopQ): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const t = p.tvl;
  if (!(t > 0)) errors.push('TVL must be greater than 0.');
  if (!(p.gh > 0)) errors.push('gh must be greater than 0.');
  if (!(p.pb > 0)) errors.push('pb must be greater than 0.');
  for (const k of ['Aa', 'Ap'] as const) if (p[k] < -3 || p[k] > 3) errors.push(`${k} is fixed 3 cm from the hymen, so it can only range from -3 to +3 cm.`);
  if (p.Ba < p.Aa) errors.push(`Ba (${fmt(p.Ba)}) cannot sit above Aa (${fmt(p.Aa)}): Ba is the most distal point of a segment that ends at Aa.`);
  if (p.Bp < p.Ap) errors.push(`Bp (${fmt(p.Bp)}) cannot sit above Ap (${fmt(p.Ap)}): Bp is the most distal point of a segment that ends at Ap.`);
  for (const k of ['Ba', 'Bp'] as const) if (p[k] < -3 || p[k] > t) errors.push(`${k} ranges from -3 to +TVL (+${t}).`);
  if (Math.abs(p.C) > t) errors.push(`C cannot lie further than TVL (${t} cm) from the hymen.`);
  if (p.D !== null && Math.abs(p.D) > t) errors.push(`D cannot lie further than TVL (${t} cm) from the hymen.`);
  if (p.D !== null && p.D > p.C) warnings.push('D (posterior fornix) is lower than C (cervix): the fornix normally lies proximal to the cervix. Re-measure.');
  if (p.C > p.Ba + 4 && p.C > 1) warnings.push('C is far beyond the anterior wall: look for cervical elongation, and check that Ba was measured at maximal strain.');
  return { errors, warnings };
}

export const POPQ_PRESETS: { id: string; label: string; p: PopQ; note: string }[] = [
  { id: 'normal', label: 'Normal support', p: { Aa: -3, Ba: -3, C: -8, gh: 2, pb: 3, tvl: 10, Ap: -3, Bp: -3, D: -10 }, note: 'Every wall point at -3 and the cervix high: stage 0.' },
  { id: 'cysto', label: 'Stage II anterior', p: { Aa: 0, Ba: 1, C: -6, gh: 4, pb: 3, tvl: 9, Ap: -2, Bp: -2, D: -8 }, note: 'Anterior wall bulges to the hymen: the common symptomatic cystocele.' },
  { id: 'uterine', label: 'Stage III uterine', p: { Aa: -1, Ba: -1, C: 3, gh: 5, pb: 2.5, tvl: 9, Ap: -2, Bp: -2, D: 0 }, note: 'Cervix leads, 3 cm beyond the hymen: apical (level I) failure.' },
  { id: 'vault', label: 'Post-hysterectomy vault', p: { Aa: -2, Ba: 2, C: 2, gh: 4, pb: 3, tvl: 8, Ap: -1, Bp: 1, D: null }, note: 'No cervix: C is the cuff and D is left blank.' },
  { id: 'posterior', label: 'Stage III posterior', p: { Aa: -3, Ba: -3, C: -6, gh: 4.5, pb: 1.5, tvl: 8, Ap: 2, Bp: 5, D: null }, note: 'Bump 1996 example: Bp +5 leads; the cuff at -6 has descended only 2 cm from -8.' },
  { id: 'eversion', label: 'Complete eversion', p: { Aa: 3, Ba: 8, C: 8, gh: 4.5, pb: 1, tvl: 8, Ap: 3, Bp: 8, D: null }, note: 'Leading edge reaches +TVL: stage IV.' },
];

/* ───────────────────────── Sagittal geometry for the POP-Q figure (pure, testable) */

export interface Pt { x: number; y: number }
/** Map a POP-Q depth (cm; negative = inside) and a sideways offset (cm; + = anterior) to SVG coordinates. */
export function sagittalPoint(depth: number, offset: number, H: Pt = { x: 200, y: 250 }, k = 14): Pt {
  const dir = { x: -0.45, y: -0.89 }; // vaginal axis, up and back
  const n = { x: 0.89, y: -0.45 }; // toward anterior (pubis)
  return { x: H.x - depth * k * dir.x + offset * k * n.x, y: H.y - depth * k * dir.y + offset * k * n.y };
}

/** Smooth Catmull-Rom path through points (as SVG cubic Beziers). */
export function smoothPath(pts: Pt[]): string {
  if (pts.length < 2) return '';
  let d = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += ` C${c1.x.toFixed(1)},${c1.y.toFixed(1)} ${c2.x.toFixed(1)},${c2.y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }
  return d;
}

/** Interpolate between rest (normal support) and the measured strain values; t in 0..1. */
export function popqAt(p: PopQ, t: number): PopQ {
  const s = clamp(t, 0, 1);
  const mix = (a: number, b: number) => a + (b - a) * s;
  return {
    Aa: mix(-3, p.Aa), Ba: mix(-3, p.Ba), C: mix(-(p.tvl - 2), p.C), gh: mix(Math.min(p.gh, 2.5), p.gh), pb: p.pb, tvl: p.tvl,
    Ap: mix(-3, p.Ap), Bp: mix(-3, p.Bp), D: p.D === null ? null : mix(-p.tvl, p.D),
  };
}

/* ───────────────────────── Pessary fitting (AUGS-SUNA consensus; IUC 2025 failure predictors; PESSRI; TOPSY) */

export interface PessaryInput {
  compartment: 'anterior' | 'apical' | 'posterior' | 'multi';
  stage: 1 | 2 | 3 | 4;
  hiatus: 'narrow' | 'average' | 'wide';
  shortVagina: boolean;
  priorHyst: boolean;
  priorPopSurgery: boolean;
  sexuallyActive: boolean;
  canSelfManage: boolean;
  ringTrial: 'none' | 'retained' | 'expelled';
}
export interface PessaryPlan { device: 'ring' | 'gellhorn' | 'donut'; name: string; reasons: string[]; predictors: string[]; care: string[] }

/** IUC 2025 predictors of an unsuccessful fitting trial that are present. */
export function pessaryPredictors(i: PessaryInput): string[] {
  const out: string[] = [];
  if (i.priorPopSurgery) out.push('previous prolapse surgery');
  if (i.priorHyst) out.push('previous hysterectomy');
  if (i.shortVagina) out.push('short vaginal length');
  if (i.hiatus === 'wide') out.push('wide genital hiatus');
  if (i.compartment === 'posterior' || i.compartment === 'multi') out.push('posterior compartment involved');
  return out;
}

export function pessaryPlan(i: PessaryInput): PessaryPlan {
  const predictors = pessaryPredictors(i);
  const reasons: string[] = [];
  let device: PessaryPlan['device'] = 'ring';
  if (i.ringTrial === 'expelled') {
    device = i.canSelfManage && i.sexuallyActive ? 'donut' : 'gellhorn';
    reasons.push('The ring came out with Valsalva, so move to a space-filling pessary (Gellhorn, donut or cube); these often succeed where a support pessary fails.');
    if (device === 'donut') reasons.push('She wants to remove it herself: a donut can be self-managed, whereas a Gellhorn stem makes self-removal hard (TOPSY excluded Gellhorn and cube users from self-management).');
    else reasons.push('A Gellhorn is hard to remove yourself, so it is usually clinician-managed.');
  } else if (i.stage === 4 && i.hiatus === 'wide') {
    device = 'gellhorn';
    reasons.push('Complete eversion with a wide hiatus rarely holds a ring: start with a space-filling device and keep the ring as the alternative.');
  } else {
    reasons.push('Ring with support is the most used pessary and can be tried for every type and stage of prolapse (AUGS-SUNA).');
    reasons.push('Ring with support and Gellhorn relieved bulge and voiding symptoms equally in the PESSRI crossover trial.');
  }
  if (i.ringTrial === 'retained') reasons.push('The trial device stayed in with Valsalva and was comfortable: that is the fitting endpoint. With urinary symptoms, check the post-void residual before she leaves.');
  if (predictors.length >= 3 && i.ringTrial !== 'retained') reasons.push(`${predictors.length} predictors of fitting failure are present: offer the trial, and discuss surgery or colpocleisis early if two devices fail.`);
  const care = [
    'First review within 4 weeks of fitting.',
    i.canSelfManage
      ? 'Self-management: remove and clean as needed and see the clinician once a year (TOPSY: same quality of life, fewer complications than clinic care).'
      : 'Clinician-managed: maintenance visit every 3-6 months to remove, clean and inspect the vagina.',
    'Vaginal estrogen may be considered to support long-term use; use it therapeutically if erythema or abrasion appears.',
    'Erosion or ulceration: usually remove the pessary until healed. More discharge alone is usually not infection.',
  ];
  const names: Record<PessaryPlan['device'], string> = { ring: 'Ring with support', gellhorn: 'Gellhorn (space-filling)', donut: 'Donut (space-filling)' };
  return { device, name: names[device], reasons, predictors, care };
}

/* ───────────────────────── Recurrent UTI definitions (AUA/CUA/SUFU 2025 vs EAU 2026) */

/** monthsAgo of each culture-documented episode (0 = now). AUA: 2 within a 6-month window in the past 12 months. EAU: 3 in 12 months or 2 in the last 6 months. */
export function ruti(monthsAgo: number[]): { aua: boolean; eau: boolean; inYear: number; closestGap: number } {
  const xs = monthsAgo.filter((m) => Number.isFinite(m) && m >= 0 && m <= 12).sort((a, b) => a - b);
  let gap = Infinity;
  for (let i = 1; i < xs.length; i++) gap = Math.min(gap, xs[i] - xs[i - 1]);
  const aua = gap <= 6;
  const eau = xs.length >= 3 || xs.filter((m) => m <= 6).length >= 2;
  return { aua, eau, inYear: xs.length, closestGap: Number.isFinite(gap) ? r1(gap) : -1 };
}

/* ───────────────────────── Prophylaxis arithmetic */

export function expectedEpisodes(baselinePerYear: number, rr: number) { return r1(clamp(baselinePerYear, 0, 24) * clamp(rr, 0, 5)); }
/** Risk ratio from two proportions (guarded). */
export function riskRatio(a: number, b: number) { return b > 0 ? Math.round((a / b) * 100) / 100 : 0; }

/* ───────────────────────── Vaginal therapy dose calendars (AUA/SUFU/AUGS GSM 2025 Table 4; labels) */

export type Regimen = 'e2-insert' | 'e2-cream' | 'ce-cream' | 'e2-ring' | 'dhea' | 'ospemifene';
/** Dose days 1..days: 14 days daily, then twice weekly (days 15, 18, 22, 25 ...); ring every 90 days; DHEA and ospemifene daily. */
export function doseDays(reg: Regimen, days: number): boolean[] {
  const n = Math.round(clamp(days, 1, 120));
  return Array.from({ length: n }, (_, i) => {
    const d = i + 1;
    if (reg === 'dhea' || reg === 'ospemifene') return true;
    if (reg === 'e2-ring') return (d - 1) % 90 === 0;
    if (d <= 14) return true;
    const w = (d - 15) % 7;
    return w === 0 || w === 3;
  });
}
export function doseCount(reg: Regimen, days: number) { return doseDays(reg, days).filter(Boolean).length; }

/* ───────────────────────── Bladder diary simulation: IC/BPS versus OAB */

export interface DiaryVoid { t: number; vol: number; leak: boolean; score: number }
export interface DiaryPoint { t: number; score: number }

/** IC/BPS: pain rises with filling; she voids when pain reaches her tolerance; voiding relieves the pain. */
export function bpsDiary(painVolume: number, fillRate = 60, hours = 16, flare = false): { voids: DiaryVoid[]; trace: DiaryPoint[] } {
  const thr = clamp(painVolume, 40, 500) * (flare ? 0.6 : 1);
  const rate = clamp(fillRate, 20, 200);
  const H = clamp(hours, 1, 24);
  const voids: DiaryVoid[] = [];
  const trace: DiaryPoint[] = [];
  let vol = 0;
  const dt = 0.05;
  const steps = Math.round(H / dt);
  for (let k = 0; k <= steps; k++) {
    const t = k * dt;
    vol += rate * dt;
    const score = Math.min(10, (vol / thr) * 7);
    trace.push({ t, score });
    if (vol >= thr - 1e-9) { voids.push({ t: Math.round(t * 100) / 100, vol: Math.round(vol), leak: false, score: r1(score) }); vol = 0; trace.push({ t, score: 0.5 }); }
  }
  return { voids, trace };
}

/** OAB: urgency arrives as sudden waves that are not tied to a fixed volume; some end in leakage. Deterministic pseudo-random. */
export function oabDiary(severity: number, fillRate = 60, hours = 16, seed = 3): { voids: DiaryVoid[]; trace: DiaryPoint[] } {
  const sev = clamp(severity, 0, 10);
  const rate = clamp(fillRate, 20, 200);
  const H = clamp(hours, 1, 24);
  let s = seed;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  const voids: DiaryVoid[] = [];
  const trace: DiaryPoint[] = [];
  let vol = 0;
  let wave = 0;
  const dt = 0.05;
  const steps = Math.round(H / dt);
  for (let k = 0; k <= steps; k++) {
    const t = k * dt;
    vol += rate * dt;
    if (wave <= 0 && vol > 60 && rnd() < 0.02 + sev * 0.012) wave = 0.01;
    if (wave > 0) wave += dt * 6;
    const urgency = wave > 0 ? Math.min(10, wave * 4) : Math.min(2, vol / 200);
    trace.push({ t, score: urgency });
    if ((wave > 0 && urgency >= 8) || vol >= 450) {
      const leak = wave > 0 && sev >= 6 && rnd() < sev / 14;
      voids.push({ t: Math.round(t * 100) / 100, vol: Math.round(vol), leak, score: r1(urgency) });
      vol = 0; wave = 0;
      trace.push({ t, score: 0 });
    }
  }
  return { voids, trace };
}

export function diaryStats(v: DiaryVoid[]) {
  const n = v.length;
  const mean = n ? Math.round(v.reduce((a, x) => a + x.vol, 0) / n) : 0;
  const max = n ? Math.max(...v.map((x) => x.vol)) : 0;
  return { n, mean, max, leaks: v.filter((x) => x.leak).length };
}

/* ───────────────────────── Pentosan polysulfate cumulative dose (label 300 mg/day; Wang 2020 thresholds) */

export function ppsGrams(mgPerDay: number, years: number) { return Math.round((clamp(mgPerDay, 0, 600) * 365 * clamp(years, 0, 30)) / 100) / 10; }
export function ppsYearsTo(grams: number, mgPerDay: number) { const d = clamp(mgPerDay, 1, 600); return r1((Math.max(0, grams) * 1000) / (d * 365)); }

/* ───────────────────────── Self-tests (hand-worked) */

const P = (id: string) => POPQ_PRESETS.find((x) => x.id === id)!.p;
const base: PessaryInput = { compartment: 'anterior', stage: 2, hiatus: 'average', shortVagina: false, priorHyst: false, priorPopSurgery: false, sexuallyActive: true, canSelfManage: true, ringTrial: 'none' };
export const TESTS: SelfTest[] = [
  ['POP-Q normal support = stage 0', popqStage(P('normal')).stage, 0, 0],
  ['POP-Q Aa -2, Ba -2, C -7, tvl 10 = stage I', popqStage({ Aa: -2, Ba: -2, C: -7, gh: 3, pb: 3, tvl: 10, Ap: -3, Bp: -3, D: -9 }).stage, 1, 0],
  ['POP-Q Ba +1 leads = stage II', popqStage(P('cysto')).stage, 2, 0],
  ['POP-Q leading edge exactly -1 = stage II', popqStage({ Aa: -1, Ba: -1, C: -6, gh: 3, pb: 3, tvl: 9, Ap: -3, Bp: -3, D: -8 }).stage, 2, 0],
  ['POP-Q cervix +3, tvl 9 = stage III', popqStage(P('uterine')).stage, 3, 0],
  ['POP-Q Bump posterior example Bp +5, tvl 8 = stage III', popqStage(P('posterior')).stage, 3, 0],
  ['POP-Q leading +6 with tvl 8 = stage IV (>= TVL-2)', popqStage({ Aa: 3, Ba: 6, C: 6, gh: 5, pb: 2, tvl: 8, Ap: 0, Bp: 2, D: null }).stage, 4, 0],
  ['POP-Q complete eversion = stage IV', popqStage(P('eversion')).stage, 4, 0],
  ['POP-Q Ba above Aa is flagged as one error', popqCheck({ Aa: 1, Ba: -1, C: -6, gh: 3, pb: 3, tvl: 9, Ap: -3, Bp: -3, D: -8 }).errors.length, 1, 0],
  ['Sagittal map: depth -10 cm lies 140 px up the axis', sagittalPoint(-10, 0).y, 250 - 140 * 0.89, 0.01],
  ['Pessary: ring expelled, clinician-managed -> Gellhorn (1)', pessaryPlan({ ...base, compartment: 'apical', stage: 3, sexuallyActive: false, canSelfManage: false, ringTrial: 'expelled' }).device === 'gellhorn' ? 1 : 0, 1, 0],
  ['Pessary: stage II anterior, untried -> ring (1)', pessaryPlan(base).device === 'ring' ? 1 : 0, 1, 0],
  ['Pessary predictors: post-hysterectomy + wide hiatus + posterior = 3', pessaryPredictors({ ...base, compartment: 'posterior', hiatus: 'wide', priorHyst: true }).length, 3, 0],
  ['rUTI AUA: episodes 1 and 5 months ago = recurrent', ruti([1, 5]).aua ? 1 : 0, 1, 0],
  ['rUTI AUA: episodes 1 and 9 months ago = not recurrent', ruti([1, 9]).aua ? 1 : 0, 0, 0],
  ['rUTI: 3 episodes at 0, 6 and 12 months include 2 within 6 months', ruti([0, 6, 12]).aua ? 1 : 0, 1, 0],
  ['D-mannose MERIT: 51.0% / 55.7% = RR 0.92', riskRatio(0.51, 0.557), 0.92, 0.005],
  ['Cranberry RR 0.74 on 4 UTIs/year = 3.0 expected', expectedEpisodes(4, 0.74), 3.0, 0.05],
  ['Estradiol insert: 14 daily + twice weekly to day 42 = 22 doses', doseCount('e2-insert', 42), 22, 0],
  ['Estradiol ring: one insertion in 90 days', doseCount('e2-ring', 90), 1, 0],
  ['BPS diary: 60 mL/h, pain at 120 mL, 16 h = 8 voids', diaryStats(bpsDiary(120, 60, 16).voids).n, 8, 0],
  ['PPS 300 mg/day for 5 years = 547.5 g', ppsGrams(300, 5), 547.5, 0.05],
  ['PPS years to 1500 g at 300 mg/day = 13.7', ppsYearsTo(1500, 300), 13.7, 0.05],
];
