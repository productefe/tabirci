import { useRouter } from 'expo-router';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from 'react';

import type { ConsentSnapshot } from '@/lib/ai-consent';
import { consentStore } from '@/lib/consent-store';
import { traditionRequests } from '@/lib/tradition-requests';
import { useAuth } from '@/providers/auth-provider';

type AiConsentValue = ConsentSnapshot & {
  /** Opens the consent page; resolves with the answer once it has closed. */
  ask: () => Promise<boolean>;
  /**
   * Answers at once when consent was already read in this session; otherwise
   * reads it and asks if needed. Throws ConsentError when it cannot be read.
   */
  ensure: () => Promise<boolean>;
  /** Called by the consent page as it closes. */
  settle: () => void;
};

const AiConsentContext = createContext<AiConsentValue | null>(null);

export function useAiConsent(): AiConsentValue {
  const value = useContext(AiConsentContext);
  if (!value) throw new Error('useAiConsent must be used inside AiConsentProvider');
  return value;
}

type Question = { answer: Promise<boolean>; resolve: (granted: boolean) => void };

/** Reads the account's consent once per session and owns the single consent page. */
export function AiConsentProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const userId = useAuth().user?.id ?? null;
  const snapshot = useSyncExternalStore(consentStore.subscribe, consentStore.getSnapshot);
  const question = useRef<Question | null>(null);

  useEffect(() => {
    consentStore.setAccount(userId);
    traditionRequests.setAccount(userId);
    // Stays unknown when offline; the first tap that needs it reads again.
    if (userId) consentStore.refresh().catch(() => {});
  }, [userId]);

  const ask = useCallback(() => {
    if (!question.current) {
      let resolve: Question['resolve'] = () => {};
      const answer = new Promise<boolean>((done) => {
        resolve = done;
      });
      question.current = { answer, resolve };
      router.push('/ai-consent');
    }
    return question.current.answer;
  }, [router]);

  const ensure = useCallback(async () => {
    let { status } = consentStore.getSnapshot();
    if (status === 'unknown') status = (await consentStore.refresh()).status;
    return status === 'granted' || ask();
  }, [ask]);

  const settle = useCallback(() => {
    // Leaving without an answer counts as "Şimdi değil".
    if (consentStore.getSnapshot().status === 'unasked') void consentStore.decline();
    question.current?.resolve(consentStore.getSnapshot().status === 'granted');
    question.current = null;
  }, []);

  const value = useMemo(
    () => ({ ...snapshot, ask, ensure, settle }),
    [snapshot, ask, ensure, settle],
  );

  return <AiConsentContext.Provider value={value}>{children}</AiConsentContext.Provider>;
}
