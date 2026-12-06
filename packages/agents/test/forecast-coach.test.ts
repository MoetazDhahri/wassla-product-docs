import assert from "node:assert/strict";
import test from "node:test";
import {
  FINANCING_DISCLAIMER,
  answerFinancingCoach,
  forecastCashFlow,
  type FinancingReadiness,
  type WeeklyCashFlow,
} from "../src/index.ts";

function weeks(count: number, inflowMinor = 100_000, outflowMinor = 60_000): WeeklyCashFlow[] {
  return Array.from({ length: count }, (_, index) => ({
    weekStart: `2026-10-${String(index + 1).padStart(2, "0")}`,
    inflowMinor,
    outflowMinor,
  }));
}

const readiness: FinancingReadiness = {
  score: 62,
  band: "medium",
  strengths: ["regular releases"],
  improvements: [
    {
      title: "More released orders",
      impact: "high",
      action: "release three more orders this month",
    },
    {
      title: "Lower refunds",
      impact: "medium",
      action: "fix the packaging issue",
    },
  ],
};

test("cash-flow forecast needs eight weeks", () => {
  const result = forecastCashFlow({ currency: "EUR", history: weeks(7) });
  assert.deepEqual(result, {
    status: "not_enough_data",
    minimumWeeks: 8,
    weeksAvailable: 7,
  });
});

test("cash-flow forecast is an estimate with a range and a driver", () => {
  const result = forecastCashFlow({
    currency: "EUR",
    history: weeks(8),
    horizonWeeks: 2,
    openOrders: [{ expectedInflowMinor: 20_000, expectedWeekStart: "2026-10-15" }],
  });
  assert.equal(result.status, "ok");
  if (result.status !== "ok") return;
  assert.equal(result.estimate, true);
  assert.equal(result.currency, "EUR");
  assert.equal(result.basisWeeks, 8);
  assert.equal(result.mainDriver, "open_orders");
  assert.equal(result.weeks.length, 2);
  assert.equal(result.weeks[0]?.expectedMinor, 60_000);
  assert.ok((result.weeks[0]?.highMinor ?? 0) > (result.weeks[0]?.lowMinor ?? 0));
  assert.ok((result.weeks[0]?.lowMinor ?? -1) >= 0);
});

test("cash-flow forecast uses sales or expenses as the driver", () => {
  const result = forecastCashFlow({ currency: "TND", history: weeks(8, 50_000, 80_000) });
  assert.equal(result.status, "ok");
  if (result.status === "ok") assert.equal(result.mainDriver, "expenses");
});

test("financing coach repeats the fixed disclaimer and answers from score data", () => {
  const answer = answerFinancingCoach({
    scores: readiness,
    question: "why is my score like this?",
    language: "en",
  });
  assert.equal(answer.disclaimer, FINANCING_DISCLAIMER);
  assert.equal(answer.adviceRefused, false);
  assert.match(answer.answer, /62\/100/);
  assert.match(answer.answer, /More released orders/);
  assert.ok(answer.usedFacts.includes("score=62"));
});

test("financing coach refuses tax, legal and financing advice", () => {
  for (const question of ["should I borrow?", "give me tax advice", "is this legal?"]) {
    const answer = answerFinancingCoach({ scores: readiness, question, language: "en" });
    assert.equal(answer.adviceRefused, true);
    assert.equal(answer.disclaimer, FINANCING_DISCLAIMER);
    assert.match(answer.answer, /do not give/i);
  }
});

test("financing coach answers in the seller language", () => {
  const french = answerFinancingCoach({
    scores: readiness,
    question: "comment améliorer?",
    language: "fr",
  });
  assert.match(french.answer, /Priorité/);
  assert.equal(french.disclaimer, "Indicateur de préparation, pas une décision de financement.");

  const arabic = answerFinancingCoach({
    scores: readiness,
    question: "kifech n7assen?",
    language: "ar-TN",
  });
  assert.match(arabic.answer, /الأولوية/);
  assert.equal(arabic.disclaimer, "مؤشر جاهزية، ماشي قرار تمويل.");
});
