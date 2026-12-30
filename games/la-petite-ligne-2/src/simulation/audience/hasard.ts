/** Un tirage reproductible. L'état est brassé à chaque appel: deux graines voisines ne se ressemblent pas. */
export function draw(state: number): { readonly value: number; readonly state: number } {
  const next = (state + 0x6d2b79f5) >>> 0;
  let mixed = Math.imul(next ^ (next >>> 15), next | 1);
  mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
  return { value: ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32, state: next };
}

export function dice(seed: number): () => number {
  let state = seed;
  return () => {
    const drawn = draw(state);
    ({ state } = drawn);
    return drawn.value;
  };
}
