# UroFlow Master

Interactive course on the lower urinary tract for students, residents and clinicians: micturition control, LUTS terminology, urinalysis and hematuria, uroflowmetry, residual and bladder diary, urodynamics, stress incontinence, overactive bladder, incontinence in older adults, BPH and retention, incontinence after prostate treatment, prolapse and the postpartum pelvic floor, GSM and recurrent UTI, bladder pain syndrome, neurogenic bladder, and children's enuresis, bladder and bowel dysfunction, valves, spina bifida and reflux.

- 22 topics in 7 pillars, each with definitions, facts with sources, traps, and interactive tools: a uroflow curve generator, multichannel urodynamic tracings, the ICS pressure-flow nomogram, a bladder diary analyzer, a POP-Q builder with a moving sagittal figure, a neural lesion mapper, VUR grade drawings, pathway walkers and calculators.
- Cases with branching steps, board-style questions, flashcards, a formulas page and a sources page listing what could not be confirmed in full text.
- Every fact cites its source; values were checked in December 2026 against AUA/SUFU, EAU, ICS, ICCS, IUGA, AAP, NICE, ACOG/AUGS, Cochrane and FDA labels.
- Works offline as an installable app; progress is stored in the browser only.

## Develop

```bash
npm ci
npm run dev      # local server
npm run build    # type-check, content and formula checks, production build
```

`npm run check` validates sources, topics, tools, questions, cases and the hand-worked formula self-tests; the build fails on any error.

## Structure

- `src/content/domains/*.ts`: content per subject area (sources, topics, questions, flashcards, cases, items not confirmed in full text)
- `src/components/tools/*.tsx`: interactive tools, keyed by topic
- `src/lib/clinical/*.ts`: pure formulas and curve generators with self-tests
