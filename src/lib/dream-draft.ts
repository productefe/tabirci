import AsyncStorage from '@react-native-async-storage/async-storage';

export type DreamInputType = 'voice' | 'text' | 'feeling_only';

export type DreamDraft = {
  inputType: DreamInputType;
  transcript?: string;
  editedTranscript?: string;
  durationSeconds?: number;
};

const STORAGE_KEY = 'tabirci.dreamDraft.v1';

let draft: DreamDraft | null = null;
let hydratePromise: Promise<DreamDraft | null> | null = null;

function persist(next: DreamDraft | null) {
  if (!next) {
    void AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
    return;
  }
  void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {
    // Draft is best-effort; in-memory copy remains the source for this session.
  });
}

export function setDreamDraft(next: DreamDraft) {
  draft = next;
  persist(next);
}

/** Merge into draft; creates one if memory was wiped (HMR / Fast Refresh). */
export function updateDreamDraft(partial: Partial<DreamDraft>) {
  return ensureDreamDraft({
    editedTranscript:
      partial.editedTranscript ??
      draft?.editedTranscript ??
      partial.transcript ??
      draft?.transcript ??
      '',
    ...partial,
  });
}

/** Merge into an existing draft, or create a voice draft when memory was wiped (HMR). */
export function ensureDreamDraft(partial: Partial<DreamDraft> & { editedTranscript?: string }) {
  const edited =
    partial.editedTranscript ??
    draft?.editedTranscript ??
    partial.transcript ??
    draft?.transcript ??
    '';

  if (draft) {
    draft = { ...draft, ...partial, editedTranscript: edited || draft.editedTranscript };
  } else {
    draft = {
      inputType: partial.inputType ?? 'voice',
      transcript: partial.transcript ?? edited,
      editedTranscript: edited,
      durationSeconds: partial.durationSeconds,
    };
  }
  persist(draft);
  return draft;
}

export function getDreamDraft(): DreamDraft | null {
  return draft;
}

export async function hydrateDreamDraft(): Promise<DreamDraft | null> {
  if (draft) return draft;
  if (!hydratePromise) {
    hydratePromise = (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as DreamDraft;
        if (!parsed || typeof parsed !== 'object' || !parsed.inputType) {
          return null;
        }
        draft = parsed;
        return draft;
      } catch {
        return null;
      } finally {
        hydratePromise = null;
      }
    })();
  }
  return hydratePromise;
}

export function clearDreamDraft() {
  draft = null;
  persist(null);
}
