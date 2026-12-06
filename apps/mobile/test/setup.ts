import { configure } from '@testing-library/react';

/**
 * The default async timeout is 1 second. A screen that waits on two or three
 * mocked round-trips can miss it when every package in the workspace runs its
 * tests in parallel, and the failure looks like a missing element rather than a
 * slow one.
 *
 * Measured: `buyer-screens.test.tsx` takes ~2.5 s alone and took 32.7 s in CI
 * while 45 workspace tasks ran at once, so wall-clock waits can expire even
 * when every promise resolves. Under the same load a `create-link` wait then
 * passed five seconds, so ten seconds keeps each assertion strict (a hanging
 * screen still fails) with headroom for the 13x slowdown actually measured.
 */
configure({ asyncUtilTimeout: 10_000 });
