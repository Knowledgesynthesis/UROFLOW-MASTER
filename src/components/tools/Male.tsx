/* eslint-disable react-refresh/only-export-components */
import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { Droplets, Hand, Pause, Play, Power, RotateCcw } from 'lucide-react';
import { Frame, Stat } from './Frame';
import { Tree, type TreeNode } from './Kit';
import { Slider, Toggle, Segmented, Verdict, type Tone } from '@/components/ui/Controls';
import { Button } from '@/components/ui/Button';
import { Plot } from '@/components/ui/Plot';
import { pathOf } from '@/lib/plot';
import { cn } from '@/lib/utils';
import * as M from '@/lib/clinical/male';

/* ───────────────────────── shared bits */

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

const RED = 'hsl(0 70% 50%)';
const GREEN = 'hsl(150 60% 40%)';
const AMBER = 'hsl(38 90% 50%)';
const BLUE = 'hsl(215 70% 50%)';
const VIOLET = 'hsl(262 60% 55%)';
const TEAL = 'hsl(180 60% 38%)';
const f0 = (v: number) => (Number.isFinite(v) ? Math.round(v).toString() : '–');
const f1 = (v: number) => (Number.isFinite(v) ? v.toFixed(1) : '–');
const f2 = (v: number) => (Number.isFinite(v) ? v.toFixed(2) : '–');

/* ───────────────────────── 1. IPSS calculator */

const IPSS_ITEMS = [
  { k: 'Incomplete emptying', q: 'Felt the bladder was not empty after voiding', g: 'v' },
  { k: 'Frequency', q: 'Had to void again less than 2 hours after voiding', g: 's' },
  { k: 'Intermittency', q: 'Stream stopped and started several times', g: 'v' },
  { k: 'Urgency', q: 'Found it difficult to postpone voiding', g: 's' },
  { k: 'Weak stream', q: 'Had a weak urinary stream', g: 'v' },
  { k: 'Straining', q: 'Had to push or strain to begin voiding', g: 'v' },
  { k: 'Nocturia', q: 'Times up at night to void, from bedtime to rising', g: 's' },
] as const;
const FREQ_LABELS = ['Not at all', '<1 in 5', '<Half', '~Half', '>Half', 'Almost always'];
const NOCT_LABELS = ['None', '1', '2', '3', '4', '5+'];
const QOL_LABELS = ['Delighted', 'Pleased', 'Mostly satisfied', 'Mixed', 'Mostly dissatisfied', 'Unhappy', 'Terrible'];
type IpssPreset = 'bpo' | 'storage' | 'mild';
const IPSS_PRESETS: Record<IpssPreset, { items: number[]; qol: number; l: string }> = {
  bpo: { items: [3, 2, 3, 1, 4, 3, 2], qol: 4, l: 'Weak stream, 68 y' },
  storage: { items: [1, 4, 0, 4, 1, 0, 3], qol: 5, l: 'Urgency and nocturia' },
  mild: { items: [1, 1, 0, 1, 2, 0, 1], qol: 2, l: 'Mild, little bother' },
};

function IpssCalc() {
  const [items, setItems] = useState<number[]>(IPSS_PRESETS.bpo.items);
  const [qol, setQol] = useState(IPSS_PRESETS.bpo.qol);
  const [preset, setPreset] = useState<IpssPreset | undefined>('bpo');
  const r = M.ipss(items);
  const set = (i: number, v: number) => { setPreset(undefined); setItems(items.map((x, j) => (j === i ? v : x))); };
  const bandTone: Record<M.IpssBand, Tone> = { none: 'ok', mild: 'ok', moderate: 'warn', severe: 'stop' };
  const bandColor = r.band === 'severe' ? RED : r.band === 'moderate' ? AMBER : GREEN;
  const W = 340;
  const x = (v: number) => 10 + (v / 35) * (W - 20);
  return (
    <Frame id="ipss-calc" title="IPSS calculator" sub="Seven symptom items (0-5 each) plus the quality-of-life item. See the total, the storage and voiding subscores, and what they mean." src={['ml-barry-1992', 'ml-eau-dx', 'ml-aua-bph23', 'ml-ics-male']}>
      <Chips label="Preset" active={preset} onPick={(v) => { setPreset(v); setItems(IPSS_PRESETS[v].items); setQol(IPSS_PRESETS[v].qol); }}
        items={(Object.keys(IPSS_PRESETS) as IpssPreset[]).map((v) => ({ v, l: IPSS_PRESETS[v].l }))} />
      <p className="mt-2 text-xs text-muted-foreground">Over the past month, how often has he… (items paraphrased from the public-domain AUA Symptom Index).</p>
      <div className="mt-2 space-y-2">
        {IPSS_ITEMS.map((it, i) => (
          <div key={it.k} className="rounded-xl border p-2" role="radiogroup" aria-label={`${it.k} score`}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm">
              <span><span className="font-semibold">{i + 1}. {it.k}</span> <span className="text-muted-foreground">{it.q}</span></span>
              <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase" style={{ background: it.g === 's' ? 'hsl(262 60% 55% / .15)' : 'hsl(215 70% 50% / .15)', color: it.g === 's' ? VIOLET : BLUE }}>{it.g === 's' ? 'storage' : 'voiding'}</span>
            </div>
            <div className="mt-1 grid grid-cols-6 gap-1">
              {(it.k === 'Nocturia' ? NOCT_LABELS : FREQ_LABELS).map((lab, v) => (
                <button key={lab} type="button" role="radio" aria-checked={items[i] === v} aria-label={`${it.k}: ${v} (${lab})`} onClick={() => set(i, v)}
                  className={cn('rounded-lg border px-0.5 py-1 text-[10px] leading-tight transition sm:text-xs', items[i] === v ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted')}>
                  <span className="block font-bold">{v}</span><span className="hidden sm:block">{lab}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
        <div className="rounded-xl border p-2" role="radiogroup" aria-label="Quality of life score">
          <div className="text-sm"><span className="font-semibold">QoL.</span> <span className="text-muted-foreground">If he had to live with his urinary condition as it is now, how would he feel?</span></div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {QOL_LABELS.map((lab, v) => (
              <button key={lab} type="button" role="radio" aria-checked={qol === v} aria-label={`Quality of life ${v}: ${lab}`} onClick={() => { setPreset(undefined); setQol(v); }}
                className={cn('rounded-lg border px-0.5 py-1 text-[10px] leading-tight transition', qol === v ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted')}>
                <span className="block font-bold">{v}</span><span className="hidden sm:block">{lab}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3" aria-live="polite">
        <Stat label="IPSS total (0-35)" value={r.total} tone={bandColor} />
        <Stat label="Storage (items 2, 4, 7)" value={`${r.storage} / 15`} tone={VIOLET} />
        <Stat label="Voiding (items 1, 3, 5, 6)" value={`${r.voiding} / 20`} tone={BLUE} />
      </div>
      <svg viewBox={`0 0 ${W} 74`} className="mt-3 h-auto w-full" role="img" aria-label={`IPSS ${r.total} on the 0 to 35 severity scale, ${r.band}`}>
        {[{ a: 0, b: 7, c: GREEN, l: 'Mild 0-7' }, { a: 7, b: 19, c: AMBER, l: 'Moderate 8-19' }, { a: 19, b: 35, c: RED, l: 'Severe 20-35' }].map((z) => (
          <g key={z.l}>
            <rect x={x(z.a)} y={10} width={x(z.b) - x(z.a)} height={16} fill={z.c} opacity={0.25} />
            <text x={(x(z.a) + x(z.b)) / 2} y={40} fontSize={9} textAnchor="middle" fill="currentColor" className="text-muted-foreground">{z.l}</text>
          </g>
        ))}
        <g style={{ transform: `translateX(${x(r.total)}px)`, transition: 'transform .35s ease' }}>
          <polygon points="0,8 -6,0 6,0" fill="currentColor" />
          <line x1={0} x2={0} y1={8} y2={28} stroke="currentColor" strokeWidth={2} />
        </g>
        <rect x={x(0)} y={52} width={Math.max(0, x(r.storage) - x(0))} height={12} fill={VIOLET} opacity={0.8} />
        <rect x={x(r.storage)} y={52} width={Math.max(0, x(r.total) - x(r.storage))} height={12} fill={BLUE} opacity={0.8} />
        <text x={x(0)} y={72} fontSize={9} fill="currentColor" className="text-muted-foreground">storage | voiding share of the total</text>
      </svg>
      <div className="mt-2 space-y-2">
        <Verdict tone={bandTone[r.band]} title={r.band === 'none' ? 'Asymptomatic (0)' : `${r.band[0].toUpperCase()}${r.band.slice(1)} LUTS: IPSS ${r.total}, QoL ${qol} (${QOL_LABELS[qol]})`}>
          {r.band === 'none' || r.band === 'mild'
            ? 'Mild or minimally bothersome LUTS: watchful waiting with lifestyle advice is the EAU strong recommendation; 21% failed over 5 years.'
            : qol >= 3
              ? 'Moderate-severe and bothersome: discuss treatment. Bother (QoL), not the score alone, drives management in both AUA and EAU guidelines.'
              : 'High score with little bother: offer watchful waiting if he prefers; re-score at follow-up.'}
        </Verdict>
        {r.total > 0 && (
          <Verdict tone="info" title={r.storageShare > 0.5 ? `Storage-predominant (${f0(r.storageShare * 100)}% of points)` : `Voiding-predominant (${f0((1 - r.storageShare) * 100)}% of points)`}>
            {r.storageShare > 0.5
              ? 'Keep a 3-day frequency-volume chart, exclude infection and nocturnal polyuria, and check PVR before an antimuscarinic (EAU: avoid if PVR >150 mL). AUA 2026: antimuscarinic or beta-3 agonist, alone or with an alpha-blocker.'
              : 'Fits bladder outlet obstruction or detrusor underactivity; the score cannot tell which. Uroflow and PVR guide the next step; pressure-flow separates the two.'}
          </Verdict>
        )}
        {items[6] >= 2 && <Verdict tone="warn" title={`Nocturia ${items[6]}${items[6] === 5 ? '+' : ''} per night`}>Count only voids preceded and followed by sleep. Keep a frequency-volume chart: night urine above one-third of the 24-h output (label definition) means nocturnal polyuria, which prostate drugs do not fix.</Verdict>}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">The IPSS measures symptoms, not their cause. Incomplete emptying is a post-voiding symptom in ICS terms but is scored with the voiding items by convention. Validation: Cronbach α 0.86, test-retest r 0.92; the mean score fell from 17.6 to 7.1 four weeks after prostatectomy.</p>
    </Frame>
  );
}

/* ───────────────────────── 2. Prostate volume and PSA density */

type VolPreset = 'normal' | 'moderate' | 'large' | 'giant';
const VOL_PRESETS: Record<VolPreset, { l: number; w: number; h: number; psa: number; lab: string }> = {
  normal: { l: 3.5, w: 4.5, h: 2.5, psa: 0.8, lab: 'Young adult ~20 mL' },
  moderate: { l: 4.5, w: 5, h: 4.2, psa: 2.4, lab: '~50 mL' },
  large: { l: 6, w: 7, h: 5.5, psa: 5.1, lab: '~120 mL' },
  giant: { l: 7, w: 8, h: 6.2, psa: 9.0, lab: '~180 mL' },
};
const CAT_LABEL: Record<M.SizeCat, string> = { lt30: '<30', '30to80': '30-80', '80to150': '80-150', gt150: '>150' };

function ProstateDrawing({ l, w, h, lobe }: { l: number; w: number; h: number; lobe: boolean }) {
  const s = 11; // px per cm
  const cx1 = 90, cx2 = 270, cy = 100;
  return (
    <svg viewBox="0 0 360 200" className="h-auto w-full" role="img" aria-label={`Prostate ${f1(w)} cm wide, ${f1(h)} cm antero-posterior and ${f1(l)} cm long`}>
      <text x={cx1} y={14} textAnchor="middle" fontSize={10} fill="currentColor" className="text-muted-foreground">Transverse (W × H)</text>
      <text x={cx2} y={14} textAnchor="middle" fontSize={10} fill="currentColor" className="text-muted-foreground">Sagittal (L × H)</text>
      <g className="text-muted-foreground" stroke="currentColor" strokeOpacity={0.12}>
        {Array.from({ length: 9 }, (_, i) => <line key={`g${i}`} x1={cx1 - 4 * s + i * s} x2={cx1 - 4 * s + i * s} y1={cy - 70} y2={cy + 70} />)}
        {Array.from({ length: 9 }, (_, i) => <line key={`k${i}`} x1={cx2 - 4 * s + i * s} x2={cx2 - 4 * s + i * s} y1={cy - 70} y2={cy + 70} />)}
      </g>
      <ellipse cx={cx1} cy={cy} rx={(w / 2) * s} ry={(h / 2) * s} fill="hsl(215 70% 50% / .22)" stroke={BLUE} strokeWidth={2} style={{ transition: 'all .4s ease' }} />
      <ellipse cx={cx1} cy={cy - (h / 2) * s * 0.15} rx={(w / 2) * s * 0.62} ry={(h / 2) * s * 0.58} fill="hsl(38 90% 50% / .22)" stroke={AMBER} strokeDasharray="3 2" style={{ transition: 'all .4s ease' }} />
      <circle cx={cx1} cy={cy - (h / 2) * s * 0.15} r={3} fill="currentColor" />
      <text x={cx1} y={cy + (h / 2) * s + 14} textAnchor="middle" fontSize={9} fill="currentColor">W {f1(w)} cm · transition zone dashed</text>
      <path d={`M${cx2 - 60},${cy - (h / 2) * s - 4} Q${cx2},${cy - (h / 2) * s - 50} ${cx2 + 60},${cy - (h / 2) * s - 4}`} fill="hsl(50 80% 55% / .18)" stroke="hsl(45 80% 45%)" style={{ transition: 'all .4s ease' }} />
      <text x={cx2 + 50} y={cy - (h / 2) * s - 24} fontSize={9} fill="currentColor" className="text-muted-foreground">bladder</text>
      <ellipse cx={cx2} cy={cy} rx={(l / 2) * s} ry={(h / 2) * s} fill="hsl(215 70% 50% / .22)" stroke={BLUE} strokeWidth={2} style={{ transition: 'all .4s ease' }} />
      {lobe && <ellipse cx={cx2 + 2} cy={cy - (h / 2) * s - 6} rx={Math.max(6, l * 2)} ry={Math.max(5, h * 1.6)} fill="hsl(0 70% 50% / .35)" stroke={RED} style={{ transition: 'all .4s ease' }} />}
      <path d={`M${cx2 + 2},${cy - (h / 2) * s - 2} Q${cx2 + 6},${cy} ${cx2 - (l / 2) * s * 0.5},${cy + (h / 2) * s + 8}`} fill="none" stroke="currentColor" strokeWidth={1.5} strokeDasharray="4 2" />
      <text x={cx2} y={cy + (h / 2) * s + 22} textAnchor="middle" fontSize={9} fill="currentColor">L {f1(l)} cm · H {f1(h)} cm</text>
      {lobe && <text x={cx2 - 70} y={cy - (h / 2) * s - 14} fontSize={9} fill={RED}>median lobe</text>}
    </svg>
  );
}

function ProstateVolume() {
  const [p, setP] = useState(VOL_PRESETS.moderate);
  const [preset, setPreset] = useState<VolPreset | undefined>('moderate');
  const [ari, setAri] = useState(0);
  const [lobe, setLobe] = useState(false);
  const upd = (k: 'l' | 'w' | 'h' | 'psa', v: number) => { setPreset(undefined); setP({ ...p, [k]: v }); };
  const vol = M.ellipsoidVolume(p.l, p.w, p.h);
  const corrected = M.psaOn5ari(p.psa, ari);
  const psad = M.psaDensity(p.psa, vol);
  const cat = M.sizeCategory(vol);
  const fits = M.pickProcedures({ volume: vol, medianLobe: lobe, ejaculation: false, anticoag: false, avoidGeneral: false }).filter((x) => x.fit);
  const W = 340;
  const xs = (v: number) => 12 + (Math.min(v, 200) / 200) * (W - 24);
  const ariOk = M.fiveAriEligible(vol, corrected);
  return (
    <Frame id="prostate-volume" title="Prostate volume, PSA density and what the size opens" sub="Enter three ultrasound diameters. The ellipsoid formula gives the volume; the volume sets the 5-ARI decision and the procedure menu." src={['ml-terris-1991', 'ml-eau-dx', 'ml-ut-tx', 'ml-lbl-fin', 'ml-eau-pca', 'ml-berry-1984']}>
      <Chips label="Preset" active={preset} onPick={(v) => { setPreset(v); setP(VOL_PRESETS[v]); }} items={(Object.keys(VOL_PRESETS) as VolPreset[]).map((v) => ({ v, l: VOL_PRESETS[v].lab }))} />
      <div className="mt-3 grid gap-4 lg:grid-cols-[1fr_1.2fr]">
        <div className="min-w-0 space-y-3">
          <Slider label="Length (cranio-caudal, sagittal)" value={p.l} min={2} max={9} step={0.1} unit=" cm" onChange={(v) => upd('l', v)} />
          <Slider label="Width (transverse)" value={p.w} min={2} max={9} step={0.1} unit=" cm" onChange={(v) => upd('w', v)} />
          <Slider label="Height (antero-posterior)" value={p.h} min={1.5} max={8} step={0.1} unit=" cm" onChange={(v) => upd('h', v)} />
          <Slider label="Serum PSA (as measured)" value={p.psa} min={0} max={20} step={0.1} unit=" ng/mL" onChange={(v) => upd('psa', v)} />
          <Slider label="Months on a 5-ARI" value={ari} min={0} max={24} unit=" mo" onChange={setAri} hint="Finasteride and dutasteride halve PSA by about 6 months." />
          <Toggle label="Median lobe on imaging" hint="Shape matters as much as size" on={lobe} onChange={setLobe} />
        </div>
        <div className="min-w-0">
          <div className="rounded-xl border p-2"><ProstateDrawing l={p.l} w={p.w} h={p.h} lobe={lobe} /></div>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3" aria-live="polite">
            <Stat label="π/6 × L × W × H" value={`${f0(vol)} mL`} tone={BLUE} />
            <Stat label={ari >= 6 ? 'PSA × 2 (5-ARI ≥6 mo)' : 'PSA for decisions'} value={`${f1(corrected)} ng/mL`} />
            <Stat label="PSA density" value={f2(psad)} tone={psad >= 0.15 ? RED : undefined} />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{f1(p.l)} × {f1(p.w)} × {f1(p.h)} × 0.524 = {f0(vol)} mL. A normal young-adult prostate weighs about 20 ± 6 g (Berry 1984). Density uses measured PSA over volume; a 5-ARI lowers both, so density changes less than PSA.</p>
        </div>
      </div>
      <svg viewBox={`0 0 ${W} 64`} className="mt-3 h-auto w-full" role="img" aria-label={`Volume ${f0(vol)} mL on the AUA size scale`}>
        {[{ a: 0, b: 30, k: 'lt30' as M.SizeCat, c: GREEN }, { a: 30, b: 80, k: '30to80' as M.SizeCat, c: BLUE }, { a: 80, b: 150, k: '80to150' as M.SizeCat, c: AMBER }, { a: 150, b: 200, k: 'gt150' as M.SizeCat, c: RED }].map((z) => (
          <g key={z.k}>
            <rect x={xs(z.a)} y={14} width={xs(z.b) - xs(z.a)} height={14} fill={z.c} opacity={z.k === cat ? 0.6 : 0.18} />
            <text x={(xs(z.a) + xs(z.b)) / 2} y={42} textAnchor="middle" fontSize={9} fill="currentColor">{CAT_LABEL[z.k]} mL</text>
          </g>
        ))}
        <line x1={xs(50)} x2={xs(50)} y1={10} y2={32} stroke="currentColor" strokeDasharray="2 2" />
        <text x={xs(50)} y={56} textAnchor="middle" fontSize={8} fill="currentColor" className="text-muted-foreground">PAE ≥50</text>
        <g style={{ transform: `translateX(${xs(vol)}px)`, transition: 'transform .4s ease' }}>
          <polygon points="0,13 -5,4 5,4" fill="currentColor" />
        </g>
      </svg>
      <div className="mt-2 space-y-2">
        <Verdict tone={ariOk ? 'ok' : 'info'} title={ariOk ? '5-ARI is an option (AUA 2026: volume >30 mL and/or PSA >1.5 ng/mL)' : '5-ARI not indicated by size or PSA'}>
          {ariOk ? 'Expect symptom benefit over months, volume reduction of 18-28% over 2-4 years, and fewer retention and surgery events (MTOPS). EAU uses >40 mL as its example threshold.' : 'Below both thresholds a 5-ARI has little tissue to shrink; an alpha-blocker or tadalafil treats the symptoms.'}
        </Verdict>
        <Verdict tone="info" title={`Procedures whose AUA range includes ${f0(vol)} mL${lobe ? ' and that tolerate a median lobe' : ''}`}>
          {fits.length ? fits.map((x) => x.p.short).join(' · ') : 'None in range'}. TURP, laser enucleation and PVP carry no size limit in the AUA statements; EAU sends glands under 30 mL to TUIP and over 80 mL to enucleation or open surgery, so the TURP bar shows 30-80 mL.
        </Verdict>
        {psad >= 0.15 && <Verdict tone="warn" title={`PSA density ${f2(psad)} ng/mL per mL`}>EAU prostate cancer guideline: a density above 0.10-0.15 predicts cancer, and with a negative MRI a density above 0.15-0.20 still carried 27-40% risk of significant cancer in some series. Evaluate before attributing the PSA to BPH.</Verdict>}
      </div>
    </Frame>
  );
}

/* ───────────────────────── 4. BPH work-up pathway */

const WORKUP: Record<string, TreeNode> = {
  start: {
    q: 'A man presents with LUTS. Everyone gets history, exam with DRE, a symptom score with bother, and urinalysis. Any red flag?',
    help: 'AUA 2026 Part I (Clinical Principle) and EAU 2026 (Strong).',
    options: [
      { label: 'None: typical male LUTS', next: 'decision' },
      { label: 'Hematuria, glucosuria or infection on urinalysis', result: { tone: 'stop', title: 'Explain the urinalysis before blaming the prostate', body: 'The urinalysis looks for hematuria, infection, glucosuria and proteinuria. Hematuria needs its own evaluation; glucosuria points to diabetic polyuria; infection is treated and the symptoms re-assessed.', src: ['ml-aua-bph23', 'ml-eau-dx'] } },
      { label: 'Hard or nodular prostate on DRE', result: { tone: 'stop', title: 'Evaluate for prostate cancer first', body: 'A suspicious DRE moves the man into a prostate cancer pathway (PSA, MRI, PSA density). EAU: measure PSA when a cancer diagnosis would change management, after counselling.', src: ['ml-eau-dx', 'ml-eau-pca'] } },
      { label: 'Palpable bladder, overflow leak or neurologic disease', result: { tone: 'warn', title: 'Think retention or neurogenic LUTD', body: 'Measure PVR now, check creatinine and image the kidneys if retention is likely. Neurologic disease puts him outside this pathway; see the retention topic and the neurogenic domain.', src: ['ml-aua-cur', 'ml-eau-dx'] } },
    ],
  },
  decision: {
    q: 'What decision is in front of you?',
    options: [
      { label: 'Mild or not bothersome', result: { tone: 'ok', title: 'Watchful waiting with lifestyle advice', body: 'EAU: offer watchful waiting to men with mild or moderate, minimally bothersome LUTS (Strong); 21% failed over 5 years. AUA 2026: behavioral and lifestyle interventions before or with drugs (Moderate, Grade B). Re-score at follow-up.', src: ['ml-eau-tx', 'ml-ut-tx'] } },
      { label: 'Starting a drug', next: 'drug' },
      { label: 'Storage symptoms or nocturia dominate', result: { tone: 'info', title: 'Frequency-volume chart first', body: 'Keep it for at least 3 days (EAU Strong). Night urine above one-third of 24-h output is nocturnal polyuria. Measure PVR before an antimuscarinic: EAU advises against them above 150 mL. AUA 2026 allows an antimuscarinic or beta-3 agonist alone or with an alpha-blocker (Conditional).', src: ['ml-eau-dx', 'ml-eau-tx', 'ml-ut-tx', 'ml-lbl-noctiva'] } },
      { label: 'Planning a procedure', next: 'proc' },
      { label: 'Six-month review: not better', next: 'fail' },
    ],
  },
  drug: {
    q: 'Will a size estimate change the drug?',
    help: 'AUA 2026: PSA is optional after shared decision-making (Expert Opinion); PVR and uroflow may be obtained (Clinical Principle).',
    options: [
      { label: 'Yes: deciding about a 5-ARI', result: { tone: 'info', title: 'Estimate size: PSA, DRE or imaging', body: 'A 5-ARI is offered for volume >30 mL and/or PSA >1.5 ng/mL (AUA). PSA predicts volume: for >40 mL, PSA >1.6 in the 50s, >2.0 in the 60s, >2.3 in the 70s (EAU). TRUS measures volume better than transabdominal US.', src: ['ml-ut-tx', 'ml-eau-dx'] } },
      { label: 'No: alpha-blocker or tadalafil for symptoms', result: { tone: 'ok', title: 'Treat, then re-evaluate within 6 months', body: 'Uroflow and PVR at baseline help later comparison (EAU: uroflow before any treatment; PVR in the assessment). Re-score the IPSS and review adverse events within 6 months (AUA Clinical Principle).', src: ['ml-ut-eval', 'ml-eau-dx'] } },
    ],
  },
  proc: {
    q: 'Before any procedure, AUA requires a PVR and imaging of prostate volume and shape (median lobe). Does he need pressure-flow studies?',
    options: [
      { label: 'Qmax >10 mL/s, age <50 or >80, voids <150 mL, or failed prior surgery', result: { tone: 'warn', title: 'Pressure-flow before an outlet operation', body: 'EAU (Weak) lists these as indications: a high Qmax, extremes of age, small voided volumes and prior failed invasive treatment raise the chance that detrusor underactivity, not obstruction, explains the symptoms. AUA: urodynamics when diagnostic uncertainty exists.', src: ['ml-eau-dx', 'ml-ut-eval'] } },
      { label: 'Classic picture: older man, Qmax <10 mL/s, voiding LUTS', result: { tone: 'ok', title: 'Size and shape choose the operation', body: 'Cystoscopy may be done before the procedure (AUA). Assess renal function before surgery (EAU Strong). EAU also suggests upper-tract ultrasound in men with LUTS (Weak), especially with large PVR, hematuria or stones. Then use the procedure picker.', src: ['ml-ut-eval', 'ml-eau-dx'] } },
    ],
  },
  fail: {
    q: 'What changed?',
    options: [
      { label: 'Symptoms worse or unchanged', result: { tone: 'warn', title: 'Look for another diagnosis', body: 'AUA: if treatment fails, pursue an alternative diagnosis or treatment (Clinical Principle); urodynamics and cystoscopy may be offered when symptoms worsen (Expert Opinion). Consider detrusor underactivity, OAB, nocturnal polyuria, stricture, stones or cancer.', src: ['ml-ut-eval'] } },
      { label: 'PVR climbing or retention', result: { tone: 'stop', title: 'Move to the retention pathway', body: 'A baseline PVR of 350 mL or more predicted symptom progression (EAU, from MTOPS and ALTESS). Repeat the PVR, check creatinine, image the kidneys and consider an outlet procedure.', src: ['ml-eau-dx', 'ml-aua-cur'] } },
    ],
  },
};
function BphWorkup() {
  return <Tree id="bph-workup" title="Male LUTS work-up walker" sub="Follow the AUA 2026 and EAU 2026 evaluation logic; each result says which test and why." src={['ml-aua-bph26-1', 'ml-ut-eval', 'ml-eau-dx']} start="start" nodes={WORKUP} />;
}

/* ───────────────────────── 5. Procedure picker */

function BphTxPicker() {
  const [vol, setVol] = useState(60);
  const [lobe, setLobe] = useState(false);
  const [ej, setEj] = useState(false);
  const [ac, setAc] = useState(false);
  const [ga, setGa] = useState(false);
  const res = M.pickProcedures({ volume: vol, medianLobe: lobe, ejaculation: ej, anticoag: ac, avoidGeneral: ga });
  const W = 360, rowH = 17, top = 22, left = 66;
  const xs = (v: number) => left + (Math.min(v, 200) / 200) * (W - left - 10);
  const presets = [
    { l: '62 y, 45 mL, wants ejaculation', v: { vol: 45, lobe: false, ej: true, ac: false, ga: false } },
    { l: '78 y, 110 mL on apixaban', v: { vol: 110, lobe: true, ej: false, ac: true, ga: false } },
    { l: '70 y, 60 mL, median lobe, frail', v: { vol: 60, lobe: true, ej: false, ac: false, ga: true } },
  ];
  const nFit = res.filter((r) => r.fit).length;
  return (
    <Frame id="bph-tx-picker" title="Procedure picker by size, shape and priorities" sub="AUA 2026 ties each procedure to a volume range and to median-lobe, bleeding and ejaculation considerations. Set the patient; see which fit and why the others drop out." src={['ml-aua-bph26-3', 'ml-ut-tx', 'ml-modern-urol', 'ml-water', 'ml-water5', 'ml-rezum5', 'ml-lift5', 'ml-madersbacher', 'ml-abt-pae', 'ml-gilling-holep', 'ml-itind']}>
      <div className="flex flex-wrap gap-1.5">
        {presets.map((p) => (
          <button key={p.l} type="button" onClick={() => { setVol(p.v.vol); setLobe(p.v.lobe); setEj(p.v.ej); setAc(p.v.ac); setGa(p.v.ga); }} className="rounded-full border px-2.5 py-1 text-xs font-medium hover:border-primary hover:bg-primary/5">{p.l}</button>
        ))}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Slider label="Prostate volume (imaging)" value={vol} min={15} max={250} step={5} unit=" mL" onChange={setVol} />
        <div className="grid gap-2">
          <Toggle label="Obstructing median lobe" on={lobe} onChange={setLobe} />
          <Toggle label="Preserve antegrade ejaculation" on={ej} onChange={setEj} />
          <Toggle label="Anticoagulated or high bleeding risk" on={ac} onChange={setAc} />
          <Toggle label="Avoid spinal or general anaesthesia" on={ga} onChange={setGa} />
        </div>
      </div>
      <div className="mt-3 overflow-x-auto rounded-xl border p-2">
        <svg viewBox={`0 0 ${W} ${top + rowH * M.PROCS.length + 18}`} className="h-auto w-full min-w-[320px]" role="img" aria-label={`Size ranges of ${M.PROCS.length} procedures with the patient's ${vol} mL marked`}>
          {[0, 30, 50, 80, 150, 200].map((t) => (
            <g key={t} className="text-muted-foreground">
              <line x1={xs(t)} x2={xs(t)} y1={top - 4} y2={top + rowH * M.PROCS.length} stroke="currentColor" strokeOpacity={0.2} />
              <text x={xs(t)} y={top - 8} fontSize={8} textAnchor="middle" fill="currentColor">{t === 200 ? '200+' : t}</text>
            </g>
          ))}
          {res.map((r, i) => (
            <g key={r.p.key}>
              <text x={left - 4} y={top + i * rowH + 11} fontSize={9} textAnchor="end" fill="currentColor" fontWeight={r.fit ? 700 : 400} opacity={r.fit ? 1 : 0.55}>{r.p.short}</text>
              <rect x={xs(r.p.min)} y={top + i * rowH + 3} width={Math.max(2, xs(r.p.max === Infinity ? 200 : r.p.max) - xs(r.p.min))} height={rowH - 6} rx={4}
                fill={r.fit ? GREEN : 'currentColor'} opacity={r.fit ? 0.7 : 0.15} style={{ transition: 'all .3s' }} />
            </g>
          ))}
          <line x1={xs(vol)} x2={xs(vol)} y1={top - 4} y2={top + rowH * M.PROCS.length} stroke={RED} strokeWidth={2} style={{ transition: 'all .3s' }} />
          <text x={Math.min(xs(vol), W - 20)} y={top + rowH * M.PROCS.length + 12} fontSize={9} textAnchor="middle" fill={RED}>{vol} mL</text>
        </svg>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">Bars show the AUA volume ranges; TURP, laser enucleation and PVP have no AUA size limit. The TURP bar shows the 30-80 mL middle range that EAU leaves between TUIP and open surgery. {nFit} option{nFit === 1 ? '' : 's'} fit this patient.</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2" aria-live="polite">
        {res.map((r) => (
          <div key={r.p.key} className={cn('rounded-xl border p-2.5 text-sm transition', r.fit ? 'border-emerald-500/50 bg-emerald-500/5' : 'opacity-60')}>
            <div className="flex items-baseline justify-between gap-2"><span className="font-semibold">{r.p.name}</span><span className="shrink-0 text-xs text-muted-foreground">{r.p.anesthesia}</span></div>
            <div className="text-xs text-muted-foreground">{r.p.grade}</div>
            <div className="mt-1 text-xs">{r.fit ? r.p.data : `Drops out: ${r.reasons.join('; ')}.`}</div>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">AUA 2026 also asks you to discuss relative retreatment rates (Moderate, Grade B): ejaculation-sparing, tissue-preserving procedures carry more retreatment (Expert Opinion). HIFU and cryoablation belong in trials only.</p>
    </Frame>
  );
}

/* ───────────────────────── 6. Medical therapy timeline */

function MedTimeline() {
  const [show, setShow] = useState<Record<M.Arm, boolean>>({ ab: true, ari: true, combo: true });
  const [m, setM] = useState(6);
  const [psa0, setPsa0] = useState(3.0);
  const arms: { k: M.Arm; l: string; c: string }[] = [{ k: 'ab', l: 'Alpha-blocker', c: BLUE }, { k: 'ari', l: '5-ARI', c: AMBER }, { k: 'combo', l: 'Combination', c: VIOLET }];
  const months = useMemo(() => Array.from({ length: 97 }, (_, i) => i / 4), []);
  const measured = psa0 * M.psaFraction('ari', m);
  const corrected = M.psaOn5ari(measured, m);
  const yMax = Math.max(4, Math.ceil(psa0 * 1.2));
  return (
    <Frame id="med-timeline" title="Drug timeline: when relief arrives and what PSA does" sub="Schematic curves built from label timings (alpha-blocker within weeks; 5-ARI response up to 6 months; PSA halves by 6 months), with the MTOPS and CombAT outcome numbers beside them." src={['ml-lbl-tam', 'ml-lbl-dut', 'ml-lbl-fin', 'ml-mtops', 'ml-combat', 'ml-eau-tx']}>
      <div className="flex flex-wrap gap-2">
        {arms.map((a) => (
          <button key={a.k} type="button" aria-pressed={show[a.k]} onClick={() => setShow({ ...show, [a.k]: !show[a.k] })}
            className={cn('rounded-full border px-3 py-1 text-xs font-semibold transition', show[a.k] ? 'text-white' : 'opacity-60')} style={{ background: show[a.k] ? a.c : undefined, borderColor: a.c }}>{a.l}</button>
        ))}
      </div>
      <div className="mt-2 grid gap-3 lg:grid-cols-2">
        <div className="min-w-0 rounded-xl border p-2">
          <Plot w={360} h={200} x={[0, 24]} y={[0, 1]} xTicks={[0, 3, 6, 12, 18, 24]} yTicks={[0, 0.5, 1]} xLabel="Months" yLabel="Relief (relative)" title="Relative symptom relief over 24 months">
            {(sx, sy) => (
              <g>
                {arms.filter((a) => show[a.k]).map((a) => <path key={a.k} d={pathOf(months.map((t) => [t, M.symptomRelief(a.k, t)]), sx, sy)} fill="none" stroke={a.c} strokeWidth={2.5} />)}
                <line x1={sx(m)} x2={sx(m)} y1={sy(0)} y2={sy(1)} stroke="currentColor" strokeDasharray="3 3" />
              </g>
            )}
          </Plot>
        </div>
        <div className="min-w-0 rounded-xl border p-2">
          <Plot w={360} h={200} x={[0, 24]} y={[0, yMax]} xTicks={[0, 3, 6, 12, 18, 24]} yTicks={[0, yMax / 2, yMax]} xLabel="Months" yLabel="PSA (ng/mL)" title="Measured PSA on each drug">
            {(sx, sy) => (
              <g>
                {arms.filter((a) => show[a.k]).map((a) => <path key={a.k} d={pathOf(months.map((t) => [t, psa0 * M.psaFraction(a.k, t)]), sx, sy)} fill="none" stroke={a.c} strokeWidth={2.5} strokeDasharray={a.k === 'combo' ? '6 3' : undefined} />)}
                <line x1={sx(m)} x2={sx(m)} y1={sy(0)} y2={sy(yMax)} stroke="currentColor" strokeDasharray="3 3" />
                <line x1={sx(6)} x2={sx(24)} y1={sy(psa0 / 2)} y2={sy(psa0 / 2)} stroke={AMBER} strokeOpacity={0.5} />
                <text x={sx(24) - 2} y={sy(psa0 / 2) - 4} fontSize={9} textAnchor="end" fill={AMBER}>50% of baseline</text>
              </g>
            )}
          </Plot>
        </div>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Slider label="Month" value={m} min={0} max={24} step={0.5} unit=" mo" onChange={setM} />
        <Slider label="Baseline PSA" value={psa0} min={0.5} max={10} step={0.1} unit=" ng/mL" onChange={setPsa0} />
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-live="polite">
        <Stat label="PSA measured on 5-ARI" value={f1(measured)} tone={AMBER} />
        <Stat label={m >= 6 ? 'Doubled for comparison' : 'Not doubled yet (<6 mo)'} value={f1(corrected)} />
        <Stat label="Alpha-blocker relief" value={`${f0(M.symptomRelief('ab', m) * 100)}%`} tone={BLUE} />
        <Stat label="5-ARI relief" value={`${f0(M.symptomRelief('ari', m) * 100)}%`} tone={AMBER} />
      </div>
      <div className="mt-3">
        <div className="text-sm font-semibold">MTOPS (3047 men, mean 4.5 y): reduction in clinical progression vs placebo</div>
        <svg viewBox="0 0 360 86" className="mt-1 h-auto w-full" role="img" aria-label="MTOPS risk reductions: doxazosin 39 percent, finasteride 34 percent, combination 66 percent">
          {[{ l: 'Doxazosin', v: 39, c: BLUE }, { l: 'Finasteride', v: 34, c: AMBER }, { l: 'Combination', v: 66, c: VIOLET }].map((b, i) => (
            <g key={b.l}>
              <text x={76} y={18 + i * 26} fontSize={10} textAnchor="end" fill="currentColor">{b.l}</text>
              <rect x={82} y={8 + i * 26} width={(b.v / 70) * 240} height={14} rx={3} fill={b.c} opacity={0.75} />
              <text x={88 + (b.v / 70) * 240} y={19 + i * 26} fontSize={10} fill="currentColor">{b.v}%</text>
            </g>
          ))}
        </svg>
        <p className="text-xs text-muted-foreground">Progression = AUA-SI rise of 4 points or more, retention, incontinence, renal insufficiency or recurrent UTI. Retention and invasive therapy fell with finasteride (AUR −68%, surgery −64% as cited by EAU; label −67% and −64%) and with combination, not with doxazosin. CombAT (dutasteride + tamsulosin vs tamsulosin, 4 y): AUR −68%, BPH surgery −71%, symptom deterioration −41%; combination was not better than dutasteride alone for AUR or surgery.</p>
      </div>
      <Verdict tone="info" title="Reading the curves">The shapes show timing, not trial effect sizes. Alpha-blockers relax prostatic smooth muscle within days to weeks but neither shrink the gland nor prevent retention. 5-ARIs shrink it 18-28% over 2-4 years and halve PSA, so a PSA that fails to fall, or rises from its nadir, on a 5-ARI needs evaluation.</Verdict>
    </Frame>
  );
}

/* ───────────────────────── 7. Procedure map: what each operation does to the tissue */

type ProcKey = 'turp' | 'holep' | 'pvp' | 'aqua' | 'rezum' | 'pul' | 'tipd' | 'tuip' | 'dcb' | 'pae' | 'sp';
const PROC_INFO: Record<ProcKey, { how: string; src: string[] }> = {
  turp: { how: 'A wire loop resects obstructing transition-zone tissue in strips, from the bladder neck to the verumontanum, leaving a channel. The veru marks the distal limit that protects the external sphincter.', src: ['ml-ut-tx', 'ml-madersbacher', 'ml-water'] },
  holep: { how: 'The laser shells the whole adenoma off the surgical capsule (enucleation); the lobes are pushed into the bladder and morcellated. The capsule stays; the cavity is as wide as the gland was.', src: ['ml-ut-tx', 'ml-gilling-holep'] },
  pvp: { how: 'A laser fibre vaporizes tissue layer by layer to open a channel, with good haemostasis; listed for men at high bleeding risk.', src: ['ml-ut-tx'] },
  aqua: { how: 'An image-guided robotic waterjet ablates a surgeon-mapped contour; the planned cavity can stop short of the veru, which helps preserve ejaculation (anejaculation 10% vs 36% after TURP in WATER).', src: ['ml-water', 'ml-water5', 'ml-water2'] },
  rezum: { how: 'Water vapor injected into each lobe (and the median lobe if needed) releases heat and kills tissue, which is then resorbed; the channel opens gradually rather than at once.', src: ['ml-rezum5'] },
  pul: { how: 'Permanent implants anchor in the capsule and hold the lateral lobes apart, like tie-backs on a curtain. No tissue is removed; not for an obstructing median lobe.', src: ['ml-lift5', 'ml-modern-urol'] },
  tipd: { how: 'A self-expanding nitinol device sits in the prostatic urethra for 5-7 days and its struts press grooves into the tissue at the bladder neck and lobes; it is then removed.', src: ['ml-itind'] },
  tuip: { how: 'One or two full-thickness incisions from the bladder neck toward the veru release a small, tight gland (<30 mL) without removing tissue.', src: ['ml-eau-tx', 'ml-ut-tx'] },
  dcb: { how: 'A drug-coated balloon dilates the prostatic urethra and splits the anterior commissure; the drug coating aims to keep the channel open. AUA 2026: 20-80 mL, prostatic urethral length 32-55 mm, no obstructing median lobe.', src: ['ml-ut-tx'] },
  pae: { how: 'An interventional radiologist occludes the prostatic arteries with microspheres (250-400 μm in the BMJ trial) under local anaesthesia; the ischaemic gland shrinks over weeks. A urologist assesses the patient first.', src: ['ml-abt-pae', 'ml-ut-tx'] },
  sp: { how: 'Through an open, laparoscopic or robotic approach the surgeon removes the adenoma from inside the capsule, the same plane as enucleation. Used for glands >80 mL when enucleation is not available.', src: ['ml-ut-tx', 'ml-eau-tx', 'ml-madersbacher'] },
};
const PROC_ORDER: ProcKey[] = ['turp', 'holep', 'pvp', 'aqua', 'rezum', 'pul', 'tipd', 'tuip', 'dcb', 'pae', 'sp'];

function ProcedureMap() {
  const [k, setK] = useState<ProcKey>('turp');
  const [after, setAfter] = useState(false);
  const p = M.PROCS.find((x) => x.key === k)!;
  const info = PROC_INFO[k];
  const a = after;
  const removeAll = a && (k === 'holep' || k === 'sp');
  const channel = a && (k === 'turp' || k === 'pvp' || k === 'aqua' || k === 'dcb' || k === 'tipd' || k === 'tuip');
  const shrink = a && (k === 'pae' || k === 'rezum') ? 0.82 : 1;
  const spread = a && k === 'pul' ? 10 : 0;
  const medianGone = a && ['turp', 'holep', 'pvp', 'aqua', 'sp', 'rezum'].includes(k);
  const chW = k === 'turp' ? 54 : k === 'pvp' ? 44 : k === 'aqua' ? 50 : k === 'dcb' ? 26 : k === 'tuip' ? 16 : 18;
  const chBottom = k === 'aqua' ? 168 : 182;
  const CARD = 'hsl(var(--card))';
  return (
    <Frame id="procedure-map" title="Procedure map: what each operation does to the prostate" sub="Coronal view of bladder, prostate and sphincter. Pick a procedure, then press Show effect to see the tissue change." src={['ml-aua-bph26-3', 'ml-ut-tx']}>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Procedure">
        {PROC_ORDER.map((x) => {
          const pp = M.PROCS.find((q) => q.key === x)!;
          return <button key={x} type="button" aria-pressed={k === x} onClick={() => { setK(x); setAfter(false); }} className={cn('rounded-full border px-2.5 py-1 text-xs font-medium transition', k === x ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted')}>{pp.short}</button>;
        })}
      </div>
      <div className="mt-3 grid gap-4 lg:grid-cols-[1.1fr_1fr]">
        <div className="min-w-0 rounded-xl border p-2">
          <svg viewBox="0 0 360 260" className="h-auto w-full" role="img" aria-label={`${p.name}, ${after ? 'after' : 'before'} treatment`}>
            <path d="M90,100 Q90,18 180,18 Q270,18 270,100 L196,100 L164,100 Z" fill="hsl(50 80% 55% / .18)" stroke="hsl(45 80% 45%)" />
            <text x={180} y={50} textAnchor="middle" fontSize={10} fill="currentColor" className="text-muted-foreground">bladder</text>
            {/* arteries for PAE */}
            <g opacity={k === 'pae' ? 1 : 0.25} style={{ transition: 'opacity .4s' }}>
              <path d="M40,250 Q70,200 96,160" fill="none" stroke={RED} strokeWidth={2} />
              <path d="M320,250 Q290,200 264,160" fill="none" stroke={RED} strokeWidth={2} />
              {k === 'pae' && a && <g stroke={RED} strokeWidth={3}><path d="M88,166 l10,10 M98,166 l-10,10" /><path d="M262,166 l10,10 M272,166 l-10,10" /></g>}
            </g>
            <g style={{ transform: `scale(${shrink})`, transformOrigin: '180px 150px', transition: 'transform .8s ease' }}>
              <ellipse cx={180} cy={150} rx={86} ry={60} fill="hsl(215 70% 50% / .12)" stroke={BLUE} strokeWidth={2} />
              <text x={262} y={200} fontSize={9} fill={BLUE}>capsule</text>
              <g opacity={removeAll ? 0 : 1} style={{ transition: 'opacity .8s' }}>
                <ellipse cx={148 - spread} cy={150} rx={32} ry={46} fill="hsl(38 90% 50% / .35)" stroke={AMBER} style={{ transition: 'all .8s' }} />
                <ellipse cx={212 + spread} cy={150} rx={32} ry={46} fill="hsl(38 90% 50% / .35)" stroke={AMBER} style={{ transition: 'all .8s' }} />
              </g>
              <ellipse cx={180} cy={102} rx={18} ry={13} fill="hsl(0 70% 50% / .35)" stroke={RED} opacity={medianGone || removeAll ? 0 : 1} style={{ transition: 'opacity .8s' }} />
              {k === 'rezum' && <g opacity={a ? 0.25 : 0.9} style={{ transition: 'opacity .8s' }}>{[[146, 132], [146, 168], [214, 132], [214, 168], [180, 103]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={11} fill="hsl(0 80% 60% / .5)" />)}</g>}
            </g>
            {/* urethra and channel */}
            <line x1={180} y1={100} x2={180} y2={212} stroke="currentColor" strokeWidth={2} />
            {removeAll && <ellipse cx={180} cy={150} rx={70} ry={48} fill={CARD} stroke="currentColor" strokeDasharray="4 3" />}
            {channel && <rect x={180 - chW / 2} y={100} width={chW} height={chBottom - 100} rx={chW / 2.5} fill={CARD} stroke="currentColor" strokeDasharray="4 3" className="fade-in" />}
            {k === 'pul' && a && <g stroke="currentColor" strokeWidth={1.5}>{[128, 170].map((y) => <g key={y}><line x1={172} x2={108} y1={y} y2={y} /><rect x={104} y={y - 3} width={5} height={6} fill="currentColor" /><line x1={188} x2={252} y1={y} y2={y} /><rect x={251} y={y - 3} width={5} height={6} fill="currentColor" /></g>)}</g>}
            {k === 'tipd' && !a && <g stroke={TEAL} strokeWidth={2.5} fill="none"><path d="M180,104 L164,170 L180,184 M180,104 L196,170 L180,184" /></g>}
            {k === 'dcb' && !a && <ellipse cx={180} cy={142} rx={14} ry={40} fill="hsl(180 60% 38% / .3)" stroke={TEAL} />}
            {k === 'tuip' && <g stroke={a ? 'currentColor' : RED} strokeWidth={2} strokeDasharray={a ? '0' : '4 2'}><line x1={172} y1={102} x2={166} y2={176} /><line x1={188} y1={102} x2={194} y2={176} /></g>}
            <circle cx={180} cy={186} r={5} fill="currentColor" />
            <text x={190} y={190} fontSize={9} fill="currentColor">verumontanum</text>
            {k === 'aqua' && <rect x={150} y={170} width={60} height={22} fill="hsl(150 60% 40% / .15)" stroke={GREEN} strokeDasharray="2 2" />}
            <rect x={160} y={214} width={40} height={12} rx={3} fill="hsl(330 60% 55% / .35)" stroke="hsl(330 60% 45%)" />
            <text x={206} y={224} fontSize={9} fill="currentColor">external sphincter</text>
            <line x1={180} y1={226} x2={180} y2={256} stroke="currentColor" strokeWidth={2} />
            <text x={60} y={124} fontSize={9} fill={AMBER}>lateral lobe</text>
            {!medianGone && !removeAll && <text x={202} y={96} fontSize={9} fill={RED}>median lobe</text>}
          </svg>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button onClick={() => setAfter(!after)} aria-pressed={after}>{after ? <RotateCcw className="h-4 w-4" /> : <Play className="h-4 w-4" />}{after ? 'Show before' : 'Show effect'}</Button>
            <span className="text-xs text-muted-foreground">{after ? 'After treatment' : 'Before treatment'}</span>
          </div>
        </div>
        <div className="min-w-0 space-y-2" aria-live="polite">
          <div className="text-lg font-semibold">{p.name}</div>
          <p className="text-sm">{info.how}</p>
          <div className="grid grid-cols-2 gap-2">
            <Stat label="AUA size range" value={p.max === Infinity ? `≥${p.min} mL` : p.min === 0 ? `<${p.max} mL` : `${p.min}-${p.max} mL`} />
            <Stat label="Anaesthesia" value={<span className="text-base">{p.anesthesia}</span>} />
            <Stat label="Median lobe" value={<span className="text-base">{p.medianLobeOk ? 'treatable' : 'not if obstructing'}</span>} />
            <Stat label="Ejaculation" value={<span className="text-base">{p.ejaculationSparing ? 'usually spared' : 'often lost'}</span>} tone={p.ejaculationSparing ? GREEN : AMBER} />
          </div>
          <Verdict tone="info" title={p.grade}>{p.data}</Verdict>
          <p className="text-xs text-muted-foreground">TURP, enucleation and PVP have no AUA size limit; the TURP range shown is the EAU middle range between TUIP ({'<'}30 mL) and open surgery ({'>'}80 mL). Drawings are schematic.</p>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────────────────── 8. Acute retention pathway */

const RET: Record<string, TreeNode> = {
  start: {
    q: 'Who cannot void?',
    options: [
      { label: 'Older man, painful palpable bladder', next: 'drain' },
      { label: 'Child', result: { tone: 'warn', title: 'Children: look for a cause beyond the bladder', body: 'In 97 children (mean 5.3 y) the commonest causes were balanoposthitis and constipation or fecal impaction (15.5% each), then trauma (11.4%) and UTI (7.2%); 2 of 4 infants under 1 year had a tumor. In another series, 17% had a neurological cause. Without a clear cause, examine the back and neurology and image promptly. Treat constipation and inflammation; some children void without a catheter once these are treated.', src: ['ml-schmidt-peds', 'ml-gatti'] } },
      { label: 'Young woman, large painless retention', result: { tone: 'info', title: 'Consider Fowler syndrome after excluding other causes', body: 'Failure of the striated urethral sphincter to relax: large capacity, reduced sensation, high urethral closure pressure. Manage with intermittent catheterization; sacral neuromodulation is the only treatment shown to restore voiding (>70% effective, revision >50%).', src: ['ml-fowler'] } },
    ],
  },
  drain: {
    q: 'How do you empty the bladder?',
    options: [
      { label: 'Urethral catheter, drain completely', next: 'vol' },
      { label: 'Drain in steps, clamping between', result: { tone: 'warn', title: 'Clamping is not supported in acute retention', body: 'A Mayo review found no study supporting gradual emptying: after rapid complete drainage hematuria occurred in 2-16% (rarely significant) and POD in 0.5-52%. One small 2024 RCT in chronic retention (n=60) found more gross hematuria with rapid drainage (50% vs 23%), without a significant transfusion difference. Drain completely and watch the patient.', src: ['ml-nyman', 'ml-odeyemi', 'ml-pod'] } },
      { label: 'Start an alpha-blocker and wait', result: { tone: 'stop', title: 'Drain first', body: 'Acute retention needs drainage now. The alpha-blocker belongs to the trial without catheter: at least 3 days before the voiding trial (AUA 2026).', src: ['ml-ut-tx'] } },
    ],
  },
  vol: {
    q: 'Drained volume and kidneys?',
    options: [
      { label: '>1000 mL, raised creatinine or hydronephrosis', next: 'pod' },
      { label: '<1000 mL, normal creatinine', next: 'cause' },
    ],
  },
  pod: {
    q: 'Chart urine output every 2 hours. Output >200 mL/h for 2 consecutive hours, or >3 L in 24 h?',
    options: [
      { label: 'Yes', result: { tone: 'warn', title: 'Post-obstructive diuresis', body: 'Encourage oral fluids if he is alert; if not, give 0.45% saline replacing about 75% of the previous hour. Check vitals every 6-8 h and electrolytes and creatinine every 12-24 h. Physiologic diuresis usually settles within about 24 h; beyond 48 h it is pathologic, and over-replacement can sustain it. A volume ≥1000 mL also predicted failure of the later trial without catheter (ALFAUR).', src: ['ml-pod', 'ml-alfaur1'] } },
      { label: 'No', next: 'cause' },
    ],
  },
  cause: {
    q: 'Is there a precipitant?',
    options: [
      { label: 'New anticholinergic, opioid, decongestant or sedative', result: { tone: 'info', title: 'Drug-induced retention: stop or reduce the drug', body: 'Up to 10% of retention episodes are linked to drugs: anticholinergics (antipsychotics, antidepressants, inhaled anticholinergics), opioids and anaesthetics, alpha-agonist decongestants, benzodiazepines, NSAIDs, detrusor relaxants, calcium channel blockers. Remove the drug, then trial without catheter with an alpha-blocker.', src: ['ml-verhamme'] } },
      { label: 'Constipation or fecal impaction', result: { tone: 'info', title: 'Treat the bowel, then trial void', body: 'Constipation is a common precipitant at all ages and the commonest cause in some pediatric series. Disimpact, then trial without catheter.', src: ['ml-schmidt-peds', 'ml-gatti'] } },
      { label: 'None: spontaneous retention with BPH', next: 'twoc' },
    ],
  },
  twoc: {
    q: 'Uroselective alpha-blocker for at least 3 days, then trial without catheter (TWOC). Result?',
    help: 'ALFAUR: alfuzosin 10 mg raised TWOC success to 61.9% from 47.9%; age ≥65 and drained volume ≥1000 mL predicted failure.',
    options: [
      { label: 'Voids with an acceptable residual', result: { tone: 'ok', title: 'Continue the alpha-blocker and treat the BPH', body: 'Continued alfuzosin for 6 months lowered BPH surgery to 17.1% from 24.1%. Evaluate per the BPH pathway; a 5-ARI lowers the long-term risk of retention and surgery if the gland is enlarged (MTOPS).', src: ['ml-alfaur2', 'ml-mtops', 'ml-ut-tx'] } },
      { label: 'Fails the trial', result: { tone: 'warn', title: 'Re-catheterize and plan definitive treatment', body: 'Intermittent self-catheterization is preferred to an indwelling catheter when he can do it. Plan an outlet procedure for obstruction; if detrusor underactivity is suspected (large painless bladder), pressure-flow studies first.', src: ['ml-aua-cur', 'ml-alfaur2', 'ml-eau-dx'] } },
    ],
  },
};
function RetentionPathway() {
  return <Tree id="retention-pathway" title="Acute retention walker" sub="Drain, watch for post-obstructive diuresis, find the precipitant, then trial without catheter on an alpha-blocker." src={['ml-ut-tx', 'ml-alfaur1', 'ml-pod', 'ml-nyman']} start="start" nodes={RET} />;
}

/* ───────────────────────── 9. Post-obstructive diuresis monitor */

type Repl = 'oral' | 'iv75' | 'iv100';
function PodMonitor() {
  const [init, setInit] = useState(600);
  const [path, setPath] = useState(false);
  const [repl, setRepl] = useState<Repl>('iv75');
  const base = 80;
  const tau = (path ? 30 : 5) * (repl === 'iv100' ? 2 : 1);
  const out = Array.from({ length: 24 }, (_, i) => base + (Math.max(init, base) - base) * Math.exp(-i / tau));
  const frac = repl === 'oral' ? 0 : repl === 'iv75' ? 0.75 : 1;
  const iv = out.map((_, i) => (i === 0 ? 0 : frac * out[i - 1]));
  const st = M.podStatus(out);
  const totalIv = iv.reduce((x, y) => x + y, 0);
  const over200 = out.filter((x) => x > 200).length;
  return (
    <Frame id="pod-monitor" title="Post-obstructive diuresis monitor" sub="Hourly output after draining a chronically obstructed bladder, with the 200 mL/h line. Change the patient and the replacement plan." src={['ml-pod', 'ml-nyman']}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Slider label="Output in the first hour" value={init} min={100} max={900} step={20} unit=" mL/h" onChange={setInit} />
        <Segmented label="Replacement" value={repl} onChange={setRepl} options={[{ v: 'oral', l: 'Oral to thirst' }, { v: 'iv75', l: 'IV 75% of last hour' }, { v: 'iv100', l: 'IV matching output' }]} />
        <Toggle label="Pathologic course (renal concentrating defect)" hint="Salt and water loss continues past homeostasis" on={path} onChange={setPath} />
      </div>
      <div className="mt-3 rounded-xl border p-2">
        <Plot w={360} h={210} x={[0, 24]} y={[0, 1000]} xTicks={[0, 6, 12, 18, 24]} yTicks={[0, 200, 500, 1000]} xLabel="Hours after drainage" yLabel="mL/h" title="Hourly urine output and IV replacement">
          {(sx, sy) => (
            <g>
              {out.map((v, i) => <rect key={`o${i}`} x={sx(i) + 1} y={sy(Math.min(v, 1000))} width={Math.max(1, sx(i + 1) - sx(i) - 2)} height={sy(0) - sy(Math.min(v, 1000))} fill={v > 200 ? AMBER : BLUE} opacity={0.75} />)}
              <line x1={sx(0)} x2={sx(24)} y1={sy(200)} y2={sy(200)} stroke={RED} strokeDasharray="5 3" />
              <text x={sx(24) - 2} y={sy(200) - 4} fontSize={9} textAnchor="end" fill={RED}>200 mL/h</text>
              {frac > 0 && <path d={pathOf(iv.map((v, i) => [i + 0.5, Math.min(v, 1000)]), sx, sy)} fill="none" stroke={GREEN} strokeWidth={2} />}
            </g>
          )}
        </Plot>
        <p className="text-xs text-muted-foreground">Bars: output (amber when above 200 mL/h). Green line: IV given. Teaching model: decay rates are illustrative, the thresholds are the published ones.</p>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-live="polite">
        <Stat label="24-h output" value={`${f0(st.total)} mL`} tone={st.total > 3000 ? RED : undefined} />
        <Stat label="Hours >200 mL/h" value={over200} />
        <Stat label="IV given" value={`${f0(totalIv)} mL`} tone={GREEN} />
        <Stat label="Net balance (in − out)" value={`${f0(totalIv - st.total)} mL`} />
      </div>
      <div className="mt-2 space-y-2">
        <Verdict tone={st.flag ? 'warn' : 'ok'} title={st.flag ? `POD present${st.firstFlagHour >= 0 ? ` from hour ${st.firstFlagHour + 1}` : ''}${st.total > 3000 ? `; ${f0(st.total)} mL in 24 h` : ''}` : 'No post-obstructive diuresis by definition'}>
          Definition: urine output above 200 mL/h for 2 consecutive hours, or above 3 L in 24 h. Reported in 0.5-52% after relief of obstruction; risk rises with high creatinine and bicarbonate, renal insufficiency, heart failure and fluid overload.
        </Verdict>
        <Verdict tone="info" title="Monitoring">Urine output every 2 hours, vital signs every 6-8 hours, electrolytes, urea and creatinine every 12-24 hours (more often if pathologic). Alert patients drink to thirst; cognitively impaired patients get 0.45% saline at about 75% of the previous hour.</Verdict>
        {repl === 'iv100' && <Verdict tone="stop" title="Matching output with IV fluid prolongs the diuresis">Replacing every millilitre keeps the kidney excreting the load you give; the review advises avoiding excessive fluid and accepting a negative balance once the patient is stable.</Verdict>}
        {path && <Verdict tone="warn" title="Pathologic POD">Lasts beyond 48 hours with ongoing salt and water loss: replace guided by electrolytes and volume status, more frequent labs.</Verdict>}
      </div>
    </Frame>
  );
}

/* ───────────────────────── 10. Chronic retention classifier */

function CurClassify() {
  const [pvr1, setPvr1] = useState(420);
  const [pvr2, setPvr2] = useState(380);
  const [months, setMonths] = useState(7);
  const [hydro, setHydro] = useState(false);
  const [ckd3, setCkd3] = useState(false);
  const [uti, setUti] = useState(false);
  const [stones, setStones] = useState(false);
  const [bother, setBother] = useState(true);
  const [cath, setCath] = useState(false);
  const [uds, setUds] = useState<'none' | 'boo' | 'du' | 'lowc'>('none');
  const c = M.classifyCur({ pvr1, pvr2, months, hydro, ckd3, recurrentUti: uti, stones, bother, recentCath: cath });
  const cells = [
    { hr: false, sym: false, l: 'Low risk, asymptomatic' },
    { hr: false, sym: true, l: 'Low risk, symptomatic' },
    { hr: true, sym: false, l: 'High risk, asymptomatic' },
    { hr: true, sym: true, l: 'High risk, symptomatic' },
  ];
  let plan: { tone: Tone; title: string; body: string };
  if (!c.meets) plan = { tone: 'info', title: c.both ? 'Not yet chronic retention: under 6 months' : 'Does not meet the definition', body: 'CUR needs PVR >300 mL persisting at least 6 months on 2 or more occasions. Repeat the PVR (confirm a surprising scanner value), review drugs and constipation, and re-check. A single high value is a finding, not a diagnosis.' };
  else if (!c.highRisk && !c.symptomatic) plan = { tone: 'ok', title: 'Low risk, asymptomatic: watch, do not treat the number', body: 'The white paper advises against intermittent catheterization or procedures aimed only at lowering PVR. Surveil at least yearly: history, exam, PVR and symptom score.' };
  else if (!c.highRisk) plan = { tone: 'warn', title: 'Low risk, symptomatic: treat the symptoms', body: 'Treat bothersome LUTS; urodynamics if an intervention is planned, because an outlet operation helps obstruction and not detrusor underactivity. Intermittent catheterization is the preferred long-term drainage when needed.' };
  else plan = { tone: 'stop', title: c.symptomatic ? 'High risk, symptomatic: drain and reduce risk' : 'High risk, asymptomatic: treat the risk even without bother', body: 'Work-up: creatinine, renal ultrasound, urinalysis. Drain: intermittent catheterization if he or a caregiver can; indwelling is acceptable short term; a long-term catheter should be suprapubic, changed at least every 4 weeks. Follow electrolytes and renal ultrasound.' };
  return (
    <Frame id="cur-classify" title="Chronic retention classifier" sub="AUA white paper: define CUR, then place the man by risk (upper tracts, infection) and by symptoms. The cell decides the plan." src={['ml-aua-cur', 'ml-george-hpcr']}>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <Slider label="PVR, first measurement" value={pvr1} min={0} max={1500} step={10} unit=" mL" onChange={setPvr1} />
          <Slider label="PVR, repeat measurement" value={pvr2} min={0} max={1500} step={10} unit=" mL" onChange={setPvr2} />
          <Slider label="Months the residual has persisted" value={months} min={0} max={24} unit=" mo" onChange={setMonths} />
          <div className="grid gap-2 sm:grid-cols-2">
            <Toggle label="Hydronephrosis or hydroureter" on={hydro} onChange={setHydro} />
            <Toggle label="CKD stage 3 or worse" on={ckd3} onChange={setCkd3} />
            <Toggle label="Recurrent UTI or urosepsis" on={uti} onChange={setUti} />
            <Toggle label="Bladder stones" on={stones} onChange={setStones} />
            <Toggle label="Moderate-severe bother" on={bother} onChange={setBother} />
            <Toggle label="Catheterized in last 6 months" on={cath} onChange={setCath} />
          </div>
        </div>
        <div className="min-w-0">
          <div className="rounded-xl border p-2">
            <Plot w={360} h={170} x={[0, 24]} y={[0, 1500]} xTicks={[0, 6, 12, 18, 24]} yTicks={[0, 300, 750, 1500]} xLabel="Months" yLabel="PVR (mL)" title="PVR measurements against the 300 mL line">
              {(sx, sy) => (
                <g>
                  <rect x={sx(6)} y={sy(1500)} width={sx(24) - sx(6)} height={sy(300) - sy(1500)} fill={RED} opacity={0.06} />
                  <line x1={sx(0)} x2={sx(24)} y1={sy(300)} y2={sy(300)} stroke={RED} strokeDasharray="5 3" />
                  <line x1={sx(0)} x2={sx(months)} y1={sy(pvr1)} y2={sy(pvr2)} stroke="currentColor" strokeOpacity={0.4} />
                  <circle cx={sx(0)} cy={sy(pvr1)} r={5} fill={pvr1 > 300 ? RED : BLUE} />
                  <circle cx={sx(months)} cy={sy(pvr2)} r={5} fill={pvr2 > 300 ? RED : BLUE} />
                  <text x={sx(24) - 2} y={sy(300) - 4} fontSize={9} textAnchor="end" fill={RED}>300 mL</text>
                </g>
              )}
            </Plot>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2" role="img" aria-label="Risk by symptom grid">
            {cells.map((x) => {
              const on = c.meets && x.hr === c.highRisk && x.sym === c.symptomatic;
              return <div key={x.l} className={cn('rounded-xl border p-2 text-center text-xs font-medium transition', on ? 'border-primary bg-primary/15 ring-2 ring-primary' : 'opacity-60')}>{x.l}</div>;
            })}
          </div>
        </div>
      </div>
      <div className="mt-3 space-y-2" aria-live="polite">
        <Verdict tone={plan.tone} title={plan.title}>{plan.body}</Verdict>
        <Segmented label="Urodynamics (if done)" value={uds} onChange={setUds} options={[{ v: 'none', l: 'Not done' }, { v: 'boo', l: 'High pressure, low flow' }, { v: 'du', l: 'Weak contraction' }, { v: 'lowc', l: 'Compliance <15' }]} />
        {uds === 'boo' && <Verdict tone="info" title="Obstruction: an outlet procedure can lower the residual">High-pressure chronic retention (George 1983) presents with late-onset bed-wetting, a tense bladder, hypertension and bilateral hydronephrosis with renal impairment, often without voiding symptoms; it recovered after TURP with careful management.</Verdict>}
        {uds === 'du' && <Verdict tone="warn" title="Detrusor underactivity: drainage, not resection">Without obstruction an outlet operation is unlikely to restore emptying; intermittent catheterization is the mainstay.</Verdict>}
        {uds === 'lowc' && <Verdict tone="stop" title="Low compliance threatens the upper tracts">The white paper flags compliance below 15 mL/cmH2O; add video-urodynamics if reflux may contribute, and drain the bladder.</Verdict>}
      </div>
    </Frame>
  );
}

/* ───────────────────────── 11. Incontinence after prostate treatment: pathway */

const PPI: Record<string, TreeNode> = {
  start: {
    q: 'When was the radical prostatectomy (or BPH procedure)?',
    help: 'Pre-operatively: counsel that leakage is expected early and improves to near baseline by 12 months in most men (Strong, Grade A); pre-operative pelvic floor training may be offered (Conditional).',
    options: [
      { label: 'Under 6 months ago', next: 'early' },
      { label: '6-12 months ago', next: 'mid' },
      { label: 'Over 12 months ago', next: 'late' },
    ],
  },
  early: {
    q: 'What is he doing now?',
    options: [
      { label: 'Not training the pelvic floor', result: { tone: 'warn', title: 'Start pelvic floor muscle training now', body: 'Offer pelvic floor exercises or supervised training immediately after radical prostatectomy (Moderate, Grade B). Pooled data: 94% are continent by 12 months, 90% by 6 months after robotic surgery.', src: ['ml-aua-ipt'] } },
      { label: 'Training, steadily improving', result: { tone: 'ok', title: 'Continue and reassess', body: 'Most recovery happens in the first year. Track pads per day; ≤1 tolerable pad a day counts as social continence.', src: ['ml-aua-ipt'] } },
    ],
  },
  mid: {
    q: 'Severity and trend?',
    options: [
      { label: 'Severe and not improving', next: 'eval' },
      { label: 'Mild-moderate, improving', result: { tone: 'ok', title: 'Keep training until 12 months', body: 'Surgery is offered at 1 year for bothersome SUI despite conservative care (Strong, Grade B); earlier only for severe leakage that is not improving (from 6 months, Conditional).', src: ['ml-aua-ipt'] } },
    ],
  },
  late: {
    q: 'Which leak bothers him?',
    options: [
      { label: 'Stress leakage despite training', next: 'eval' },
      { label: 'Urgency leakage', result: { tone: 'info', title: 'Treat as overactive bladder', body: 'Urgency incontinence after prostate treatment is managed per the AUA/SUFU OAB guideline (Clinical Principle). Check PVR and exclude bladder neck contracture first.', src: ['ml-aua-ipt'] } },
      { label: 'Leakage during sexual activity (climacturia)', result: { tone: 'info', title: 'Offer treatment', body: 'The 2024 amendment renamed this "incontinence during sexual activity" and upgraded the offer of treatment (Moderate). Reported in 20-93% after surgery, about 30% in most series; a sling may help bothersome isolated climacturia.', src: ['ml-aua-ipt', 'ml-aua-ipt-amend'] } },
    ],
  },
  eval: {
    q: 'Before surgery: confirm SUI, cystourethroscopy (Expert Opinion), urodynamics if they would help (Conditional). Findings?',
    options: [
      { label: 'Bladder neck contracture or anastomotic stenosis', result: { tone: 'stop', title: 'Treat the stenosis first', body: 'Symptomatic vesicourethral anastomotic stenosis or bladder neck contracture is treated before incontinence surgery (Clinical Principle).', src: ['ml-aua-ipt'] } },
      { label: 'SUI confirmed, urethra open', next: 'rt' },
    ],
  },
  rt: {
    q: 'Prior pelvic radiation?',
    options: [
      { label: 'Yes', result: { tone: 'warn', title: 'Artificial urinary sphincter preferred', body: 'After radiation, offer an AUS rather than a sling or adjustable balloons (Moderate, Grade C). Radiation lowers AUS continence (56% vs 89% non-radiated) and raises erosion (RR 2.97).', src: ['ml-aua-ipt'] } },
      { label: 'No', next: 'sev' },
    ],
  },
  sev: {
    q: 'Severity and hands?',
    options: [
      { label: 'Severe (≥5 pads/day or >400 g)', result: { tone: 'warn', title: 'Artificial urinary sphincter', body: 'Slings are not routinely implanted for severe SUI (Moderate, Grade C): 1-year sling success fell to about 40% above 400 g/day in cited series. AUS: discuss for mild to severe SUI (Strong, Grade B); single perineal cuff preferred; he needs the cognition and dexterity to use the pump.', src: ['ml-aua-ipt', 'ml-johnson'] } },
      { label: 'Mild-moderate, can use a scrotal pump', result: { tone: 'ok', title: 'Shared decision: sling or AUS', body: 'MASTER (380 men): the male sling was non-inferior to the AUS for continence at 12 months, with fewer serious adverse events (8 vs 15), but secondary outcomes favoured the AUS. AUS failure ~24% at 5 years and ~50% at 10 years; reoperation is common (Strong, Grade B).', src: ['ml-master', 'ml-aua-ipt'] } },
      { label: 'Mild-moderate, poor dexterity or cognition', result: { tone: 'ok', title: 'Male sling (or adjustable balloons)', body: 'Slings suit men who cannot operate an AUS (Moderate, Grade B for mild-moderate SUI). Adjustable balloons may be offered to non-radiated men with mild to severe SUI (Conditional, Grade C, 2024). Bulking agents rarely cure (Strong, Grade B).', src: ['ml-aua-ipt', 'ml-aua-ipt-amend'] } },
    ],
  },
};
function PpiPathway() {
  return <Tree id="ppi-pathway" title="Incontinence after prostate treatment walker" sub="AUA/GURS/SUFU 2024 amendment: timing, evaluation, radiation and severity decide between training, sling and sphincter." src={['ml-aua-ipt', 'ml-aua-ipt-amend', 'ml-master']} start="start" nodes={PPI} />;
}

/* ───────────────────────── 12. Pad severity */

function PadSeverity() {
  const [g, setG] = useState(250);
  const [pads, setPads] = useState(3);
  const [rt, setRt] = useState(false);
  const [hands, setHands] = useState(true);
  const [failedSling, setFailedSling] = useState(false);
  const wb = M.padWeightBand(g);
  const cb = M.padCountBand(pads);
  const sling = M.slingSuccess(wb);
  const W = 340;
  const xs = (v: number) => 10 + (Math.min(v, 1000) / 1000) * (W - 20);
  const bandColor: Record<M.PadBand, string> = { dry: GREEN, mild: BLUE, moderate: AMBER, severe: RED };
  const mismatch = wb !== cb && wb !== 'dry' && cb !== 'dry';
  let rec: { tone: Tone; title: string; body: string };
  if (wb === 'dry') rec = { tone: 'ok', title: 'Dry or near dry', body: 'No incontinence surgery indicated. Social continence = 0-1 tolerable pad per day.' };
  else if (failedSling) rec = { tone: 'warn', title: 'After a failed sling: AUS', body: 'AUA recommends an AUS after a failed sling (Moderate, Grade C).' };
  else if (rt) rec = { tone: 'warn', title: 'Radiated: AUS preferred over sling or balloons', body: 'Moderate, Grade C. Continence after AUS 56% radiated vs 89% non-radiated; erosion risk higher (RR 2.97).' };
  else if (!hands) rec = { tone: wb === 'severe' ? 'stop' : 'info', title: wb === 'severe' ? 'Severe leakage and cannot work a pump: a hard choice' : 'Cannot work a pump: sling or adjustable balloons', body: wb === 'severe' ? 'AUS needs adequate physical and cognitive ability (Clinical Principle) and slings are not routine for severe SUI. Discuss containment, a caregiver-assisted AUS, or adjustable balloons (non-radiated, Conditional).' : 'Slings suit mild to moderate SUI; adjustable balloons may be offered to non-radiated men with mild to severe SUI (Conditional).' };
  else if (wb === 'severe') rec = { tone: 'warn', title: 'Severe: AUS', body: 'Slings are not routinely implanted for severe SUI; sling success about 40% above 400 g/day in cited series.' };
  else rec = { tone: 'ok', title: `${wb === 'mild' ? 'Mild' : 'Moderate'}: sling or AUS by shared decision`, body: `Sling 1-year success about ${sling}% in this band (cited series); MASTER showed slings non-inferior to the AUS overall, with secondary outcomes favouring the AUS.` };
  return (
    <Frame id="pad-severity" title="How wet is he? Pad weight and pad count" sub="Grade post-prostatectomy leakage objectively (24-h pad weight) and by report (pads per day), then see what the grade means for sling versus sphincter." src={['ml-aua-ipt', 'ml-johnson', 'ml-ici6', 'ml-sufu-pad', 'ml-master']}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Slider label="24-h pad weight gain" value={g} min={0} max={1000} step={5} unit=" g" onChange={setG} hint="1 g of urine ≈ 1 mL" />
        <Slider label="Pads per day (his report)" value={pads} min={0} max={10} onChange={setPads} />
        <Toggle label="Prior pelvic radiation" on={rt} onChange={setRt} />
        <Toggle label="Can operate a scrotal pump (dexterity and cognition)" on={hands} onChange={setHands} />
        <Toggle label="Previous sling failed" on={failedSling} onChange={setFailedSling} />
      </div>
      <svg viewBox={`0 0 ${W} 70`} className="mt-3 h-auto w-full" role="img" aria-label={`Pad weight ${g} grams, ${wb}`}>
        {[{ a: 0, b: 100, l: 'Mild <100 g', c: BLUE }, { a: 100, b: 400, l: 'Moderate 100-400 g', c: AMBER }, { a: 400, b: 1000, l: 'Severe >400 g', c: RED }].map((z) => (
          <g key={z.l}>
            <rect x={xs(z.a)} y={12} width={xs(z.b) - xs(z.a)} height={16} fill={z.c} opacity={wb === (z.a === 0 ? 'mild' : z.a === 100 ? 'moderate' : 'severe') ? 0.6 : 0.2} />
            <text x={(xs(z.a) + xs(z.b)) / 2} y={42} fontSize={9} textAnchor="middle" fill="currentColor">{z.l}</text>
          </g>
        ))}
        <line x1={xs(200)} x2={xs(200)} y1={8} y2={30} stroke="currentColor" strokeDasharray="2 2" />
        <text x={xs(200)} y={58} fontSize={8} textAnchor="middle" fill="currentColor" className="text-muted-foreground">200 g: transobturator sling success falls (ICI)</text>
        <g style={{ transform: `translateX(${xs(g)}px)`, transition: 'transform .35s ease' }}>
          <polygon points="0,11 -5,2 5,2" fill="currentColor" />
        </g>
      </svg>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-live="polite">
        <Stat label="By pad weight" value={wb} tone={bandColor[wb]} />
        <Stat label="By pad count (AUA)" value={cb} tone={bandColor[cb]} />
        <Stat label="Sling 1-y success (band)" value={wb === 'dry' ? '–' : `${sling}%`} />
        <Stat label="Pads in drops" value={<span className="flex gap-0.5">{Array.from({ length: Math.min(pads, 10) }, (_, i) => <Droplets key={`d${i}`} className="h-4 w-4" style={{ color: bandColor[cb] }} />)}{pads === 0 ? '0' : ''}</span>} />
      </div>
      <div className="mt-2 space-y-2">
        <Verdict tone={rec.tone} title={rec.title}>{rec.body}</Verdict>
        {mismatch && <Verdict tone="info" title="Count and weight disagree">Pad count depends on habit and pad size. In the SUFU Pad Test Study men described their pad number, size and wetness accurately and these tracked the 24-h weight, but weight is the objective measure when the choice of operation depends on it.</Verdict>}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">AUA IPT bands by pads/day: mild 1-2, moderate 2-4, severe 5 or more (the published bands overlap at 2; this tool counts 2 as mild). Gram bands and band-specific sling success come from cited sling series, not from the guideline.</p>
    </Frame>
  );
}

/* ───────────────────────── 13. Artificial urinary sphincter simulator */

function AusSim() {
  const [st, setSt] = useState({ cuff: 1, bladder: 300, sec: 0 }); // cuff 1 = full (closed), 0 = empty (open)
  const [deact, setDeact] = useState(false);
  const [running, setRunning] = useState(true);
  const [prb, setPrb] = useState<'51-60' | '61-70' | '71-80'>('61-70');
  const REFILL = 90; // simulated seconds to refill (patient information: 1-2 minutes)
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSt((x) => {
        const open = x.cuff < 0.4;
        return {
          cuff: deact ? x.cuff : Math.min(1, x.cuff + 3 / REFILL),
          bladder: open ? Math.max(0, x.bladder - 25) : Math.min(450, x.bladder + 1),
          sec: Math.min(999, x.sec + 3),
        };
      });
    }, 200);
    return () => window.clearInterval(id);
  }, [running, deact]);
  const { cuff, bladder, sec: simSec } = st;
  const squeeze = () => setSt((x) => ({ ...x, cuff: Math.max(0, x.cuff - 0.34), sec: 0 }));
  const open = cuff < 0.4;
  const balloon = 1 - cuff;
  const state = deact ? (open ? 'Deactivated open: cuff stays empty' : 'Deactivated closed: cuff locked full') : open ? 'Cuff open: he can void' : cuff < 1 ? 'Cuff refilling from the balloon' : 'Cuff closed: continent';
  return (
    <Frame id="aus-sim" title="Artificial urinary sphincter simulator" sub="Cuff around the bulbar urethra, pump in the scrotum, pressure-regulating balloon in the prevesical space. Squeeze the pump to void; watch the cuff refill by itself." src={['ml-ams800', 'ml-medline-aus', 'ml-aua-ipt']}>
      <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
        <div className="min-w-0 rounded-xl border p-2">
          <svg viewBox="0 0 360 260" className="h-auto w-full" role="img" aria-label={`Artificial sphincter: ${state}; bladder ${f0(bladder)} mL`}>
            {/* bladder */}
            <path d="M110,110 Q110,24 180,24 Q250,24 250,110 L196,112 L164,112 Z" fill="hsl(50 80% 55% / .15)" stroke="hsl(45 80% 45%)" />
            <clipPath id="ausBladder"><path d="M110,110 Q110,24 180,24 Q250,24 250,110 L196,112 L164,112 Z" /></clipPath>
            <rect x={100} y={112 - (bladder / 450) * 88} width={160} height={(bladder / 450) * 88} fill="hsl(50 85% 55% / .55)" clipPath="url(#ausBladder)" style={{ transition: 'all .2s linear' }} />
            <text x={180} y={70} textAnchor="middle" fontSize={11} fill="currentColor">{f0(bladder)} mL</text>
            {/* prostate bed and urethra */}
            <line x1={180} y1={112} x2={180} y2={240} stroke="currentColor" strokeWidth={6} strokeOpacity={0.25} />
            {open && bladder > 0 && <line x1={180} y1={112} x2={180} y2={252} stroke="hsl(45 90% 50%)" strokeWidth={4} strokeDasharray="6 6" className="animate-pulse" />}
            {/* cuff */}
            <rect x={180 - 10 - cuff * 8} y={176} width={20 + cuff * 16} height={18} rx={8} fill="hsl(215 70% 50% / .6)" stroke={BLUE} strokeWidth={2} style={{ transition: 'all .25s' }} />
            <text x={212} y={190} fontSize={10} fill={BLUE}>cuff (bulbar urethra)</text>
            {/* balloon */}
            <circle cx={78} cy={92} r={14 + balloon * 12} fill="hsl(262 60% 55% / .45)" stroke={VIOLET} strokeWidth={2} style={{ transition: 'all .25s' }} />
            <text x={78} y={134} textAnchor="middle" fontSize={10} fill={VIOLET}>balloon {prb} cmH2O</text>
            {/* pump */}
            <rect x={262} y={214} width={30} height={38} rx={12} fill={deact ? 'hsl(0 70% 50% / .4)' : 'hsl(180 60% 38% / .45)'} stroke={deact ? RED : TEAL} strokeWidth={2} />
            <text x={300} y={232} fontSize={10} fill="currentColor">pump</text>
            <text x={300} y={244} fontSize={9} fill="currentColor" className="text-muted-foreground">(scrotum)</text>
            {/* tubing */}
            <path d="M92,98 Q140,150 168,184" fill="none" stroke="currentColor" strokeOpacity={0.5} strokeWidth={2} />
            <path d="M196,190 Q240,200 266,224" fill="none" stroke="currentColor" strokeOpacity={0.5} strokeWidth={2} />
            <path d="M88,104 Q160,230 262,232" fill="none" stroke="currentColor" strokeOpacity={0.3} strokeWidth={2} strokeDasharray="4 3" />
          </svg>
        </div>
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button onClick={squeeze} disabled={deact}><Hand className="h-4 w-4" />Squeeze pump</Button>
            <Button variant="outline" onClick={() => setDeact(!deact)} aria-pressed={deact} disabled={!deact && !open}><Power className="h-4 w-4" />{deact ? 'Reactivate' : 'Press deactivation button'}</Button>
            <Button variant="outline" onClick={() => setRunning(!running)} aria-pressed={!running}>{running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}{running ? 'Pause' : 'Run'}</Button>
            <Button variant="ghost" onClick={() => { setSt({ cuff: 1, bladder: 300, sec: 0 }); setDeact(false); }}><RotateCcw className="h-4 w-4" />Reset</Button>
          </div>
          <Segmented label="Pressure-regulating balloon" value={prb} onChange={setPrb} options={[{ v: '51-60', l: '51-60' }, { v: '61-70', l: '61-70' }, { v: '71-80', l: '71-80 cmH2O' }]} />
          <div className="grid grid-cols-2 gap-2" aria-live="polite">
            <Stat label="Cuff fill" value={`${f0(cuff * 100)}%`} tone={BLUE} />
            <Stat label="Since last squeeze (simulated)" value={`${f0(simSec)} s`} />
          </div>
          <Verdict tone={open ? 'ok' : deact ? 'warn' : 'info'} title={state}>
            {deact
              ? 'The deactivation button stops fluid moving between the parts. Surgeons leave the device deactivated for 4-6 weeks after implantation, and it must be deflated and deactivated before any urethral catheter or instrument.'
              : open
                ? 'A few squeezes move fluid from the cuff to the balloon; the urethra opens and he voids. The balloon then repressurizes the cuff by itself.'
                : 'The balloon holds the cuff at its set pressure. The manufacturer advises choosing the lowest pressure range that keeps the urethra closed.'}
          </Verdict>
          {prb === '71-80' && <Verdict tone="warn" title="Higher pressure is not better">Choose the lowest range that gives continence; the manufacturer lists ranges from 41-50 to 91-100 cmH2O.</Verdict>}
          <p className="text-xs text-muted-foreground">Timing is compressed: patient information gives about 1-2 minutes for the cuff to re-inflate; here it refills over 90 simulated seconds. AUS outcomes (AUA): device failure about 24% at 5 y and 50% at 10 y; infection under 1-5%; erosion 1-10%, higher after radiation. Before AUS, confirm he has the physical and cognitive ability to use it.</p>
        </div>
      </div>
    </Frame>
  );
}

export const TOOLS_MALE: Record<string, () => ReactElement> = {
  'ipss-calc': () => <IpssCalc />,
  'prostate-volume': () => <ProstateVolume />,
  'bph-workup': () => <BphWorkup />,
  'bph-tx-picker': () => <BphTxPicker />,
  'med-timeline': () => <MedTimeline />,
  'procedure-map': () => <ProcedureMap />,
  'retention-pathway': () => <RetentionPathway />,
  'pod-monitor': () => <PodMonitor />,
  'cur-classify': () => <CurClassify />,
  'ppi-pathway': () => <PpiPathway />,
  'pad-severity': () => <PadSeverity />,
  'aus-sim': () => <AusSim />,
};
