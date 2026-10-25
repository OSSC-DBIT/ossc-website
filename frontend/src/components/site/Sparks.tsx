'use client';

import ClickSpark from '@/components/ClickSpark';

/** Small brand-coloured sparks where the visitor clicks (React Bits ClickSpark). Purely decorative. */
export function Sparks({ children }: { children: React.ReactNode }) {
  return (
    <ClickSpark sparkColor={['#e95420', '#ff6a33', '#f7f2f5']} sparkCount={9} sparkRadius={26} sparkSize={11} duration={450} shape="line" className="flex min-h-dvh flex-col">
      {children}
    </ClickSpark>
  );
}