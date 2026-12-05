import { configure } from '@testing-library/react';

/**
 * The default async timeout is 1 second. A screen that waits on two or three
 * mocked round-trips can miss it when every package in the workspace runs its
 * tests in parallel, and the failure looks like a missing element rather than a
 * slow one. Three seconds keeps every assertion strict and removes the flake.
 *
 * Two tests had already needed this locally: the buyer confirm-arrival retry and
 * the sign-in retry.
 */
configure({ asyncUtilTimeout: 3_000 });
