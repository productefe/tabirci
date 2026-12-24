/** Symbolic until a real ledger exists: never stored, never deducted, never blocks anyone. */
const SYMBOLIC = { balance: 5, cost: 1 } as const;

/** Only source of credit numbers in the app; connect the real balance here. */
export function useCredits(): { balance: number; cost: number } {
  return SYMBOLIC;
}
