export type MoneyStateName = "held" | "released" | "refunded" | "disputed";

export interface MoneyStateToken {
  foreground: string;
  background: string;
  line: string;
  icon: string;
  labelKey: string;
  helperKey: string;
  colorOnly: false;
}

export interface TextStyle {
  size: number;
  lineHeightLatin: number;
  lineHeightArabic: number;
  weight: number;
  tabular: boolean;
}

export interface Tokens {
  meta: {
    name: string;
    version: string;
    theme: "light";
    baseUnit: number;
    status: string;
    source: string;
    updated: string;
  };
  color: {
    palette: Record<string, string>;
    semantic: Record<string, string>;
  };
  moneyStates: Record<MoneyStateName, MoneyStateToken>;
  typography: {
    fontFamily: {
      arabic: string;
      latin: string;
    };
    weight: {
      regular: number;
      semibold: number;
    };
    scale: Record<string, TextStyle>;
  };
  space: Record<string, number>;
  size: Record<string, number>;
  radius: Record<string, number>;
  elevation: {
    e0: { border: string; shadow: string };
    e1: { border: string; shadow: string };
    e2: { border: string; shadow: string };
    scrim: { background: string };
  };
  motion: Record<string, number | string | readonly string[]>;
  icons: Record<string, string>;
}

export declare const tokens: Tokens;
export declare const cssVariables: Record<string, string>;
