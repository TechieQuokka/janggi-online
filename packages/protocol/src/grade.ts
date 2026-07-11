/** Rating → grade (급수) display mapping, shared by server and web so the label
 *  is always computed the same way. Ranges are inclusive of the lower bound. */
interface GradeBand {
  min: number;
  label: string;
}

const BANDS: readonly GradeBand[] = [
  { min: 1900, label: '4단' },
  { min: 1800, label: '3단' },
  { min: 1750, label: '2단' },
  { min: 1700, label: '1단' },
  { min: 1600, label: '1급' },
  { min: 1500, label: '2급' },
  { min: 1400, label: '3급' },
  { min: 1300, label: '5급' },
  { min: 1200, label: '6급' },
  { min: 1100, label: '8급' },
  { min: 1000, label: '9급' },
  { min: 850, label: '12급' },
  { min: 0, label: '18급' },
];

export const STARTING_RATING = 1500;

export function gradeOf(rating: number): string {
  for (const band of BANDS) {
    if (rating >= band.min) return band.label;
  }
  return '18급';
}
