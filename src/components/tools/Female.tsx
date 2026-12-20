/* eslint-disable react-refresh/only-export-components */
import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { Play } from 'lucide-react';
import { Frame, Stat } from './Frame';
import { Tree, type TreeNode } from './Kit';
import { Slider, Toggle, Segmented, Verdict } from '@/components/ui/Controls';
import { Button } from '@/components/ui/Button';
import { Cite } from '@/components/ui/Cite';
import { Plot } from '@/components/ui/Plot';
import { pathOf } from '@/lib/plot';
import { cn } from '@/lib/utils';
import * as F from '@/lib/clinical/female';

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
const AMBER = 'hsl(38 90% 50%)';
const GREEN = 'hsl(150 60% 40%)';
const BLUE = 'hsl(205 70% 50%)';
const PINK = 'hsl(330 65% 55%)';
const VIOLET = 'hsl(262 60% 55%)';
const STAGE_TONE = ['hsl(150 60% 40%)', 'hsl(90 55% 40%)', 'hsl(38 90% 48%)', 'hsl(18 85% 50%)', 'hsl(0 70% 48%)'];
const ROMAN = ['0', 'I', 'II', 'III', 'IV'];

/* ═════════════════════════ 1. POP-Q builder (Bump 1996 grid + live sagittal figure) */

type Key9 = 'Aa' | 'Ba' | 'C' | 'gh' | 'pb' | 'tvl' | 'Ap' | 'Bp' | 'D';

/** Sagittal schematic: hymen plane at depth 0, anterior to the right, cranial up. Walls are drawn through the POP-Q points. */
function Sagittal({ p, lead, compact = false }: { p: F.PopQ; lead?: F.PopPoint[]; compact?: boolean }) {
  const S = F.sagittalPoint;
  const tvl = p.tvl;
  const hasUterus = p.D !== null;
  const midA = p.Ba > -3 ? p.Ba : (p.Aa + p.C) / 2;
  const apexP = hasUterus ? (p.D as number) : p.C;
  const midP = p.Bp > -3 ? p.Bp : (p.Ap + apexP) / 2;
  const ant = [S(0, p.gh / 2), S(p.Aa, 1.25), S(Math.max(midA, p.Aa), 0.95), hasUterus ? S(p.C - 0.6, 0.65) : S(p.C, 0.35)];
  const post = [S(0, -p.gh / 2), S(p.Ap, -1.25), S(Math.max(midP, p.Ap), -0.95), hasUterus ? S(apexP, -0.65) : S(p.C, -0.35)];
  const band = (a: number, b: number) => [S(a, -6), S(a, 5), S(b, 5), S(b, -6)].map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(' ');
  const angle = (Math.atan2(-0.89, -0.45) * 180) / Math.PI;
  const uc = S(p.C - 5.2, 0);
  const cx = [S(p.C, 0.5), S(p.C, -0.5), S(p.C - 2.4, -0.75), S(p.C - 2.4, 0.75)];
  const bl = S(Math.min(Math.max(midA, -6) - 0.4, 6), 2.3);
  const rc = S(Math.min(Math.max(midP, -7) - 0.4, 6), -2.4);
  const pub = S(-2.2, 3.7);
  const fourchette = S(0, -p.gh / 2);
  const anus = S(0, -p.gh / 2 - p.pb);
  const meatus = S(0, p.gh / 2);
  const hymenA = S(0, 5);
  const hymenB = S(0, -6);
  const neck = S(p.Aa - 0.3, 1.7);
  const dot = (k: F.PopPoint, d: number, off: number) => {
    const q = S(d, off);
    const on = lead?.includes(k);
    return (
      <g key={k}>
        {on && <circle cx={q.x} cy={q.y} r={9} fill={RED} opacity={0.25}><animate attributeName="r" values="6;11;6" dur="1.6s" repeatCount="indefinite" /></circle>}
        <circle cx={q.x} cy={q.y} r={3.6} fill={on ? RED : 'currentColor'} />
        {!compact && <text x={q.x + (off > 0 ? 7 : -7)} y={q.y + 3} fontSize={10} fontWeight={600} textAnchor={off > 0 ? 'start' : 'end'} fill={on ? RED : 'currentColor'}>{k}</text>}
      </g>
    );
  };
  const tick = (d: number) => { const a = S(d, 4.3); const b = S(d, 4.7); return <g key={d}><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeOpacity={0.5} />{!compact && <text x={b.x + 3} y={b.y + 3} fontSize={8} fill="currentColor" stroke="none">{d}</text>}</g>; };
  const tv1 = S(-tvl, 3.6);
  const tv2 = S(-tvl, 4.9);
  return (
    <svg viewBox="40 10 320 400" className="h-auto w-full" role="img" aria-label={`Sagittal diagram of pelvic support${lead?.length ? `; leading point ${lead.join(', ')}` : ''}`}>
      <polygon points={band(-1, 1)} fill={STAGE_TONE[2]} opacity={0.13} />
      <polygon points={band(1, Math.max(1, tvl - 2))} fill={STAGE_TONE[3]} opacity={0.1} />
      <polygon points={band(Math.max(1, tvl - 2), tvl + 1)} fill={STAGE_TONE[4]} opacity={0.12} />
      {!compact && (
        <g fontSize={9} className="text-muted-foreground" fill="currentColor">
          <text x={S(0, -6.2).x} y={S(0, -6.2).y + 12} textAnchor="end">II: -1 to +1</text>
          <text x={S(Math.min(tvl - 2.5, 4), -6.2).x} y={S(Math.min(tvl - 2.5, 4), -6.2).y + 8} textAnchor="end">III</text>
          <text x={S(tvl - 1, -5.6).x} y={S(tvl - 1, -5.6).y + 8} textAnchor="end">IV ≥ +{tvl - 2}</text>
        </g>
      )}
      <g className="text-muted-foreground" stroke="currentColor">
        <line x1={S(-tvl - 0.5, 0).x} y1={S(-tvl - 0.5, 0).y} x2={S(tvl, 0).x} y2={S(tvl, 0).y} strokeOpacity={0.15} strokeDasharray="2 4" />
        {Array.from({ length: Math.floor(tvl) + 1 }, (_, i) => -i).filter((d) => d % 2 === 0 && d !== 0).map(tick)}
        <line x1={tv1.x} y1={tv1.y} x2={tv2.x} y2={tv2.y} strokeWidth={1.5} />
        {!compact && <text x={tv2.x + 3} y={tv2.y} fontSize={8} fill="currentColor" stroke="none">-TVL</text>}
      </g>
      <ellipse cx={pub.x} cy={pub.y} rx={11} ry={24} transform={`rotate(${angle + 90} ${pub.x} ${pub.y})`} fill="currentColor" className="text-muted-foreground" opacity={0.3} />
      {!compact && <text x={pub.x + 12} y={pub.y - 18} fontSize={9} fill="currentColor" className="text-muted-foreground">pubis</text>}
      <ellipse cx={bl.x} cy={bl.y} rx={30} ry={21} transform={`rotate(${angle + 90} ${bl.x} ${bl.y})`} fill={AMBER} opacity={0.22} stroke={AMBER} strokeOpacity={0.6} />
      {!compact && <text x={bl.x + 18} y={bl.y + 4} fontSize={9} fill={AMBER}>bladder</text>}
      <ellipse cx={rc.x} cy={rc.y} rx={34} ry={15} transform={`rotate(${angle} ${rc.x} ${rc.y})`} fill={VIOLET} opacity={0.18} stroke={VIOLET} strokeOpacity={0.5} />
      {!compact && <text x={rc.x - 30} y={rc.y + 4} fontSize={9} fill={VIOLET} textAnchor="end">rectum</text>}
      {hasUterus && (
        <g>
          <ellipse cx={uc.x} cy={uc.y} rx={40} ry={24} transform={`rotate(${angle} ${uc.x} ${uc.y})`} fill={PINK} opacity={0.22} stroke={PINK} strokeOpacity={0.6} />
          <polygon points={cx.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(' ')} fill={PINK} opacity={0.45} />
          {!compact && <text x={uc.x + 12} y={uc.y - 26} fontSize={9} fill={PINK}>uterus</text>}
        </g>
      )}
      <line x1={meatus.x} y1={meatus.y} x2={neck.x} y2={neck.y} stroke={AMBER} strokeWidth={4} strokeLinecap="round" opacity={0.7} />
      <line x1={fourchette.x} y1={fourchette.y} x2={anus.x} y2={anus.y} stroke="currentColor" strokeWidth={5} strokeLinecap="round" className="text-muted-foreground" opacity={0.5} />
      <circle cx={anus.x} cy={anus.y} r={4} fill="none" stroke="currentColor" strokeWidth={1.5} className="text-muted-foreground" />
      <line x1={hymenA.x} y1={hymenA.y} x2={hymenB.x} y2={hymenB.y} stroke="currentColor" strokeDasharray="5 3" strokeWidth={1.3} />
      {!compact && <text x={hymenA.x + 2} y={hymenA.y - 4} fontSize={10} fontWeight={600} fill="currentColor">hymen 0</text>}
      <path d={F.smoothPath(ant)} fill="none" stroke={BLUE} strokeWidth={3.2} strokeLinecap="round" />
      <path d={F.smoothPath(post)} fill="none" stroke={VIOLET} strokeWidth={3.2} strokeLinecap="round" />
      {!hasUterus && <path d={`M${ant[3].x.toFixed(1)},${ant[3].y.toFixed(1)} Q${S(p.C + 0.4, 0).x.toFixed(1)},${S(p.C + 0.4, 0).y.toFixed(1)} ${post[3].x.toFixed(1)},${post[3].y.toFixed(1)}`} fill="none" stroke="currentColor" strokeWidth={3} />}
      {!compact && (
        <g fontSize={9} fill="currentColor">
          <text x={meatus.x + 6} y={meatus.y + 14}>gh {p.gh.toFixed(1)}</text>
          <text x={anus.x + 7} y={anus.y + 4}>pb {p.pb}</text>
        </g>
      )}
      {dot('Aa', p.Aa, 1.25)}
      {p.Ba > -3 && dot('Ba', p.Ba, 0.95)}
      {dot('C', p.C, 0)}
      {hasUterus && dot('D', p.D as number, -0.65)}
      {dot('Ap', p.Ap, -1.25)}
      {p.Bp > -3 && dot('Bp', p.Bp, -0.95)}
    </svg>
  );
}

function PopqBuilder() {
  const [p, setP] = useState<F.PopQ>(F.POPQ_PRESETS[1].p);
  const [preset, setPreset] = useState('cysto');
  const [t, setT] = useState(1);
  const raf = useRef<number | null>(null);
  useEffect(() => () => { if (raf.current) cancelAnimationFrame(raf.current); }, []);
  const stop = () => { if (raf.current) cancelAnimationFrame(raf.current); raf.current = null; setT(1); };
  const strain = () => {
    if (raf.current) cancelAnimationFrame(raf.current);
    const t0 = performance.now();
    const step = (now: number) => {
      const s = Math.min(1, (now - t0) / 1400);
      setT(s);
      raf.current = s < 1 ? requestAnimationFrame(step) : null;
    };
    setT(0);
    raf.current = requestAnimationFrame(step);
  };
  const shown = useMemo(() => F.popqAt(p, t), [p, t]);
  const st = useMemo(() => F.popqStage(p), [p]);
  const chk = useMemo(() => F.popqCheck(p), [p]);
  const set = (k: Key9, v: number) => {
    stop();
    setPreset('');
    setP((old) => {
      const n = { ...old, [k]: v } as F.PopQ;
      if (k === 'tvl') {
        const c = (x: number) => Math.max(-v, Math.min(v, x));
        n.C = c(n.C);
        if (n.D !== null) n.D = c(n.D);
        n.Ba = Math.min(n.Ba, v);
        n.Bp = Math.min(n.Bp, v);
      }
      return n;
    });
  };
  const hyst = p.D === null;
  const lead = st.leadingPoints as string[];
  const cell = (k: Key9) => {
    const v = k === 'D' ? p.D : p[k];
    const isLead = lead.includes(k) && st.stage > 0;
    return (
      <div key={k} className={cn('rounded-lg border p-1.5 text-center', isLead && 'border-rose-500 bg-rose-500/10')}>
        <div className="text-[10px] font-medium text-muted-foreground">{k}</div>
        <div className="text-base font-bold tabular-nums">{v === null ? '—' : k === 'gh' || k === 'pb' || k === 'tvl' ? v : F.fmt(v)}</div>
      </div>
    );
  };
  const sliders: { k: Key9; min: number; max: number; hint: string }[] = [
    { k: 'Aa', min: -3, max: 3, hint: F.POINT_INFO.Aa.where },
    { k: 'Ba', min: -3, max: p.tvl, hint: F.POINT_INFO.Ba.where },
    { k: 'C', min: -p.tvl, max: p.tvl, hint: F.POINT_INFO.C.where },
    { k: 'Ap', min: -3, max: 3, hint: F.POINT_INFO.Ap.where },
    { k: 'Bp', min: -3, max: p.tvl, hint: F.POINT_INFO.Bp.where },
    { k: 'D', min: -p.tvl, max: p.tvl, hint: F.POINT_INFO.D.where },
    { k: 'gh', min: 1, max: 8, hint: F.POINT_INFO.gh.where },
    { k: 'pb', min: 0.5, max: 6, hint: F.POINT_INFO.pb.where },
    { k: 'tvl', min: 6, max: 12, hint: F.POINT_INFO.tvl.where },
  ];
  const tone = STAGE_TONE[st.stage];
  return (
    <Frame id="popq-builder" title="POP-Q builder" sub="Set the nine measurements taken at maximal strain. The sagittal figure redraws the walls through each point, the shaded bands mark the stage zones around the hymen, and the stage names the rule that fired." src={['fm-bump-1996', 'fm-niddk-popq', 'fm-persu-2011', 'fm-haylen-2016']}>
      <Chips label="Preset" active={preset} items={F.POPQ_PRESETS.map((x) => ({ v: x.id, l: x.label }))} onPick={(id) => { const x = F.POPQ_PRESETS.find((q) => q.id === id); if (!x) return; setP(x.p); setPreset(id); strain(); }} />
      {preset && <p className="mt-1 text-xs text-muted-foreground">{F.POPQ_PRESETS.find((q) => q.id === preset)?.note}</p>}
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <div className="min-w-0">
          <div className="rounded-xl border p-1"><Sagittal p={shown} lead={t >= 1 && st.stage > 0 ? st.leadingPoints : []} /></div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <Button variant="outline" onClick={strain}><Play className="h-4 w-4" /> Rest → strain</Button>
            <span className="text-xs text-muted-foreground">{t < 1 ? 'Straining…' : 'Maximal Valsalva, as POP-Q is recorded'}</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-3 text-xs">
            <span className="flex items-center gap-1"><span className="h-1 w-4 rounded" style={{ background: BLUE }} />anterior wall</span>
            <span className="flex items-center gap-1"><span className="h-1 w-4 rounded" style={{ background: VIOLET }} />posterior wall</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: RED }} />leading edge</span>
          </div>
        </div>
        <div className="min-w-0 space-y-3">
          <div className="rounded-xl border-2 p-3" aria-live="polite" style={{ borderColor: tone }}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="text-2xl font-bold" style={{ color: tone }}>Stage {ROMAN[st.stage]}{st.stage > 0 ? ` ${st.leadingPoints.join('/')}` : ''}</div>
              <div className="text-sm text-muted-foreground">leading edge {F.fmt(st.leading)} cm{st.stage > 0 ? ` · ${st.compartment}` : ''}</div>
            </div>
            <div className="mt-1 text-sm">{st.rule}.</div>
          </div>
          <div>
            <div className="mb-1 text-xs font-medium text-muted-foreground">3 × 3 grid as recorded</div>
            <div className="grid grid-cols-3 gap-1.5">{(['Aa', 'Ba', 'C', 'gh', 'pb', 'tvl', 'Ap', 'Bp', 'D'] as Key9[]).map(cell)}</div>
          </div>
          {chk.errors.length > 0 && <Verdict tone="stop" title="Impossible values">{chk.errors.map((e) => <div key={e}>• {e}</div>)}</Verdict>}
          {chk.warnings.length > 0 && <Verdict tone="warn" title="Check the measurement">{chk.warnings.map((e) => <div key={e}>• {e}</div>)}</Verdict>}
          <Toggle label="Post-hysterectomy (no cervix)" on={hyst} onChange={(on) => { stop(); setPreset(''); setP((o) => ({ ...o, D: on ? null : -o.tvl })); }} hint="C becomes the cuff; D is left blank" />
        </div>
      </div>
      <div className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
        {sliders.map((s) => (
          s.k === 'D' && hyst
            ? <div key={s.k} className="text-sm text-muted-foreground">D: omitted after hysterectomy.</div>
            : <Slider key={s.k} label={`${s.k} (cm)`} value={(s.k === 'D' ? p.D : p[s.k]) as number} min={s.min} max={s.max} step={0.5} onChange={(v) => set(s.k, v)} hint={s.hint} />
        ))}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">Above the hymen is negative, beyond it positive. Stage 0: Aa, Ap, Ba, Bp at -3 and C or D at or above -(TVL-2). I: leading edge below -1. II: -1 to +1. III: beyond +1 but short of +(TVL-2). IV: at or beyond +(TVL-2).</p>
    </Frame>
  );
}

/* ═════════════════════════ 2. DeLancey levels */

type Lv = 'I' | 'II-ant' | 'II-post' | 'III';
const LEVELS: Record<Lv, { btn: string; title: string; holds: string; fails: string; points: string; repair: string; preset: F.PopQ }> = {
  I: {
    btn: 'Level I',
    title: 'Level I: suspension (upper third)',
    holds: 'Vertical fibres of the paracolpium, continuous with the cardinal ligament, suspend the cervix or vault from the pelvic walls.',
    fails: 'The apex descends: uterine prolapse, or vault eversion after hysterectomy. Level I loss is what separates eversion from a cystocele or rectocele with a well-supported apex.',
    points: 'C and D move toward and past the hymen.',
    repair: 'Apical suspension: uterosacral or sacrospinous (equal in OPTIMAL), sacrocolpopexy (fewer recurrences, more complications), hysteropexy, or colpocleisis when intercourse is not wanted. Add an apical suspension to every hysterectomy done for prolapse.',
    preset: { Aa: -1, Ba: 0, C: 3, gh: 4.5, pb: 2.5, tvl: 9, Ap: -2, Bp: -1, D: 1 },
  },
  'II-ant': {
    btn: 'Level II anterior',
    title: 'Level II, anterior: attachment (middle third)',
    holds: 'The paracolpium attaches the mid-vagina laterally to the arcus tendineus and the fascia of the levator ani, a hammock under the bladder.',
    fails: 'The anterior wall bulges: anterior vaginal wall prolapse (cystocele).',
    points: 'Ba, often with Aa, descends while C may stay high.',
    repair: 'Native-tissue anterior repair. Anterior mesh improved anatomy but added morbidity, and transvaginal prolapse mesh has been off the US market since 2019. If the apex is down too, support it as well.',
    preset: { Aa: 0, Ba: 2, C: -6, gh: 4, pb: 3, tvl: 9, Ap: -3, Bp: -3, D: -8 },
  },
  'II-post': {
    btn: 'Level II posterior',
    title: 'Level II, posterior: attachment (middle third)',
    holds: 'The posterior wall is held to the pelvic walls at the same mid level.',
    fails: 'The posterior wall bulges: posterior vaginal wall prolapse (rectocele), sometimes with splinting to empty the bowel.',
    points: 'Bp, often with Ap, descends.',
    repair: 'Native-tissue posterior repair; adding mesh or biologic graft does not improve outcomes (ACOG Level A).',
    preset: { Aa: -3, Ba: -3, C: -7, gh: 4, pb: 2.5, tvl: 9, Ap: 0, Bp: 2, D: -8 },
  },
  III: {
    btn: 'Level III',
    title: 'Level III: fusion (lower third)',
    holds: 'The distal vagina fuses with the perineal membrane, levator ani muscles and perineal body.',
    fails: 'Anteriorly the urethra loses support (hypermobility, linked to stress incontinence); posteriorly the perineal body is deficient, the hiatus widens and a low rectocele appears.',
    points: 'Aa and Ap at or near the hymen, gh large, pb short.',
    repair: 'Perineorrhaphy for a deficient perineal body. Stress incontinence is managed on its own terms (see the SUI topic).',
    preset: { Aa: 1, Ba: 1, C: -6, gh: 6.5, pb: 1, tvl: 9, Ap: 0, Bp: 0, D: -8 },
  },
};

function DelanceyLevels() {
  const [lv, setLv] = useState<Lv>('I');
  const L = LEVELS[lv];
  const st = F.popqStage(L.preset);
  const fib = (broken: boolean) => ({ stroke: broken ? RED : 'currentColor', strokeDasharray: broken ? '3 4' : undefined, strokeWidth: broken ? 2.4 : 1.6, opacity: broken ? 1 : 0.55 });
  const b1 = lv === 'I';
  const b2 = lv === 'II-ant' || lv === 'II-post';
  const b3 = lv === 'III';
  const top = b1 ? 120 : 50;
  return (
    <Frame id="delancey-levels" title="DeLancey levels of vaginal support" sub="Tap a level to cut its support. The failing fibres turn red, and the sagittal figure shows the prolapse that results, with its POP-Q stage." src={['fm-delancey-1992', 'fm-acog-pb214', 'fm-cochrane-apical']}>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Support level">
        {(Object.keys(LEVELS) as Lv[]).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={lv === k} onClick={() => setLv(k)} className={cn('rounded-xl border px-3 py-1.5 text-sm font-medium transition hover:border-primary', lv === k && 'border-rose-500 bg-rose-500/10')}>
            {LEVELS[k].btn}
          </button>
        ))}
      </div>
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <div className="min-w-0">
          <svg viewBox="0 0 260 300" className="h-auto w-full" role="img" aria-label={`Coronal schematic of vaginal support with ${L.btn} failing`}>
            <g className="text-muted-foreground">
              <line x1={20} x2={20} y1={20} y2={270} stroke="currentColor" strokeWidth={3} opacity={0.4} />
              <line x1={240} x2={240} y1={20} y2={270} stroke="currentColor" strokeWidth={3} opacity={0.4} />
              <text x={24} y={16} fontSize={9} fill="currentColor">pelvic side wall</text>
              <line x1={50} x2={210} y1={262} y2={262} stroke="currentColor" strokeWidth={8} opacity={0.35} strokeLinecap="round" />
              <text x={130} y={286} textAnchor="middle" fontSize={9} fill="currentColor">perineal membrane and body</text>
            </g>
            {[['I', 40, 78, b1], ['II', 120, 78, b2], ['III', 200, 58, b3]].map(([b, y, h, on]) => (
              <g key={b as string}>
                <rect x={60} y={y as number} width={140} height={h as number} fill={on ? RED : 'transparent'} opacity={0.08} />
                <text x={206} y={(y as number) + (h as number) / 2 + 4} fontSize={12} fontWeight={700} fill={on ? RED : 'currentColor'}>{b as string}</text>
              </g>
            ))}
            <path d={`M110 ${top} Q130 ${top - 16} 150 ${top} L150 250 L110 250 Z`} fill={PINK} opacity={0.16} stroke={PINK} strokeWidth={2} />
            <rect x={116} y={top - 24} width={28} height={26} rx={10} fill={PINK} opacity={0.45} />
            {b2 && <path d={lv === 'II-ant' ? 'M150 150 Q172 175 150 200' : 'M110 150 Q88 175 110 200'} fill={PINK} opacity={0.35} stroke={PINK} />}
            {b3 && <path d="M110 232 Q130 262 150 232" fill={PINK} opacity={0.3} stroke={PINK} />}
            {[0, 1, 2].map((k) => <line key={`a${k}`} x1={110} y1={top + 4 + k * 9} x2={20} y2={30 + k * 14} {...fib(b1)} />)}
            {[0, 1, 2].map((k) => <line key={`b${k}`} x1={150} y1={top + 4 + k * 9} x2={240} y2={30 + k * 14} {...fib(b1)} />)}
            {[0, 1, 2, 3].map((k) => <line key={`c${k}`} x1={110} y1={135 + k * 16} x2={20} y2={135 + k * 16} {...fib(b2)} />)}
            {[0, 1, 2, 3].map((k) => <line key={`d${k}`} x1={150} y1={135 + k * 16} x2={240} y2={135 + k * 16} {...fib(b2)} />)}
            {[0, 1, 2].map((k) => <line key={`e${k}`} x1={112 + k * 18} y1={226} x2={112 + k * 18} y2={258} {...fib(b3)} />)}
          </svg>
          <p className="text-xs text-muted-foreground">Schematic front view: level I hangs, level II attaches sideways, level III fuses below.</p>
        </div>
        <div className="min-w-0 space-y-2" aria-live="polite">
          <div className="text-lg font-semibold">{L.title}</div>
          <div className="text-sm"><b>What holds:</b> {L.holds}</div>
          <div className="text-sm"><b>When it fails:</b> {L.fails}</div>
          <div className="text-sm"><b>POP-Q signature:</b> {L.points}</div>
          <div className="rounded-xl border p-1"><Sagittal p={L.preset} lead={st.leadingPoints} compact /></div>
          <div className="text-sm">Example: Aa {F.fmt(L.preset.Aa)}, Ba {F.fmt(L.preset.Ba)}, C {F.fmt(L.preset.C)}, Ap {F.fmt(L.preset.Ap)}, Bp {F.fmt(L.preset.Bp)}, gh {L.preset.gh}, pb {L.preset.pb}, tvl {L.preset.tvl} → <b style={{ color: STAGE_TONE[st.stage] }}>stage {ROMAN[st.stage]} {st.leadingPoints.join('/')}</b></div>
          <Verdict tone="info" title="Repair that restores this level">{L.repair}</Verdict>
        </div>
      </div>
    </Frame>
  );
}

/* ═════════════════════════ 3. Pessary fitting */

function DeviceIcon({ kind, on }: { kind: 'ring' | 'gellhorn' | 'donut' | 'cube'; on: boolean }) {
  const c = on ? PINK : 'currentColor';
  return (
    <svg viewBox="0 0 80 60" className="h-14 w-full" aria-hidden>
      {kind === 'ring' && (<g><ellipse cx={40} cy={30} rx={28} ry={18} fill="none" stroke={c} strokeWidth={5} /><path d="M14 30 Q40 22 66 30" fill="none" stroke={c} strokeWidth={2} strokeDasharray="3 2" /></g>)}
      {kind === 'gellhorn' && (<g><ellipse cx={40} cy={20} rx={28} ry={9} fill={c} opacity={0.5} stroke={c} strokeWidth={2} /><rect x={36} y={22} width={8} height={26} rx={4} fill={c} opacity={0.8} /><circle cx={40} cy={51} r={5} fill={c} /></g>)}
      {kind === 'donut' && (<g><ellipse cx={40} cy={30} rx={26} ry={18} fill={c} opacity={0.45} stroke={c} strokeWidth={2} /><ellipse cx={40} cy={30} rx={9} ry={6} fill="hsl(var(--background))" stroke={c} strokeWidth={2} /></g>)}
      {kind === 'cube' && (<g><rect x={22} y={12} width={36} height={36} rx={8} fill={c} opacity={0.45} stroke={c} strokeWidth={2} />{[30, 40, 50].map((x) => <circle key={x} cx={x} cy={30} r={3.5} fill="hsl(var(--background))" />)}</g>)}
    </svg>
  );
}

function PessaryFit() {
  const [i, setI] = useState<F.PessaryInput>({ compartment: 'apical', stage: 3, hiatus: 'average', shortVagina: false, priorHyst: false, priorPopSurgery: false, sexuallyActive: false, canSelfManage: true, ringTrial: 'none' });
  const plan = useMemo(() => F.pessaryPlan(i), [i]);
  const up = <K extends keyof F.PessaryInput>(k: K, v: F.PessaryInput[K]) => setI((o) => ({ ...o, [k]: v }));
  const pred = plan.predictors.length;
  const visits = i.canSelfManage ? [0, 1, 12] : [0, 1, 4, 8, 12];
  const X = (m: number) => 20 + m * 26.7;
  return (
    <Frame id="pessary-fit" title="Pessary fitting walk-through" sub="Describe the prolapse and the woman, then record the trial. The device, the reasons, her risk of a failed fit and her first-year care plan update as you go." src={['fm-augs-suna', 'fm-pessri', 'fm-iuc-pessary', 'fm-topsy', 'fm-cochrane-pessary', 'fm-people']}>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <Segmented label="Leading compartment" value={i.compartment} onChange={(v) => up('compartment', v)} options={[{ v: 'anterior', l: 'Anterior' }, { v: 'apical', l: 'Apical' }, { v: 'posterior', l: 'Posterior' }, { v: 'multi', l: 'Several' }]} />
          <Segmented label="POP-Q stage" value={String(i.stage) as '1' | '2' | '3' | '4'} onChange={(v) => up('stage', Number(v) as 1 | 2 | 3 | 4)} options={[{ v: '1', l: 'I' }, { v: '2', l: 'II' }, { v: '3', l: 'III' }, { v: '4', l: 'IV' }]} />
          <Segmented label="Genital hiatus" value={i.hiatus} onChange={(v) => up('hiatus', v)} options={[{ v: 'narrow', l: 'Narrow' }, { v: 'average', l: 'Average' }, { v: 'wide', l: 'Wide' }]} />
          <div className="grid gap-2 sm:grid-cols-2">
            <Toggle label="Short vagina" on={i.shortVagina} onChange={(v) => up('shortVagina', v)} />
            <Toggle label="Previous hysterectomy" on={i.priorHyst} onChange={(v) => up('priorHyst', v)} />
            <Toggle label="Previous prolapse surgery" on={i.priorPopSurgery} onChange={(v) => up('priorPopSurgery', v)} />
            <Toggle label="Sexually active" on={i.sexuallyActive} onChange={(v) => up('sexuallyActive', v)} />
            <Toggle label="Can and wants to self-manage" on={i.canSelfManage} onChange={(v) => up('canSelfManage', v)} hint="Dexterity, cognition, willingness" />
          </div>
          <Segmented label="Trial in clinic: stand, cough, Valsalva, walk" value={i.ringTrial} onChange={(v) => up('ringTrial', v)} options={[{ v: 'none', l: 'Not yet' }, { v: 'retained', l: 'Retained, comfortable' }, { v: 'expelled', l: 'Ring expelled' }]} />
        </div>
        <div className="min-w-0 space-y-3" aria-live="polite">
          <div className="grid grid-cols-4 gap-2">
            {(['ring', 'gellhorn', 'donut', 'cube'] as const).map((k) => (
              <div key={k} className={cn('rounded-xl border p-1 text-center text-[11px]', plan.device === k && 'border-pink-500 bg-pink-500/10 font-semibold')}>
                <DeviceIcon kind={k} on={plan.device === k} />
                {k === 'ring' ? 'Ring + support' : k[0].toUpperCase() + k.slice(1)}
              </div>
            ))}
          </div>
          <Verdict tone="ok" title={`Start with: ${plan.name}`}>{plan.reasons.map((r) => <div key={r}>• {r}</div>)}</Verdict>
          <div>
            <div className="flex items-baseline justify-between text-sm"><span className="font-medium">Predictors of a failed fit (IUC 2025)</span><span className="font-semibold tabular-nums" style={{ color: pred >= 3 ? RED : pred >= 1 ? AMBER : GREEN }}>{pred} of 5</span></div>
            <div className="mt-1 flex gap-1" aria-hidden>{[0, 1, 2, 3, 4].map((k) => <div key={k} className="h-2 flex-1 rounded-full" style={{ background: k < pred ? (pred >= 3 ? RED : AMBER) : 'hsl(var(--muted))' }} />)}</div>
            <div className="mt-1 text-xs text-muted-foreground">{pred ? plan.predictors.join(', ') : 'None present'}. Reported fitting success ranges from 41% to 97%; once fitted, bulge and pressure resolve in over 90%.</div>
          </div>
        </div>
      </div>
      <div className="mt-4">
        <div className="mb-1 text-sm font-medium">First year of care</div>
        <svg viewBox="0 0 360 64" className="h-auto w-full" role="img" aria-label="Care timeline over 12 months">
          <line x1={X(0)} x2={X(12)} y1={30} y2={30} stroke="currentColor" className="text-muted-foreground" strokeWidth={2} />
          {Array.from({ length: 13 }, (_, m) => <line key={m} x1={X(m)} x2={X(m)} y1={26} y2={34} stroke="currentColor" className="text-muted-foreground" />)}
          {visits.map((m, k) => (
            <g key={m}>
              <circle cx={X(m)} cy={30} r={7} fill={k === 0 ? PINK : k === 1 ? AMBER : GREEN} />
              <text x={X(m)} y={54} textAnchor="middle" fontSize={9} fill="currentColor">{k === 0 ? 'fit' : k === 1 ? '≤ 4 wk' : `${m} mo`}</text>
            </g>
          ))}
          <text x={X(0)} y={13} fontSize={9} fill="currentColor" className="text-muted-foreground">{i.canSelfManage ? 'Self-managed: remove and clean as needed, yearly review' : 'Clinician-managed: visits every 3-6 months (drawn at 4-monthly)'}</text>
        </svg>
        <ul className="mt-2 space-y-1 text-sm">{plan.care.map((c) => <li key={c}>• {c}</li>)}</ul>
        <p className="mt-2 text-xs text-muted-foreground">Evidence in one line: pessary plus PFMT beat PFMT alone for symptoms (RR 2.15); in PEOPLE, 54% of women who started with a pessary had crossed to surgery by 24 months.</p>
      </div>
    </Frame>
  );
}

/* ═════════════════════════ 4. Recurrent UTI pathway (AUA/CUA/SUFU 2019, amended 2025) */

const RUTI: Record<string, TreeNode> = {
  start: {
    q: 'Is she an otherwise healthy adult woman with a normal urinary tract (the index patient)?',
    help: 'Complicating factors (anatomic or functional abnormality, immunocompromise, indwelling device) put her outside this guideline.',
    options: [
      { label: 'Yes, index patient', next: 'doc' },
      { label: 'No: complicating factor', result: { tone: 'warn', title: 'Treat the underlying abnormality', body: 'The AUA algorithm sends complicated patients down a separate branch: correct the cause (obstruction, stones, retention, a device) and consider imaging, cystoscopy or urodynamics.', src: ['fm-aua-ruti-alg'] } },
    ],
  },
  doc: {
    q: 'Were past episodes documented with acute symptoms, pyuria and a uropathogen on culture?',
    help: 'Statement 2: urinalysis and culture with sensitivities for each symptomatic episode before treatment. Pyuria = 5 or more WBC per high-power field.',
    options: [
      { label: 'Yes: 2 culture-documented episodes within 6 months', next: 'acute' },
      { label: 'Symptoms only, never cultured', result: { tone: 'warn', title: 'Not yet rUTI: document the next episode', body: 'Statements 2-3: obtain urinalysis and culture before treating the next episode. If contamination is suspected, repeat with a catheterised specimen (Statement 4).', src: ['fm-aua-ruti-2025'] } },
      { label: 'Cultures negative despite symptoms', result: { tone: 'info', title: 'Look for another cause', body: 'Without pyuria and bacteriuria consider GSM, vaginitis or a sexually transmitted infection, bladder pain syndrome, OAB or stones. Statement 19 (new 2025): if symptoms persist after microbiological cure, evaluate alternative causes.', src: ['fm-aua-ruti-2025', 'fm-aua-gsm-2025'] } },
    ],
  },
  acute: {
    q: 'She has symptoms now. Which treatment?',
    options: [
      { label: 'First-line agent by local antibiogram', next: 'imaging' },
      { label: 'Fluoroquinolone for 7 days to be safe', result: { tone: 'stop', title: 'Not first line', body: 'Statement 9: nitrofurantoin, TMP-SMX or fosfomycin by the local antibiogram. Statement 10: as short a course as reasonable, generally no longer than 7 days. IDSA reserves fluoroquinolones for other serious infections.', src: ['fm-aua-ruti-2025', 'fm-idsa-cystitis'] } },
    ],
  },
  imaging: {
    q: 'Does she need imaging or cystoscopy?',
    options: [
      { label: 'No red flags', next: 'asb' },
      { label: 'Hematuria after cure, stones, urea-splitting organism, or obstruction suspected', result: { tone: 'warn', title: 'Investigate', body: 'Statement 5: no routine cystoscopy or upper-tract imaging in the index patient. Red flags make her non-index, and upper-tract imaging, cystoscopy or urodynamics then become reasonable.', src: ['fm-aua-ruti-2025', 'fm-aua-ruti-alg'] } },
    ],
  },
  asb: {
    q: 'Between episodes a routine culture grows bacteria but she has no symptoms. Treat?',
    options: [
      { label: 'No', next: 'proph' },
      { label: 'Yes, to prevent the next infection', result: { tone: 'stop', title: 'Do not treat asymptomatic bacteriuria', body: 'Statement 8 (Strong, B): do not treat ASB. Statement 7: no surveillance cultures. Statement 17: no test of cure. IDSA screens and treats ASB only in pregnancy and before invasive urologic procedures.', src: ['fm-aua-ruti-2025', 'fm-idsa-asb'] } },
    ],
  },
  proph: {
    q: 'Shared decision on prevention. What fits her?',
    options: [
      { label: 'Peri- or postmenopausal', result: { tone: 'ok', title: 'Vaginal estrogen (Statement 20, Moderate, B)', body: 'Recommend vaginal estrogen unless contraindicated. Oral estrogen does not prevent rUTI (RR 1.08); vaginal estrogen did in placebo trials (RR 0.25 cream, 0.64 ring). Doses are in the GSM picker.', src: ['fm-aua-ruti-2025', 'fm-cochrane-estrogen-uti', 'fm-aua-gsm-2025'] } },
      { label: 'Wants to avoid antibiotics', result: { tone: 'ok', title: 'Cranberry, methenamine, water', body: 'Offer cranberry (Statement 13, Moderate, B; RR 0.74 in women with rUTI). Methenamine hippurate 1 g twice daily may be offered (Statement 15; non-inferior to daily antibiotics in ALTAR). If she drinks under 1.5 L/day, extra water (Statement 16). D-mannose alone may not work (Statement 14; MERIT negative).', src: ['fm-aua-ruti-2025', 'fm-cochrane-cranberry', 'fm-altar', 'fm-merit'] } },
      { label: 'Episodes follow intercourse', result: { tone: 'ok', title: 'Single-dose postcoital prophylaxis', body: 'Statement 12 (Conditional, B): antibiotic prophylaxis after counselling. Intermittent single doses tied to the trigger, or continuous low dose generally no longer than 12 months. Daily doses used in ALTAR: nitrofurantoin 50-100 mg, trimethoprim 100 mg or cefalexin 250 mg.', src: ['fm-aua-ruti-2025', 'fm-aua-ruti-alg', 'fm-altar'] } },
      { label: 'Reliable and wants control', result: { tone: 'ok', title: 'Self-start therapy (Statement 6, Conditional, C)', body: 'Give a prescription to start at symptom onset after she provides a urine sample; review when the culture returns and change the drug if needed.', src: ['fm-aua-ruti-2025'] } },
    ],
  },
};

function RutiPathway() {
  return <Tree id="ruti-pathway" title="Recurrent UTI pathway" sub="AUA/CUA/SUFU guideline (2019, amended 2025): who is the index patient, what counts as an episode, what to treat and how to prevent. Tap an earlier answer to change it." src={['fm-aua-ruti-2025', 'fm-aua-ruti-alg']} start="start" nodes={RUTI} />;
}

/* ═════════════════════════ 5. rUTI definition timeline (extra) */

type Cell = 0 | 1 | 2; // none, culture-proven, symptoms only
function RutiTimeline() {
  const [cells, setCells] = useState<Cell[]>(() => { const a = Array<Cell>(13).fill(0); a[1] = 1; a[5] = 1; a[10] = 2; return a; });
  const proven = cells.map((c, m) => (c === 1 ? m : -1)).filter((m) => m >= 0);
  const r = F.ruti(proven);
  const tap = (m: number) => setCells((o) => o.map((c, k) => (k === m ? (((c + 1) % 3) as Cell) : c)));
  let pair: [number, number] | null = null;
  for (let a = 0; a < proven.length; a++) for (let b = a + 1; b < proven.length; b++) if (proven[b] - proven[a] <= 6 && (!pair || proven[b] - proven[a] < pair[1] - pair[0])) pair = [proven[a], proven[b]];
  const X = (m: number) => 340 - m * 25;
  return (
    <Frame id="fm-ruti-timeline" title="Does she have recurrent UTI?" sub="Tap a month to cycle: empty → culture-proven episode → symptoms only. Only documented episodes count. Compare the AUA 2025 wording with the EAU definition." src={['fm-aua-ruti-2025', 'fm-eau-uti']}>
      <svg viewBox="0 0 360 92" className="h-auto w-full" role="img" aria-label="Twelve-month episode timeline">
        {pair && <rect x={X(pair[1]) - 11} y={22} width={X(pair[0]) - X(pair[1]) + 22} height={34} rx={10} fill={GREEN} opacity={0.12} stroke={GREEN} strokeDasharray="4 3" />}
        <line x1={X(12)} x2={X(0)} y1={39} y2={39} stroke="currentColor" className="text-muted-foreground" strokeWidth={2} />
        {cells.map((c, m) => (
          <g key={m}>
            <text x={X(m)} y={78} textAnchor="middle" fontSize={9} fill="currentColor" className="text-muted-foreground">{m === 0 ? 'now' : `-${m}`}</text>
            <circle cx={X(m)} cy={39} r={c ? 8 : 4} fill={c === 1 ? RED : c === 2 ? 'none' : 'currentColor'} stroke={c === 2 ? AMBER : 'none'} strokeWidth={2.5} className={c ? undefined : 'text-muted-foreground'} opacity={c ? 1 : 0.4} />
          </g>
        ))}
        <text x={X(12)} y={12} fontSize={9} fill="currentColor" className="text-muted-foreground">months ago</text>
      </svg>
      <div className="mt-1 flex flex-wrap gap-1" role="group" aria-label="Months">
        {cells.map((c, m) => (
          <button key={m} type="button" onClick={() => tap(m)} aria-label={`${m} months ago: ${c === 1 ? 'culture-proven' : c === 2 ? 'symptoms only' : 'none'}`}
            className={cn('min-w-[2.6rem] rounded-lg border px-1 py-1 text-[11px] tabular-nums', c === 1 && 'border-rose-500 bg-rose-500/10', c === 2 && 'border-amber-500 bg-amber-500/10')}>
            {m === 0 ? 'now' : `-${m}`}
          </button>
        ))}
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-3" aria-live="polite">
        <Stat label="Documented episodes in 12 months" value={r.inYear} />
        <Stat label="AUA 2025: 2 within 6 months" value={r.aua ? 'Yes' : 'No'} tone={r.aua ? RED : GREEN} />
        <Stat label="EAU: 3 a year or 2 in last 6 months" value={r.eau ? 'Yes' : 'No'} tone={r.eau ? RED : GREEN} />
      </div>
      <p className="mt-2 text-sm text-muted-foreground">{r.closestGap >= 0 ? `Closest documented episodes: ${r.closestGap} months apart. ` : ''}Three episodes inside 12 months always put two within 6 months of each other, so the 2025 AUA wording loses nothing. The EAU window for two episodes is the last 6 months; the AUA window is any 6 months in the past year. Amber (symptoms only) never counts: culture the next episode.</p>
    </Frame>
  );
}

/* ═════════════════════════ 6. Prophylaxis compared */

interface Px { id: string; name: string; rr: number; lo?: number; hi?: number; n: string; who: string[]; not: string[]; note: string }
const PX: Px[] = [
  { id: 'e2cream', name: 'Vaginal estrogen cream', rr: 0.25, lo: 0.13, hi: 0.5, n: '1 RCT', who: ['post'], not: [], note: 'Postmenopausal: AUA Statement 20 recommends vaginal estrogen.' },
  { id: 'e2ring', name: 'Vaginal estrogen ring', rr: 0.64, lo: 0.47, hi: 0.86, n: '1 RCT', who: ['post'], not: [], note: 'Ring changed every 3 months.' },
  { id: 'cran', name: 'Cranberry, women with rUTI', rr: 0.74, lo: 0.55, hi: 0.99, n: '8 RCTs, 1555', who: ['noabx', 'young', 'post'], not: [], note: 'Premenopausal or avoiding antibiotics: cranberry (Statement 13) or methenamine (Statement 15). No PAC dose-response was shown.' },
  { id: 'cranpreg', name: 'Cranberry in pregnancy', rr: 1.06, lo: 0.75, hi: 1.5, n: '3 RCTs, 765', who: [], not: ['preg'], note: 'Pregnancy: cranberry showed little or no benefit; asymptomatic bacteriuria is screened and treated in pregnancy (IDSA).' },
  { id: 'cranold', name: 'Cranberry, long-term care', rr: 0.93, lo: 0.67, hi: 1.3, n: '3 RCTs, 1489', who: [], not: ['ltc'], note: 'Institutionalised older adults: cranberry showed little or no benefit.' },
  { id: 'dman', name: 'D-mannose 2 g daily (MERIT)', rr: 0.92, n: '1 RCT, 598', who: [], not: ['noabx'], note: 'D-mannose: 51.0% vs 55.7% had another UTI; risk difference -5% (-13% to 3%).' },
  { id: 'oral', name: 'Oral estrogen', rr: 1.08, lo: 0.88, hi: 1.33, n: '4 RCTs, 2798', who: [], not: ['post'], note: 'Oral estrogen does not prevent rUTI.' },
];
const WHO: { v: string; l: string }[] = [
  { v: 'post', l: 'Postmenopausal' }, { v: 'young', l: 'Premenopausal' }, { v: 'noabx', l: 'Avoiding antibiotics' }, { v: 'preg', l: 'Pregnant' }, { v: 'ltc', l: 'Long-term care' },
];

function ProphylaxisCompare() {
  const [who, setWho] = useState('post');
  const [base, setBase] = useState(4);
  const lx = (v: number) => 210 + ((Math.log(v) - Math.log(0.1)) / (Math.log(2) - Math.log(0.1))) * 270;
  const note = PX.find((x) => x.who.includes(who))?.note ?? PX.find((x) => x.not.includes(who))?.note;
  return (
    <Frame id="prophylaxis-compare" title="rUTI prevention compared" sub="Risk ratios against placebo or no treatment on a log scale (left of 1 = fewer UTIs). Pick who she is: options that fit turn green, options shown not to help her group turn red. The bars turn her yearly count into expected episodes." src={['fm-cochrane-cranberry', 'fm-cochrane-estrogen-uti', 'fm-merit', 'fm-altar', 'fm-aua-ruti-2025']}>
      <Chips label="She is" active={who} items={WHO} onPick={setWho} />
      <div className="mt-2 max-w-sm"><Slider label="UTIs per year without prevention" value={base} min={2} max={10} onChange={setBase} /></div>
      <div className="mt-2 overflow-x-auto">
        <svg viewBox="0 0 520 258" className="h-auto w-full min-w-[480px]" role="img" aria-label="Forest plot of prevention options">
          {[0.1, 0.25, 0.5, 1, 2].map((v) => (
            <g key={v} className="text-muted-foreground">
              <line x1={lx(v)} x2={lx(v)} y1={16} y2={232} stroke="currentColor" strokeOpacity={v === 1 ? 0.7 : 0.15} strokeDasharray={v === 1 ? undefined : '3 3'} />
              <text x={lx(v)} y={248} textAnchor="middle" fontSize={10} fill="currentColor">{v}</text>
            </g>
          ))}
          {PX.map((x, k) => {
            const y = 30 + k * 30;
            const fits = x.who.includes(who);
            const bad = x.not.includes(who);
            const col = fits ? GREEN : bad ? RED : 'currentColor';
            return (
              <g key={x.id} opacity={fits || bad ? 1 : 0.6}>
                <text x={4} y={y + 4} fontSize={10.5} fontWeight={fits || bad ? 700 : 400} fill={col}>{x.name}</text>
                <text x={4} y={y + 15} fontSize={8.5} fill="currentColor" className="text-muted-foreground">{x.n}</text>
                {x.lo !== undefined && x.hi !== undefined && <line x1={lx(x.lo)} x2={lx(x.hi)} y1={y} y2={y} stroke={col} strokeWidth={2} />}
                <rect x={lx(x.rr) - 5} y={y - 5} width={10} height={10} fill={col} />
                <text x={516} y={y + 4} fontSize={10} textAnchor="end" fill="currentColor">{x.rr.toFixed(2)}</text>
              </g>
            );
          })}
          <text x={lx(1) - 6} y={11} fontSize={9} textAnchor="end" fill={GREEN}>fewer UTIs</text>
          <text x={lx(1) + 6} y={11} fontSize={9} fill={RED}>more</text>
        </svg>
      </div>
      <div className="mt-3 space-y-1.5" aria-live="polite">
        <div className="text-sm font-medium">Expected UTIs per year from {base}</div>
        {PX.filter((x) => x.hi !== undefined && x.hi < 1).map((x) => {
          const e = F.expectedEpisodes(base, x.rr);
          return (
            <div key={x.id} className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-2 text-sm">
              <span className="truncate">{x.name}</span>
              <div className="h-3 rounded-full bg-muted"><div className="h-3 rounded-full" style={{ width: `${Math.min(100, (e / 10) * 100)}%`, background: x.who.includes(who) ? GREEN : BLUE }} /></div>
              <span className="tabular-nums">{e}</span>
            </div>
          );
        })}
      </div>
      {note && <p className="mt-2 text-sm">{note}</p>}
      <div className="mt-3 grid gap-2 md:grid-cols-2">
        <Verdict tone="info" title="Against daily antibiotics">ALTAR: methenamine hippurate 1 g twice daily gave 1.38 vs 0.89 UTIs per person-year on daily antibiotics. The 0.49 difference (90% CI 0.15-0.84) stayed inside the 1-per-year non-inferiority margin, with less resistant E. coli (56% vs 72%). Cranberry vs antibiotics: RR 1.03 (0.80-1.33).</Verdict>
        <Verdict tone="info" title="Water and antibiotic prophylaxis">Women drinking under 1.5 L/day who added water had 3 or more UTIs in a year under 10% of the time vs 88% (AUA Statement 16). Antibiotic prophylaxis: continuous low dose generally no longer than 12 months, or a single postcoital dose.</Verdict>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">The estrogen ratios come from single small trials: read them as direction, not exact size.</p>
    </Frame>
  );
}

/* ═════════════════════════ 7. GSM therapy picker */

interface Gsm { id: F.Regimen | 'moist' | 'laser'; name: string; form: string; dose: string; aua: string; hormone: boolean; urinary: boolean; caution: string; src: string[] }
const GSM: Gsm[] = [
  { id: 'e2-insert', name: 'Estradiol vaginal insert', form: '4 or 10 mcg insert or tablet', dose: 'One daily for 2 weeks, then one twice weekly', aua: 'Strong, C', hormone: true, urinary: true, caution: 'No endometrial surveillance is needed for vaginal estrogen alone.', src: ['fm-aua-gsm-2025'] },
  { id: 'e2-cream', name: 'Estradiol 0.01% cream', form: '0.1 mg/g with applicator', dose: '0.5-1 g daily for 2 weeks, then 0.5-1 g 1-3 times weekly', aua: 'Strong, C', hormone: true, urinary: true, caution: 'Dose set by applicator volume; maintenance 1-3 times weekly.', src: ['fm-aua-gsm-2025'] },
  { id: 'ce-cream', name: 'Conjugated estrogens cream', form: '0.625 mg/g', dose: '0.5-1 g daily for 2 weeks, then 0.5 g 1-3 times weekly', aua: 'Strong, C', hormone: true, urinary: true, caution: 'Same principle as estradiol cream.', src: ['fm-aua-gsm-2025'] },
  { id: 'e2-ring', name: 'Estradiol ring', form: '2 mg core, about 7.5 mcg/day', dose: 'One ring, replaced every 90 days', aua: 'Strong, C', hormone: true, urinary: true, caution: 'No applicator or weekly routine; the 2/2026 label has no boxed warning.', src: ['fm-aua-gsm-2025', 'fm-lbl-estring'] },
  { id: 'dhea', name: 'Prasterone (vaginal DHEA)', form: '6.5 mg insert', dose: 'One insert nightly at bedtime', aua: 'Moderate, C', hormone: true, urinary: false, caution: 'Labelled for dyspareunia; not studied after breast cancer; vaginal discharge is common.', src: ['fm-aua-gsm-2025', 'fm-lbl-intrarosa'] },
  { id: 'ospemifene', name: 'Ospemifene (oral SERM)', form: '60 mg tablet', dose: 'One daily with food', aua: 'Conditional, C (dryness)', hormone: true, urinary: false, caution: 'Boxed warning: endometrial cancer and stroke/VTE. Contraindicated with current or past DVT/PE; avoid with known or suspected breast cancer.', src: ['fm-aua-gsm-2025', 'fm-lbl-osphena'] },
  { id: 'moist', name: 'Moisturisers and lubricants', form: 'Non-hormonal', dose: 'Moisturiser regularly; lubricant with intercourse', aua: 'Moderate, C', hormone: false, urinary: false, caution: 'Help dryness and dyspareunia; they do not prevent urinary symptoms or UTI.', src: ['fm-aua-gsm-2025'] },
  { id: 'laser', name: 'CO2 / Er:YAG laser, radiofrequency', form: 'Energy device', dose: 'Not recommended outside trials', aua: 'Not supported (Moderate, C)', hormone: false, urinary: false, caution: 'Experimental; no FDA approval for GSM or vaginal rejuvenation.', src: ['fm-aua-gsm-2025'] },
];

function GsmPicker() {
  const [goal, setGoal] = useState<'genital' | 'urinary' | 'both'>('both');
  const [noHormone, setNoHormone] = useState(false);
  const [breast, setBreast] = useState(false);
  const [vte, setVte] = useState(false);
  const [lowFreq, setLowFreq] = useState(false);
  const [sel, setSel] = useState<string>('e2-insert');
  const ranked = useMemo(() => GSM.map((g) => {
    let score = 0;
    const why: string[] = [];
    if (g.id === 'laser') { score = -10; why.push('The guideline does not support energy devices.'); }
    if (goal !== 'genital' && g.urinary) { score += 3; why.push('Vaginal estrogen is the option with urinary evidence (Moderate, B for rUTI; may be offered with OAB).'); }
    if (goal !== 'genital' && !g.urinary && g.id !== 'laser') { score -= 2; why.push('No urinary or rUTI evidence.'); }
    if (goal !== 'urinary' && g.id !== 'laser') score += 1;
    if (g.id === 'e2-insert' || g.id === 'e2-cream' || g.id === 'ce-cream' || g.id === 'e2-ring') score += 1;
    if (noHormone && g.hormone) { score -= 4; why.push('She prefers to avoid hormones.'); }
    if (noHormone && g.id === 'moist') { score += 4; why.push('Non-hormonal first step.'); }
    if (breast && g.id === 'ospemifene') { score -= 6; why.push('Label: do not use with known or suspected breast cancer.'); }
    if (breast && g.id === 'dhea') { score -= 2; why.push('Not studied after breast cancer.'); }
    if (breast && g.urinary) why.push('After breast cancer: may be used after shared decision with her oncologist (Expert Opinion).');
    if (vte && g.id === 'ospemifene') { score -= 6; why.push('Contraindicated after DVT or PE.'); }
    if (lowFreq && g.id === 'e2-ring') { score += 2; why.push('One ring every 3 months.'); }
    return { g, score, why };
  }).sort((a, b) => b.score - a.score), [goal, noHormone, breast, vte, lowFreq]);
  const cur = GSM.find((g) => g.id === sel) ?? ranked[0].g;
  const regs: string[] = ['e2-insert', 'e2-cream', 'ce-cream', 'e2-ring', 'dhea', 'ospemifene'];
  const reg = regs.includes(cur.id) ? (cur.id as F.Regimen) : null;
  const days = reg ? F.doseDays(reg, 42) : [];
  const nDose = reg ? F.doseCount(reg, 42) : 0;
  return (
    <Frame id="gsm-picker" title="GSM therapy picker" sub="Set her goal and constraints. Options re-rank with the reason for each move; tap one to see its six-week dose calendar." src={['fm-aua-gsm-2025', 'fm-portman-2014', 'fm-lbl-estring', 'fm-lbl-intrarosa', 'fm-lbl-osphena', 'fm-fda-ht-2025']}>
      <Segmented label="What bothers her most" value={goal} onChange={setGoal} options={[{ v: 'genital', l: 'Dryness, painful sex' }, { v: 'urinary', l: 'Urgency, recurrent UTI' }, { v: 'both', l: 'Both' }]} />
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <Toggle label="Prefers no hormones" on={noHormone} onChange={setNoHormone} />
        <Toggle label="History of breast cancer" on={breast} onChange={setBreast} />
        <Toggle label="Past DVT or PE" on={vte} onChange={setVte} />
        <Toggle label="Wants the least frequent dosing" on={lowFreq} onChange={setLowFreq} />
      </div>
      <ol className="mt-3 space-y-1.5" aria-live="polite">
        {ranked.map(({ g, score, why }, k) => (
          <li key={g.id}>
            <button type="button" onClick={() => setSel(g.id)} aria-pressed={sel === g.id} className={cn('w-full rounded-xl border p-2 text-left text-sm transition hover:border-primary', k === 0 && 'border-emerald-500 bg-emerald-500/5', sel === g.id && 'ring-2 ring-primary', score < -3 && 'opacity-60')}>
              <div className="flex flex-wrap items-baseline justify-between gap-2"><span className="font-semibold">{k + 1}. {g.name}</span><span className="text-xs text-muted-foreground">AUA {g.aua}</span></div>
              <div className="text-xs text-muted-foreground">{g.form} · {g.dose}</div>
              {why.length > 0 && <div className="mt-0.5 text-xs">{why.join(' ')}</div>}
            </button>
          </li>
        ))}
      </ol>
      <div className="mt-3 rounded-xl border p-3">
        <div className="font-semibold">{cur.name}</div>
        <div className="text-sm">{cur.dose}. {cur.caution}</div>
        {reg && (
          <div className="mt-2">
            <div className="mb-1 text-xs text-muted-foreground">First 6 weeks: {nDose} dose{nDose === 1 ? '' : 's'}</div>
            <div className="grid grid-cols-7 gap-1" role="img" aria-label={`Dose calendar, ${nDose} doses in 42 days`}>
              {days.map((on, d) => <div key={d} className={cn('flex h-6 items-center justify-center rounded text-[10px] tabular-nums', on ? 'bg-pink-500/80 text-white' : 'bg-muted text-muted-foreground')}>{d + 1}</div>)}
            </div>
          </div>
        )}
        <Cite ids={cur.src} className="mt-2" />
      </div>
      <div className="mt-3">
        <Verdict tone="info" title="Boxed warnings changed (FDA 2025-2026)">In November 2025 the FDA asked makers of menopausal hormone therapy to remove the cardiovascular, breast cancer and dementia statements from the boxed warning; the endometrial cancer box stays for systemic estrogen alone. The first relabelled products (February 2026) include a vaginal estrogen.</Verdict>
      </div>
    </Frame>
  );
}

/* ═════════════════════════ 8. OAB vs IC/BPS vs other */

interface Feat { id: string; l: string; w: [number, number, number]; why: string }
const FEATS: Feat[] = [
  { id: 'fillpain', l: 'Pain or pressure builds as the bladder fills', w: [0, 3, 0], why: 'Pain perceived to be related to the bladder is the core of IC/BPS.' },
  { id: 'relief', l: 'Voiding relieves the pain', w: [0, 2, 0], why: 'Relief on emptying points to a bladder source of pain.' },
  { id: 'fear', l: 'Urge is a fear of leaking, not pain', w: [3, 0, 0], why: 'OAB urgency is a sudden, compelling desire to void that is difficult to defer.' },
  { id: 'uui', l: 'Urgency incontinence episodes', w: [3, 0, 0], why: 'Leakage with urgency belongs to OAB.' },
  { id: 'six', l: 'Over 6 weeks, cultures negative', w: [1, 1, 0], why: 'Both are diagnosed after infection is excluded; AUA IC/BPS requires more than 6 weeks.' },
  { id: 'diet', l: 'Flares with coffee, citrus or other triggers', w: [0, 1, 0], why: 'Trigger foods are a typical IC/BPS self-care target.' },
  { id: 'small', l: 'Diary: small volumes all day', w: [1, 1, 0], why: 'Low functional capacity occurs in both; the reason for voiding separates them.' },
  { id: 'dysp', l: 'Pain with intercourse', w: [0, 1, 2], why: 'Dyspareunia also points to GSM, vulvodynia or pelvic floor myofascial pain.' },
  { id: 'dry', l: 'Postmenopausal vaginal dryness', w: [0, 0, 3], why: 'GSM causes urgency, dysuria and dyspareunia: treat it and reassess.' },
  { id: 'tender', l: 'Tender levator muscles on exam', w: [0, 1, 2], why: 'Myofascial pain: manual physical therapy (AUA Standard, A).' },
  { id: 'cyclic', l: 'Pain cycles with menses', w: [0, 0, 2], why: 'Cyclic pain raises endometriosis.' },
  { id: 'culture', l: 'Positive culture with each episode', w: [0, 0, 4], why: 'Culture-proven episodes mean recurrent UTI, not IC/BPS or OAB.' },
];
const OB_PRESETS: Record<string, string[]> = { bps: ['fillpain', 'relief', 'six', 'diet', 'small'], oab: ['fear', 'uui', 'six', 'small'], gsm: ['dry', 'dysp', 'small'], myo: ['tender', 'dysp', 'six'] };

function OabVsBps() {
  const [on, setOn] = useState<string[]>(OB_PRESETS.bps);
  const [heme, setHeme] = useState(false);
  const score = [0, 0, 0];
  for (const f of FEATS) if (on.includes(f.id)) f.w.forEach((w, k) => { score[k] += w; });
  const max = Math.max(1, ...score);
  const names = ['Overactive bladder', 'IC / bladder pain syndrome', 'Another diagnosis first'];
  const cols = [BLUE, PINK, AMBER];
  const best = score.indexOf(Math.max(...score));
  const next = [
    'Behavioural therapy, then drugs or procedures by shared decision (AUA/SUFU OAB 2024).',
    'Baseline pain and voiding scores, multimodal pain care, manual PT if tender, and the IC/BPS pathway; cystoscopy if Hunner lesions are suspected.',
    'Treat the mimic first (culture-proven rUTI, GSM, myofascial pain, endometriosis), then reassess the bladder.',
  ];
  return (
    <Frame id="oab-vs-bps" title="OAB, IC/BPS or something else?" sub="Tick what she reports. Each feature adds teaching weight to the diagnoses it supports, and the reasons stay visible. The weights are for learning, not a validated score." src={['fm-aua-icbps-2022', 'fm-essic-2008', 'fm-haylen-2010', 'fm-aua-gsm-2025']}>
      <Chips label="Example" items={[{ v: 'bps', l: 'Classic BPS' }, { v: 'oab', l: 'Classic OAB' }, { v: 'gsm', l: 'GSM mimic' }, { v: 'myo', l: 'Myofascial' }]} onPick={(v) => { setOn(OB_PRESETS[v]); setHeme(false); }} />
      <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
        {FEATS.map((f) => (
          <label key={f.id} className={cn('flex cursor-pointer items-start gap-2 rounded-lg border p-2 text-sm', on.includes(f.id) && 'border-primary bg-primary/5')}>
            <input type="checkbox" className="mt-0.5" checked={on.includes(f.id)} onChange={(e) => setOn((o) => (e.target.checked ? [...o, f.id] : o.filter((x) => x !== f.id)))} />
            <span>{f.l}</span>
          </label>
        ))}
        <label className={cn('flex cursor-pointer items-start gap-2 rounded-lg border p-2 text-sm', heme && 'border-rose-500 bg-rose-500/5')}>
          <input type="checkbox" className="mt-0.5" checked={heme} onChange={(e) => setHeme(e.target.checked)} />
          <span>Microscopic or visible hematuria</span>
        </label>
      </div>
      <div className="mt-3 space-y-2" aria-live="polite">
        {score.map((s, k) => (
          <div key={names[k]}>
            <div className="flex justify-between text-sm"><span className={cn(k === best && s > 0 && 'font-semibold')}>{names[k]}</span><span className="tabular-nums">{s}</span></div>
            <div className="h-3 rounded-full bg-muted"><div className="h-3 rounded-full transition-all" style={{ width: `${(s / max) * 100}%`, background: cols[k] }} /></div>
          </div>
        ))}
      </div>
      <div className="mt-3">
        {heme ? (
          <Verdict tone="stop" title="Hematuria: evaluate before labelling">Neither OAB nor IC/BPS explains blood in the urine. Confirm on microscopy and evaluate it before attributing symptoms to a functional diagnosis.</Verdict>
        ) : (
          <Verdict tone={best === 2 && score[2] > 0 ? 'warn' : 'info'} title={score[best] > 0 ? `Leaning: ${names[best]}` : 'Not enough features yet'}>
            {FEATS.filter((f) => on.includes(f.id) && f.w[best] > 0).map((f) => <div key={f.id}>• {f.why}</div>)}
            {score[best] > 0 && <div className="mt-1 font-medium">Next: {next[best]}</div>}
          </Verdict>
        )}
      </div>
    </Frame>
  );
}

/* ═════════════════════════ 9. IC/BPS pathway (AUA 2022) */

const BPS: Record<string, TreeNode> = {
  start: {
    q: 'Does she meet the definition: pain, pressure or discomfort perceived to be related to the bladder, with lower urinary tract symptoms, for more than 6 weeks, without infection or another identifiable cause?',
    options: [
      { label: 'Yes, and cultures are negative', next: 'base' },
      { label: 'Positive culture with each flare', result: { tone: 'warn', title: 'Recurrent UTI, not IC/BPS', body: 'Use the rUTI pathway. Statement 23 warns against long-term oral antibiotics for IC/BPS, so prove infection before treating it.', src: ['fm-aua-icbps-2022', 'fm-aua-ruti-2025'] } },
      { label: 'Hematuria or a smoking history', result: { tone: 'stop', title: 'Exclude other disease first', body: 'Statement 1 requires excluding disorders that could cause the symptoms. Hematuria needs its own evaluation, including cystoscopy, before the IC/BPS label.', src: ['fm-aua-icbps-2022'] } },
    ],
  },
  base: {
    q: 'Baseline recorded (voiding diary, pain score, a symptom index such as ICSI/ICPI or GUPI)? Any reason to suspect Hunner lesions?',
    help: 'Statement 2: baseline voiding and pain levels. Statement 4: cystoscopy when Hunner lesions are suspected; they are more likely after age 50.',
    options: [
      { label: 'Hunner lesions suspected', next: 'hunner' },
      { label: 'No: uncomplicated presentation', next: 'tx' },
    ],
  },
  hunner: {
    q: 'Cystoscopy shows Hunner lesions. What now?',
    options: [
      { label: 'Treat the lesions', result: { tone: 'ok', title: 'Fulguration and/or triamcinolone injection (Statement 19)', body: 'Fulgurate with laser or electrocautery and/or inject triamcinolone. If lesions persist despite this, oral cyclosporine A may be offered (Statement 16, Option, C). Hunner lesions are the exception to starting non-surgically.', src: ['fm-aua-icbps-2022'] } },
      { label: 'Long-term oral steroids instead', result: { tone: 'stop', title: 'Should not be offered', body: 'Statement 26: long-term systemic glucocorticoids should not be offered.', src: ['fm-aua-icbps-2022'] } },
    ],
  },
  tx: {
    q: 'The 2022 amendment removed treatment tiers. Where do you start?',
    help: 'Statement 5: shared decision, usually non-surgical first, no linear algorithm. Statement 7: multimodal pain management from the start.',
    options: [
      { label: 'Self-care, stress management, trigger diet', result: { tone: 'ok', title: 'Behavioural foundation (Statements 9-11)', body: 'Explain that no single treatment works for most patients and combinations are common. Adjust fluids, avoid irritants (coffee, citrus), use an elimination diet, heat or cold, bladder training and stress coping. Reassess and stop what does not help (Statement 6).', src: ['fm-aua-icbps-2022'] } },
      { label: 'Her pelvic floor is tender', result: { tone: 'ok', title: 'Manual (myofascial) physical therapy (Statement 12, Standard, A)', body: 'Offer manual PT from trained therapists and avoid Kegel-type strengthening, which can worsen symptoms. In the RCT 59% responded vs 26% with general massage.', src: ['fm-aua-icbps-2022', 'fm-fitzgerald-2012'] } },
      { label: 'An oral drug', next: 'oral' },
      { label: 'A bladder instillation', result: { tone: 'ok', title: 'Intravesical options (Statement 17)', body: 'DMSO (C), heparin (C) or lidocaine (B). Short-duration, low-pressure hydrodistension under anaesthesia may be considered (Statement 18); high-pressure, long-duration distension should not (Statement 25). No BCG outside trials (Statement 24).', src: ['fm-aua-icbps-2022'] } },
      { label: 'Nothing has helped', result: { tone: 'warn', title: 'Reconsider, then escalate', body: 'Statement 8: if several treatments fail, reconsider the diagnosis. Then intradetrusor onabotulinumtoxinA (Statement 20; she must accept possible self-catheterisation), a neuromodulation trial (Statement 21), and, for carefully selected patients after everything else, major surgery such as substitution cystoplasty or diversion (Statement 22).', src: ['fm-aua-icbps-2022'] } },
    ],
  },
  oral: {
    q: 'Which oral option?',
    options: [
      { label: 'Amitriptyline', result: { tone: 'ok', title: 'Amitriptyline (Option, B)', body: 'Start 10-25 mg at night and titrate toward 75-100 mg as tolerated. In the multicentre RCT overall response was 55% vs 45% (not significant) but 66% vs 47% in those reaching at least 50 mg. Sedation limits it.', src: ['fm-aua-icbps-2022', 'fm-foster-2010'] } },
      { label: 'Cimetidine or hydroxyzine', result: { tone: 'ok', title: 'Cimetidine (B) or hydroxyzine (C)', body: 'Cimetidine 400 mg twice daily beat placebo in a small RCT (watch drug interactions). Hydroxyzine titrated from 10 to 50 mg daily in the RCT; side effects were generally mild.', src: ['fm-aua-icbps-2022'] } },
      { label: 'Pentosan polysulfate', result: { tone: 'warn', title: 'PPS (Option, B) with an eye warning', body: 'Statement 15: counsel about macular damage. Label: 100 mg three times daily on an empty stomach; baseline retinal exam with OCT and autofluorescence within 6 months of starting, then periodic exams; reassess at 3 months; benefit is unknown if pain has not improved by 6 months.', src: ['fm-aua-icbps-2022', 'fm-lbl-elmiron', 'fm-pps-macula'] } },
      { label: 'Long-term antibiotics', result: { tone: 'stop', title: 'Should not be offered (Statement 23, Standard, B)', body: 'Without documented infection, long-term oral antibiotics add harm and no benefit.', src: ['fm-aua-icbps-2022'] } },
    ],
  },
};

function BpsPathway() {
  return <Tree id="bps-pathway" title="IC/BPS pathway" sub="AUA guideline (2011, amended 2014 and 2022): definition, baseline, the Hunner branch, options without tiers, and what should not be offered." src={['fm-aua-icbps-2022']} start="start" nodes={BPS} />;
}

/* ═════════════════════════ 10. Flare diary: IC/BPS vs OAB */

function DiaryPanel({ title, d, color, label }: { title: string; d: { voids: F.DiaryVoid[]; trace: F.DiaryPoint[] }; color: string; label: string }) {
  const st = F.diaryStats(d.voids);
  const pts: [number, number][] = d.trace.map((q) => [q.t, q.score * 30]);
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2"><span className="font-semibold" style={{ color }}>{title}</span><span className="text-xs text-muted-foreground">{st.n} voids · mean {st.mean} mL · max {st.max} mL{st.leaks ? ` · ${st.leaks} leaks` : ''}</span></div>
      <Plot w={360} h={180} x={[0, 16]} y={[0, 300]} xTicks={[0, 4, 8, 12, 16]} yTicks={[0, 100, 200, 300]} xLabel="hours awake" yLabel="voided mL" title={`${title} synthetic diary`}>
        {(sx, sy) => (
          <g>
            <path d={pathOf(pts, sx, sy)} fill="none" stroke={color} strokeWidth={1.4} strokeOpacity={0.85} strokeDasharray="4 2" />
            {d.voids.map((v, k) => (
              <g key={k}>
                <rect x={sx(v.t) - 3} y={sy(Math.min(300, v.vol))} width={6} height={Math.max(0, sy(0) - sy(Math.min(300, v.vol)))} fill={color} opacity={0.8} rx={1} />
                {v.leak && <circle cx={sx(v.t)} cy={sy(Math.min(300, v.vol)) - 7} r={3.5} fill={RED} />}
              </g>
            ))}
            <text x={sx(16)} y={sy(300) + 10} fontSize={9} textAnchor="end" fill={color}>{label} 0-10 (dashed)</text>
          </g>
        )}
      </Plot>
    </div>
  );
}

function FlareDiary() {
  const [painVol, setPainVol] = useState(120);
  const [flare, setFlare] = useState(false);
  const [sev, setSev] = useState(6);
  const [rate, setRate] = useState(60);
  const bps = useMemo(() => F.bpsDiary(painVol, rate, 16, flare), [painVol, rate, flare]);
  const oab = useMemo(() => F.oabDiary(sev, rate, 16), [sev, rate]);
  const sb = F.diaryStats(bps.voids);
  const so = F.diaryStats(oab.voids);
  return (
    <Frame id="flare-diary" title="Two diaries, two mechanisms" sub="Synthetic 16-hour diaries with the same urine production. In IC/BPS pain climbs with filling and resets after each void, so volumes are small and regular. In OAB urgency arrives in waves at variable volumes and may end in a leak (red dot)." src={['fm-aua-icbps-2022', 'fm-essic-2008', 'fm-haylen-2010']}>
      <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        <Slider label="IC/BPS: volume at which pain forces a void" value={painVol} min={60} max={300} step={10} unit=" mL" onChange={setPainVol} accent={PINK} />
        <Slider label="OAB: urgency severity" value={sev} min={0} max={10} onChange={setSev} accent={BLUE} />
        <Slider label="Urine production" value={rate} min={40} max={120} step={10} unit=" mL/h" onChange={setRate} />
        <Toggle label="IC/BPS flare (coffee, stress, intercourse)" on={flare} onChange={setFlare} hint="Lowers her pain threshold by 40%" />
      </div>
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <DiaryPanel title="IC/BPS" d={bps} color={PINK} label="pain" />
        <DiaryPanel title="OAB" d={oab} color={BLUE} label="urgency" />
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-live="polite">
        <Stat label="IC/BPS voids / 16 h" value={sb.n} tone={PINK} />
        <Stat label="IC/BPS mean volume" value={`${sb.mean} mL`} tone={PINK} />
        <Stat label="OAB voids / 16 h" value={so.n} tone={BLUE} />
        <Stat label="OAB leaks" value={so.leaks} tone={so.leaks ? RED : undefined} />
      </div>
      <div className="mt-3">
        <Verdict tone="info" title="What the diary teaches">Frequency and small volumes do not separate the two. Ask why she goes: rising pain relieved by emptying (IC/BPS) or a sudden fear of leaking (OAB). A flare shrinks the IC/BPS volumes{flare ? ` (now ${sb.mean} mL)` : ''}. A baseline diary also measures later treatment effect (AUA Statement 2).</Verdict>
      </div>
    </Frame>
  );
}

/* ═════════════════════════ 11. PPS cumulative dose and eye screening (extra) */

function PpsDose() {
  const [mg, setMg] = useState(300);
  const [yrs, setYrs] = useState(6);
  const g = F.ppsGrams(mg, yrs);
  const to500 = F.ppsYearsTo(500, mg);
  const to1500 = F.ppsYearsTo(1500, mg);
  const tone = g >= 1500 ? 'stop' : g >= 500 ? 'warn' : 'info';
  return (
    <Frame id="fm-pps-dose" title="Pentosan polysulfate: cumulative dose and the retina" sub="Grams build up quietly at 300 mg a day. A screening cohort found maculopathy in 20% of exposed patients, concentrated at high cumulative dose." src={['fm-lbl-elmiron', 'fm-pps-macula', 'fm-aua-icbps-2022']}>
      <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        <Slider label="Daily dose" value={mg} min={100} max={300} step={100} unit=" mg" onChange={setMg} hint="Label: 100 mg three times daily" />
        <Slider label="Years on treatment" value={yrs} min={0} max={20} step={0.5} unit=" y" onChange={setYrs} />
      </div>
      <Plot w={360} h={160} x={[0, 20]} y={[0, 2400]} xTicks={[0, 5, 10, 15, 20]} yTicks={[0, 500, 1500]} xLabel="years" yLabel="cumulative g" title="Cumulative PPS dose">
        {(sx, sy) => (
          <g>
            <rect x={sx(0)} y={sy(2400)} width={sx(20) - sx(0)} height={sy(1500) - sy(2400)} fill={RED} opacity={0.08} />
            <rect x={sx(0)} y={sy(1500)} width={sx(20) - sx(0)} height={sy(500) - sy(1500)} fill={AMBER} opacity={0.08} />
            <path d={pathOf([[0, 0], [20, F.ppsGrams(mg, 20)]], sx, sy)} stroke={PINK} strokeWidth={2} fill="none" />
            <circle cx={sx(yrs)} cy={sy(Math.min(2400, g))} r={5} fill={PINK} />
            <text x={sx(19.5)} y={sy(1500) - 4} fontSize={9} textAnchor="end" fill={RED}>above 1500 g: significant risk</text>
            <text x={sx(19.5)} y={sy(500) - 4} fontSize={9} textAnchor="end" fill={AMBER}>near 500 g: annual imaging</text>
          </g>
        )}
      </Plot>
      <div className="mt-2 grid gap-2 sm:grid-cols-3" aria-live="polite">
        <Stat label="Cumulative dose" value={`${g} g`} tone={g >= 1500 ? RED : g >= 500 ? AMBER : undefined} />
        <Stat label="Years to 500 g" value={to500} />
        <Stat label="Years to 1500 g" value={to1500} />
      </div>
      <div className="mt-3">
        <Verdict tone={tone} title="Eye plan">Within 6 months of starting: retinal exam with OCT and autofluorescence (label), then periodic exams; the screening study advises annual imaging as the dose approaches 500 g. Counsel every patient about macular damage before starting (AUA Statement 15), and stop if pain has not improved by 6 months.</Verdict>
      </div>
    </Frame>
  );
}

export const TOOLS_FEMALE: Record<string, () => ReactElement> = {
  'popq-builder': () => <PopqBuilder />,
  'delancey-levels': () => <DelanceyLevels />,
  'pessary-fit': () => <PessaryFit />,
  'ruti-pathway': () => <RutiPathway />,
  'fm-ruti-timeline': () => <RutiTimeline />,
  'prophylaxis-compare': () => <ProphylaxisCompare />,
  'gsm-picker': () => <GsmPicker />,
  'oab-vs-bps': () => <OabVsBps />,
  'bps-pathway': () => <BpsPathway />,
  'flare-diary': () => <FlareDiary />,
  'fm-pps-dose': () => <PpsDose />,
};
