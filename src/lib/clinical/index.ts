import type { SelfTest } from './types';
import { TESTS as physio } from './physio';
import { TESTS as flow } from './flow';
import { TESTS as urodyn } from './urodyn';
import { TESTS as incont } from './incont';
import { TESTS as male } from './male';
import { TESTS as female } from './female';
import { TESTS as neuro } from './neuro';
import { TESTS as peds } from './peds';

export type { SelfTest };
/** Hand-worked numbers every formula must reproduce; run by scripts/check-content.ts before each build. */
export const SELF_TESTS: SelfTest[] = [...physio, ...flow, ...urodyn, ...incont, ...male, ...female, ...neuro, ...peds];
