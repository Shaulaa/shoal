import { createRandom } from '../utils/random.js';

const OPENINGS = ['Pi', 'Lu', 'Mo', 'Ki', 'Bo', 'Ne', 'Su', 'Ta', 'Ri', 'Fi', 'Zo', 'Ma', 'Do', 'Wi', 'Ju', 'Ka', 'Le', 'No'];
const MIDDLES = ['', '', '', 'la', 'ri', 'no', 'mi', 'ko', 'bi', 'zu', 'pe'];
const ENDINGS = ['p', 'n', 'x', 'o', 'a', 'i', 'ra', 'lo', 'bo', 'sh', 'ly', 'nu', 'ck', 'mo'];

/**
 * A short, made-up name for a fish. The same fish (seed + index) always gets
 * the same name, so it keeps its name between visits.
 *
 * @param {number} seed tank seed
 * @param {number} index global fish index
 */
export function fishName(seed, index) {
  const random = createRandom((Math.imul(seed, 2246822519) ^ Math.imul(index + 1, 3266489917)) >>> 0);
  return random.pick(OPENINGS) + random.pick(MIDDLES) + random.pick(ENDINGS);
}
