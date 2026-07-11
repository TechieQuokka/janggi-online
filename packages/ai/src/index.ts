export { evaluate } from './evaluate.js';
export { searchBestMove, type SearchResult } from './search.js';

/** Difficulty presets mapped to search depth. */
export const DIFFICULTY_DEPTH = {
  easy: 2,
  normal: 3,
  hard: 4,
} as const;

export type Difficulty = keyof typeof DIFFICULTY_DEPTH;
