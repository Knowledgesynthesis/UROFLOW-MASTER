/* eslint-disable react-refresh/only-export-components */
import { useMemo, useState, type KeyboardEvent, type ReactElement } from 'react';
import { RotateCcw } from 'lucide-react';
import { Frame, Stat } from './Frame';
import { Sorter, Tree, type TreeNode } from './Kit';
import { Segmented, Slider, Toggle, Verdict, type Tone } from '@/components/ui/Controls';
import { Plot } from '@/components/ui/Plot';
import { Button } from '@/components/ui/Button';
import { pathOf } from '@/lib/plot';
import { cn } from '@/lib/utils';
import * as N from '@/lib/clinical/neuro';

/* ───────────────────────── shared bits */

const fx = (v: number, d = 0) => (Number.isFinite(v) ? v.toFixed(d) : '–');
const toneCol: Record<Tone, string> = { ok: 'hsl(150 60% 40%)', warn: 'hsl(38 90% 48%)', stop: 'hsl(0 70% 50%)', info: 'hsl(205 70% 50%)' };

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

/* ───────────────────────── 1. Lesion mapper */

const SITE_LABEL: Record<N.Site, string> = {
  cortex: 'Frontal cortex / forebrain',
  basal: 'Basal ganglia',
  pons: 'Pons (pontine micturition centre)',
  cervical: 'Cervical cord (C1-C8)',
  upperThoracic: 'Upper thoracic cord (T1-T6)',
  lowerThoracic: 'Lower thoracic cord (T7-T12)',
  conus: 'Conus medullaris (sacral cord S2-S4)',
  cauda: 'Cauda equina (roots)',
  peripheral: 'Pelvic nerves / peripheral',
};

const WHY: Record<N.Site, string> = {
  cortex: 'The forebrain inhibits the voiding reflex until voiding is convenient. Lose that inhibition and the bladder contracts at low volume (detrusor overactivity), but the pons still coordinates the sphincter, so voiding is synergic and the PVR low.',
  basal: 'Basal ganglia output adds to the brain\'s inhibition of the reflex. In Parkinson disease the loss gives urgency and nocturia with a coordinated sphincter. A PVR over 150 mL with poor contractility points to multiple system atrophy instead.',
  pons: 'The pontine micturition centre is the switch that relaxes the sphincter as the detrusor contracts. Lesions here or in the cord below leave the sacral reflex running without coordination: NDO with DSD (ICS groups pontine with suprasacral lesions).',
  cervical: 'The lesion cuts the spinobulbospinal loop between the pons and the sacral cord. A segmental sacral reflex re-emerges: NDO, with the striated sphincter contracting at the same time (DSD). High storage and voiding pressures threaten the kidneys. At or above T6: autonomic dysreflexia.',
  upperThoracic: 'Same suprasacral pattern: NDO with DSD and high pressure. At T6 and above the large splanchnic sympathetic outflow lies below the lesion without brain control, so bladder distension can trigger autonomic dysreflexia.',
  lowerThoracic: 'Still suprasacral (the sacral cord ends in the conus, at about the L1-L2 vertebra): NDO with DSD. Below T6 autonomic dysreflexia is uncommon (a few T7-T8 injuries). Real patients vary: DO is found less often the lower the injury.',
  conus: 'The sacral cord holds the parasympathetic neurons (S2-S4) and the pudendal motor neurons (S3-S4 in humans). Destroy it and the detrusor cannot contract and the sphincter is weak: painless retention with overflow, sometimes falling compliance. A T12-L1 vertebral fracture can do this.',
  cauda: 'The roots below the conus carry the same sacral fibres. Compression (central disc, tumour) gives an acontractile detrusor, saddle numbness and painless retention: cauda equina syndrome is a surgical emergency.',
  peripheral: 'Damage to the pelvic plexus (radical pelvic surgery) or autonomic neuropathy (diabetes) reduces sensation and contraction strength: large capacity, weak stream, raised PVR. Diabetes can show DO early and underactivity later.',
};

interface Preset { id: string; l: string; site: N.Site; shock?: boolean; over?: Partial<N.Pattern>; note: string }
const PRESETS: Preset[] = [
  { id: 'stroke', l: 'Stroke', site: 'cortex', note: 'Urgency, nocturia and urgency incontinence. AUA low risk if PVR is low; an elevated PVR after a stroke moves the patient to moderate risk.' },
  { id: 'pd', l: 'Parkinson', site: 'basal', note: 'Idiopathic PD: LUTS in about half at onset, urgency and nocturia most common. Sphincter coordinated.' },
  { id: 'msa', l: 'MSA', site: 'basal', over: { detrusor: 'DU', pvr: 'raised' }, note: 'Impaired detrusor contractility with PVR >150 mL distinguishes MSA from PD (EAU). Infections are a major cause of death in MSA. MSA lesions span brainstem and cord; the drawing marks only the basal ganglia.' },
  { id: 'ms', l: 'MS', site: 'cervical', note: '10% have bladder symptoms at onset, 75% after 10 years. Plaques can sit anywhere; spinal plaques give NDO with DSD. AUA: unknown risk until imaging, renal function and urodynamics are done.' },
  { id: 'sci4', l: 'SCI T4', site: 'upperThoracic', note: 'Chronic T4 injury: NDO with DSD (up to 95% in SCI), high storage pressure, autonomic dysreflexia risk.' },
  { id: 'shock', l: 'SCI day 5', site: 'upperThoracic', shock: true, note: 'Spinal shock: usually a temporary, complete, painless retention. Drain the bladder. NDO emerges over weeks to months; an early "safe" bladder is not guaranteed (14.5% abnormal within 15 days in one cohort).' },
  { id: 'conus', l: 'Conus', site: 'conus', note: 'Acontractile detrusor, weak sphincter, absent sacral sensation; compliance may fall over time.' },
  { id: 'ces', l: 'Cauda equina', site: 'cauda', note: 'Painless retention with overflow (CES-R) or impaired flow sensation and saddle numbness (CES-I). MRI within 4 hours of the request.' },
  { id: 'dm', l: 'Diabetes', site: 'peripheral', note: 'Diabetic cystopathy triad: reduced sensation, increased capacity, impaired contractility; DO can appear earlier.' },
];

const CORD: N.Site[] = ['pons', 'cervical', 'upperThoracic', 'lowerThoracic', 'conus'];

function nerveState(site: N.Site, shock: boolean) {
  const cut = { inhib: false, loop: false, para: false, pud: false, partial: false };
  if (site === 'cortex' || site === 'basal') cut.inhib = true;
  if (site === 'pons' || site === 'cervical' || site === 'upperThoracic' || site === 'lowerThoracic') { cut.loop = true; cut.inhib = true; }
  if (site === 'conus' || site === 'cauda') { cut.para = true; cut.pud = true; }
  if (site === 'peripheral') cut.partial = true;
  if (shock && cut.loop) { cut.para = true; cut.pud = true; }
  return cut;
}

function Neuraxis({ site, shock, onPick }: { site: N.Site; shock: boolean; onPick: (s: N.Site) => void }) {
  const c = nerveState(site, shock);
  const hit = (s: N.Site) => ({
    role: 'button' as const,
    tabIndex: 0,
    'aria-label': `Place lesion: ${SITE_LABEL[s]}`,
    'aria-pressed': site === s,
    onClick: () => onPick(s),
    onKeyDown: (e: KeyboardEvent<SVGGElement>) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(s); } },
    className: 'cursor-pointer focus:outline-none',
  });
  const fill = (s: N.Site, h: number) => (site === s ? 'hsl(0 75% 55% / .55)' : `hsl(${h} 55% 55% / .22)`);
  const stroke = (s: N.Site) => (site === s ? 'hsl(0 75% 50%)' : 'currentColor');
  const line = (cut: boolean, h: number, partial = false) => ({
    stroke: cut ? 'hsl(0 75% 52%)' : `hsl(${h} 70% 45%)`,
    strokeDasharray: cut ? '4 4' : partial ? '2 3' : undefined,
    strokeOpacity: cut ? 0.55 : 0.95,
    strokeWidth: 2.4,
    fill: 'none',
  });
  const marker: Record<N.Site, [number, number]> = {
    cortex: [100, 42], basal: [150, 72], pons: [150, 118], cervical: [150, 166], upperThoracic: [150, 228], lowerThoracic: [150, 293], conus: [150, 345], cauda: [150, 385], peripheral: [251, 407],
  };
  const [mx, my] = marker[site];
  return (
    <svg viewBox="0 0 300 490" className="h-auto w-full max-w-[340px]" role="group" aria-label="Neuraxis: tap or press Enter on a site to place the lesion">
      <g {...hit('cortex')}>
        <ellipse cx={150} cy={58} rx={100} ry={48} fill={fill('cortex', 265)} stroke={stroke('cortex')} strokeOpacity={0.5} />
        <text x={70} y={30} fontSize={10} fill="currentColor">Cortex</text>
      </g>
      <g {...hit('basal')}>
        <ellipse cx={150} cy={72} rx={32} ry={15} fill={fill('basal', 300)} stroke={stroke('basal')} strokeOpacity={0.6} />
        <text x={150} y={75} fontSize={8.5} textAnchor="middle" fill="currentColor">Basal ganglia</text>
      </g>
      <g {...hit('pons')}>
        <rect x={128} y={104} width={44} height={28} rx={11} fill={fill('pons', 210)} stroke={stroke('pons')} strokeOpacity={0.6} />
        <text x={150} y={121} fontSize={9} textAnchor="middle" fill="currentColor">PMC</text>
      </g>
      <text x={178} y={114} fontSize={8.5} fill="currentColor" className="text-muted-foreground">pons: PAG + PMC switch</text>
      <g {...hit('cervical')}>
        <rect x={138} y={136} width={24} height={60} rx={6} fill={fill('cervical', 190)} stroke={stroke('cervical')} strokeOpacity={0.5} />
        <text x={130} y={170} fontSize={9} textAnchor="end" fill="currentColor">C1-C8</text>
      </g>
      <g {...hit('upperThoracic')}>
        <rect x={139} y={199} width={22} height={58} rx={6} fill={fill('upperThoracic', 170)} stroke={stroke('upperThoracic')} strokeOpacity={0.5} />
        <text x={130} y={232} fontSize={9} textAnchor="end" fill="currentColor">T1-T6</text>
      </g>
      <line x1={92} x2={208} y1={258} y2={258} stroke="hsl(0 70% 50%)" strokeDasharray="3 3" strokeOpacity={0.7} />
      <text x={212} y={255} fontSize={8} fill="hsl(0 70% 50%)">T6: AD risk</text>
      <text x={212} y={265} fontSize={8} fill="hsl(0 70% 50%)">at or above</text>
      <g {...hit('lowerThoracic')}>
        <rect x={140} y={260} width={20} height={66} rx={6} fill={fill('lowerThoracic', 150)} stroke={stroke('lowerThoracic')} strokeOpacity={0.5} />
        <text x={130} y={296} fontSize={9} textAnchor="end" fill="currentColor">T7-T12</text>
      </g>
      <text x={166} y={322} fontSize={7.5} fill="hsl(120 60% 35%)">T11-L2</text>
      <g {...hit('conus')}>
        <path d="M141,329 L159,329 L155,356 L150,364 L145,356 Z" fill={fill('conus', 30)} stroke={stroke('conus')} strokeOpacity={0.6} />
        <text x={130} y={345} fontSize={9} textAnchor="end" fill="currentColor">Conus S2-S4</text>
        <text x={130} y={356} fontSize={8} textAnchor="end" fill="currentColor" className="text-muted-foreground">(vertebra ~L1-L2)</text>
      </g>
      <g {...hit('cauda')}>
        <rect x={132} y={364} width={36} height={44} fill="transparent" />
        {[-12, -6, 0, 6, 12].map((d) => <line key={d} x1={150} y1={364} x2={150 + d * 1.4} y2={406} stroke={site === 'cauda' ? 'hsl(0 75% 50%)' : 'currentColor'} strokeOpacity={0.55} />)}
        <text x={130} y={392} fontSize={9} textAnchor="end" fill="currentColor">Cauda equina</text>
      </g>
      <path d="M150,24 L150,104" {...line(c.inhib, 265)} />
      <path d="M150,132 L150,330" {...line(c.loop, 210)} strokeWidth={1.6} />
      <path d="M161,318 C215,330 225,410 182,432" {...line(false, 120)} />
      <path d="M146,360 C100,380 98,430 118,440" {...line(c.para, 30, c.partial)} />
      <path d="M152,360 C150,420 156,452 152,466" {...line(c.pud, 330)} />
      <g {...hit('peripheral')}>
        <rect x={214} y={392} width={74} height={30} rx={8} fill={fill('peripheral', 90)} stroke={stroke('peripheral')} strokeOpacity={0.45} />
        <text x={251} y={405} fontSize={8.5} textAnchor="middle" fill="currentColor">Pelvic nerves,</text>
        <text x={251} y={416} fontSize={8.5} textAnchor="middle" fill="currentColor">neuropathy</text>
      </g>
      <ellipse cx={150} cy={446} rx={36} ry={20} fill="hsl(45 80% 55% / .25)" stroke="currentColor" strokeOpacity={0.6} />
      <text x={150} y={449} fontSize={9} textAnchor="middle" fill="currentColor">Detrusor</text>
      <rect x={142} y={466} width={16} height={10} rx={2} fill="hsl(330 60% 55% / .35)" stroke="currentColor" strokeOpacity={0.6} />
      <text x={164} y={476} fontSize={8} fill="currentColor">EUS</text>
      <g fontSize={7}>
        <text x={2} y={420} fill="hsl(30 70% 45%)">pelvic n. S2-S4 (contract)</text>
        <text x={2} y={431} fill="hsl(120 60% 35%)">hypogastric T11-L2 (store)</text>
        <text x={2} y={442} fill="hsl(330 60% 45%)">pudendal S3-S4 (EUS)</text>
        <text x={2} y={453} fill="hsl(210 70% 45%)">pons-sacral loop</text>
        <text x={2} y={464} fill="hsl(265 60% 50%)">forebrain inhibition</text>
        <text x={2} y={478} fill="hsl(0 75% 50%)">red dashes = cut</text>
      </g>
      <g pointerEvents="none">
        <circle cx={mx} cy={my} r={10} fill="none" stroke="hsl(0 80% 50%)" strokeWidth={2} />
        <path d={`M${mx - 6},${my - 6} L${mx + 6},${my + 6} M${mx + 6},${my - 6} L${mx - 6},${my + 6}`} stroke="hsl(0 80% 50%)" strokeWidth={2.4} />
      </g>
    </svg>
  );
}

function MiniTraceView({ tr }: { tr: N.MiniTrace }) {
  const W = 360;
  const L = 44;
  const R = 8;
  const lane = 52;
  const gap = 10;
  const top = 14;
  const pmax = Math.max(80, Math.ceil(Math.max(...tr.samples.map((s) => s.pdet)) / 20) * 20);
  const lanes: { k: 'pdet' | 'emg' | 'flow'; label: string; unit: string; lo: number; hi: number; hue: number }[] = [
    { k: 'pdet', label: 'Pdet', unit: 'cmH2O', lo: 0, hi: pmax, hue: 0 },
    { k: 'emg', label: 'EMG', unit: '', lo: -0.7, hi: 0.7, hue: 320 },
    { k: 'flow', label: 'Flow', unit: 'mL/s', lo: 0, hi: 20, hue: 265 },
  ];
  const H = top + lanes.length * (lane + gap) + 16;
  const xs = (t: number) => L + (t / Math.max(1, tr.end)) * (W - L - R);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Schematic urodynamic trace generated for this lesion: detrusor pressure, sphincter EMG and flow">
      <rect x={xs(tr.fillEnd)} y={top - 4} width={Math.max(0, xs(tr.end) - xs(tr.fillEnd))} height={lanes.length * (lane + gap)} fill="hsl(265 60% 55% / .08)" />
      <text x={L + 2} y={10} fontSize={9} fill="currentColor" className="text-muted-foreground">filling to {tr.cap} mL</text>
      <text x={xs(tr.fillEnd) + 2} y={10} fontSize={9} fill="currentColor" className="text-muted-foreground">void</text>
      {lanes.map((ln, i) => {
        const y0 = top + i * (lane + gap);
        const y = (v: number) => y0 + lane - ((Math.min(ln.hi, Math.max(ln.lo, v)) - ln.lo) / (ln.hi - ln.lo)) * lane;
        const pts = tr.samples.map((s) => `${xs(s.t).toFixed(1)},${y(s[ln.k]).toFixed(1)}`).join(' ');
        return (
          <g key={ln.k}>
            <rect x={L} y={y0} width={W - L - R} height={lane} fill="currentColor" className="text-muted-foreground" fillOpacity={0.05} />
            <text x={3} y={y0 + 14} fontSize={10} fontWeight={700} fill={`hsl(${ln.hue} 70% 48%)`}>{ln.label}</text>
            <text x={3} y={y0 + 26} fontSize={8} fill="currentColor" className="text-muted-foreground">{ln.unit}</text>
            {ln.k === 'pdet' && (
              <g>
                <line x1={L} x2={W - R} y1={y(40)} y2={y(40)} stroke="hsl(0 70% 50%)" strokeDasharray="4 3" strokeOpacity={0.8} />
                <text x={W - R - 2} y={y(40) - 2} fontSize={8} textAnchor="end" fill="hsl(0 70% 50%)">40 cmH2O</text>
                <text x={L - 3} y={y0 + 8} fontSize={8} textAnchor="end" fill="currentColor" className="text-muted-foreground">{ln.hi}</text>
              </g>
            )}
            <polyline points={pts} fill="none" stroke={`hsl(${ln.hue} 70% 48%)`} strokeWidth={ln.k === 'emg' ? 0.8 : 1.5} strokeLinejoin="round" />
          </g>
        );
      })}
      {tr.leaks.map((t) => <path key={t} d={`M${xs(t)},${top + 3 * (lane + gap) - 8} l-4,-7 h8 z`} fill="hsl(200 80% 50%)" />)}
      {tr.leaks.length > 0 && <text x={W - R} y={H - 3} fontSize={8} textAnchor="end" fill="hsl(200 80% 45%)">▼ leak with an involuntary contraction</text>}
    </svg>
  );
}

const DET_TXT: Record<N.Detrusor, string> = { NDO: 'Overactive (NDO)', normal: 'Normal', acontractile: 'Acontractile', DU: 'Underactive' };
const SPH_TXT: Record<N.Sphincter, string> = { synergic: 'Synergic', DSD: 'Dyssynergic (DSD)', weak: 'Weak / denervated', 'non-relaxing': 'Non-relaxing' };

function LesionMapper() {
  const [site, setSite] = useState<N.Site>('upperThoracic');
  const [shock, setShock] = useState(false);
  const [preset, setPreset] = useState<string>('sci4');
  const P = PRESETS.find((p) => p.id === preset && p.site === site && !!p.shock === shock);
  const pat = useMemo(() => ({ ...N.patternOf(site, shock), ...(P?.over ?? {}) }), [site, shock, P]);
  const comp = pat.compliance === 'may fall' ? 12 : pat.pressure === 'high' ? 30 : 50;
  const cap = pat.pvr === 'retention' ? 600 : pat.detrusor === 'NDO' ? 350 : 450;
  const tr = useMemo(() => N.miniTrace(pat, cap, comp, 0.6), [pat, cap, comp]);
  const cordSite = CORD.includes(site);
  const pick = (s: N.Site) => { setSite(s); setPreset(''); if (!CORD.includes(s)) setShock(false); };
  return (
    <Frame id="lesion-mapper" title="Lesion mapper: where is the lesion, what does the bladder do?" sub="Tap a level on the neuraxis or a disease. Detrusor, sphincter, sensation, a generated urodynamic trace and the reason update together." src={['nu-eau2026', 'nu-ics2018', 'nu-degroat2015', 'nu-aua2021']}>
      <Chips label="Disease" active={preset} items={PRESETS.map((p) => ({ v: p.id, l: p.l }))} onPick={(id) => { const p = PRESETS.find((x) => x.id === id); if (!p) return; setPreset(id); setSite(p.site); setShock(!!p.shock); }} />
      <div className="mt-3 grid min-w-0 gap-4 md:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col items-center">
          <Neuraxis site={site} shock={shock} onPick={pick} />
          <div className="mt-2 w-full max-w-[340px]">
            {cordSite ? <Toggle label="Spinal shock phase" hint="Days to weeks after acute cord injury" on={shock} onChange={(v) => { setShock(v); setPreset(''); }} /> : <p className="text-xs text-muted-foreground">Spinal shock applies to acute cord lesions.</p>}
          </div>
        </div>
        <div className="min-w-0 space-y-3" aria-live="polite">
          <div>
            <div className="text-xs uppercase tracking-wide text-muted-foreground">Lesion</div>
            <div className="text-lg font-semibold">{SITE_LABEL[site]}{shock ? ', spinal shock' : ''}</div>
            <div className="text-sm text-muted-foreground">Pattern group: <b className="text-foreground">{pat.group}</b></div>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Stat label="Detrusor (filling)" value={<span className="text-base">{DET_TXT[pat.detrusor]}</span>} />
            <Stat label="Sphincter (voiding)" value={<span className="text-base">{SPH_TXT[pat.sphincter]}</span>} />
            <Stat label="Sensation" value={<span className="text-base capitalize">{pat.sensation}</span>} />
            <Stat label="PVR" value={<span className="text-base capitalize">{pat.pvr}</span>} tone={pat.pvr === 'low' ? undefined : toneCol.warn} />
            <Stat label="Storage pressure" value={<span className="text-base capitalize">{pat.pressure}{pat.compliance === 'may fall' ? ', compliance may fall' : ''}</span>} tone={pat.pressure === 'high' ? toneCol.stop : undefined} />
            <Stat label="Autonomic dysreflexia" value={<span className="text-base">{pat.adRisk ? 'Risk (T6 or above)' : 'Not expected'}</span>} tone={pat.adRisk ? toneCol.stop : undefined} />
          </div>
          <MiniTraceView tr={tr} />
          <div className="rounded-xl bg-muted/60 p-3 text-sm">
            <b>Why: </b>{shock ? 'In spinal shock the cord below the injury loses its reflexes: the detrusor is acontractile and retention is painless. Drain the bladder; reflex overactivity and DSD usually appear as shock resolves, so reassess with urodynamics.' : WHY[site]}
            {P && <p className="mt-2"><b>{P.l}: </b>{P.note}</p>}
          </div>
          <p className="text-xs text-muted-foreground">Textbook patterns only. In 647 people with traumatic SCI, DO with or without DSD was found in 79.5% of cervical but 19.2% of conus/cauda injuries: urodynamics, not the level alone, define the bladder.</p>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────────────────── 1b. Level sorter (extra tool) */

function LevelSort() {
  return (
    <Sorter id="nu-level-sort" title="Sort the lesion level" sub="Put each patient in the pattern group that predicts the bladder." src={['nu-eau2026', 'nu-ics2018']}
      buckets={[
        { id: 'supra', label: 'Suprapontine', hue: 265, hint: 'DO, synergic sphincter, low PVR' },
        { id: 'spinal', label: 'Suprasacral spinal', hue: 205, hint: 'NDO + DSD, high pressure' },
        { id: 'sacral', label: 'Sacral / infrasacral', hue: 30, hint: 'Acontractile or underactive, retention' },
      ]}
      items={[
        { text: 'Right MCA stroke 3 months ago: urgency incontinence, PVR 20 mL', bucket: 'supra', why: 'Forebrain lesion: lost inhibition, coordinated sphincter, low PVR. AUA low risk.' },
        { text: 'C6 complete SCI 8 months ago: reflex leaks, EMG bursts during voiding contractions', bucket: 'spinal', why: 'Cord lesion above the conus, after spinal shock: NDO with DSD.' },
        { text: 'L1 burst fracture: painless retention, absent anal reflex', bucket: 'sacral', why: 'The conus lies at about the L1-L2 vertebra: a sacral cord lesion gives an acontractile detrusor.' },
        { text: 'Parkinson disease: nocturia and urgency, PVR 30 mL', bucket: 'supra', why: 'Basal ganglia disease: DO with a coordinated sphincter.' },
        { text: 'Large central L4-L5 disc: saddle numbness, cannot start the stream', bucket: 'sacral', why: 'Cauda equina compression: infrasacral pattern and a surgical emergency.' },
        { text: 'Transverse myelitis at T8: urgency, interrupted stream', bucket: 'spinal', why: 'Suprasacral cord lesion: NDO and DSD; AUA places it in unknown risk until assessed.' },
        { text: 'Normal pressure hydrocephalus: gait change, urgency incontinence', bucket: 'supra', why: 'NDO in 76-83% of NPH with bladder symptoms (EAU); suprapontine.' },
        { text: 'Abdominoperineal resection last month: retention', bucket: 'sacral', why: 'Pelvic plexus injury (peripheral): about 50% have retention after APR (EAU).' },
        { text: 'Type 1 diabetes for 30 years: large capacity, weak contraction', bucket: 'sacral', why: 'Autonomic neuropathy: reduced sensation, larger capacity, impaired contractility.' },
      ]} />
  );
}

/* ───────────────────────── 1c. Condition matrix */

type Lv = 0 | 1 | 2 | 3;
const COLS = ['Detrusor overactivity', 'DSD', 'Low compliance', 'Raised PVR', 'Upper-tract risk'] as const;
interface Row { name: string; cells: [Lv, string][] }
const ROWS: Row[] = [
  { name: 'Stroke', cells: [
    [2, 'The usual finding: urgency, nocturia, urgency incontinence (EAU).'],
    [0, 'Pons intact, so voiding is synergic. Voluntary guarding (pseudodyssynergia) can mimic DSD on EMG.'],
    [0, 'Not a feature of suprapontine lesions.'],
    [1, 'Usually low. An elevated PVR after a stroke places the patient in AUA moderate risk.'],
    [0, 'AUA low risk when PVR is low: no routine imaging, renal function or urodynamics.']] },
  { name: 'Parkinson disease', cells: [
    [2, 'LUTS in about 50% at onset; urgency and nocturia most common (EAU).'],
    [0, 'Coordinated sphincter.'],
    [0, 'Not expected.'],
    [1, 'Usually small. A PVR above 150 mL with poor contractility suggests MSA.'],
    [0, 'AUA lists PD among low-risk suprapontine conditions.']] },
  { name: 'Multiple system atrophy', cells: [
    [1, 'Storage symptoms occur but do not separate MSA from PD.'],
    [1, 'Not the distinguishing finding; urodynamics define the individual.'],
    [0, 'Not the main issue.'],
    [3, 'Impaired contractility with PVR >150 mL distinguishes MSA from idiopathic PD (EAU).'],
    [2, 'Infections are a major cause of death in MSA (EAU): drain the bladder well.']] },
  { name: 'Dementia / NPH', cells: [
    [2, 'NPH: NDO in 76-83%. Dementia: incontinence in 25% of Alzheimer disease, more in other dementias (EAU).'],
    [0, 'Suprapontine: coordinated.'],
    [0, 'Not expected.'],
    [0, 'Usually low.'],
    [0, 'AUA low risk.']] },
  { name: 'Multiple sclerosis', cells: [
    [3, '75% develop LUT dysfunction after 10 years of MS (EAU).'],
    [2, 'Spinal plaques give DSD.'],
    [1, 'Possible; check on urodynamics.'],
    [2, 'Incomplete emptying is common, especially with DSD.'],
    [2, 'AUA unknown risk until assessed; upper-tract damage is much less common than after SCI or in spina bifida.']] },
  { name: 'SCI above the conus', cells: [
    [3, 'NDO with DSD in up to 95% (EAU).'],
    [3, 'The defining pattern of suprasacral cord lesions.'],
    [2, 'Can develop with years of high pressure.'],
    [2, 'DSD and underactivity (up to 83%) leave residual urine; most use intermittent catheterisation.'],
    [3, 'Highest risk: storage pressure above 40 cmH2O, DSD, VUR. Plus autonomic dysreflexia at T6 or above.']] },
  { name: 'Spina bifida (adult)', cells: [
    [2, 'Common, but mixed lesions also give acontractile bladders.'],
    [2, 'Frequent.'],
    [3, 'Poor compliance defines the high-risk bladder (UMPIRE: poor compliance with pressure >=40 cmH2O).'],
    [2, 'Up to 90% catheterise.'],
    [3, 'Bladder function impaired in up to 96%; AUA unknown risk until assessed; lifelong follow-up.']] },
  { name: 'Conus / cauda equina', cells: [
    [0, 'Acontractile detrusor.'],
    [0, 'DSD is uncommon with lower-cord lesions; the sphincter is weak.'],
    [1, 'Compliance may fall (ICS sacral pattern).'],
    [3, 'Painless retention with overflow; PVR >200 mL makes CES 20 times more likely but is not a cut-off.'],
    [1, 'Low unless compliance falls; follow with imaging.']] },
  { name: 'Diabetes', cells: [
    [1, 'More DO than in people without diabetes; hypersensitivity early (EAU).'],
    [0, 'Not expected.'],
    [0, 'Not expected.'],
    [2, 'Later: reduced sensation, large capacity, impaired contractility.'],
    [1, 'Low, unless chronic retention develops.']] },
  { name: 'Radical pelvic surgery', cells: [
    [0, 'Not the usual pattern.'],
    [0, 'Not expected.'],
    [1, 'Can fall after denervation.'],
    [3, 'Retention in 50% after abdominoperineal resection; voiding dysfunction in 10-30% after total mesorectal excision (EAU).'],
    [1, 'Low with good emptying.']] },
];

function ConditionMatrix() {
  const [sel, setSel] = useState<[number, number]>([5, 4]);
  const cell = ROWS[sel[0]].cells[sel[1]];
  const dot = (v: Lv) => ['hsl(150 50% 45% / .25)', 'hsl(45 85% 50% / .45)', 'hsl(25 90% 50% / .6)', 'hsl(0 75% 50% / .75)'][v];
  const word = ['rare', 'possible', 'common', 'typical / high'];
  return (
    <Frame id="condition-matrix" title="Condition matrix" sub="Typical findings by disease. Tap a cell for the reason. Individuals vary; urodynamics decide." src={['nu-eau2026', 'nu-aua2021', 'nu-ics2018', 'nu-panicker2015', 'nu-girft-ces', 'nu-espu2025']}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] border-separate border-spacing-1 text-xs">
          <thead>
            <tr>
              <th className="sticky left-0 bg-card text-left font-medium">Condition</th>
              {COLS.map((c) => <th key={c} className="px-1 font-medium text-muted-foreground">{c}</th>)}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((r, i) => (
              <tr key={r.name}>
                <th scope="row" className="sticky left-0 bg-card pr-2 text-left font-medium">{r.name}</th>
                {r.cells.map(([v], j) => (
                  <td key={COLS[j]} className="p-0">
                    <button type="button" onClick={() => setSel([i, j])} aria-label={`${r.name}, ${COLS[j]}: ${word[v]}`} aria-pressed={sel[0] === i && sel[1] === j}
                      className={cn('h-8 w-full rounded-md border text-[11px] font-semibold transition hover:ring-2 hover:ring-primary/40', sel[0] === i && sel[1] === j && 'ring-2 ring-primary')}
                      style={{ background: dot(v) }}>
                      {['–', '+', '++', '+++'][v]}
                    </button>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 rounded-xl bg-muted/60 p-3 text-sm" aria-live="polite">
        <div className="font-semibold">{ROWS[sel[0]].name}: {COLS[sel[1]]} <span className="font-normal text-muted-foreground">({word[cell[0]]})</span></div>
        <p className="mt-1">{cell[1]}</p>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Key: – rare, + possible, ++ common, +++ typical or high.</p>
    </Frame>
  );
}

/* ───────────────────────── 1d. AUA/SUFU risk stratification */

const RISK_TONE: Record<N.Risk, Tone> = { low: 'ok', moderate: 'warn', high: 'stop', unknown: 'info' };
const RISK_PRESETS: { v: string; l: string; s: N.RiskInput }[] = [
  { v: 'stroke', l: 'Stroke, PVR 30 mL', s: { lesion: 'suprapontine', assessed: false, renalAbnormal: false, imagingAbnormal: false, pvrHigh: false, uds: false, poorCompliance: false, vur: false, highPressureDoDsd: false, retentionOrDoIncomplete: false } },
  { v: 'sci', l: 'New T8 SCI, stable', s: { lesion: 'spinal', assessed: false, renalAbnormal: false, imagingAbnormal: false, pvrHigh: true, uds: false, poorCompliance: false, vur: false, highPressureDoDsd: false, retentionOrDoIncomplete: false } },
  { v: 'ms', l: 'MS after work-up', s: { lesion: 'spinal', assessed: true, renalAbnormal: false, imagingAbnormal: false, pvrHigh: true, uds: true, poorCompliance: false, vur: false, highPressureDoDsd: false, retentionOrDoIncomplete: true } },
  { v: 'sb', l: 'Spina bifida, hydronephrosis', s: { lesion: 'spinal', assessed: true, renalAbnormal: false, imagingAbnormal: true, pvrHigh: true, uds: true, poorCompliance: true, vur: false, highPressureDoDsd: false, retentionOrDoIncomplete: false } },
];
const LADDER: N.Risk[] = ['low', 'moderate', 'high', 'unknown'];

function AuaRisk() {
  const [s, setS] = useState<N.RiskInput>(RISK_PRESETS[1].s);
  const [pre, setPre] = useState('sci');
  const set = <K extends keyof N.RiskInput>(k: K, v: N.RiskInput[K]) => { setS({ ...s, [k]: v }); setPre(''); };
  const out = N.auaRisk(s);
  return (
    <Frame id="aua-risk" title="AUA/SUFU 2021 risk stratification" sub="Enter what is known. The patient goes in the highest category met; unknown risk means the work-up is incomplete." src={['nu-aua2021']}>
      <Chips label="Patient" active={pre} items={RISK_PRESETS.map((p) => ({ v: p.v, l: p.l }))} onPick={(v) => { const p = RISK_PRESETS.find((x) => x.v === v); if (!p) return; setPre(v); setS(p.s); }} />
      <div className="mt-3 grid min-w-0 gap-4 md:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <Segmented label="Lesion" value={s.lesion} onChange={(v) => set('lesion', v)} options={[{ v: 'suprapontine', l: 'Suprapontine' }, { v: 'spinal', l: 'Spinal / spina bifida' }, { v: 'peripheral', l: 'Peripheral' }]} />
          <Toggle label="PVR elevated (voiding patient)" hint="The AUA sets no number" on={s.pvrHigh} onChange={(v) => set('pvrHigh', v)} />
          <Toggle label="Renal function and upper-tract imaging done" on={s.assessed} onChange={(v) => set('assessed', v)} />
          {s.assessed && (
            <div className="space-y-2 border-l-2 pl-3">
              <Toggle label="Renal function abnormal or unstable" on={s.renalAbnormal} onChange={(v) => set('renalAbnormal', v)} />
              <Toggle label="Hydronephrosis, new scarring, parenchymal loss or large stones" on={s.imagingAbnormal} onChange={(v) => set('imagingAbnormal', v)} />
            </div>
          )}
          <Toggle label="Multichannel urodynamics done" on={s.uds} onChange={(v) => set('uds', v)} />
          {s.uds && (
            <div className="space-y-2 border-l-2 pl-3">
              <Toggle label="Poor compliance" on={s.poorCompliance} onChange={(v) => set('poorCompliance', v)} />
              <Toggle label="VUR on fluoroscopy" on={s.vur} onChange={(v) => set('vur', v)} />
              <Toggle label="High storage pressure with DO and DSD" on={s.highPressureDoDsd} onChange={(v) => set('highPressureDoDsd', v)} />
              <Toggle label="Neurogenic retention or DO with incomplete emptying" on={s.retentionOrDoIncomplete} onChange={(v) => set('retentionOrDoIncomplete', v)} />
            </div>
          )}
        </div>
        <div className="min-w-0 space-y-3">
          <div className="grid grid-cols-4 gap-1" role="list" aria-label="Risk categories">
            {LADDER.map((r) => (
              <div key={r} role="listitem" aria-current={out.risk === r} className={cn('rounded-lg border px-1 py-2 text-center text-xs font-semibold capitalize transition', out.risk === r ? 'shadow' : 'opacity-50')}
                style={{ background: out.risk === r ? toneCol[RISK_TONE[r]].replace(')', ' / .2)') : undefined, borderColor: toneCol[RISK_TONE[r]] }}>
                {r}
              </div>
            ))}
          </div>
          <Verdict tone={RISK_TONE[out.risk]} title={`${out.risk[0].toUpperCase()}${out.risk.slice(1)} risk`}>
            <ul className="list-disc pl-4">{out.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
          </Verdict>
          <div className="rounded-xl bg-muted/60 p-3 text-sm">
            <div className="font-semibold">Plan</div>
            <ul className="mt-1 list-disc pl-4">{out.plan.map((p) => <li key={p}>{p}</li>)}</ul>
          </div>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────────────────── 2a. Upper-tract risk with the McGuire line */

interface UtPreset { v: string; l: string; p0: number; C: number; cap: number; leak: boolean; dsd: boolean; vur: boolean; hydro: boolean; feb: boolean; renal: boolean; child: boolean }
const UT_PRESETS: UtPreset[] = [
  { v: 'sb', l: 'Child, spina bifida', p0: 5, C: 4.4, cap: 180, leak: true, dsd: false, vur: false, hydro: false, feb: false, renal: false, child: true },
  { v: 'sci', l: 'T4 SCI, DSD', p0: 8, C: 9, cap: 420, leak: false, dsd: true, vur: true, hydro: false, feb: true, renal: false, child: false },
  { v: 'ms', l: 'MS, good compliance', p0: 4, C: 40, cap: 380, leak: false, dsd: false, vur: false, hydro: false, feb: false, renal: false, child: false },
];

function UpperTractRisk() {
  const [v, setV] = useState<UtPreset>(UT_PRESETS[0]);
  const [pre, setPre] = useState('sb');
  const upd = (p: Partial<UtPreset>) => { setV({ ...v, ...p }); setPre(''); };
  const endP = N.pdetAt(v.cap, v.p0, v.C);
  const safe = N.volAtPressure(v.p0, v.C);
  const out = N.upperTractRisk({ endP, leak: v.leak, C: v.C, dsd: v.dsd, vur: v.vur, hydro: v.hydro, febUti: v.feb, renal: v.renal, child: v.child });
  const yMax = Math.max(60, Math.ceil((endP + 10) / 20) * 20);
  const xMax = Math.max(200, Math.ceil(v.cap / 100) * 100 + 100);
  const pts: [number, number][] = [[0, v.p0], [v.cap, endP]];
  return (
    <Frame id="upper-tract-risk" title="Upper-tract risk and the 40 cmH2O line" sub="Set the filling curve from urodynamics. The safe volume is where Pdet reaches 40 cmH2O; catheterise before it." src={['nu-mcguire1981', 'nu-aua2021', 'nu-ics2019', 'nu-espu2025']}>
      <Chips label="Patient" active={pre} items={UT_PRESETS.map((p) => ({ v: p.v, l: p.l }))} onPick={(k) => { const p = UT_PRESETS.find((x) => x.v === k); if (!p) return; setV(p); setPre(k); }} />
      <div className="mt-3 grid min-w-0 gap-4 md:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <Slider label="Pdet at start of filling" value={v.p0} min={0} max={30} unit=" cmH2O" onChange={(x) => upd({ p0: x })} />
          <Slider label="Compliance" value={v.C} min={2} max={60} step={0.2} unit=" mL/cmH2O" onChange={(x) => upd({ C: x })} hint="ICS: low <10 (neurogenic, women); AUA notes <12.5 suggested" />
          <Slider label="Volume at end of filling (or leak)" value={v.cap} min={50} max={700} step={10} unit=" mL" onChange={(x) => upd({ cap: x })} />
          <div className="grid gap-2 sm:grid-cols-2">
            <Toggle label="Leaked at end of filling (DLPP)" on={v.leak} onChange={(x) => upd({ leak: x })} />
            <Toggle label="DSD" on={v.dsd} onChange={(x) => upd({ dsd: x })} />
            <Toggle label="VUR" on={v.vur} onChange={(x) => upd({ vur: x })} />
            <Toggle label="Hydronephrosis / scarring" on={v.hydro} onChange={(x) => upd({ hydro: x })} />
            <Toggle label="Recurrent febrile UTI" on={v.feb} onChange={(x) => upd({ feb: x })} />
            <Toggle label="Renal function falling" on={v.renal} onChange={(x) => upd({ renal: x })} />
            <Toggle label="Child" on={v.child} onChange={(x) => upd({ child: x })} />
          </div>
        </div>
        <div className="min-w-0 space-y-3">
          <Plot x={[0, xMax]} y={[0, yMax]} xLabel="Bladder volume (mL)" yLabel="Pdet (cmH2O)" xTicks={Array.from({ length: Math.floor(xMax / 100) + 1 }, (_, k) => k * 100)} yTicks={Array.from({ length: Math.floor(yMax / 20) + 1 }, (_, k) => k * 20)} title="Filling Pdet against volume with the 40 cmH2O line">
            {(sx, sy) => (
              <g>
                <rect x={sx(0)} y={sy(yMax)} width={sx(xMax) - sx(0)} height={Math.max(0, sy(40) - sy(yMax))} fill="hsl(0 75% 50% / .1)" />
                <line x1={sx(0)} x2={sx(xMax)} y1={sy(40)} y2={sy(40)} stroke="hsl(0 70% 50%)" strokeDasharray="5 3" />
                <text x={sx(xMax) - 4} y={sy(40) - 4} fontSize={10} textAnchor="end" fill="hsl(0 70% 50%)">40 cmH2O (McGuire)</text>
                <path d={pathOf(pts, sx, sy)} fill="none" stroke="hsl(205 75% 50%)" strokeWidth={2.4} />
                {safe > 0 && safe < xMax && (
                  <g>
                    <line x1={sx(safe)} x2={sx(safe)} y1={sy(0)} y2={sy(40)} stroke="hsl(150 60% 40%)" strokeDasharray="3 3" />
                    <circle cx={sx(safe)} cy={sy(40)} r={4} fill="hsl(150 60% 40%)" />
                    <text x={sx(safe) + 4} y={sy(0) - 6} fontSize={10} fill="hsl(150 60% 35%)">safe {fx(safe)} mL</text>
                  </g>
                )}
                <circle cx={sx(v.cap)} cy={sy(endP)} r={5} fill={v.leak ? 'hsl(200 85% 50%)' : 'hsl(205 75% 50%)'} />
                <text x={sx(v.cap) - 4} y={sy(endP) - 8} fontSize={10} textAnchor="end" fill="currentColor">{v.leak ? 'DLPP' : 'end-fill'} {fx(endP)}</text>
              </g>
            )}
          </Plot>
          <div className="grid grid-cols-3 gap-2">
            <Stat label={v.leak ? 'DLPP (cmH2O)' : 'End-fill Pdet'} value={fx(endP)} tone={endP >= 40 ? toneCol.stop : undefined} />
            <Stat label="Compliance" value={fx(v.C, 1)} tone={v.C < 10 ? toneCol.stop : v.C < 12.5 ? toneCol.warn : undefined} />
            <Stat label="Safe volume" value={`${fx(safe)} mL`} />
          </div>
          <Verdict tone={out.tone} title={out.title}>
            <ul className="list-disc pl-4">{out.reasons.map((r) => <li key={r.text}>{r.text}</li>)}</ul>
            {out.tone !== 'ok' && <p className="mt-1">Next: catheterise before {safe > 0 ? `${fx(safe)} mL` : 'filling at all; pressure is already at 40'}, lower pressure (antimuscarinic or beta-3 agonist, then intradetrusor onabotulinumtoxinA, then augmentation), and repeat urodynamics after treatment.</p>}
          </Verdict>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────────────────── 2b. Intermittent catheterisation planner */

function CicTimeline({ plan, waking, output, frac }: { plan: N.CicOut; waking: number; output: number; frac: number }) {
  const day = output * (1 - frac);
  const night = output * frac;
  const nightLen = Math.max(1, 24 - waking);
  const dayRate = day / waking;
  const nightRate = night / nightLen;
  const caths: number[] = [];
  for (let k = 1; k <= plan.dayCaths; k++) caths.push((waking / plan.dayCaths) * k);
  for (let k = 1; k <= plan.nightCaths; k++) caths.push(waking + (nightLen / (plan.nightCaths + 1)) * k);
  caths.push(24);
  const pts: [number, number][] = [[0, 0]];
  let t0 = 0;
  let vol = 0;
  const volAt = (a: number, b: number) => {
    const d = Math.max(0, Math.min(b, waking) - Math.min(a, waking));
    return d * dayRate + (b - a - d) * nightRate;
  };
  for (const c of caths) {
    if (t0 < waking && c > waking) { vol += volAt(t0, waking); pts.push([waking, vol]); t0 = waking; }
    vol += volAt(t0, c);
    pts.push([c, vol]);
    pts.push([c, 0]);
    vol = 0;
    t0 = c;
  }
  const peak = Math.max(plan.target, ...pts.map((p) => p[1]));
  const yMax = Math.ceil(peak / 100) * 100 + 50;
  return (
    <Plot x={[0, 24]} y={[0, yMax]} xLabel="Hours after waking" yLabel="Bladder volume (mL)" xTicks={[0, 4, 8, 12, 16, 20, 24]} yTicks={Array.from({ length: Math.floor(yMax / 100) + 1 }, (_, k) => k * 100)} title="Bladder volume over 24 hours with the catheterisation schedule">
      {(sx, sy) => (
        <g>
          <rect x={sx(waking)} y={sy(yMax)} width={sx(24) - sx(waking)} height={sy(0) - sy(yMax)} fill="hsl(230 50% 50% / .08)" />
          <text x={sx(waking) + 3} y={sy(yMax) + 10} fontSize={9} fill="currentColor" className="text-muted-foreground">asleep</text>
          <line x1={sx(0)} x2={sx(24)} y1={sy(plan.target)} y2={sy(plan.target)} stroke="hsl(0 70% 50%)" strokeDasharray="4 3" />
          <text x={sx(0) + 3} y={sy(plan.target) - 4} fontSize={9} fill="hsl(0 70% 50%)">safe volume {Math.round(plan.target)} mL</text>
          <path d={pathOf(pts, sx, sy)} fill="none" stroke="hsl(45 85% 45%)" strokeWidth={2} />
          {caths.map((c) => <path key={c} d={`M${sx(c)},${sy(0) + 2} l-4,8 h8 z`} fill="hsl(205 75% 50%)" />)}
        </g>
      )}
    </Plot>
  );
}

function CicPlanner() {
  const [output, setOutput] = useState(1800);
  const [frac, setFrac] = useState(25);
  const [safe, setSafe] = useState(400);
  const [waking, setWaking] = useState(16);
  const [child, setChild] = useState(false);
  const [age, setAge] = useState(8);
  const plan = N.cicPlan({ output, nightFrac: frac / 100, safeCap: safe, waking, age: child ? age : undefined });
  return (
    <Frame id="cic-planner" title="Intermittent catheterisation planner" sub="Diary output and the pressure-safe capacity set how often to catheterise. Each drained volume should stay under the safe volume." src={['nu-eau2026', 'nu-aua2021', 'nu-iccs2016']}>
      <div className="grid min-w-0 gap-4 md:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <Slider label="24-hour urine output (catheterisation diary)" value={output} min={400} max={4000} step={50} unit=" mL" onChange={setOutput} />
          <Slider label="Share produced overnight" value={frac} min={0} max={60} unit="%" onChange={setFrac} />
          <Slider label="Pressure-safe capacity (volume at Pdet 40 cmH2O)" value={safe} min={80} max={700} step={10} unit=" mL" onChange={setSafe} hint="From urodynamics; see the upper-tract tool" />
          <Slider label="Waking hours" value={waking} min={10} max={20} unit=" h" onChange={setWaking} />
          <Toggle label="Child (cap at expected bladder capacity)" hint="ICCS EBC = 30 x (age + 1) mL, valid 4-12 years" on={child} onChange={setChild} />
          {child && <Slider label="Age" value={age} min={4} max={12} unit=" y" onChange={setAge} hint={`EBC ${N.ebc(age)} mL`} />}
        </div>
        <div className="min-w-0 space-y-3" aria-live="polite">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="Safe volume each time" value={`${Math.round(plan.target)} mL`} />
            <Stat label="Catheterisations / 24 h" value={plan.total} tone={plan.total > 8 ? toneCol.stop : plan.total < 4 ? toneCol.warn : undefined} />
            <Stat label="Daytime interval" value={`${fx(plan.interval, 1)} h`} />
            <Stat label="Overnight" value={plan.nightCaths ? `${plan.nightCaths} wake-up` : 'none'} />
          </div>
          <CicTimeline plan={plan} waking={waking} output={output} frac={frac / 100} />
          <div className="rounded-xl bg-muted/60 p-3 text-sm">
            <b>Worked out: </b>day output {Math.round(output * (1 - frac / 100))} mL / {Math.round(plan.target)} mL = {plan.dayCaths} daytime catheterisations (bedtime included, about {Math.round(plan.dayVol)} mL each), plus the morning one that drains the night ({Math.round((output * frac) / 100)} mL{plan.nightCaths ? `, split by ${plan.nightCaths} overnight` : ''}). The limit is the lower of the safe capacity and {child ? `EBC ${N.ebc(age)} mL` : '500 mL (EAU: should not exceed 400-500 mL)'}.
          </div>
          {plan.warnings.length > 0 && <Verdict tone="warn" title="Check"><ul className="list-disc pl-4">{plan.warnings.map((w) => <li key={w}>{w}</li>)}</ul></Verdict>}
        </div>
      </div>
    </Frame>
  );
}

/* ───────────────────────── 2c. Autonomic dysreflexia protocol with a responsive BP chart */

type AdAct = 'sit' | 'loosen' | 'bladder' | 'drug' | 'bowel' | 'monitor' | 'ed' | 'supine' | 'wait' | 'fluids';
const AD_ACTS: { v: AdAct; l: string }[] = [
  { v: 'supine', l: 'Lay flat and raise the legs' },
  { v: 'bladder', l: 'Check the bladder: catheterise with lidocaine jelly, or fix a blocked catheter' },
  { v: 'monitor', l: 'Monitor at least 2 h for recurrence and hypotension' },
  { v: 'sit', l: 'Sit up, lower the legs' },
  { v: 'drug', l: 'Short-acting antihypertensive (ask about PDE5 inhibitors before a nitrate)' },
  { v: 'wait', l: 'Recheck the pressure in 30 minutes' },
  { v: 'loosen', l: 'Loosen clothing, binder, leg-bag straps' },
  { v: 'bowel', l: 'Check the rectum for stool (lidocaine jelly first)' },
  { v: 'fluids', l: 'Give an intravenous fluid bolus' },
  { v: 'ed', l: 'Send to the emergency department' },
];
type Cause = 'catheter' | 'bladder' | 'bowel';
interface AdState { sbp: number[]; log: { act: AdAct; ok: boolean; msg: string }[]; sat: boolean; loose: boolean; bladderDone: boolean; bowelDone: boolean; drug: boolean; done: boolean }
const RISE0: Record<N.AgeBand, number> = { adult: 85, adolescent: 60, child6: 45, under6: 35 };
const CASE_TXT: Record<N.AgeBand, string> = { adult: '34-year-old with T4 paraplegia', adolescent: '15-year-old with T3 paraplegia', child6: '9-year-old with a C7 injury', under6: '4-year-old with a cervical injury' };

const adInit = (start: number): AdState => ({ sbp: [start], log: [], sat: false, loose: false, bladderDone: false, bowelDone: false, drug: false, done: false });

function adApply(s: AdState, a: AdAct, cause: Cause, base: number, band: N.AgeBand): AdState {
  if (s.done) return s;
  const cur = s.sbp[s.sbp.length - 1];
  const st = N.adStatus(cur, base, band);
  const n: AdState = { ...s, sbp: [...s.sbp], log: [...s.log] };
  const push = (v: number, ok: boolean, msg: string) => { n.sbp.push(Math.round(Math.max(base - 25, Math.min(260, v)))); n.log.push({ act: a, ok, msg }); };
  switch (a) {
    case 'supine': push(cur + 12, false, 'Lying flat raises the pressure further. Sitting up with the legs down pools blood and lowers it.'); break;
    case 'wait': push(cur + 10, false, 'Waiting lets the trigger keep driving the pressure. Check BP and pulse every 1-2 minutes and act now.'); break;
    case 'fluids': push(cur + 4, false, 'This is a hypertensive emergency, not hypotension. Remove the trigger.'); break;
    case 'sit':
      if (s.sat) { push(cur, false, 'Already sitting.'); break; }
      n.sat = true; push(cur - 10, true, 'Right first move: sitting with the legs down lowers the pressure.'); break;
    case 'loosen':
      if (!s.sat) { push(cur, false, 'Sit the person up first, then loosen.'); break; }
      if (s.loose) { push(cur, false, 'Already loosened.'); break; }
      n.loose = true; push(cur - 5, true, 'Tight clothing and devices are common triggers. Keep checking BP and pulse every 1-2 minutes.'); break;
    case 'bladder':
      if (!s.sat || !s.loose) { push(cur, false, 'Sit up and loosen clothing first: they take seconds.'); break; }
      if (s.bladderDone) { push(cur, false, 'The bladder has been checked.'); break; }
      n.bladderDone = true;
      if (cause === 'catheter') push(base + 8, true, 'Kinked tubing and an overfull bag: straightened, then a gentle 10-15 mL body-temperature saline flush. It drains and the pressure falls.');
      else if (cause === 'bladder') push(base + 6, true, 'Catheterised after 2% lidocaine jelly (wait about 5 minutes if possible): 650 mL drained. The bladder is the commonest trigger.');
      else push(cur - 6, true, 'Catheterised: only 150 mL. The bladder is not the trigger; the pressure is still high.');
      break;
    case 'drug':
      if (!st.drug) { push(cur, false, `Systolic ${cur} is below ${N.adDrug(band)} mmHg, the level at which a drug is considered at this age. Keep looking for the trigger.`); break; }
      if (s.drug) { push(cur, false, 'A short-acting drug has been given; watch for hypotension.'); break; }
      n.drug = true; push(cur - 30, true, `Systolic at or above ${N.adDrug(band)} mmHg: a rapid-onset, short-acting agent (nitropaste, nifedipine, hydralazine or clonidine). Ask about sildenafil-type drugs before any nitrate. Keep removing the trigger.`); break;
    case 'bowel':
      if (!s.bladderDone) { push(cur, false, 'Check the bladder first: it is the commonest trigger.'); break; }
      if (s.bowelDone) { push(cur, false, 'The rectum has been checked.'); break; }
      n.bowelDone = true;
      if (cause === 'bowel') push(base + 6, true, 'Hard stool found after lidocaine jelly; removed gently. The pressure settles.');
      else push(cur, st.ad, st.ad ? 'No stool. Look for other triggers (skin, ingrown toenail, fracture, tight devices).' : 'Not needed once the pressure is back at baseline.');
      break;
    case 'ed':
      if (st.ad) { n.done = true; push(cur, s.bladderDone && s.bowelDone, 'Unresolved AD after bladder and bowel checks needs emergency care, and admission if the cause stays hidden or the response is poor.'); }
      else push(cur, false, 'The pressure is back near baseline; keep monitoring instead.');
      break;
    case 'monitor':
      if (st.ad) { push(cur, false, `Still ${st.rise} mmHg above baseline: the episode is not over.`); break; }
      n.done = true; push(cur, true, 'Resolved. Monitor at least 2 hours for recurrence and for hypotension, and record the episode and its trigger.'); break;
  }
  return n;
}

function AdProtocol() {
  const [band, setBand] = useState<N.AgeBand>('adult');
  const [cause, setCause] = useState<Cause>('catheter');
  const [base, setBase] = useState(100);
  const [st, setSt] = useState<AdState>(() => adInit(100 + RISE0.adult));
  const reset = (b: number, bd: N.AgeBand) => setSt(adInit(b + RISE0[bd]));
  const start = st.sbp[0];
  const cur = st.sbp[st.sbp.length - 1];
  const status = N.adStatus(cur, base, band);
  const last = st.log[st.log.length - 1];
  const n = st.sbp.length;
  const xm = Math.max(6, n);
  const yMin = Math.min(60, base - 30);
  const yMax = Math.max(200, ...st.sbp) + 10;
  const detours = st.log.filter((l) => !l.ok).length;
  return (
    <Frame id="ad-protocol" title="Autonomic dysreflexia: act in order" sub="Choose the next action. The blood pressure chart responds; thresholds change with age." src={['nu-pva-ad', 'nu-eau2026', 'nu-aua2021']}>
      <div className="grid min-w-0 gap-3 md:grid-cols-3">
        <Segmented label="Age" value={band} onChange={(v) => { setBand(v); reset(base, v); }} options={[{ v: 'adult', l: 'Adult' }, { v: 'adolescent', l: 'Teen' }, { v: 'child6', l: '6-12 y' }, { v: 'under6', l: 'Under 6' }]} />
        <Segmented label="Hidden trigger" value={cause} onChange={(v) => { setCause(v); reset(base, band); }} options={[{ v: 'catheter', l: 'Catheter' }, { v: 'bladder', l: 'Full bladder' }, { v: 'bowel', l: 'Bowel' }]} />
        <Slider label="Usual baseline systolic" value={base} min={80} max={120} unit=" mmHg" onChange={(v) => { setBase(v); reset(v, band); }} hint="Tetraplegia often 90-110 mmHg" />
      </div>
      <div className="mt-3 grid min-w-0 gap-4 md:grid-cols-2">
        <div className="min-w-0">
          <Plot x={[0, xm]} y={[yMin, yMax]} xLabel="Action number" yLabel="Systolic BP (mmHg)" xTicks={Array.from({ length: xm + 1 }, (_, k) => k)} yTicks={[60, 80, 100, 120, 140, 160, 180, 200, 220, 240, 260].filter((y) => y >= yMin && y <= yMax)} title="Systolic blood pressure after each action">
            {(sx, sy) => (
              <g>
                <line x1={sx(0)} x2={sx(xm)} y1={sy(base)} y2={sy(base)} stroke="hsl(150 60% 40%)" strokeDasharray="3 3" />
                <text x={sx(0) + 3} y={sy(base) + 11} fontSize={9} fill="hsl(150 60% 35%)">baseline {base}</text>
                <line x1={sx(0)} x2={sx(xm)} y1={sy(base + N.adRise(band))} y2={sy(base + N.adRise(band))} stroke="hsl(38 90% 45%)" strokeDasharray="4 3" />
                <text x={sx(xm) - 3} y={sy(base + N.adRise(band)) + 11} fontSize={9} textAnchor="end" fill="hsl(38 90% 40%)">AD: rise &gt;{N.adRise(band)}</text>
                <line x1={sx(0)} x2={sx(xm)} y1={sy(N.adDrug(band))} y2={sy(N.adDrug(band))} stroke="hsl(0 70% 50%)" strokeDasharray="5 3" />
                <text x={sx(xm) - 3} y={sy(N.adDrug(band)) - 3} fontSize={9} textAnchor="end" fill="hsl(0 70% 50%)">drug if ≥{N.adDrug(band)}</text>
                <path d={pathOf(st.sbp.map((y, k) => [k, y] as [number, number]), sx, sy)} fill="none" stroke="hsl(205 75% 50%)" strokeWidth={2.2} />
                {st.sbp.map((y, k) => <circle key={k} cx={sx(k)} cy={sy(y)} r={3.5} fill={k === 0 ? 'hsl(0 70% 50%)' : st.log[k - 1]?.ok ? 'hsl(150 60% 40%)' : 'hsl(38 90% 48%)'} />)}
              </g>
            )}
          </Plot>
          <div className="mt-2 grid grid-cols-3 gap-2">
            <Stat label="Systolic now" value={cur} tone={status.drug ? toneCol.stop : status.ad ? toneCol.warn : toneCol.ok} />
            <Stat label="Rise over baseline" value={`${status.rise > 0 ? '+' : ''}${status.rise}`} />
            <Stat label="At start" value={start} />
          </div>
        </div>
        <div className="min-w-0 space-y-2">
          {last ? (
            <Verdict tone={last.ok ? 'ok' : 'warn'} title={last.ok ? 'Good step' : 'Not the best next step'}>{last.msg}</Verdict>
          ) : (
            <Verdict tone="stop" title={`${CASE_TXT[band]}: pounding headache, flushed face, BP ${start} systolic`}>That is {start - base} mmHg above the usual {base}. What first?</Verdict>
          )}
          {!st.done ? (
            <div className="grid gap-1.5">
              {AD_ACTS.map((a) => (
                <button key={a.v} type="button" onClick={() => setSt(adApply(st, a.v, cause, base, band))} className="rounded-xl border px-3 py-1.5 text-left text-sm transition hover:border-primary hover:bg-primary/5">{a.l}</button>
              ))}
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-muted/60 p-3 text-sm">
              <span>{detours} detour{detours === 1 ? '' : 's'} on the way.</span>
              <Button variant="outline" onClick={() => reset(base, band)}><RotateCcw className="h-4 w-4" /> Again</Button>
            </div>
          )}
          <p className="text-xs text-muted-foreground">PVA thresholds: AD = systolic rise &gt;20 mmHg in adults (and adolescents) or &gt;15 mmHg in children. Drug considered at ≥150 mmHg adults, 140 adolescents, 130 at 6-12 y, 120 in younger children (PVA: under 5 years). Cuff width about 40% of arm circumference.</p>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────────────────── 2d. UTI walker for catheter users (extra tool) */

const UTI_NODES: Record<string, TreeNode> = {
  start: { q: 'A man with SCI on intermittent catheterisation has a positive urine culture. Does he have symptoms?', help: 'Fever, new incontinence, more spasticity, autonomic dysreflexia, flank pain, malaise.', options: [
    { label: 'No symptoms: a routine check grew bacteria', result: { tone: 'ok', title: 'Asymptomatic bacteriuria: do not treat', body: 'Do not screen for or treat asymptomatic bacteriuria in NLUTD (AUA Statements 23-24; EAU strong). Treatment selects resistant organisms. No dipstick screening.', src: ['nu-aua2021', 'nu-eau2026'] } },
    { label: 'Yes, symptoms', next: 'spec' },
  ] },
  spec: { q: 'How was the specimen taken?', options: [
    { label: 'From the bag or tubing of an indwelling catheter', result: { tone: 'warn', title: 'Repeat the specimen', body: 'Change the catheter, let urine collect, and sample from the new catheter, never from the bag or extension tubing (Statement 27).', src: ['nu-aua2021'] } },
    { label: 'Fresh catheterised specimen', next: 'fever' },
  ] },
  fever: { q: 'What kind of infection?', options: [
    { label: 'Febrile', next: 'risk' },
    { label: 'Afebrile, first episode', result: { tone: 'info', title: 'Treat by culture; no imaging needed now', body: 'Urinalysis and culture with symptoms (Statement 25); treat by sensitivity. Review catheterisation technique, frequency and drained volumes.', src: ['nu-aua2021'] } },
    { label: 'Recurrent episodes', next: 'recur' },
  ] },
  risk: { q: 'Did he respond to antibiotics, and is his upper-tract imaging current?', options: [
    { label: 'No response to antibiotics', result: { tone: 'stop', title: 'Image the upper tracts now', body: 'A febrile UTI that does not respond needs upper-tract imaging (Statement 26): look for obstruction, stones, abscess.', src: ['nu-aua2021'] } },
    { label: 'Responded; moderate or high risk, imaging not current', result: { tone: 'warn', title: 'Image the upper tracts', body: 'Moderate- or high-risk patients not current on routine upper-tract imaging are imaged regardless of response (Statement 26).', src: ['nu-aua2021'] } },
    { label: 'Responded; low risk or imaging current', result: { tone: 'ok', title: 'Finish treatment; recheck bladder management', body: 'No extra imaging. Check storage pressure control and catheterisation volumes.', src: ['nu-aua2021'] } },
  ] },
  recur: { q: 'Recurrent UTI: what next?', options: [
    { label: 'Evaluate the upper and lower tract', next: 'eval' },
    { label: 'Start daily antibiotic prophylaxis', result: { tone: 'stop', title: 'Not first', body: 'Evaluate first with imaging and cystoscopy (Statement 28). Avoid continuous long-term antibiotics (EAU strong). Prophylaxis is a shared decision after work-up (Statement 37).', src: ['nu-aua2021', 'nu-eau2026'] } },
  ] },
  eval: { q: 'Imaging and cystoscopy are unremarkable. Next?', options: [
    { label: 'Urodynamics, then prevention options', result: { tone: 'info', title: 'Find the bladder cause, then prevent', body: 'Urodynamics may show high pressure or poor emptying (Statement 29). Then consider oral prophylaxis after shared decision (Statement 37), bladder instillations (Statement 38) or weekly cycling antibiotics in SCI on IC (EAU strong). Cranberry has not been shown to reduce UTI (Statement 39).', src: ['nu-aua2021', 'nu-eau2026'] } },
    { label: 'Switch to an indwelling catheter', result: { tone: 'stop', title: 'Usually wrong', body: 'Intermittent catheterisation is preferred to indwelling catheters (Statement 35); indwelling and, to a lesser extent, suprapubic catheters carry more complications (EAU).', src: ['nu-aua2021', 'nu-eau2026'] } },
  ] },
};

function UtiWalk() {
  return <Tree id="nu-uti-walk" title="UTI in a catheter user: treat, image or leave alone?" sub="Walk the AUA/SUFU 2021 and EAU 2026 rules." src={['nu-aua2021', 'nu-eau2026']} start="start" nodes={UTI_NODES} />;
}

export const TOOLS_NEURO: Record<string, () => ReactElement> = {
  'lesion-mapper': () => <LesionMapper />,
  'nu-level-sort': () => <LevelSort />,
  'condition-matrix': () => <ConditionMatrix />,
  'aua-risk': () => <AuaRisk />,
  'upper-tract-risk': () => <UpperTractRisk />,
  'cic-planner': () => <CicPlanner />,
  'ad-protocol': () => <AdProtocol />,
  'nu-uti-walk': () => <UtiWalk />,
};
