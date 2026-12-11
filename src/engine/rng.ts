// Deterministic Mulberry32 PRNG stored in GameState so saves are reproducible
export function nextRand(seed: number): { value: number; nextSeed: number } {
  let t = (seed + 0x6d2b79f5) | 0;
  const nextSeed = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, nextSeed };
}

export class SeededRng {
  public seed: number;

  constructor(seed: number) {
    this.seed = seed | 0;
  }

  next(): number {
    const res = nextRand(this.seed);
    this.seed = res.nextSeed;
    return res.value;
  }

  int(min: number, max: number): number {
    return Math.floor(this.next() * (max - min + 1)) + min;
  }

  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }

  chance(prob: number): boolean {
    return this.next() < prob;
  }
}
