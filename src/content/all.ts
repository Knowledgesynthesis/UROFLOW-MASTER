import type { Domain } from './types';
import { DOMAIN as physio } from './domains/physio';
import { DOMAIN as flow } from './domains/flow';
import { DOMAIN as urodyn } from './domains/urodyn';
import { DOMAIN as incont } from './domains/incont';
import { DOMAIN as male } from './domains/male';
import { DOMAIN as female } from './domains/female';
import { DOMAIN as neuro } from './domains/neuro';
import { DOMAIN as peds } from './domains/peds';

export const DOMAINS: Domain[] = [physio, flow, urodyn, incont, male, female, neuro, peds];
export const ALL_SOURCES = DOMAINS.flatMap((d) => d.sources);
export const ALL_NOT_CONFIRMED = DOMAINS.flatMap((d) => d.notConfirmed);
