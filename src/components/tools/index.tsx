import type { ReactElement } from 'react';
import { TOOLS_PHYSIO } from './Physio';
import { TOOLS_FLOW } from './Flow';
import { TOOLS_URODYN } from './Urodyn';
import { TOOLS_INCONT } from './Incont';
import { TOOLS_MALE } from './Male';
import { TOOLS_FEMALE } from './Female';
import { TOOLS_NEURO } from './Neuro';
import { TOOLS_PEDS } from './Peds';

/** Every interactive tool, by the key topics use. */
export const TOOLS: Record<string, () => ReactElement> = {
  ...TOOLS_PHYSIO, ...TOOLS_FLOW, ...TOOLS_URODYN, ...TOOLS_INCONT, ...TOOLS_MALE, ...TOOLS_FEMALE, ...TOOLS_NEURO, ...TOOLS_PEDS,
};
