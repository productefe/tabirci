-- Dream title: nullable, filled by interpretDream's extraction call (3-5 words).
-- Clients derive a word-boundary fallback from the transcript when it is null.

alter table public.dreams add column if not exists title text;
alter table public.dreams alter column title drop not null;

-- Clear legacy client-side titles (raw 48-char transcript cuts and placeholders)
-- so they fall back to the word-boundary preview instead of mid-word fragments.
update public.dreams
set title = null
where input_type <> 'feeling_only'
  and (
    title = 'Rüya kaydı'
    or title = left(coalesce(edited_transcript, transcript), 48)
  );
