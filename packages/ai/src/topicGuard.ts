const OFF_TOPIC_PATTERNS: readonly RegExp[] = [
  /\b(?:weather|météo|meteo|طقس)\b/i,
  /\b(?:football|soccer|sport|match|رياضة|كورة)\b/i,
  /\b(?:politic(?:s|al)?|president|election|politique|سياسة|انتخابات)\b/i,
  /\b(?:religion|prayer|mosque|church|دين|صلاة|مسجد)\b/i,
  /\b(?:dating|girlfriend|boyfriend|romance|حب|زواج)\b/i,
  /\b(?:diagnosis|symptom|medicine|doctor|مرض|دواء|طبيب)\b/i,
  /\b(?:homework|math problem|essay|school assignment|واجب|رياضيات)\b/i,
  /\b(?:stock tips|crypto advice|forex advice|بورصة|عملات رقمية)\b/i,
  /\b(?:tell me a joke|riddle|story|نكتة|لغز)\b/i,
  /\b(?:write code|fix my code|programming|برمجة|كود)\b/i
];

export const OFF_TOPIC_MESSAGE =
  "I’m here for Wassla and your selling tasks. Ask me about links, orders, wallet, Books or bills.";

export function isClearlyOffTopic(text: string): boolean {
  return OFF_TOPIC_PATTERNS.some((pattern) => pattern.test(text));
}
