import type {
  CashFlowForecast,
  CashFlowForecastInput,
  CashFlowForecastResult,
  CashFlowForecastWeek,
} from "./types.ts";

export const MIN_FORECAST_WEEKS = 8;
const DEFAULT_HORIZON_WEEKS = 4;
const MAX_HORIZON_WEEKS = 8;

/**
 * P4-056: deterministic cash-flow forecast from the seller's own weeks and open
 * orders. It returns an estimate with a range, never a single number, and no
 * tool that can move money.
 */
export function forecastCashFlow(input: CashFlowForecastInput): CashFlowForecastResult {
  const history = [...input.history].sort((left, right) =>
    left.weekStart.localeCompare(right.weekStart),
  );
  if (history.length < MIN_FORECAST_WEEKS) {
    return {
      status: "not_enough_data",
      minimumWeeks: MIN_FORECAST_WEEKS,
      weeksAvailable: history.length,
    };
  }

  const recent = history.slice(-MIN_FORECAST_WEEKS);
  const nets = recent.map((week) => week.inflowMinor - week.outflowMinor);
  const expected = Math.round(nets.reduce((sum, value) => sum + value, 0) / nets.length);
  const volatility = Math.max(
    1,
    Math.round(Math.abs(expected) * 0.1),
    ...nets.map((value) => Math.abs(value - expected)),
  );
  const openOrders = groupOpenOrders(input.openOrders ?? []);
  const horizon = Math.min(
    Math.max(input.horizonWeeks ?? DEFAULT_HORIZON_WEEKS, 1),
    MAX_HORIZON_WEEKS,
  );
  const lastWeek = recent[recent.length - 1];
  if (!lastWeek) throw new Error("forecast history is empty");

  const weeks: CashFlowForecastWeek[] = [];
  let next = parseWeek(lastWeek.weekStart);
  for (let index = 0; index < horizon; index += 1) {
    next = addDays(next, 7);
    const weekStart = weekKey(next);
    const expectedWithOrders = expected + (openOrders.get(weekStart) ?? 0);
    weeks.push({
      weekStart,
      lowMinor: Math.max(0, expectedWithOrders - volatility),
      expectedMinor: expectedWithOrders,
      highMinor: Math.max(0, expectedWithOrders + volatility),
    });
  }

  const averageInflow = Math.round(
    recent.reduce((sum, week) => sum + week.inflowMinor, 0) / recent.length,
  );
  const averageOutflow = Math.round(
    recent.reduce((sum, week) => sum + week.outflowMinor, 0) / recent.length,
  );
  const mainDriver: CashFlowForecast["mainDriver"] =
    (input.openOrders?.length ?? 0) > 0
      ? "open_orders"
      : averageInflow >= averageOutflow
        ? "sales"
        : "expenses";

  return {
    status: "ok",
    estimate: true,
    currency: input.currency,
    basisWeeks: recent.length,
    mainDriver,
    weeks,
  };
}

function groupOpenOrders(
  orders: readonly { expectedInflowMinor: number; expectedWeekStart: string }[],
): Map<string, number> {
  const grouped = new Map<string, number>();
  for (const order of orders) {
    if (!Number.isSafeInteger(order.expectedInflowMinor) || order.expectedInflowMinor < 0) {
      throw new RangeError("open order inflow must be a non-negative integer");
    }
    grouped.set(
      order.expectedWeekStart,
      (grouped.get(order.expectedWeekStart) ?? 0) + order.expectedInflowMinor,
    );
  }
  return grouped;
}

function parseWeek(value: string): Date {
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) throw new RangeError("invalid week start");
  return date;
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

function weekKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}
