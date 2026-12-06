import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

export type TextSize = 'normal' | 'large' | 'xlarge';

const SCALE: Record<TextSize, number> = {
  normal: 1,
  large: 1.15,
  xlarge: 1.3,
};

interface TextSizeValue {
  size: TextSize;
  scale: number;
  setSize: (size: TextSize) => void;
}

const TextSizeContext = createContext<TextSizeValue>({
  size: 'normal',
  scale: 1,
  setSize: () => undefined,
});

/** Applies the seller's chosen text size to every `Text` in the tree. */
export function TextSizeProvider({
  initial = 'normal',
  children,
}: {
  initial?: TextSize;
  children: ReactNode;
}) {
  const [size, setSize] = useState<TextSize>(initial);
  const value = useMemo(() => ({ size, scale: SCALE[size], setSize }), [size]);
  return <TextSizeContext.Provider value={value}>{children}</TextSizeContext.Provider>;
}

export function useTextSize(): TextSizeValue {
  return useContext(TextSizeContext);
}
