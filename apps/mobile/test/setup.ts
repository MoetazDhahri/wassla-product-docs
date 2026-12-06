import { afterEach, beforeEach } from 'vitest';
import { cleanup, configure } from '@testing-library/react';

// Around 50 jsdom files run side by side, and a `waitFor` that is fast alone can pass its default
// second under that load. A longer wait only delays a real failure; it never hides one.
configure({ asyncUtilTimeout: 5000 });

afterEach(() => cleanup());

// The session survives a web refresh through localStorage; tests must start signed out.
beforeEach(() => {
  try {
    globalThis.localStorage?.clear();
  } catch {
    // Some jsdom instances do not expose storage.
  }
});
