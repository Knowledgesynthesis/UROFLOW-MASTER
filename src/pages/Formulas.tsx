import { useEffect } from 'react';
import { Cite } from '@/components/ui/Cite';
import { TOOLS } from '@/components/tools';
import { useProgress } from '@/store/progress';

interface F { name: string; formula: string; example: string; note?: string }
const GROUPS: { title: string; src: string[]; items: F[] }[] = [
  { title: 'Flow and residual', src: ['uf-ics-gup2016', 'uf-bih', 'ud-abrams1999'], items: [
    { name: 'Average flow rate', formula: 'Qave (mL/s) = voided volume / flow time', example: '300 mL over a 30 s flow time: 10 mL/s', note: 'Flow time excludes pauses; voiding time includes them.' },
    { name: 'Bladder volume (ellipsoid)', formula: 'V (mL) = length x width x height (cm) x 0.52', example: '10 x 8 x 6 cm: 250 mL', note: 'Bladder shape changes the best coefficient; scanners err more at low volumes and with ascites, cysts or pregnancy.' },
    { name: 'Bladder voiding efficiency', formula: 'BVE (%) = voided volume / (voided volume + PVR) x 100', example: '200 mL voided, PVR 100 mL: 67%' },
  ] },
  { title: 'Bladder diary', src: ['uf-ics-noct2019', 'uf-weiss1999'], items: [
    { name: 'Global polyuria', formula: '24-h voided volume > 40 mL/kg', example: '70 kg: more than 2800 mL in 24 h' },
    { name: 'Nocturnal polyuria index', formula: 'NPi = nocturnal urine volume / 24-h volume', example: 'NUV 1100 mL, 24-h volume 2400 mL: 46%', note: 'Above 33% over 65 years, above 20% in younger adults. NUV includes the first morning void.' },
    { name: 'Nocturia index', formula: 'Ni = nocturnal urine volume / maximum voided volume', example: 'NUV 900 mL, MVV 300 mL: Ni 3.0, so 2 night voids are predicted (Ni - 1)' },
    { name: 'Nocturnal bladder capacity index', formula: 'NBCi = actual night voids - predicted night voids (Ni - 1, rounded up)', example: '3 voids, Ni 2.5 (2 predicted): NBCi 1, so the bladder empties at night before it is full' },
  ] },
  { title: 'Urodynamics', src: ['ud-abrams1999', 'ud-ics-male2019', 'ud-sg2018', 'ud-gup2016'], items: [
    { name: 'Detrusor pressure', formula: 'Pdet = Pves - Pabd', example: 'Pves 45, Pabd 30 cmH2O: Pdet 15 cmH2O', note: 'A negative Pdet points to an artifact such as a rectal contraction.' },
    { name: 'BOO index (men)', formula: 'BOOI = PdetQmax - 2 x Qmax', example: 'PdetQmax 70 cmH2O at Qmax 8 mL/s: 54, obstructed', note: 'Above 40 obstructed, 20-40 equivocal, below 20 unobstructed.' },
    { name: 'Contractility index (men)', formula: 'BCI = PdetQmax + 5 x Qmax', example: 'PdetQmax 70 at Qmax 8: 110, normal', note: 'Above 150 strong, 100-150 normal, below 100 weak.' },
    { name: 'Female BOO index', formula: 'BOOIf = PdetQmax - 2.2 x Qmax (Solomon-Greenwell)', example: 'PdetQmax 45 at Qmax 10: 23, so BOO is almost certain', note: 'Above 18: over 90% probability; above 5: about 50%; below 0: under 10%.' },
    { name: 'Compliance', formula: 'C (mL/cmH2O) = change in volume / change in Pdet', example: 'Filling 300 mL while Pdet rises from 5 to 25 cmH2O: 15 mL/cmH2O', note: 'Measure over the filling phase without detrusor contractions; a detrusor leak point above 40 cmH2O threatens the upper tracts.' },
  ] },
  { title: 'Children', src: ['pd-iccs-2016', 'pd-iccs-enuresis-2020'], items: [
    { name: 'Expected bladder capacity', formula: 'EBC (mL) = 30 x (age in years + 1), ages 4-12', example: '7 years: 240 mL' },
    { name: 'Nocturnal polyuria (enuresis)', formula: 'night urine (wet-diaper weight + first morning void) > 130% of EBC', example: '7 years: more than 312 mL' },
    { name: 'Small voided volume', formula: 'maximum voided volume < 65% of EBC', example: '7 years: under 156 mL' },
  ] },
  { title: 'Prostate', src: ['ml-eau-dx', 'ml-lbl-fin'], items: [
    { name: 'Prostate volume', formula: 'V (mL) = length x width x height (cm) x pi/6 (0.52)', example: '4 x 5 x 4.5 cm: 47 mL', note: '1 mL of prostate weighs about 1 g.' },
    { name: 'PSA density', formula: 'PSAD = PSA (ng/mL) / prostate volume (mL)', example: 'PSA 3.0, volume 47 mL: 0.064' },
    { name: 'PSA on a 5-ARI', formula: 'compare against 2 x measured PSA after 6 months or more of treatment', example: 'PSA 1.4 on finasteride for a year reads as about 2.8' },
  ] },
];

const CALCS: string[] = ['ics-nomogram', 'compliance-calc', 'diary-analyzer', 'pvr-scanner', 'ebc-calc', 'prostate-volume'];

export default function Formulas() {
  const visit = useProgress((s) => s.visit);
  useEffect(() => visit('formulas'), [visit]);
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Formulas</h1>
        <p className="mt-1 text-muted-foreground">The bedside formulas, each with a worked example. Calculators sit at the bottom.</p>
      </div>
      {GROUPS.map((g) => (
        <section key={g.title}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">{g.title}</h2><Cite ids={g.src} /></div>
          <div className="overflow-hidden rounded-2xl border">
            {g.items.map((f) => (
              <div key={f.name} className="grid gap-1 border-b p-3 last:border-b-0 sm:grid-cols-[11rem_1fr]">
                <div className="text-sm font-semibold">{f.name}</div>
                <div className="space-y-0.5 text-sm">
                  <code className="block rounded bg-muted px-2 py-1 font-mono text-[13px]">{f.formula}</code>
                  <div className="text-muted-foreground">e.g. {f.example}</div>
                  {f.note && <div className="text-xs text-muted-foreground">{f.note}</div>}
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Calculators</h2>
        {CALCS.map((k) => <div key={k}>{TOOLS[k]?.()}</div>)}
      </section>
    </div>
  );
}
