import type { Me } from './api.ts';

type Household = Me['households'][number];
/** The remembered household if the user still belongs to it, else the personal one, else the first. */
export function pickHousehold(households: readonly Household[], remembered: string | null): Household | null {
  return households.find(h => h.id === remembered) ?? households.find(h => h.kind === 'personal') ?? households[0] ?? null;
}

