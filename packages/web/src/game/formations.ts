import type { Setup, WingSetup } from '@janggi/engine';

/** The four opening formations (포진): each wing places either the horse or the
 *  elephant on the outside. 'MS' = horse outer / elephant inner. */
export interface Formation {
  id: string;
  label: string;
  wings: [WingSetup, WingSetup];
}

export const FORMATIONS: readonly Formation[] = [
  { id: 'msms', label: 'Horse–Horse (馬象馬象)', wings: ['MS', 'MS'] },
  { id: 'smsm', label: 'Elephant–Elephant (象馬象馬)', wings: ['SM', 'SM'] },
  { id: 'mssm', label: 'Horse–Elephant (馬象象馬)', wings: ['MS', 'SM'] },
  { id: 'smms', label: 'Elephant–Horse (象馬馬象)', wings: ['SM', 'MS'] },
];

export const DEFAULT_WINGS: [WingSetup, WingSetup] = ['MS', 'MS'];

export function randomWings(): [WingSetup, WingSetup] {
  return FORMATIONS[Math.floor(Math.random() * FORMATIONS.length)]!.wings;
}

export function buildSetup(
  cho: [WingSetup, WingSetup],
  han: [WingSetup, WingSetup],
): Setup {
  return { cho, han };
}
