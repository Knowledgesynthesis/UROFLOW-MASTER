/* eslint-disable react-refresh/only-export-components */
import { useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';
import { Frame, Stat } from './Frame';
import { Sorter, type SortItem } from './Kit';
import { Slider, Toggle, Segmented, Verdict, type Tone } from '@/components/ui/Controls';
import { Button } from '@/components/ui/Button';
import { Cite } from '@/components/ui/Cite';
import { cn } from '@/lib/utils';
import * as P from '@/lib/clinical/physio';

/* ───────────────────────── shared bits */

const pct = (v: number, d = 0) => (Number.isFinite(v) ? `${(v * 100).toFixed(d)}%` : '–');
const f0 = (v: number) => (Number.isFinite(v) ? Math.round(v).toString() : '–');
const f2 = (v: number) => (Number.isFinite(v) ? v.toFixed(2) : '–');

const GREEN = 'hsl(150 60% 40%)';
const RED = 'hsl(0 70% 52%)';
const BLUE = 'hsl(215 75% 55%)';
const AMBER = 'hsl(38 92% 50%)';
const VIOLET = 'hsl(265 60% 58%)';
const TEAL = 'hsl(175 70% 40%)';
const GREY = 'hsl(220 10% 60%)';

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

function Legend({ items }: { items: { c: string; l: string; dash?: boolean }[] }) {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {items.map((i) => (
        <span key={i.l} className="inline-flex items-center gap-1">
          <svg width="18" height="6" aria-hidden><line x1="0" x2="18" y1="3" y2="3" stroke={i.c} strokeWidth="3" strokeDasharray={i.dash ? '3 3' : undefined} /></svg>{i.l}
        </span>
      ))}
    </div>
  );
}

/* ───────────────────────── 1. Micturition circuit */

type Phase = 'storage' | 'voiding';
type PathState = 'on' | 'inhib' | 'off' | 'cut';
type PathKey = 'ctx' | 'aff' | 'pag' | 'pmc' | 'hyp' | 'pel' | 'pud';
interface CircuitState { paths: Record<PathKey, PathState>; sensation: string; detrusor: 'relaxed' | 'contracting' | 'weak'; sphincter: 'closed' | 'open' | 'contracting' | 'weak'; leak: boolean; event: string; tone: Tone }

function circuit(phase: Phase, vol: number, lesion: P.Lesion): CircuitState {
  const brainCut = lesion === 'spinal' || lesion === 'sacral';
  const sensation = brainCut ? 'None reaches the brain' : vol < 40 ? 'Nothing yet' : vol < 60 ? 'First sensation of filling' : vol < 90 ? 'First desire to void' : 'Strong desire to void';
  const paths: Record<PathKey, PathState> = { ctx: 'inhib', aff: 'on', pag: 'off', pmc: 'off', hyp: 'on', pel: 'off', pud: 'on' };
  let detrusor: CircuitState['detrusor'] = 'relaxed';
  let sphincter: CircuitState['sphincter'] = 'closed';
  let leak = false;
  let event = '';
  let tone: Tone = 'ok';
  const voidNormally = () => { paths.ctx = 'on'; paths.pag = 'on'; paths.pmc = 'on'; paths.hyp = 'off'; paths.pel = 'on'; paths.pud = 'inhib'; detrusor = 'contracting'; sphincter = 'open'; leak = true; };
  if (lesion === 'none') {
    if (phase === 'voiding') { voidNormally(); event = 'The cortex releases the PAG, the PMC fires: Onuf nucleus is inhibited (sphincter opens) and sacral parasympathetic neurons drive the detrusor. Synergic voiding.'; }
    else { event = `Storage: sympathetic tone relaxes the detrusor and closes the bladder neck; pudendal guarding rises with volume (${vol}% of capacity). The cortex holds the PAG-PMC switch off.`; }
  } else if (lesion === 'suprapontine') {
    paths.ctx = 'cut';
    if (phase === 'voiding' || vol >= 40) {
      voidNormally(); paths.ctx = 'cut';
      event = phase === 'voiding' ? 'Voiding is coordinated: the PMC still relaxes the sphincter. The problem is timing, not coordination.' : `At only ${vol}% of capacity the reflex fires without cortical veto: involuntary detrusor contraction with a relaxing sphincter. Urgency and urgency incontinence; PVR insignificant.`;
      tone = phase === 'voiding' ? 'ok' : 'warn';
    } else event = 'Filling below the early reflex threshold: storage still looks normal.';
  } else if (lesion === 'spinal') {
    paths.ctx = 'off'; paths.pag = 'off'; paths.pmc = 'cut'; paths.aff = 'cut';
    if (vol >= 50) {
      paths.pel = 'on'; paths.pud = 'on'; detrusor = 'contracting'; sphincter = 'contracting'; leak = true;
      event = 'A segmental sacral reflex (sensitised C fibres) contracts the detrusor, but without the pontine order the sphincter contracts too: detrusor-sphincter dyssynergia. High pressure, interrupted leakage, residual urine. At or above T6, autonomic dysreflexia.';
      tone = 'stop';
    } else if (phase === 'voiding') {
      event = 'He cannot start a void at will: the order from the pons never arrives. Only the reflex at higher volume, or a catheter, empties this bladder.';
      tone = 'warn';
    } else event = 'No sensation reaches the brain. The bladder fills silently until the sacral reflex fires.';
  } else if (lesion === 'sacral') {
    paths.pel = 'cut'; paths.pud = 'cut'; paths.aff = 'cut'; paths.ctx = 'inhib';
    detrusor = 'weak'; sphincter = 'weak';
    if (phase === 'voiding') { event = 'The detrusor cannot contract (parasympathetic supply cut). Voiding needs abdominal straining or a catheter: hypo- or acontractile detrusor, raised PVR.'; tone = 'stop'; }
    else if (vol >= 100) { leak = true; event = 'No sensation, no contraction: the bladder overfills until urine leaks past a weak outlet (overflow).'; tone = 'stop'; }
    else event = 'Filling without sensation; the cut afferents leave the brain unaware.';
  } else {
    paths.pud = 'cut'; sphincter = 'weak';
    if (phase === 'voiding') { voidNormally(); paths.pud = 'cut'; event = 'Voiding is preserved: detrusor and PMC intact.'; }
    else { event = 'Detrusor and sensation normal, but the striated sphincter cannot close hard on effort: stress leakage on coughing.'; tone = 'warn'; }
  }
  return { paths, sensation, detrusor, sphincter, leak, event, tone };
}

const PATH_COL: Record<PathState, string> = { on: GREEN, inhib: RED, off: GREY, cut: RED };

function Nerve({ d, s, label, x, y, anchor = 'start' }: { d: string; s: PathState; label: string; x: number; y: number; anchor?: 'start' | 'middle' | 'end' }) {
  const col = PATH_COL[s];
  const w = s === 'on' ? 3 : s === 'inhib' ? 2.5 : 1.5;
  return (
    <g>
      <path d={d} fill="none" stroke={col} strokeWidth={w} strokeOpacity={s === 'off' ? 0.45 : 0.95} strokeDasharray={s === 'cut' ? '2 5' : s === 'inhib' ? '7 3' : undefined} className={s === 'on' ? 'transition-all' : undefined} />
      <text x={x} y={y} textAnchor={anchor} fontSize={9.5} fill={col} fontWeight={600}>{label}</text>
    </g>
  );
}

function Lx({ x, y }: { x: number; y: number }) {
  return (
    <g aria-label="lesion">
      <circle cx={x} cy={y} r={11} fill="hsl(var(--background))" stroke={RED} strokeWidth={2} />
      <path d={`M${x - 6},${y - 6} L${x + 6},${y + 6} M${x + 6},${y - 6} L${x - 6},${y + 6}`} stroke={RED} strokeWidth={3} strokeLinecap="round" />
    </g>
  );
}

function MicturitionCircuit() {
  const [phase, setPhase] = useState<Phase>('storage');
  const [vol, setVol] = useState(55);
  const [lesion, setLesion] = useState<P.Lesion>('none');
  const st = useMemo(() => circuit(phase, vol, lesion), [phase, vol, lesion]);
  const L = P.LESION[lesion];
  const fillTop = 380 - (vol / 100) * 88;
  const detCol = st.detrusor === 'contracting' ? GREEN : st.detrusor === 'weak' ? GREY : BLUE;
  const sphCol = st.sphincter === 'open' ? GREEN : st.sphincter === 'weak' ? GREY : RED;
  return (
    <Frame id="micturition-circuit" title="The micturition circuit" sub="Switch phase, fill the bladder, then place a lesion: the pathways that fire light up and the predicted bladder appears." src={['ph-fowler2008', 'ph-degroat2015', 'ph-eau-neuro']}>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <svg viewBox="0 0 360 420" className="h-auto w-full" role="img" aria-label={`Neural circuit diagram, ${phase} phase, lesion ${L.label}`}>
            <g className="text-muted-foreground" fontSize={10}>
              {/* brain */}
              <path d="M18,20 Q90,-4 200,18 Q236,32 226,70 Q206,92 120,88 Q30,90 18,62 Z" fill="hsl(var(--muted))" stroke="currentColor" strokeOpacity={0.4} />
              <text x={70} y={45} textAnchor="middle" fill="currentColor" fontWeight={600}>Prefrontal cortex</text>
              <text x={70} y={58} textAnchor="middle" fill="currentColor" fontSize={8.5}>decides when</text>
              <text x={165} y={45} textAnchor="middle" fill="currentColor" fontWeight={600}>Insula · ACC</text>
              <text x={165} y={58} textAnchor="middle" fill="currentColor" fontSize={8.5}>desire, attention</text>
              {/* brainstem and cord */}
              <rect x={248} y={28} width={36} height={300} rx={14} fill="hsl(var(--muted))" stroke="currentColor" strokeOpacity={0.35} />
              <circle cx={266} cy={50} r={13} fill="hsl(var(--background))" stroke={st.paths.pag === 'on' ? GREEN : 'currentColor'} strokeWidth={st.paths.pag === 'on' ? 2.5 : 1} />
              <text x={266} y={53} textAnchor="middle" fill="currentColor" fontSize={8.5} fontWeight={700}>PAG</text>
              <circle cx={266} cy={100} r={13} fill="hsl(var(--background))" stroke={st.paths.pmc === 'on' ? GREEN : 'currentColor'} strokeWidth={st.paths.pmc === 'on' ? 2.5 : 1} />
              <text x={266} y={103} textAnchor="middle" fill="currentColor" fontSize={8.5} fontWeight={700}>PMC</text>
              <text x={292} y={54} fill="currentColor" fontSize={8.5}>midbrain</text>
              <text x={292} y={104} fill="currentColor" fontSize={8.5}>pons</text>
              <text x={292} y={200} fill="currentColor" fontSize={8.5}>T11-L2</text>
              <text x={292} y={290} fill="currentColor" fontSize={8.5}>S2-S4</text>
              <text x={292} y={302} fill="currentColor" fontSize={8}>Onuf n.</text>
              <rect x={252} y={190} width={28} height={16} rx={4} fill="hsl(var(--background))" stroke="currentColor" strokeOpacity={0.5} />
              <rect x={252} y={280} width={28} height={24} rx={4} fill="hsl(var(--background))" stroke="currentColor" strokeOpacity={0.5} />
              {/* bladder */}
              <defs><clipPath id="ph-bladder-clip"><path d="M40,330 Q40,280 105,278 Q170,280 170,330 Q170,382 115,388 L95,388 Q40,382 40,330 Z" /></clipPath></defs>
              <rect x={30} y={fillTop} width={150} height={120} fill="hsl(48 90% 55% / .45)" clipPath="url(#ph-bladder-clip)" />
              <path d="M40,330 Q40,280 105,278 Q170,280 170,330 Q170,382 115,388 L95,388 Q40,382 40,330 Z" fill="none" stroke={detCol} strokeWidth={st.detrusor === 'contracting' ? 5 : 3} />
              <text x={105} y={322} textAnchor="middle" fill="currentColor" fontWeight={600}>Detrusor</text>
              <text x={105} y={336} textAnchor="middle" fill="currentColor" fontSize={9}>{vol}% full</text>
              <rect x={95} y={388} width={20} height={26} fill="hsl(var(--background))" stroke="currentColor" strokeOpacity={0.5} />
              <rect x={89} y={398} width={32} height={8} rx={3} fill={sphCol} fillOpacity={0.85} />
              <text x={128} y={406} fill="currentColor" fontSize={8.5}>rhabdosphincter</text>
              <text x={20} y={396} fill="currentColor" fontSize={8.5}>bladder neck</text>
              {st.leak && <path d="M105,416 q-4,6 0,8 q4,-2 0,-8" fill="hsl(48 90% 50%)" />}
            </g>
            {/* pathways */}
            <Nerve d="M120,70 C180,80 230,60 253,52" s={st.paths.ctx} label={st.paths.ctx === 'on' ? 'cortex permits' : st.paths.ctx === 'cut' ? 'cortex cut off' : 'cortex inhibits'} x={150} y={96} />
            <Nerve d="M266,63 L266,87" s={st.paths.pag} label="" x={0} y={0} />
            <Nerve d="M258,113 L258,282" s={st.paths.pmc} label="PMC → sacral" x={244} y={160} anchor="end" />
            <Nerve d="M60,300 C70,230 230,250 272,292 M276,282 L276,62" s={st.paths.aff} label="afferents (A-delta)" x={100} y={262} />
            <Nerve d="M252,198 C200,210 170,300 150,372" s={st.paths.hyp} label="hypogastric" x={190} y={228} />
            <Nerve d="M252,288 C220,300 200,310 168,318" s={st.paths.pel} label="pelvic" x={214} y={290} anchor="middle" />
            <Nerve d="M262,304 C250,380 170,400 121,402" s={st.paths.pud} label="pudendal" x={210} y={380} />
            {lesion === 'suprapontine' && <Lx x={200} y={70} />}
            {lesion === 'spinal' && <Lx x={266} y={150} />}
            {lesion === 'sacral' && <Lx x={266} y={292} />}
            {lesion === 'pudendal' && <Lx x={190} y={394} />}
          </svg>
          <Legend items={[{ c: GREEN, l: 'firing / excitatory' }, { c: RED, l: 'inhibiting', dash: true }, { c: GREY, l: 'quiet' }, { c: RED, l: 'cut by lesion', dash: true }]} />
        </div>
        <div className="min-w-0 space-y-3">
          <Segmented label="Phase" value={phase} onChange={setPhase} options={[{ v: 'storage', l: 'Storage' }, { v: 'voiding', l: 'Try to void' }]} />
          <Slider label="Bladder volume (% of capacity)" value={vol} min={0} max={100} step={5} unit="%" onChange={setVol} hint="Sensation landmarks: about 40% first sensation, 60% first desire, > 90% strong desire" />
          <Segmented label="Lesion" value={lesion} onChange={setLesion} options={[{ v: 'none', l: 'None' }, { v: 'suprapontine', l: 'Above pons' }, { v: 'spinal', l: 'Pons-sacral' }, { v: 'sacral', l: 'Sacral/cauda' }, { v: 'pudendal', l: 'Pudendal' }]} />
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Sensation" value={<span className="text-sm">{st.sensation}</span>} />
            <Stat label="Detrusor / sphincter" value={<span className="text-sm">{st.detrusor} / {st.sphincter}</span>} />
          </div>
          <Verdict tone={st.tone} title={st.leak && phase === 'storage' ? 'Leakage during storage' : phase === 'voiding' ? 'Voiding attempt' : 'Storage'}>{st.event}</Verdict>
          <div className="rounded-xl border p-3 text-sm">
            <div className="font-semibold">{L.label}: predicted pattern</div>
            <dl className="mt-1 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-0.5">
              <dt className="text-muted-foreground">Storage</dt><dd>{L.storage}</dd>
              <dt className="text-muted-foreground">Voiding</dt><dd>{L.voiding}</dd>
              <dt className="text-muted-foreground">PVR</dt><dd>{L.pvr}</dd>
              <dt className="text-muted-foreground">Urodynamics</dt><dd>{L.uds}</dd>
              <dt className="text-muted-foreground">Examples</dt><dd>{L.examples}</dd>
            </dl>
            <p className="mt-2 text-muted-foreground">Why: {L.why}</p>
          </div>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────────────────── 2. Fill-void cycle (multichannel) */

interface Lane { key: string; label: string; unit: string; color: string; data: number[]; max: number; fill?: boolean }

function Lanes({ t, lanes, marks, cursor, tMax }: { t: number[]; lanes: Lane[]; marks: { at: number; label: string }[]; cursor: number; tMax: number }) {
  const W = 360; const padL = 58; const padR = 8; const laneH = 46; const gap = 8; const top = 14;
  const H = top + lanes.length * (laneH + gap) + 22;
  const sx = (v: number) => padL + (Math.min(Math.max(v, 0), tMax) / Math.max(1, tMax)) * (W - padL - padR);
  const step = Math.max(1, Math.floor(t.length / 360));
  const tickStep = tMax > 900 ? 300 : tMax > 400 ? 120 : 60;
  const ticks = Array.from({ length: Math.floor(tMax / tickStep) + 1 }, (_, i) => i * tickStep);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Multichannel trace: volume, abdominal, vesical and detrusor pressure, sphincter EMG and flow over time">
      <g className="text-muted-foreground" fontSize={9}>
        {marks.map((m) => (
          <g key={m.label}>
            <line x1={sx(m.at)} x2={sx(m.at)} y1={top - 4} y2={H - 20} stroke="currentColor" strokeOpacity={0.35} strokeDasharray="3 3" />
            <text x={sx(m.at)} y={top - 5} textAnchor="middle" fill="currentColor" fontSize={8}>{m.label}</text>
          </g>
        ))}
        {ticks.map((v) => <text key={v} x={sx(v)} y={H - 8} textAnchor="middle" fill="currentColor">{Math.round(v / 60)}</text>)}
        <text x={W - padR} y={H - 8} textAnchor="end" fill="currentColor">min</text>
      </g>
      {lanes.map((ln, i) => {
        const y0 = top + i * (laneH + gap);
        const sy = (v: number) => y0 + laneH - (Math.min(Math.max(v, 0), ln.max) / ln.max) * laneH;
        let d = '';
        for (let k = 0; k < t.length; k += step) d += `${k ? 'L' : 'M'}${sx(t[k]).toFixed(1)},${sy(ln.data[k]).toFixed(1)} `;
        const ci = Math.min(t.length - 1, Math.max(0, t.findIndex((x) => x >= cursor)));
        const cv = ln.data[ci < 0 ? t.length - 1 : ci] ?? 0;
        return (
          <g key={ln.key}>
            <rect x={padL} y={y0} width={W - padL - padR} height={laneH} fill="hsl(var(--muted))" fillOpacity={0.35} rx={4} />
            <text x={4} y={y0 + 14} fontSize={9.5} fontWeight={700} fill={ln.color}>{ln.label}</text>
            <text x={4} y={y0 + 26} fontSize={8.5} className="text-muted-foreground" fill="currentColor">{ln.unit}</text>
            <text x={4} y={y0 + 40} fontSize={10} fontWeight={700} fill={ln.color}>{ln.key === 'emg' ? `${Math.round(cv * 100)}%` : f0(cv)}</text>
            {ln.fill && <path d={`${d} L${sx(t[t.length - 1]).toFixed(1)},${(y0 + laneH).toFixed(1)} L${sx(t[0]).toFixed(1)},${(y0 + laneH).toFixed(1)} Z`} fill={ln.color} fillOpacity={0.15} />}
            <path d={d} fill="none" stroke={ln.color} strokeWidth={1.5} />
          </g>
        );
      })}
      <line x1={sx(cursor)} x2={sx(cursor)} y1={top} y2={H - 20} stroke="hsl(var(--foreground))" strokeWidth={1.2} />
    </svg>
  );
}

const MODE_INFO: Record<P.CycleMode, { l: string; tone: Tone; text: string }> = {
  normal: { l: 'Normal', tone: 'ok', text: 'Pdet barely rises during filling (high compliance); EMG climbs as the guarding reflex tightens the sphincter; at voiding the EMG falls silent just before Pdet rises, and the bladder empties.' },
  do: { l: 'Detrusor overactivity', tone: 'warn', text: 'Phasic involuntary detrusor contractions during filling (bumps on Pdet, not on Pabd). The cough spike appears on Pves and Pabd but not Pdet, which is how you check subtraction.' },
  lowc: { l: 'Low compliance', tone: 'stop', text: 'Pdet climbs steadily as volume rises (compliance under 10 mL/cmH2O here). Sustained storage pressure endangers the upper tracts; read the end-fill Pdet.' },
  dsd: { l: 'Dyssynergia (DSD)', tone: 'stop', text: 'EMG bursts during the detrusor contraction: the sphincter closes as the detrusor pushes. Pdet spikes, flow stops and starts, and the contraction fades before the bladder is empty.' },
  acontractile: { l: 'Acontractile + straining', tone: 'stop', text: 'No detrusor contraction (Pdet flat). Flow comes only with abdominal straining (Pabd bursts), is intermittent and leaves a large residual.' },
};

function FillVoidCycle() {
  const [mode, setMode] = useState<P.CycleMode>('normal');
  const [cap, setCap] = useState(450);
  const [comp, setComp] = useState(50);
  const [pdv, setPdv] = useState(40);
  const tr = useMemo(() => P.cycle({ capacity: cap, fill: 50, compliance: comp, mode, pdetVoid: pdv }), [cap, comp, mode, pdv]);
  const tMax = tr.t.length ? tr.t[tr.t.length - 1] : 1;
  const [cur, setCur] = useState(0.5);
  const cursor = cur * tMax;
  const ci = Math.max(0, tr.t.findIndex((x) => x >= cursor));
  const v = tr.vol[ci] ?? 0;
  const inVoid = cursor >= tr.marks.voidStart;
  const sens = inVoid ? 'Voiding' : v < tr.marks.fsf ? 'No sensation yet' : v < tr.marks.fdv ? 'First sensation of filling' : v < tr.marks.sdv ? 'First desire to void' : 'Strong desire to void';
  const pressMax = Math.max(60, Math.ceil(Math.max(...tr.pves) / 20) * 20);
  const detMax = Math.max(40, Math.ceil(Math.max(...tr.pdet) / 20) * 20);
  const qMax = Math.max(10, Math.ceil(Math.max(...tr.q) / 10) * 10);
  const info = MODE_INFO[mode];
  const showIdx = mode !== 'acontractile' && tr.qmax > 0;
  return (
    <Frame id="fill-void-cycle" title="One fill-void cycle, six channels" sub="The ICS urodynamic layout: volume, Pabd, Pves, Pdet = Pves − Pabd, sphincter EMG and flow. Scrub the cursor through storage and voiding." src={['ph-fowler2006', 'ph-ics-male2019', 'ph-liu2018', 'ph-fowler2008']}>
      <Chips label="Pattern" active={mode} onPick={setMode} items={(Object.keys(MODE_INFO) as P.CycleMode[]).map((k) => ({ v: k, l: MODE_INFO[k].l }))} />
      <div className="mt-3 grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <Lanes t={tr.t} tMax={tMax} cursor={cursor}
            marks={[{ at: (tr.marks.fsf / 50) * 60, label: 'FSF' }, { at: (tr.marks.fdv / 50) * 60, label: 'FDV' }, { at: (tr.marks.sdv / 50) * 60, label: 'SDV' }, { at: tr.marks.voidStart, label: 'void' }]}
            lanes={[
              { key: 'vol', label: 'Volume', unit: 'mL', color: AMBER, data: tr.vol, max: Math.max(200, cap), fill: true },
              { key: 'pabd', label: 'Pabd', unit: 'cmH2O', color: VIOLET, data: tr.pabd, max: pressMax },
              { key: 'pves', label: 'Pves', unit: 'cmH2O', color: BLUE, data: tr.pves, max: pressMax },
              { key: 'pdet', label: 'Pdet', unit: 'cmH2O', color: RED, data: tr.pdet, max: detMax },
              { key: 'emg', label: 'EMG', unit: 'sphincter', color: GREEN, data: tr.emg, max: 1 },
              { key: 'q', label: 'Flow', unit: 'mL/s', color: TEAL, data: tr.q, max: qMax, fill: true },
            ]} />
          <Slider label="Cursor" value={Math.round(cur * 100)} min={0} max={100} unit="%" onChange={(x) => setCur(x / 100)} hint={`${(cursor / 60).toFixed(1)} min · ${f0(v)} mL in bladder · ${sens}`} />
        </div>
        <div className="min-w-0 space-y-3">
          <Slider label="Cystometric capacity" value={cap} min={200} max={700} step={10} unit=" mL" onChange={setCap} />
          <Slider label="Compliance" value={mode === 'lowc' ? Math.min(comp, 8) : comp} min={10} max={150} step={5} unit=" mL/cmH2O" onChange={setComp} hint={mode === 'lowc' ? 'Fixed at ≤ 8 in the low-compliance pattern' : `Pdet rise over filling = ${f0(cap)} ÷ ${comp} = ${f0(P.pdetFromCompliance(cap, comp))} cmH2O`} />
          <Slider label="Voiding detrusor pressure" value={pdv} min={20} max={100} step={5} unit=" cmH2O" onChange={setPdv} hint="Pdet the detrusor reaches during voiding" />
          <div className="grid grid-cols-2 gap-2">
            <Stat label="End-fill Pdet" value={`${f0(tr.pdetEndFill)} cmH2O`} tone={tr.pdetEndFill > 40 ? RED : undefined} />
            <Stat label="Voided / PVR" value={`${f0(tr.voided)} / ${f0(tr.pvr)} mL`} tone={tr.pvr > 50 ? RED : undefined} />
            <Stat label="Qmax / PdetQmax" value={`${f0(tr.qmax)} / ${f0(tr.pdetQmax)}`} />
            <Stat label="BCI · BOOI (men)" value={showIdx ? `${f0(P.bci(tr.pdetQmax, tr.qmax))} · ${f0(P.booi(tr.pdetQmax, tr.qmax))}` : '–'} />
          </div>
          <Verdict tone={info.tone} title={info.l}>{info.text}</Verdict>
          <p className="text-xs text-muted-foreground">Teaching model: shapes follow the published landmarks (sensations at about 40/60/90% of capacity; BCI = PdetQmax + 5Qmax, 100-150 normal; BOOI = PdetQmax − 2Qmax, &lt; 20 unobstructed), not one patient's data. Fill rate 50 mL/min.</p>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────────────────── 3. Receptor map */

type Site = 'm3' | 'b3' | 'a1' | 'nic' | 'r5a' | 'snap' | 'pde5';
type DrugClass = 'antimusc' | 'beta3' | 'alpha' | 'fiveari' | 'botox' | 'pde5i';
const SITES: Record<Site, { x: number; y: number; name: string; detail: string }> = {
  m3: { x: 92, y: 92, name: 'M3 (+M2) muscarinic', detail: 'Acetylcholine from the pelvic nerve (S2-S4) contracts the detrusor through M3; M2 receptors are also present. Voiding.' },
  b3: { x: 182, y: 104, name: 'Beta-3 adrenergic', detail: 'Noradrenaline from the hypogastric nerve (T11-L2) relaxes the human detrusor. Storage.' },
  a1: { x: 136, y: 196, name: 'Alpha-1 adrenergic', detail: 'Noradrenaline contracts the bladder base, proximal urethra and prostate (about 70% of prostatic alpha-1 receptors are alpha-1A). Storage and outlet tone.' },
  nic: { x: 136, y: 300, name: 'Nicotinic (striated sphincter)', detail: 'Acetylcholine from the pudendal nerve (Onuf nucleus, S2-S4) contracts the rhabdosphincter. No bladder drug acts here, which is why alpha-blockers do not treat dyssynergia.' },
  r5a: { x: 92, y: 248, name: '5-alpha-reductase (prostate)', detail: 'Converts testosterone to dihydrotestosterone, which drives prostatic growth. Type II in the prostate; type 1 elsewhere.' },
  snap: { x: 296, y: 96, name: 'SNAP-25 (nerve terminal)', detail: 'A docking protein the vesicle needs to release acetylcholine. Botulinum toxin A cleaves it.' },
  pde5: { x: 196, y: 248, name: 'PDE5 (smooth muscle, vessels)', detail: 'Breaks down cGMP in the smooth muscle of the prostate, bladder and their vessels. Tadalafil inhibits it; how this eases LUTS is not established.' },
};
const DRUGS: Record<DrugClass, { l: string; sites: Site[]; color: string; effect: string; examples: string[]; watch: string[]; src: string[] }> = {
  antimusc: { l: 'Antimuscarinics', sites: ['m3'], color: BLUE, effect: 'Block M3/M2 on the detrusor: fewer involuntary contractions, more capacity.',
    examples: ['Oxybutynin ER: adults 5-10 mg once daily, maximum 30 mg/day; children ≥ 6 y with neurogenic DO 5 mg, maximum 20 mg/day', 'Solifenacin oral suspension: neurogenic DO from 2 y, weight-banded dose'],
    watch: ['CNS effects (confusion, hallucinations, drowsiness); AUA/SUFU 2024 asks you to discuss dementia risk', 'Retention with significant outlet obstruction unless catheterising', 'Heat prostration (less sweating); angioedema'], src: ['ph-lbl-oxybutynin', 'ph-lbl-solifenacin-ls', 'ph-aua-oab2024'] },
  beta3: { l: 'Beta-3 agonists', sites: ['b3'], color: GREEN, effect: 'Relax the detrusor during storage without blocking voiding contractions.',
    examples: ['Mirabegron: 25 mg once daily, may increase to 50 mg after 4-8 weeks; neurogenic DO from 3 y (tablets ≥ 35 kg, granules otherwise)', 'Vibegron: 75 mg once daily; OAB in adults, including men on drug treatment for BPH; not established in children'],
    watch: ['Mirabegron can raise blood pressure; not recommended in severe uncontrolled hypertension; moderate CYP2D6 inhibitor', 'Retention with outlet obstruction or with antimuscarinics; stop vibegron if retention develops'], src: ['ph-lbl-mirabegron', 'ph-lbl-vibegron'] },
  alpha: { l: 'Alpha-1 blockers', sites: ['a1'], color: AMBER, effect: 'Relax smooth muscle of the prostate and bladder neck: lower outlet resistance.',
    examples: ['Tamsulosin 0.4 mg once daily (may increase to 0.8 mg after 2-4 weeks)', 'AUA 2026: offer one of three uroselective alpha-blockers (alfuzosin, silodosin, tamsulosin)'],
    watch: ['Orthostatic hypotension, dizziness', 'Intraoperative floppy iris syndrome at cataract surgery', 'Abnormal ejaculation: 8.4% at 0.4 mg, 18.1% at 0.8 mg (tamsulosin)', 'No effect on the striated sphincter: not a treatment for DSD'], src: ['ph-lbl-tamsulosin', 'ph-aua-bph2026'] },
  fiveari: { l: '5-ARIs', sites: ['r5a'], color: VIOLET, effect: 'Lower DHT and shrink the prostate over months.',
    examples: ['Finasteride 5 mg daily: type II inhibitor, DHT down about 70%', 'Dutasteride 0.5 mg daily: types 1 and 2, DHT down 85% at 1 week and 90% at 2 weeks', 'AUA 2026: for prostate > 30 cc and/or PSA > 1.5 ng/mL'],
    watch: ['PSA falls about 50%: double an on-treatment value (finasteride label, after 6 months)', 'At least 6 months to judge response', 'Possible increase in high-grade prostate cancer', 'Pregnant women should not handle crushed or broken tablets'], src: ['ph-lbl-finasteride', 'ph-lbl-dutasteride', 'ph-aua-bph2026'] },
  botox: { l: 'OnabotulinumtoxinA', sites: ['snap', 'm3'], color: RED, effect: 'Cleaves SNAP-25 in the nerve terminal: acetylcholine is not released, so the detrusor contracts less.',
    examples: ['OAB with urgency incontinence after anticholinergic failure: 100 U (maximum)', 'Adult neurogenic DO: 200 U', 'Pediatric neurogenic DO from 5 y: 6 U/kg below 34 kg, 200 U at 34 kg or more'],
    watch: ['Urinary retention: treat only patients willing and able to catheterise', 'More urinary tract infections', 'Check the residual, especially in MS or diabetes'], src: ['ph-lbl-botox'] },
  pde5i: { l: 'PDE5 inhibitor', sites: ['pde5'], color: TEAL, effect: 'Raises cGMP in prostate and bladder smooth muscle and vessels; LUTS benefit by an unestablished mechanism.',
    examples: ['Tadalafil 5 mg once daily for BPH signs and symptoms, with or without erectile dysfunction (AUA 2026)', 'With finasteride: up to 26 weeks'],
    watch: ['Contraindicated with any organic nitrate', 'US label: combination with alpha-blockers not recommended for BPH (additive hypotension)'], src: ['ph-lbl-tadalafil', 'ph-aua-bph2026'] },
};

function ReceptorMap() {
  const [drug, setDrug] = useState<DrugClass>('antimusc');
  const [site, setSite] = useState<Site | null>(null);
  const D = DRUGS[drug];
  const lit = new Set<Site>(site ? [site] : D.sites);
  const drugsAt = (s: Site) => (Object.keys(DRUGS) as DrugClass[]).filter((k) => DRUGS[k].sites.includes(s)).map((k) => DRUGS[k].l);
  return (
    <Frame id="receptor-map" title="Receptor map: where each drug acts" sub="Tap a drug class to light its target, or tap a site to see its transmitter and which drugs reach it." src={['ph-degroat2015', 'ph-lbl-tamsulosin', 'ph-lbl-botox']}>
      <Chips label="Drug class" active={site ? undefined : drug} onPick={(d) => { setDrug(d); setSite(null); }} items={(Object.keys(DRUGS) as DrugClass[]).map((k) => ({ v: k, l: DRUGS[k].l }))} />
      <div className="mt-3 grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <svg viewBox="0 0 360 340" className="h-auto w-full min-w-0" role="img" aria-label="Bladder, prostate and sphincter with receptor sites">
          <g className="text-muted-foreground" fontSize={9}>
            <path d="M40,120 Q40,40 140,36 Q240,40 240,120 Q240,182 160,194 L120,194 Q40,182 40,120 Z" fill="hsl(48 90% 55% / .18)" stroke="currentColor" strokeOpacity={0.6} strokeWidth={2} />
            <text x={140} y={150} textAnchor="middle" fill="currentColor" fontWeight={600}>Detrusor</text>
            <path d="M120,194 L120,286 M160,194 L160,286" stroke="currentColor" strokeOpacity={0.6} strokeWidth={2} />
            <ellipse cx={140} cy={248} rx={70} ry={36} fill="hsl(15 60% 55% / .15)" stroke="currentColor" strokeOpacity={0.5} />
            <text x={140} y={276} textAnchor="middle" fill="currentColor">prostate</text>
            <rect x={110} y={292} width={60} height={16} rx={5} fill="hsl(0 60% 50% / .2)" stroke="currentColor" strokeOpacity={0.5} />
            <text x={140} y={326} textAnchor="middle" fill="currentColor">rhabdosphincter (striated)</text>
            <text x={250} y={196} fill="currentColor">bladder neck</text>
            <circle cx={296} cy={96} r={44} fill="hsl(var(--muted))" stroke="currentColor" strokeOpacity={0.4} />
            <text x={296} y={44} textAnchor="middle" fill="currentColor" fontSize={8.5}>nerve terminal</text>
            {[0, 1, 2].map((k) => <circle key={k} cx={280 + k * 14} cy={118} r={5} fill="none" stroke="currentColor" strokeOpacity={0.6} />)}
            <text x={296} y={136} textAnchor="middle" fill="currentColor" fontSize={8}>ACh vesicles</text>
            <path d="M252,96 L190,92" stroke="currentColor" strokeOpacity={0.4} strokeDasharray="3 3" />
          </g>
          {(Object.keys(SITES) as Site[]).map((s) => {
            const S = SITES[s];
            const on = lit.has(s);
            const col = site ? (on ? 'hsl(var(--primary))' : GREY) : on ? D.color : GREY;
            return (
              <g key={s} role="button" tabIndex={0} aria-label={S.name} aria-pressed={site === s} className="cursor-pointer" onClick={() => setSite(site === s ? null : s)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSite(site === s ? null : s); } }}>
                <circle cx={S.x} cy={S.y} r={on ? 15 : 11} fill={col} fillOpacity={on ? 0.9 : 0.35} stroke="hsl(var(--background))" strokeWidth={2} className="transition-all" />
                <text x={S.x} y={S.y + 3.5} textAnchor="middle" fontSize={8.5} fontWeight={700} fill="white">{s === 'r5a' ? '5αR' : s === 'pde5' ? 'PDE5' : s === 'snap' ? 'SNAP' : s === 'nic' ? 'nAChR' : s === 'a1' ? 'α1' : s === 'b3' ? 'β3' : 'M3'}</text>
              </g>
            );
          })}
        </svg>
        <div className="min-w-0 space-y-2 text-sm" aria-live="polite">
          {site ? (
            <div className="rounded-xl border p-3">
              <div className="font-semibold">{SITES[site].name}</div>
              <p className="mt-1">{SITES[site].detail}</p>
              <p className="mt-2 text-muted-foreground">Drugs that act here: {drugsAt(site).join(', ') || 'none of the bladder drugs'}.</p>
              <Button variant="outline" className="mt-2" onClick={() => setSite(null)}><RotateCcw className="h-4 w-4" /> Back to {D.l}</Button>
            </div>
          ) : (
            <div className="rounded-xl border p-3" style={{ borderColor: D.color }}>
              <div className="font-semibold" style={{ color: D.color }}>{D.l}</div>
              <p className="mt-1">{D.effect}</p>
              <div className="mt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Labelled use and doses</div>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">{D.examples.map((e) => <li key={e}>{e}</li>)}</ul>
              <div className="mt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Watch for</div>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">{D.watch.map((e) => <li key={e}>{e}</li>)}</ul>
              <Cite ids={D.src} className="mt-2" />
            </div>
          )}
        </div>
      </div>
    </Frame>
  );
}

/* ───────────────────────── 4. LUTS sorter */

const LUTS_ITEMS: SortItem[] = [
  { text: 'Sudden, compelling need to pass urine that is hard to put off', bucket: 'storage', why: 'Urgency: a storage symptom, and the cornerstone of OAB.' },
  { text: 'Waking once at night to void, then back to sleep', bucket: 'storage', why: 'Nocturia: one void in the main sleep period already counts.' },
  { text: 'Burning or pain while urine is passing', bucket: 'voiding', why: 'Dysuria is listed under voiding symptoms in ICS 2019 and the IUGA/ICS 2026 draft (old texts called it "irritative").' },
  { text: 'Waiting at the toilet before the stream starts', bucket: 'voiding', why: 'Hesitancy: delay in starting when ready to void.' },
  { text: 'Flow stops and starts during one void', bucket: 'voiding', why: 'Intermittency.' },
  { text: 'Dribbling after zipping up and walking away', bucket: 'post', why: 'Post-voiding incontinence (post-micturition dribble) happens after voiding has ceased.' },
  { text: 'Bladder still feels full after finishing', bucket: 'post', why: 'Feeling of incomplete emptying is a post-voiding symptom.' },
  { text: 'Voiding more often in the day than usual for the person', bucket: 'storage', why: 'Increased daytime frequency: defined against the person\'s own normal, not a number.' },
  { text: 'Leaking on coughing or sneezing', bucket: 'storage', why: 'Stress urinary incontinence is a storage-phase symptom: it happens while the bladder is filling.' },
  { text: 'Needing to push with the tummy to keep the stream going', bucket: 'voiding', why: 'Straining.' },
  { text: 'Stream sprays in two directions', bucket: 'voiding', why: 'Splitting or spraying.' },
  { text: 'Needing to void again a few minutes after finishing', bucket: 'post', why: 'Need to immediately re-void.' },
  { text: 'Suprapubic pressure or pain that builds as the bladder fills', bucket: 'pain', why: 'Bladder pain sits in the lower urinary tract pain group.' },
  { text: 'Last part of the stream slows to drops', bucket: 'voiding', why: 'Terminal dribbling happens during the void, unlike post-voiding dribble.' },
  { text: 'Leaking with a sudden urgent need before reaching the toilet', bucket: 'storage', why: 'Urgency urinary incontinence.' },
  { text: 'Pain in the perineum not related to voiding', bucket: 'pain', why: 'Pelvic pain symptoms form their own group.' },
  { text: 'Having to sit down or lean forward to empty', bucket: 'voiding', why: 'Position-dependent voiding.' },
  { text: 'Feeling of urgency persisting after the void', bucket: 'post', why: 'Post-micturition urgency.' },
];

function LutsSorter() {
  return (
    <Sorter id="luts-sorter" title="Sort the symptoms by phase" sub="ICS groups LUTS by when they happen. Storage, voiding, post-voiding, or pain?" src={['ph-ics-male2019', 'ph-iuga-ics2026']}
      buckets={[
        { id: 'storage', label: 'Storage', hue: 200, hint: 'during filling' },
        { id: 'voiding', label: 'Voiding', hue: 30, hint: 'during micturition' },
        { id: 'post', label: 'Post-voiding', hue: 280, hint: 'after flow stops' },
        { id: 'pain', label: 'LUT / pelvic pain', hue: 350, hint: 'pain group' },
      ]}
      items={LUTS_ITEMS} />
  );
}

/* ───────────────────────── 5. Patient words -> ICS term */

const TERMS: { quote: string; term: string; def: string; group: string; trap?: string }[] = [
  { quote: '"When it comes, I have to go right now or I\'ll wet myself."', term: 'Urgency', def: 'A sudden, compelling desire to pass urine which is difficult to defer.', group: 'Storage', trap: 'Not "urge": the 2026 IUGA/ICS draft keeps "urge" for the normal, deferrable sensation.' },
  { quote: '"I need to go, but I can finish the meeting first."', term: 'Normal desire to void', def: 'Leads to voiding at the next convenient moment, but can be delayed.', group: 'Sensation (normal)' },
  { quote: '"I\'m up twice a night to pee, and I go straight back to sleep."', term: 'Nocturia (2 episodes)', def: 'The number of times urine is passed during the main sleep period.', group: 'Storage', trap: 'The void on rising is the first morning void, not nocturia.' },
  { quote: '"I pee much more often than I used to, maybe every hour."', term: 'Increased daytime frequency', def: 'Voiding occurs more frequently during waking hours than previously deemed normal.', group: 'Storage', trap: 'No number defines it; check output on a diary.' },
  { quote: '"It burns when it comes out."', term: 'Dysuria', def: 'Pain, burning, other discomfort or difficulty during voiding.', group: 'Voiding', trap: 'Old texts called it storage or "irritative".' },
  { quote: '"I stand there for ages before anything happens."', term: 'Hesitancy', def: 'Delay in initiating voiding when ready to pass urine.', group: 'Voiding' },
  { quote: '"It starts, stops, then starts again."', term: 'Intermittency', def: 'Urine flow that stops and starts on one or more occasions during one void.', group: 'Voiding' },
  { quote: '"I have to push hard to keep it going."', term: 'Straining', def: 'Intensive effort to initiate, maintain or improve the stream.', group: 'Voiding' },
  { quote: '"A few drops come out after I\'ve zipped up."', term: 'Post-voiding incontinence (dribble)', def: 'Further involuntary passage of urine or dribbling after completion of voiding.', group: 'Post-voiding' },
  { quote: '"I never feel completely empty."', term: 'Feeling of incomplete emptying', def: 'The bladder does not feel empty after voiding has ceased.', group: 'Post-voiding' },
  { quote: '"I leak when I cough, laugh or lift."', term: 'Stress urinary incontinence (symptom)', def: 'Involuntary loss of urine on effort or physical exertion, or on sneezing or coughing.', group: 'Storage' },
  { quote: '"There\'s a pressure over my bladder that eases after I go."', term: 'Bladder pain', def: 'Suprapubic or retropubic pain, pressure or discomfort related to the bladder.', group: 'LUT pain' },
];

function TermMatch() {
  const [i, setI] = useState(0);
  const [test, setTest] = useState(false);
  const [pick, setPick] = useState<string | null>(null);
  const T = TERMS[i];
  const options = useMemo(() => {
    const others = TERMS.filter((_, k) => k !== i).map((t) => t.term);
    const start = (i * 5) % others.length;
    const three = [others[start], others[(start + 4) % others.length], others[(start + 7) % others.length]];
    const all = [...three];
    all.splice(i % 4, 0, T.term);
    return all;
  }, [i, T.term]);
  const go = (k: number) => { setI(k); setPick(null); };
  return (
    <Frame id="term-match" title="Patient words to ICS terms" sub="Tap what the patient says; get the exact ICS term, its definition and its group. Switch on test mode to name it yourself." src={['ph-ics-male2019', 'ph-iuga-ics2026']}>
      <Toggle label="Test mode" hint="Choose the term before it is shown" on={test} onChange={(v) => { setTest(v); setPick(null); }} />
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {TERMS.map((t, k) => (
          <button key={t.quote} type="button" onClick={() => go(k)} aria-pressed={k === i}
            className={cn('rounded-xl border p-2 text-left text-sm italic transition hover:border-primary', k === i && 'border-primary bg-primary/10')}>{t.quote}</button>
        ))}
      </div>
      <div className="mt-3" aria-live="polite">
        {test && !pick ? (
          <div className="rounded-xl bg-muted/60 p-3">
            <div className="mb-2 text-sm font-medium">Which ICS term fits {T.quote}</div>
            <div className="grid gap-2 sm:grid-cols-2">
              {options.map((o) => <button key={o} type="button" onClick={() => setPick(o)} className="rounded-xl border bg-background p-2 text-left text-sm hover:border-primary">{o}</button>)}
            </div>
          </div>
        ) : (
          <Verdict tone={test && pick !== T.term ? 'warn' : 'info'} title={`${test ? (pick === T.term ? 'Right: ' : `Not ${pick}. It is `) : ''}${T.term} · ${T.group}`}>
            <p>{T.def}</p>
            {T.trap && <p className="mt-1 font-medium">Trap: {T.trap}</p>}
            {test && <Button variant="outline" className="mt-2" onClick={() => go((i + 1) % TERMS.length)}>Next quote</Button>}
          </Verdict>
        )}
      </div>
    </Frame>
  );
}

/* ───────────────────────── 6. 3 Incontinence Questions */

const IQ_TYPE: Record<P.IQType, { l: string; tone: Tone; text: string }> = {
  none: { l: 'No incontinence in the last 3 months', tone: 'ok', text: 'The questionnaire ends at question 1.' },
  stress: { l: 'Stress incontinence (stress only or stress predominant)', tone: 'info', text: 'Leakage most often with physical activity: coughing, sneezing, lifting or exercise.' },
  urge: { l: 'Urge incontinence (urge only or urge predominant)', tone: 'info', text: 'Leakage most often with an urge that cannot wait until the toilet is reached; in ICS terms, urgency urinary incontinence.' },
  mixed: { l: 'Mixed incontinence', tone: 'warn', text: 'Leakage about equally with activity and with urgency. The 3IQ called only 15 of 42 women with mixed incontinence "mixed" against specialist evaluation.' },
  other: { l: 'Other cause', tone: 'warn', text: 'Leakage most often with neither activity nor urgency: think of overflow, fistula, functional causes, and assess further.' },
};

function ThreeIQ() {
  const [leak, setLeak] = useState(true);
  const [q2, setQ2] = useState<Record<'activity' | 'urge' | 'neither', boolean>>({ activity: true, urge: true, neither: false });
  const [q3, setQ3] = useState<P.IQ3>('urge');
  const [pre, setPre] = useState(50);
  const type = P.threeIQ(leak, q3);
  const R = IQ_TYPE[type];
  const inconsistent = leak && ((q3 === 'activity' && !q2.activity) || (q3 === 'urge' && !q2.urge) || (q3 === 'neither' && !q2.neither) || (q3 === 'equal' && !(q2.activity && q2.urge)));
  const acc = type === 'urge' ? P.IQ_ACC.urge : type === 'stress' ? P.IQ_ACC.stress : null;
  const post = acc ? P.postTest(pre / 100, acc.lr) : NaN;
  return (
    <Frame id="three-iq" title="The 3 Incontinence Questions" sub="Brown 2006: three questions, scored by question 3. Paraphrased; use the published form in practice." src={['ph-brown2006', 'ph-racgp-3iq']}>
      <ol className="space-y-3 text-sm">
        <li>
          <div className="font-medium">1. In the last 3 months, have you leaked urine, even a small amount?</div>
          <div className="mt-1 max-w-xs"><Segmented value={leak ? 'y' : 'n'} onChange={(v) => setLeak(v === 'y')} options={[{ v: 'y', l: 'Yes' }, { v: 'n', l: 'No' }]} label="Question 1" /></div>
        </li>
        <li className={cn(!leak && 'opacity-40')}>
          <div className="font-medium">2. When did you leak? (tick all that apply)</div>
          <div className="mt-1 grid gap-2 sm:grid-cols-3">
            {([['activity', 'With physical activity (cough, sneeze, lift, exercise)'], ['urge', 'With an urge you could not hold until the toilet'], ['neither', 'Without activity and without an urge']] as const).map(([k, l]) => (
              <Toggle key={k} label={l} on={q2[k]} onChange={(v) => leak && setQ2({ ...q2, [k]: v })} />
            ))}
          </div>
        </li>
        <li className={cn(!leak && 'opacity-40')}>
          <div className="font-medium">3. Which did you leak with most often?</div>
          <div className="mt-1"><Segmented value={q3} onChange={(v) => leak && setQ3(v)} label="Question 3" options={[{ v: 'activity', l: 'Activity' }, { v: 'urge', l: 'Urge' }, { v: 'neither', l: 'Neither' }, { v: 'equal', l: 'About equally' }]} /></div>
        </li>
      </ol>
      <div className="mt-3 space-y-3">
        <Verdict tone={R.tone} title={R.l}>{R.text}{inconsistent && <span className="mt-1 block font-medium">Check the answers: question 3 names a situation not ticked in question 2.</span>}</Verdict>
        {acc && (
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="space-y-2">
              {[['Sensitivity', acc.sens], ['Specificity', acc.spec]].map(([l, v]) => (
                <div key={l as string}>
                  <div className="flex justify-between text-xs"><span>{l}</span><span className="font-semibold tabular-nums">{(v as number).toFixed(2)}</span></div>
                  <div className="h-2 rounded-full bg-muted"><div className="h-2 rounded-full bg-primary" style={{ width: `${(v as number) * 100}%` }} /></div>
                </div>
              ))}
              <p className="text-xs text-muted-foreground">LR+ {acc.lr.toFixed(2)} against an extended specialist evaluation (301 women over 40, academic centres).</p>
            </div>
            <div className="space-y-2">
              <Slider label={`Your pre-test probability of ${type}`} value={pre} min={5} max={95} step={5} unit="%" onChange={setPre} />
              <Stat label={`Probability of ${type} UI after a ${type} answer`} value={pct(post)} />
            </div>
          </div>
        )}
        <p className="text-xs text-muted-foreground">Good enough to start conservative treatment in primary care; confirm with history, examination and urinalysis, and do not plan surgery on the 3IQ alone.</p>
      </div>
    </Frame>
  );
}

/* ───────────────────────── 7. IPSS bench */

const IPSS_Q = ['Incomplete emptying', 'Frequency (again within 2 h)', 'Intermittency', 'Urgency (hard to postpone)', 'Weak stream', 'Straining to begin', 'Nocturia (times per night)'];
const IPSS_PRESETS: Record<string, { l: string; v: number[]; qol: number }> = {
  mild: { l: 'Mild', v: [1, 1, 0, 1, 1, 0, 1], qol: 1 },
  voiding: { l: 'Voiding-predominant', v: [3, 2, 4, 1, 4, 4, 2], qol: 4 },
  storage: { l: 'Storage-predominant', v: [1, 4, 1, 5, 1, 0, 4], qol: 5 },
};
const BAND_TONE: Record<P.IpssBand, Tone> = { none: 'ok', mild: 'ok', moderate: 'warn', severe: 'stop' };

function IpssBench() {
  const [v, setV] = useState<number[]>([3, 3, 2, 1, 2, 2, 2]);
  const [qol, setQol] = useState(4);
  const r = P.ipss(v);
  const sub = { storage: 0, voiding: 0, post: 0 };
  v.forEach((x, k) => { sub[P.IPSS_GROUP[k]] += x; });
  return (
    <Frame id="ph-ipss" title="IPSS: score a man's LUTS" sub="Seven items, 0-5 each (paraphrased), plus quality of life reported separately. Severity, not diagnosis." src={['ph-eau-luts']}>
      <Chips label="Presets" items={Object.entries(IPSS_PRESETS).map(([k, p]) => ({ v: k, l: p.l }))} onPick={(k) => { setV([...IPSS_PRESETS[k].v]); setQol(IPSS_PRESETS[k].qol); }} />
      <div className="mt-3 grid gap-4 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="space-y-2">
          {IPSS_Q.map((q, k) => (
            <div key={q} className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm"><span className={cn('mr-1 rounded px-1 text-[10px] font-semibold uppercase', P.IPSS_GROUP[k] === 'storage' ? 'bg-sky-500/15' : P.IPSS_GROUP[k] === 'voiding' ? 'bg-amber-500/15' : 'bg-violet-500/15')}>{P.IPSS_GROUP[k]}</span>{q}</span>
              <div className="flex gap-1" role="radiogroup" aria-label={q}>
                {[0, 1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" role="radio" aria-checked={v[k] === n} onClick={() => setV(v.map((x, j) => (j === k ? n : x)))}
                    className={cn('h-7 w-7 rounded-lg border text-xs font-semibold tabular-nums', v[k] === n ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted')}>{n}</button>
                ))}
              </div>
            </div>
          ))}
          <Slider label="Quality of life (0 delighted … 6 terrible)" value={qol} min={0} max={6} onChange={setQol} hint="Reported beside the total, never added to it" />
        </div>
        <div className="space-y-3">
          <svg viewBox="0 0 300 52" className="h-auto w-full" role="img" aria-label={`IPSS ${r.total} of 35, ${r.band}`}>
            {[[0, 7, 'hsl(150 60% 45%)', 'mild 1-7'], [7, 19, 'hsl(38 92% 50%)', 'moderate 8-19'], [19, 35, 'hsl(0 70% 52%)', 'severe 20-35']].map(([a, b, c, l]) => (
              <g key={l as string}>
                <rect x={10 + ((a as number) / 35) * 280} y={14} width={(((b as number) - (a as number)) / 35) * 280} height={12} fill={c as string} fillOpacity={0.35} />
                <text x={10 + (((a as number) + (b as number)) / 2 / 35) * 280} y={42} textAnchor="middle" fontSize={9} className="text-muted-foreground" fill="currentColor">{l}</text>
              </g>
            ))}
            <path d={`M${10 + (r.total / 35) * 280},10 l-5,-8 h10 z`} fill="hsl(var(--foreground))" />
          </svg>
          <Verdict tone={BAND_TONE[r.band]} title={`IPSS ${r.total} / 35: ${r.band}${' · QoL ' + qol}`}>
            Storage {sub.storage} / 15 · Voiding {sub.voiding} / 15 · Post-voiding {sub.post} / 5. {sub.storage > sub.voiding ? 'Storage items dominate: check a 3-day bladder diary and treat storage symptoms; an alpha-blocker alone may disappoint.' : sub.voiding > sub.storage ? 'Voiding items dominate, but the score cannot tell obstruction from a weak detrusor; measure flow and PVR.' : 'Mixed picture.'}
          </Verdict>
          <p className="text-xs text-muted-foreground">EAU 2026 bands: 0 none, 1-7 mild, 8-19 moderate, 20-35 severe. Use the official IPSS form with patients.</p>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────────────────── 8. Urinalysis reader */

const GRADE_L = ['neg', 'trace', '1+', '2+', '3+'];
const UA_BASE: P.UaInput = { pop: 'adult', symptoms: true, pregnant: false, procedure: false, sg: 1.02, ph: 6, le: 3, nitrite: true, blood: 1, protein: 0, glucose: 0, ketones: 0, rbc: 4, wbc: 25, sqEpi: 1, casts: 'none', dysmorphic: false, sglt2: false };
const UA_PRESETS: Record<string, { l: string; u: P.UaInput }> = {
  cystitis: { l: 'Woman with dysuria', u: UA_BASE },
  asb: { l: 'Nursing-home fall', u: { ...UA_BASE, symptoms: false, le: 2, nitrite: true, blood: 0, rbc: 1, wbc: 15 } },
  runner: { l: 'Marathon runner', u: { ...UA_BASE, symptoms: false, le: 0, nitrite: false, blood: 4, rbc: 1, wbc: 1, sg: 1.03 } },
  mh: { l: 'Incidental microhematuria', u: { ...UA_BASE, symptoms: false, le: 0, nitrite: false, blood: 2, rbc: 12, wbc: 2 } },
  glom: { l: 'Glomerular', u: { ...UA_BASE, symptoms: false, le: 0, nitrite: false, blood: 3, protein: 3, rbc: 30, wbc: 3, casts: 'rbc', dysmorphic: true } },
  sglt2: { l: 'On an SGLT2 inhibitor', u: { ...UA_BASE, symptoms: false, le: 0, nitrite: false, blood: 0, rbc: 0, wbc: 1, glucose: 4, sglt2: true } },
  infant: { l: 'Febrile infant', u: { ...UA_BASE, pop: 'child', le: 1, nitrite: false, blood: 0, rbc: 1, wbc: 12, sg: 1.008 } },
  contam: { l: 'Contaminated sample', u: { ...UA_BASE, symptoms: false, le: 2, nitrite: false, rbc: 6, wbc: 8, sqEpi: 15 } },
};
const PAD_COL = (g: number, hue: number) => `hsl(${hue} ${30 + g * 15}% ${85 - g * 10}%)`;

function GradeRow({ label, value, onChange }: { label: string; value: P.Grade; onChange: (g: P.Grade) => void }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-sm">{label}</span>
      <div className="flex gap-1" role="radiogroup" aria-label={label}>
        {GRADE_L.map((l, k) => (
          <button key={l} type="button" role="radio" aria-checked={value === k} onClick={() => onChange(k as P.Grade)}
            className={cn('rounded-md border px-1.5 py-0.5 text-[11px] font-semibold', value === k ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted')}>{l}</button>
        ))}
      </div>
    </div>
  );
}

function UaReader() {
  const [u, setU] = useState<P.UaInput>(UA_BASE);
  const [preset, setPreset] = useState('cystitis');
  const set = <K extends keyof P.UaInput>(k: K, v: P.UaInput[K]) => setU((o) => ({ ...o, [k]: v }));
  const out = P.interpretUa(u);
  const pads: { l: string; g: number; hue: number }[] = [
    { l: 'LE', g: u.le, hue: 290 }, { l: 'NIT', g: u.nitrite ? 3 : 0, hue: 330 }, { l: 'BLD', g: u.blood, hue: 140 }, { l: 'PRO', g: u.protein, hue: 160 }, { l: 'GLU', g: u.glucose, hue: 25 }, { l: 'KET', g: u.ketones, hue: 340 },
  ];
  return (
    <Frame id="ua-reader" title="Urinalysis reader" sub="Set the strip and the microscopy, add the context; every finding comes with the reason and the next step." src={['ph-aua-mh2025', 'ph-idsa2019', 'ph-kdigo2024', 'ph-williams2010']}>
      <Chips label="Presets" active={preset} onPick={(k) => { setPreset(k); setU(UA_PRESETS[k].u); }} items={Object.entries(UA_PRESETS).map(([k, p]) => ({ v: k, l: p.l }))} />
      <div className="mt-3 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-3">
          <svg viewBox="0 0 300 54" className="h-auto w-full" role="img" aria-label="Dipstick pads">
            <rect x={4} y={14} width={292} height={22} rx={4} fill="hsl(var(--muted))" />
            {pads.map((p, k) => (
              <g key={p.l}>
                <rect x={14 + k * 46} y={17} width={36} height={16} rx={2} fill={PAD_COL(p.g, p.hue)} stroke="hsl(var(--border))" />
                <text x={32 + k * 46} y={10} textAnchor="middle" fontSize={9} className="text-muted-foreground" fill="currentColor">{p.l}</text>
                <text x={32 + k * 46} y={48} textAnchor="middle" fontSize={9} fontWeight={700} fill="currentColor">{p.l === 'NIT' ? (u.nitrite ? 'pos' : 'neg') : GRADE_L[p.g]}</text>
              </g>
            ))}
          </svg>
          <div className="grid gap-2 sm:grid-cols-2">
            <Segmented label="Patient" value={u.pop} onChange={(v) => set('pop', v)} options={[{ v: 'adult', l: 'Adult' }, { v: 'child', l: 'Child' }]} />
            <Toggle label="Urinary symptoms or fever" on={u.symptoms} onChange={(v) => set('symptoms', v)} />
            <Toggle label="Pregnant" on={u.pregnant} onChange={(v) => set('pregnant', v)} />
            <Toggle label="Endourologic procedure planned" on={u.procedure} onChange={(v) => set('procedure', v)} />
            <Toggle label="Takes an SGLT2 inhibitor" on={u.sglt2} onChange={(v) => set('sglt2', v)} />
            <Toggle label="Nitrite positive" on={u.nitrite} onChange={(v) => set('nitrite', v)} />
          </div>
          <div className="space-y-1.5 rounded-xl border p-2">
            <GradeRow label="Leukocyte esterase" value={u.le} onChange={(g) => set('le', g)} />
            <GradeRow label="Blood (haem)" value={u.blood} onChange={(g) => set('blood', g)} />
            <GradeRow label="Protein" value={u.protein} onChange={(g) => set('protein', g)} />
            <GradeRow label="Glucose" value={u.glucose} onChange={(g) => set('glucose', g)} />
            <GradeRow label="Ketones" value={u.ketones} onChange={(g) => set('ketones', g)} />
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Slider label="Specific gravity" value={Math.round(u.sg * 1000)} min={1001} max={1035} onChange={(v) => set('sg', v / 1000)} hint={`SG ${u.sg.toFixed(3)}`} />
            <Slider label="pH" value={u.ph} min={4.5} max={8.5} step={0.5} onChange={(v) => set('ph', v)} />
            <Slider label="RBC" value={u.rbc} min={0} max={60} unit=" /HPF" onChange={(v) => set('rbc', v)} />
            <Slider label="WBC" value={u.wbc} min={0} max={60} unit=" /HPF" onChange={(v) => set('wbc', v)} />
            <Slider label="Squamous epithelial cells" value={u.sqEpi} min={0} max={30} unit=" /HPF" onChange={(v) => set('sqEpi', v)} hint="> 5 used here as a contamination flag (laboratory convention)" />
            <Toggle label="Dysmorphic red cells" on={u.dysmorphic} onChange={(v) => set('dysmorphic', v)} />
          </div>
          <Segmented label="Casts" value={u.casts} onChange={(v) => set('casts', v)} options={[{ v: 'none', l: 'None' }, { v: 'hyaline', l: 'Hyaline' }, { v: 'rbc', l: 'RBC' }, { v: 'wbc', l: 'WBC' }, { v: 'granular', l: 'Granular' }]} />
        </div>
        <div className="min-w-0 space-y-2" aria-live="polite">
          {out.map((f) => (
            <Verdict key={f.title} tone={f.tone} title={f.title}>
              <p>{f.why}</p>
              <p className="mt-1 font-medium">Next: {f.next}</p>
            </Verdict>
          ))}
        </div>
      </div>
    </Frame>
  );
}

/* ───────────────────────── 9. Dipstick accuracy (Fagan-style) */

function UtiAccuracy() {
  const [pop, setPop] = useState<P.Pop>('adult');
  const [sid, setSid] = useState('either');
  const [pre, setPre] = useState(50);
  const list = P.STRATEGIES[pop];
  const S = list.find((s) => s.id === sid) ?? list[0];
  const pPos = P.postTest(pre / 100, S.lrP);
  const pNeg = P.postTest(pre / 100, S.lrN);
  const odds = pre / 100 / (1 - pre / 100);
  const W = 340; const x = (p: number) => 20 + p * (W - 40);
  const dots = Array.from({ length: 100 }, (_, k) => k);
  const nPos = Math.round(pPos * 100);
  const nNeg = Math.round(pNeg * 100);
  return (
    <Frame id="uti-accuracy" title="What a dipstick does to probability" sub="Pick a population and a test, set the pre-test probability, and watch a positive and a negative result move it." src={['ph-giesen2010', 'ph-deville2004', 'ph-williams2010', 'ph-bent2002']}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Segmented label="Population" value={pop} onChange={(v) => { setPop(v); setSid('either'); setPre(v === 'adult' ? 50 : 10); }} options={[{ v: 'adult', l: 'Adults (mostly women)' }, { v: 'child', l: 'Children' }]} />
        <Slider label="Pre-test probability" value={pre} min={1} max={95} unit="%" onChange={setPre} hint={pop === 'adult' ? 'Women with ≥ 1 urinary symptom: about 50% (Bent 2002)' : 'Set it from your clinical picture'} />
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Test">
        {list.map((s) => (
          <button key={s.id} type="button" role="radio" aria-checked={s.id === S.id} onClick={() => setSid(s.id)}
            className={cn('rounded-full border px-2.5 py-1 text-xs font-medium', s.id === S.id ? 'border-primary bg-primary/10' : 'hover:bg-muted')}>{s.label}</button>
        ))}
      </div>
      <svg viewBox={`0 0 ${W} 120`} className="mt-3 h-auto w-full" role="img" aria-label={`Pre-test ${pre}%, after positive ${pct(pPos)}, after negative ${pct(pNeg)}`}>
        <g className="text-muted-foreground" fontSize={9}>
          <line x1={x(0)} x2={x(1)} y1={60} y2={60} stroke="currentColor" strokeOpacity={0.5} strokeWidth={6} strokeLinecap="round" />
          {[0, 0.25, 0.5, 0.75, 1].map((p) => <text key={p} x={x(p)} y={84} textAnchor="middle" fill="currentColor">{p * 100}%</text>)}
        </g>
        <path d={`M${x(pre / 100)},60 C${x(pre / 100)},28 ${x(pPos)},28 ${x(pPos)},52`} fill="none" stroke={RED} strokeWidth={2} markerEnd="url(#ph-arr-r)" />
        <path d={`M${x(pre / 100)},60 C${x(pre / 100)},100 ${x(pNeg)},100 ${x(pNeg)},68`} fill="none" stroke={GREEN} strokeWidth={2} markerEnd="url(#ph-arr-g)" />
        <defs>
          <marker id="ph-arr-r" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill={RED} /></marker>
          <marker id="ph-arr-g" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill={GREEN} /></marker>
        </defs>
        <circle cx={x(pre / 100)} cy={60} r={6} fill="hsl(var(--foreground))" />
        <text x={x(pPos)} y={18} textAnchor="middle" fontSize={10} fontWeight={700} fill={RED}>positive {pct(pPos)}</text>
        <text x={x(pNeg)} y={114} textAnchor="middle" fontSize={10} fontWeight={700} fill={GREEN}>negative {pct(pNeg)}</text>
      </svg>
      <div className="mt-2 grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-2 text-sm">
          <div className="grid grid-cols-2 gap-2">
            <Stat label="LR+ / LR−" value={`${f2(S.lrP)} / ${f2(S.lrN)}`} />
            <Stat label={S.sens !== undefined ? 'Sens / spec' : 'Source'} value={S.sens !== undefined ? `${pct(S.sens)} / ${pct(S.spec ?? NaN)}` : <span className="text-sm">Devillé via Giesen</span>} />
          </div>
          <p className="rounded-xl bg-muted/60 p-2 text-xs">Odds = p / (1 − p) = {f2(odds)}. Positive: {f2(odds)} × {f2(S.lrP)} = {f2(odds * S.lrP)} → {pct(pPos)}. Negative: {f2(odds)} × {f2(S.lrN)} = {f2(odds * S.lrN)} → {pct(pNeg)}.</p>
          <p className="text-muted-foreground">{S.note}</p>
        </div>
        <div className="min-w-0">
          <div className="mb-1 text-xs text-muted-foreground">Of 100 such patients with a <b className="text-foreground">negative</b> result, {nNeg} still have a UTI:</div>
          <div className="grid grid-cols-[repeat(20,minmax(0,1fr))] gap-0.5" role="img" aria-label={`${nNeg} of 100 with UTI after a negative result`}>
            {dots.map((k) => <span key={k} className="aspect-square rounded-full" style={{ background: k < nNeg ? RED : 'hsl(var(--muted))' }} />)}
          </div>
          <div className="mt-2 text-xs text-muted-foreground">With a positive result, {nPos} of 100 have a UTI.</div>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────────────────── 10. Microhematuria risk (AUA/SUFU 2025) */

const MH_PRESETS: Record<string, { l: string; x: P.MhInput }> = {
  w52: { l: 'Woman 52, never smoked, 6 RBC', x: { sex: 'F', age: 52, packYears: 0, rbc: 6, grossHx: false, extraRisk: false, lowRepeatPositive: false } },
  w66: { l: 'Woman 66, 20 pack-years, 8 RBC', x: { sex: 'F', age: 66, packYears: 20, rbc: 8, grossHx: false, extraRisk: false, lowRepeatPositive: false } },
  m64: { l: 'Man 64, never smoked, 5 RBC', x: { sex: 'M', age: 64, packYears: 0, rbc: 5, grossHx: false, extraRisk: false, lowRepeatPositive: false } },
  m35: { l: 'Man 35, 40 pack-years', x: { sex: 'M', age: 35, packYears: 40, rbc: 4, grossHx: false, extraRisk: false, lowRepeatPositive: false } },
  w38: { l: 'Woman 38, repeat UA still positive', x: { sex: 'F', age: 38, packYears: 0, rbc: 5, grossHx: false, extraRisk: false, lowRepeatPositive: true } },
};
const TIER_UI: Record<P.Tier, { l: string; tone: Tone; work: ReactNode }> = {
  'not-mh': { l: 'Not microhematuria', tone: 'ok', work: 'Below 3 RBC/HPF on microscopy. A positive strip alone never defines microhematuria. Evaluate any gross hematuria.' },
  low: { l: 'Low/negligible risk', tone: 'ok', work: <ol className="list-decimal space-y-0.5 pl-5"><li>Repeat urinalysis within 6 months; no immediate cystoscopy or imaging.</li><li>Microhematuria on the repeat: reclassify as intermediate or high and evaluate.</li><li>Negative repeat: discuss stopping further testing (shared decision).</li></ol> },
  intermediate: { l: 'Intermediate risk', tone: 'warn', work: <ol className="list-decimal space-y-0.5 pl-5"><li>Cystoscopy and renal ultrasound.</li><li>Counselled patient who wants to avoid cystoscopy: cytology or a validated urine marker plus renal and bladder ultrasound.</li><li>If cystoscopy is skipped: repeat urinalysis within 12 months; persistent hematuria then needs cystoscopy.</li></ol> },
  high: { l: 'High risk', tone: 'stop', work: <ol className="list-decimal space-y-0.5 pl-5"><li>White-light cystoscopy.</li><li>Axial upper tract imaging: multiphasic CT urography; MR urography if CT is contraindicated; retrograde pyelography with non-contrast axial imaging or renal ultrasound if both are.</li><li>No cytology or urine marker in the initial evaluation.</li></ol> },
};

function HematuriaRisk() {
  const [x, setX] = useState<P.MhInput>(MH_PRESETS.w66.x);
  const [antico, setAntico] = useState(false);
  const [preset, setPreset] = useState('w66');
  const set = <K extends keyof P.MhInput>(k: K, v: P.MhInput[K]) => setX((o) => ({ ...o, [k]: v }));
  const r25 = P.mhRisk(x, 2025);
  const r20 = P.mhRisk(x, 2020);
  const T = TIER_UI[r25.tier];
  const ageBand = x.sex === 'F' ? (x.age >= 60 ? 1 : 0) : x.age >= 60 ? 2 : x.age >= 40 ? 1 : 0;
  const rbcBand = x.rbc > 25 ? 2 : x.rbc >= 11 ? 1 : 0;
  const pyBand = x.packYears > 30 ? 2 : x.packYears >= 10 ? 1 : 0;
  const rows: { l: string; cells: string[]; hit: number | null }[] = [
    { l: 'RBC/HPF', cells: ['3-10', '11-25', '> 25'], hit: x.rbc >= 3 ? rbcBand : null },
    { l: x.sex === 'F' ? 'Age (woman)' : 'Age (man)', cells: x.sex === 'F' ? ['< 60', '≥ 60', 'never on age'] : ['< 40', '40-59', '≥ 60'], hit: ageBand },
    { l: 'Smoking', cells: ['never or < 10 py', '10-30 py', '> 30 py'], hit: pyBand },
    { l: 'Other', cells: ['no risk factor', 'extra risk factor; low risk, MH on repeat', 'history of gross hematuria'], hit: x.grossHx ? 2 : x.extraRisk || x.lowRepeatPositive ? 1 : 0 },
  ];
  const cellTone = ['hsl(150 60% 45%)', 'hsl(38 92% 50%)', 'hsl(0 70% 52%)'];
  return (
    <Frame id="hematuria-risk" title="Microhematuria risk walker (AUA/SUFU 2025)" sub="Enter the patient; the guideline table lights the cells that apply, the highest tier wins, and the work-up follows." src={['ph-aua-mh2025', 'ph-urotimes-mh']}>
      <Chips label="Presets" active={preset} onPick={(k) => { setPreset(k); setX(MH_PRESETS[k].x); }} items={Object.entries(MH_PRESETS).map(([k, p]) => ({ v: k, l: p.l }))} />
      <div className="mt-3 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="min-w-0 space-y-3">
          <Segmented label="Sex" value={x.sex} onChange={(v) => set('sex', v)} options={[{ v: 'F', l: 'Woman' }, { v: 'M', l: 'Man' }]} />
          <Slider label="Age" value={x.age} min={18} max={90} unit=" y" onChange={(v) => set('age', v)} />
          <Slider label="Smoking" value={x.packYears} min={0} max={60} unit=" pack-years" onChange={(v) => set('packYears', v)} />
          <Slider label="Red cells on microscopy" value={x.rbc} min={0} max={60} unit=" /HPF" onChange={(v) => set('rbc', v)} />
          <Toggle label="History of gross hematuria" on={x.grossHx} onChange={(v) => set('grossHx', v)} />
          <Toggle label="Additional urothelial cancer risk factor" hint="Irritative LUTS, cyclophosphamide/ifosfamide, benzene or aromatic amines, chronic catheter, pelvic radiation, family history of urothelial cancer or Lynch" on={x.extraRisk} onChange={(v) => set('extraRisk', v)} />
          <Toggle label="Was low risk, never evaluated, MH again on repeat UA" on={x.lowRepeatPositive} onChange={(v) => set('lowRepeatPositive', v)} />
          <Toggle label="Takes an anticoagulant or antiplatelet" on={antico} onChange={setAntico} />
        </div>
        <div className="min-w-0 space-y-3">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[320px] border-separate border-spacing-1 text-xs">
              <thead><tr><th className="text-left font-medium text-muted-foreground"> </th>{['Low/negligible', 'Intermediate', 'High'].map((h, k) => <th key={h} className="rounded-md px-1 py-1 font-semibold" style={{ background: `${cellTone[k].replace(')', ' / .18)')}` }}>{h}</th>)}</tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.l}>
                    <td className="pr-1 font-medium">{r.l}</td>
                    {r.cells.map((c, k) => (
                      <td key={c} className={cn('rounded-md border px-1 py-1 text-center', r.hit === k ? 'font-bold' : 'text-muted-foreground')} style={r.hit === k ? { background: cellTone[k].replace(')', ' / .3)'), borderColor: cellTone[k] } : undefined}>{c}</td>
                    ))}
                  </tr>
                ))}
                <tr><td className="pr-1 font-medium">Cancer risk</td>{(['low', 'intermediate', 'high'] as const).map((k) => <td key={k} className="text-center text-muted-foreground">{P.TIER_RISK[k]}</td>)}</tr>
              </tbody>
            </table>
          </div>
          <Verdict tone={T.tone} title={T.l}>
            {r25.tier !== 'not-mh' && <p className="mb-1">Because: {r25.reasons.join('; ')}.</p>}
            <div>{T.work}</div>
            {antico && <p className="mt-1 font-medium">Anticoagulant or antiplatelet: evaluate exactly as for anyone else.</p>}
          </Verdict>
          {r20.tier !== r25.tier && (
            <div className="rounded-xl border border-dashed p-2 text-xs">
              <b>What changed:</b> under the 2020 table this patient was <b>{TIER_UI[r20.tier].l.toLowerCase()}</b>. In 2025 women became low/negligible risk up to 60, intermediate from 60, and can no longer be high risk on age alone.
            </div>
          )}
          <p className="text-xs text-muted-foreground">Also refer to nephrology for proteinuria, dysmorphic red cells, cellular casts or renal insufficiency, and image the upper tracts whatever the tier with a family history of RCC, a renal tumour syndrome or Lynch syndrome. Adults only.</p>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────────────────── export */

export const TOOLS_PHYSIO: Record<string, () => ReactElement> = {
  'micturition-circuit': () => <MicturitionCircuit />,
  'fill-void-cycle': () => <FillVoidCycle />,
  'receptor-map': () => <ReceptorMap />,
  'luts-sorter': () => <LutsSorter />,
  'term-match': () => <TermMatch />,
  'three-iq': () => <ThreeIQ />,
  'ph-ipss': () => <IpssBench />,
  'ua-reader': () => <UaReader />,
  'uti-accuracy': () => <UtiAccuracy />,
  'hematuria-risk': () => <HematuriaRisk />,
};
