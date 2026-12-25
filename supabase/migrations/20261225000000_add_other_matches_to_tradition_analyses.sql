-- How many symbols of the dream the other traditions cover, e.g.
-- {"ibn_sina": 2, "mevlana": 1, "uzak_dogu": 0}. Written with the traditional reading;
-- NULL on the other readings and on analyses saved before this change.
-- The table's existing RLS policies cover the new column.
alter table public.dream_tradition_analyses
  add column if not exists other_matches jsonb;
