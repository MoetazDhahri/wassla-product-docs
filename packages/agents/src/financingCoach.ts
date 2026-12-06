import type {
  AgentLanguage,
  FinancingCoachAnswer,
  FinancingCoachInput,
} from "./types.ts";

export const FINANCING_DISCLAIMER = "Readiness indicator, not a financing decision.";

const DISCLAIMERS: Record<AgentLanguage, string> = {
  "ar-TN": "مؤشر جاهزية، ماشي قرار تمويل.",
  fr: "Indicateur de préparation, pas une décision de financement.",
  en: FINANCING_DISCLAIMER,
};

const ADVICE_TERMS = [
  "tax",
  "impôt",
  "impot",
  "legal",
  "juridique",
  "loan",
  "crédit",
  "credit",
  "financing",
  "financement",
  "should i borrow",
  "هل نقرض",
];

/**
 * P4-057: answers only from the financing-readiness score data, repeats the
 * fixed disclaimer and refuses tax, legal or financing advice.
 */
export function answerFinancingCoach(input: FinancingCoachInput): FinancingCoachAnswer {
  const question = input.question.toLowerCase();
  const adviceRefused = ADVICE_TERMS.some((term) => question.includes(term));
  const disclaimer = DISCLAIMERS[input.language];
  const top = input.scores.improvements[0];
  const second = input.scores.improvements[1];
  const usedFacts = [
    `score=${input.scores.score}`,
    `band=${input.scores.band}`,
    ...input.scores.improvements.map((improvement) => `improvement=${improvement.title}`),
  ];

  if (adviceRefused) {
    return {
      answer: refusal(input.language),
      disclaimer,
      usedFacts,
      adviceRefused: true,
    };
  }

  if (asksHowToImprove(question)) {
    return {
      answer: improvementAnswer(input.language, top, second),
      disclaimer,
      usedFacts,
      adviceRefused: false,
    };
  }

  if (asksWhy(question)) {
    return {
      answer: whyAnswer(input.language, input.scores.score, input.scores.band, top),
      disclaimer,
      usedFacts,
      adviceRefused: false,
    };
  }

  return {
    answer: summary(input.language, input.scores.score, input.scores.band, top),
    disclaimer,
    usedFacts,
    adviceRefused: false,
  };
}

function asksHowToImprove(question: string): boolean {
  return ["improve", "amélior", "amelior", "n7assen", "nahsen", "كيفاش"].some((term) =>
    question.includes(term),
  );
}

function asksWhy(question: string): boolean {
  return ["why", "pourquoi", "3lech", "علاش", "لماذا"].some((term) =>
    question.includes(term),
  );
}

function summary(
  language: AgentLanguage,
  score: number,
  band: string,
  top: { title: string } | undefined,
): string {
  if (language === "fr") {
    return `Votre indicateur est ${score}/100 (${band}). Le point principal: ${top?.title ?? "aucun pour le moment"}.`;
  }
  if (language === "ar-TN") {
    return `المؤشر متاعك ${score}/100 (${band}). أهم نقطة: ${top?.title ?? "ما فماش واحدة توة"}.`;
  }
  return `Your readiness indicator is ${score}/100 (${band}). Main point: ${top?.title ?? "none yet"}.`;
}

function whyAnswer(
  language: AgentLanguage,
  score: number,
  band: string,
  top: { title: string; action: string } | undefined,
): string {
  if (language === "fr") {
    return `Le score ${score}/100 est dans la bande ${band}. Il baisse surtout à cause de: ${top?.title ?? "données insuffisantes"}. Action: ${top?.action ?? "complétez vos données"}.`;
  }
  if (language === "ar-TN") {
    return `النتيجة ${score}/100 في المستوى ${band}. تنقص خاطر: ${top?.title ?? "البيانات ناقصة"}. اعمل: ${top?.action ?? "كمّل بياناتك"}.`;
  }
  return `The score ${score}/100 is in the ${band} band. The main drag is: ${top?.title ?? "not enough data"}. Action: ${top?.action ?? "complete your data"}.`;
}

function improvementAnswer(
  language: AgentLanguage,
  top: { title: string; action: string } | undefined,
  second: { title: string; action: string } | undefined,
): string {
  const first = top ? `${top.title}: ${top.action}` : "complete your data";
  const next = second ? ` Next: ${second.title}: ${second.action}` : "";
  if (language === "fr") return `Priorité: ${first}.${next}`;
  if (language === "ar-TN") return `الأولوية: ${first}.${next}`;
  return `Priority: ${first}.${next}`;
}

function refusal(language: AgentLanguage): string {
  if (language === "fr") {
    return "Je ne donne pas de conseil fiscal, juridique ou de financement. Je peux expliquer seulement votre indicateur de préparation.";
  }
  if (language === "ar-TN") {
    return "ما نعطيش نصيحة جباية ولا قانون ولا تمويل. نجم نفسرلك كان مؤشر الجاهزية متاعك.";
  }
  return "I do not give tax, legal or financing advice. I can explain your readiness indicator only.";
}
