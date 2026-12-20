import type { Pillar, Topic } from './types';
import { DOMAINS } from './all';

export const PILLARS: Record<Pillar, { name: string; blurb: string; hue: number }> = {
  foundations: { name: 'Foundations', blurb: 'Micturition control, LUTS language, urine clues', hue: 200 },
  tests: { name: 'Testing', blurb: 'Uroflowmetry, residual and diary, urodynamics', hue: 175 },
  incontinence: { name: 'Incontinence', blurb: 'Stress, overactive bladder, older adults', hue: 262 },
  men: { name: 'Men', blurb: 'BPH work-up and treatment, retention, after prostatectomy', hue: 215 },
  women: { name: 'Women', blurb: 'Prolapse and the postpartum pelvic floor, GSM and recurrent UTI, bladder pain', hue: 330 },
  neuro: { name: 'Neurogenic bladder', blurb: 'Lesion patterns, upper tract protection, autonomic dysreflexia', hue: 30 },
  children: { name: 'Children', blurb: 'Enuresis, bladder and bowel dysfunction, valves, spina bifida, reflux', hue: 140 },
};

export const PILLAR_ORDER: Pillar[] = ['foundations', 'tests', 'incontinence', 'men', 'women', 'neuro', 'children'];

/** Topics in teaching order: grouped by pillar, domain order within a pillar. */
export const TOPICS: Topic[] = PILLAR_ORDER.flatMap((p) => DOMAINS.flatMap((d) => d.topics).filter((t) => t.pillar === p));
export const TOPIC: Record<string, Topic> = Object.fromEntries(TOPICS.map((t) => [t.id, t]));
