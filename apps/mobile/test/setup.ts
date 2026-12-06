import { afterEach, beforeEach } from 'vitest';
import { cleanup, configure } from '@testing-library/react';

// A screen waits on several mocked round-trips, and under full workspace load
// the default wait can expire before the useful "missing element" error.
configure({ asyncUtilTimeout: 10_000 });

afterEach(() => cleanup());

// The session survives a web refresh through localStorage; tests must start signed out.
beforeEach(() => {
  try {
    globalThis.localStorage?.clear();
  } catch {
    // Some jsdom instances do not expose storage.
  }
});
