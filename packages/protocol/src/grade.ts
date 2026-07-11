/** Rating → grade display mapping, shared by server and web so the label is
 *  always computed the same way. Grades follow the Korean dan/gup ranking (dan
 *  ascending, gup descending). Ranges are inclusive of the lower bound. */
interface GradeBand {
  min: number;
  label: string;
}

const BANDS: readonly GradeBand[] = [
  { min: 1900, label: '4 dan' },
  { min: 1800, label: '3 dan' },
  { min: 1750, label: '2 dan' },
  { min: 1700, label: '1 dan' },
  { min: 1600, label: '1 gup' },
  { min: 1500, label: '2 gup' },
  { min: 1400, label: '3 gup' },
  { min: 1300, label: '5 gup' },
  { min: 1200, label: '6 gup' },
  { min: 1100, label: '8 gup' },
  { min: 1000, label: '9 gup' },
  { min: 850, label: '12 gup' },
  { min: 0, label: '18 gup' },
];

export const STARTING_RATING = 1500;

export function gradeOf(rating: number): string {
  for (const band of BANDS) {
    if (rating >= band.min) return band.label;
  }
  return '18 gup';
}
