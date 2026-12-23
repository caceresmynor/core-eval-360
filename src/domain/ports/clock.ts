/** Clock port: the domain never calls `Date.now()` directly (testability + portability). */
export interface IClock {
  /** Current time as Unix epoch milliseconds. */
  now(): number;
}
