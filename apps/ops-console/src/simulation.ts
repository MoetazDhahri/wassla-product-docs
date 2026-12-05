export const OPS_ENVIRONMENTS = ['local', 'sandbox', 'staging', 'test', 'production'] as const;

export type OpsEnvironment = (typeof OPS_ENVIRONMENTS)[number];

export interface SimulationBanner {
  readonly visible: boolean;
  readonly label: string;
  readonly detail: string;
  /** BR-DEM-01: the banner is never dismissible. */
  readonly dismissible: false;
}

/**
 * BR-DEM-01. Every non-production page carries the banner; production hides it
 * unless the simulation flag is deliberately on.
 */
export function simulationBanner(
  environment: OpsEnvironment,
  simulationMode = environment !== 'production',
): SimulationBanner {
  const visible = simulationMode || environment !== 'production';
  return {
    visible,
    label: 'Simulation',
    detail: 'No real money moves. Data in this environment is synthetic.',
    dismissible: false,
  };
}
