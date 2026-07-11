/** Standard ELO update. `score` is 1 for a win, 0.5 for a draw, 0 for a loss. */
export function eloUpdate(rating: number, opponent: number, score: number, k = 32): number {
  const expected = 1 / (1 + 10 ** ((opponent - rating) / 400));
  return Math.round(rating + k * (score - expected));
}

export function eloPair(
  ratingA: number,
  ratingB: number,
  scoreA: number,
): { a: number; b: number } {
  return {
    a: eloUpdate(ratingA, ratingB, scoreA),
    b: eloUpdate(ratingB, ratingA, 1 - scoreA),
  };
}
