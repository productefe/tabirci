import type { Emotion } from '@/constants/taxonomies';
import type { DreamInputType } from '@/lib/dream-draft';
import { createPendingAudio } from '@/lib/pending-audio';
import { isGoneFromServer, type TranscriptionResult } from '@/lib/send-recording';
import { supabase } from '@/lib/supabase';

export type DreamRow = {
  id: string;
  user_id: string;
  dream_date: string;
  input_type: DreamInputType;
  transcript: string | null;
  edited_transcript: string | null;
  title: string | null;
  main_emotion: string | null;
  intensity: number | null;
  clarity: number | null;
  is_nightmare: boolean;
  created_at: string;
};

export type CreateDreamInput = {
  inputType: DreamInputType;
  transcript?: string | null;
  editedTranscript?: string | null;
  mainEmotion: Emotion | null;
  intensity: number;
  clarity: number;
  isNightmare: boolean;
  dreamDate?: string;
};

function todayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

type EntryListener = (dreamDate: string) => void;
const entryListeners = new Set<EntryListener>();

/** Runs after every saved entry, so screens still mounted underneath can react. */
export function onEntryCreated(listener: EntryListener): () => void {
  entryListeners.add(listener);
  return () => {
    entryListeners.delete(listener);
  };
}

export async function createDream(input: CreateDreamInput): Promise<{ data: DreamRow | null; error: Error | null }> {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { data: null, error: new Error('Oturum bulunamadı.') };
  }

  const { data, error } = await supabase
    .from('dreams')
    .insert({
      user_id: user.id,
      dream_date: input.dreamDate ?? todayIsoDate(),
      input_type: input.inputType,
      transcript: input.transcript ?? null,
      edited_transcript: input.editedTranscript ?? null,
      main_emotion: input.mainEmotion,
      intensity: input.intensity,
      clarity: input.clarity,
      is_nightmare: input.isNightmare,
      title: input.inputType === 'feeling_only' ? 'His kaydı' : null,
    })
    .select('*')
    .single();

  if (error) {
    return { data: null, error: new Error(error.message) };
  }

  const dream = data as DreamRow;
  entryListeners.forEach((listener) => listener(dream.dream_date));
  return { data: dream, error: null };
}

export async function fetchDreamsForMonth(year: number, monthIndex: number): Promise<DreamRow[]> {
  const start = `${year}-${String(monthIndex + 1).padStart(2, '0')}-01`;
  const endDate = new Date(year, monthIndex + 1, 0);
  const end = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(endDate.getDate()).padStart(2, '0')}`;

  const { data, error } = await supabase
    .from('dreams')
    .select('*')
    .gte('dream_date', start)
    .lte('dream_date', end)
    .order('dream_date', { ascending: true })
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Failed to load dreams', error.message);
    return [];
  }

  return (data as DreamRow[]) ?? [];
}

export async function fetchDreamsForDate(date: string): Promise<DreamRow[]> {
  const { data, error } = await supabase
    .from('dreams')
    .select('*')
    .eq('dream_date', date)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Failed to load day dreams', error.message);
    return [];
  }

  return (data as DreamRow[]) ?? [];
}

export async function fetchRecentDream(limit = 1): Promise<DreamRow[]> {
  const { data, error } = await supabase
    .from('dreams')
    .select('*')
    .order('dream_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('Failed to load recent dreams', error.message);
    return [];
  }

  return (data as DreamRow[]) ?? [];
}

export const pendingAudio = createPendingAudio(async (path) => {
  const { error } = await supabase.storage.from('dream-audio').remove([path]);
  return !error;
});

export async function uploadDreamAudio(localUri: string, userId: string): Promise<{ path: string; error: Error | null }> {
  const extension = localUri.split('.').pop()?.toLowerCase() || 'm4a';
  const path = `${userId}/${Date.now()}.${extension}`;

  const response = await fetch(localUri);
  const arrayBuffer = await response.arrayBuffer();

  const contentType =
    extension === 'webm'
      ? 'audio/webm'
      : extension === 'wav'
        ? 'audio/wav'
        : 'audio/mp4';

  const { error } = await pendingAudio.hold(path, () =>
    supabase.storage.from('dream-audio').upload(path, arrayBuffer, {
      contentType,
      upsert: false,
    }),
  );

  if (error) {
    return { path: '', error: new Error(error.message) };
  }

  return { path, error: null };
}

export async function transcribeDreamAudio(input: {
  path: string;
  durationSeconds: number;
}): Promise<TranscriptionResult> {
  const { data, error } = await pendingAudio.hold(input.path, () =>
    supabase.functions.invoke('transcribeDream', {
      body: {
        path: input.path,
        durationSeconds: input.durationSeconds,
      },
    }),
  );

  if (!error && !data?.error) {
    pendingAudio.forget(input.path);
    return { transcript: String(data?.transcript ?? ''), error: null, code: null };
  }

  let payload = data;
  // Functions sometimes put JSON body on the error context
  const context = (error as { context?: Response } | null)?.context;
  if (!payload?.error && context) {
    try {
      payload = await context.json();
    } catch {
      // Not from the function itself.
    }
  }
  const code = typeof payload?.code === 'string' ? payload.code : null;
  if (isGoneFromServer(code)) pendingAudio.forget(input.path);
  return {
    transcript: null,
    error: new Error(String(payload?.error ?? error?.message)),
    code,
  };
}
