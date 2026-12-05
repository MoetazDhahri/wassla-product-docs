export type VoiceIntent =
  | "record_sale"
  | "record_expense"
  | "create_link"
  | "check_order"
  | "explain_fee"
  | "unknown";

export type Currency = "EUR" | "TND";

export type ProductUnit = "litre" | "kg" | "piece" | "box";

export type DestinationCountry = "France" | "Italy" | "Germany";

export interface Transcription {
  text: string;
  confidence: number;
  provider: string;
}

export interface ParsedVoiceInput {
  intent: VoiceIntent;
  amountMinor?: number;
  currency?: Currency;
  quantity?: number;
  unit?: ProductUnit;
  product?: string;
  category?: string;
  date?: string;
  country?: DestinationCountry;
  shippingMinor?: number;
  orderReference?: string;
  counterparty?: string;
  missing: readonly string[];
  confidence: number;
}

export interface ParseOptions {
  now?: Date;
  defaultCurrency?: Currency;
}

export interface SpeechProvider {
  readonly name: string;
  transcribe(audio: Uint8Array): Promise<Transcription>;
}

export interface VoicePipelineResult {
  transcription: Transcription;
  parsed: ParsedVoiceInput;
}

export type VoicePipelineSafeResult =
  | { ok: true; result: VoicePipelineResult }
  | { ok: false; reason: "unavailable" };
