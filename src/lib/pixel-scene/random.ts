/**
 * Deterministic randomness for procedural scene props and textures. It lives with the shared
 * kit, not in a scene's timeline, because only the lazily loaded renderers need it.
 */
/** Mulberry32: small seeded generator so procedural details stay identical between builds. */
export function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}
