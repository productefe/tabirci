import type { Emotion } from '@/constants/taxonomies';
import type { DreamInputType } from '@/lib/dream-draft';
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
      title:
        input.inputType === 'feeling_only'
          ? 'His kaydı'
          : (input.editedTranscript ?? input.transcript)?.slice(0, 48) || 'Rüya kaydı',
    })
    .select('*')
    .single();

  if (error) {
    return { data: null, error: new Error(error.message) };
  }

  return { data: data as DreamRow, error: null };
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

export function computeStreak(dreamDates: string[]): number {
  if (dreamDates.length === 0) {
    return 0;
  }

  const unique = [...new Set(dreamDates)].sort().reverse();
  const today = todayIsoDate();
  const yesterday = (() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();

  if (unique[0] !== today && unique[0] !== yesterday) {
    return 0;
  }

  let streak = 1;
  let cursor = new Date(unique[0] + 'T12:00:00');

  for (let i = 1; i < unique.length; i += 1) {
    cursor.setDate(cursor.getDate() - 1);
    const expected = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
    if (unique[i] !== expected) {
      break;
    }
    streak += 1;
  }

  return streak;
}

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

  const { error } = await supabase.storage.from('dream-audio').upload(path, arrayBuffer, {
    contentType,
    upsert: false,
  });

  if (error) {
    return { path: '', error: new Error(error.message) };
  }

  return { path, error: null };
}

export async function transcribeDreamAudio(input: {
  path: string;
  durationSeconds: number;
}): Promise<{ transcript: string | null; error: Error | null }> {
  const { data, error } = await supabase.functions.invoke('transcribeDream', {
    body: {
      path: input.path,
      durationSeconds: input.durationSeconds,
    },
  });

  if (data?.error) {
    return { transcript: null, error: new Error(String(data.error)) };
  }

  if (error) {
    // Functions sometimes put JSON body on the error context
    const context = (error as { context?: Response }).context;
    if (context) {
      try {
        const payload = await context.json();
        if (payload?.error) {
          return { transcript: null, error: new Error(String(payload.error)) };
        }
      } catch {
        // fall through
      }
    }
    return { transcript: null, error: new Error(error.message) };
  }

  return { transcript: String(data?.transcript ?? ''), error: null };
}
