import { configure } from '@testing-library/react';

// Around 50 jsdom files run side by side, and a `waitFor` that is fast alone can pass its default
// second under that load. A longer wait only delays a real failure; it never hides one.
configure({ asyncUtilTimeout: 5000 });
