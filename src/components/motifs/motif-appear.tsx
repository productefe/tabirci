import type { ReactNode } from 'react';

type MotifAppearProps = {
  children: ReactNode;
  /** When false, render children without enter animation. */
  active?: boolean;
};

/** Motif entrance passthrough — Reanimated stub cannot drive layout entering. */
export function MotifAppear({ children }: MotifAppearProps) {
  return <>{children}</>;
}
