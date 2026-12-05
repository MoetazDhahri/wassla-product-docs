const ARABIC_DIGITS: Record<string, string> = {
  "٠": "0",
  "١": "1",
  "٢": "2",
  "٣": "3",
  "٤": "4",
  "٥": "5",
  "٦": "6",
  "٧": "7",
  "٨": "8",
  "٩": "9",
  "۰": "0",
  "۱": "1",
  "۲": "2",
  "۳": "3",
  "۴": "4",
  "۵": "5",
  "۶": "6",
  "۷": "7",
  "۸": "8",
  "۹": "9"
};

const NUMBER_PHRASES: ReadonlyArray<readonly [string, string]> = [
  ["miya w khamsin", "150"],
  ["miya w thamanin", "180"],
  ["miya w sittin", "160"],
  ["miya w sabin", "170"],
  ["miya w tisin", "190"],
  ["miya w arbain", "140"],
  ["miya w tlatin", "130"],
  ["miya w ishrin", "120"],
  ["miya w ashra", "110"],
  ["مية و خمسين", "150"],
  ["مية و ثمانين", "180"],
  ["مية و ستين", "160"],
  ["مية و سبعين", "170"],
  ["مية و تسعين", "190"],
  ["مية و أربعين", "140"],
  ["مية و اربعين", "140"],
  ["مية و ثلاثين", "130"],
  ["مية و عشرين", "120"],
  ["مية و عشرة", "110"],
  ["alfeyn", "2000"],
  ["alfin", "2000"],
  ["ألفين", "2000"],
  ["الفين", "2000"],
  ["alf", "1000"],
  ["ألف", "1000"],
  ["الف", "1000"],
  ["miya", "100"],
  ["مية", "100"],
  ["thamanin", "80"],
  ["ثمانين", "80"],
  ["khamsin", "50"],
  ["خمسين", "50"],
  ["arbain", "40"],
  ["أربعين", "40"],
  ["اربعين", "40"],
  ["tlatin", "30"],
  ["ثلاثين", "30"],
  ["sittin", "60"],
  ["ستين", "60"],
  ["sabin", "70"],
  ["سبعين", "70"],
  ["tisin", "90"],
  ["تسعين", "90"],
  ["ishrin", "20"],
  ["عشرين", "20"],
  ["ashra", "10"],
  ["عشرة", "10"],
  ["thamaniya", "8"],
  ["ثمانية", "8"],
  ["khamsa", "5"],
  ["خمسة", "5"],
  ["sitta", "6"],
  ["ستة", "6"],
  ["sabaa", "7"],
  ["سبعة", "7"],
  ["tisaa", "9"],
  ["تسعة", "9"],
  ["arbaa", "4"],
  ["أربعة", "4"],
  ["اربعة", "4"],
  ["thlatha", "3"],
  ["ثلاثة", "3"],
  ["jouj", "2"],
  ["zouz", "2"],
  ["زوج", "2"],
  ["wahed", "1"],
  ["wahid", "1"],
  ["واحد", "1"]
].sort((a, b) => b[0].length - a[0].length) as ReadonlyArray<readonly [string, string]>;

function replaceAllLiteral(text: string, from: string, to: string): string {
  return text.split(from).join(` ${to} `);
}

function normalizeDigits(text: string): string {
  return [...text]
    .map((character) => ARABIC_DIGITS[character] ?? character)
    .join("");
}

export function normalizeTranscript(input: string): string {
  let text = normalizeDigits(input).toLowerCase();
  for (const [phrase, value] of NUMBER_PHRASES) {
    text = replaceAllLiteral(text, phrase, value);
  }
  text = text
    .replace(/\bwa\b/gi, " ")
    .replace(/\sو\s/g, " ")
    .replace(/[،]/g, " ")
    .replace(/[ \t]+/g, " ")
    .trim();
  return text;
}

export function toMinorUnits(amount: string, currency: "EUR" | "TND"): number {
  const normalized = amount.replace(/\s/g, "").replace(",", ".");
  const [wholePart, fractionPart = ""] = normalized.split(".");
  const factor = currency === "EUR" ? 100 : 1_000;
  const whole = Number(wholePart);
  if (!Number.isInteger(whole) || whole < 0) throw new Error("invalid amount");
  const fraction = fractionPart
    .replace(/\D/g, "")
    .slice(0, String(factor).length - 1)
    .padEnd(String(factor).length - 1, "0");
  return whole * factor + Number(fraction || "0");
}
