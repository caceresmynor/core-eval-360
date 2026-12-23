import type { IClock } from '../../domain/ports/clock';
import type { IIdGenerator } from '../../domain/ports/id-generator';

/** Wall-clock adapter. Works on Workers and Node.js 22. */
export const systemClock: IClock = {
  now: () => Date.now(),
};

/** UUID v4 generator based on Web Crypto (available on Workers and Node.js 22). */
export const cryptoIdGenerator: IIdGenerator = {
  newId: () => crypto.randomUUID(),
};
