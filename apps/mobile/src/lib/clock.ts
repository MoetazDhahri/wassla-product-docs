/**
 * The real clock. Screens take `now` as a prop so tests can fix the time; the default must be this
 * one shared function, never an inline `() => new Date()`: a new function on every render changes
 * every hook that lists `now`, and a loader that depends on it then fetches again, forever.
 */
export const systemNow = (): Date => new Date();
