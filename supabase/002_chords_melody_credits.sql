-- Run once in Supabase → SQL Editor (after schema.sql).

-- Each page is either a chords sheet or a melody sheet (image or PDF).
alter table pages add column if not exists kind text not null default 'chords'
  check (kind in ('chords', 'melody'));

-- Optional credits for hymns written/composed by church members.
alter table hymns add column if not exists lyrics_by text;
alter table hymns add column if not exists composed_by text;

-- Looser Arabic matching (must match norm() in app/src/lib/util.ts):
-- أإآ→ا, ى→ي, ة→ه, ذ→د, ث→س, ظ→ض, drop hamza/tatweel/diacritics/spaces.
create or replace function normalize_ar(t text) returns text
language sql immutable as $$
  select lower(regexp_replace(
    translate(coalesce(t, ''), 'أإآىةذثظؤئ', 'ااايهدسضءء'),
    '[ءـً-ْ\s]', '', 'g'))
$$;
-- Recompute the stored normalized names with the new rules.
update hymns set name = name;
update tags set name = name;

-- Suggest tags a bit more generously.
create or replace function similar_tags(q text)
returns table(id bigint, name text, score real) language sql stable as $$
  select id, name, similarity(name_norm, normalize_ar(q)) s
  from tags where name_norm like '%' || normalize_ar(q) || '%'
     or similarity(name_norm, normalize_ar(q)) > 0.2
  order by s desc limit 6
$$;
