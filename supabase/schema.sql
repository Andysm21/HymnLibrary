-- Hymn Library schema. Run once in Supabase → SQL Editor.
create extension if not exists pg_trgm;

-- Normalize Arabic so أ/إ/آ/ا, ى/ي, ة/ه and diacritics compare equal.
create or replace function normalize_ar(t text) returns text
language sql immutable as $$
  select lower(regexp_replace(
    translate(coalesce(t, ''), 'أإآىة', 'ااايه'),
    '[ً-ْ\s]', '', 'g'))
$$;

create table hymns (
  id bigint generated always as identity primary key,
  name text not null,
  name_norm text generated always as (normalize_ar(name)) stored,
  created_at timestamptz default now()
);
create index hymns_name_trgm on hymns using gin (name_norm gin_trgm_ops);

-- A version = one sheet set of a hymn. key null = Unknown.
create table versions (
  id bigint generated always as identity primary key,
  hymn_id bigint not null references hymns(id) on delete cascade,
  key text,
  uploader text,
  notes text,
  thumb text,                  -- small preview image path
  created_at timestamptz default now()
);

create table pages (
  id bigint generated always as identity primary key,
  version_id bigint not null references versions(id) on delete cascade,
  path text not null,          -- path in storage bucket "sheets"
  position int not null default 0
);

create table tags (
  id bigint generated always as identity primary key,
  name text not null unique,
  name_norm text generated always as (normalize_ar(name)) stored,
  approved boolean not null default false,   -- admin-added tags are approved
  created_at timestamptz default now()
);
create index tags_name_trgm on tags using gin (name_norm gin_trgm_ops);

create table hymn_tags (
  hymn_id bigint references hymns(id) on delete cascade,
  tag_id bigint references tags(id) on delete cascade,
  primary key (hymn_id, tag_id)
);

create table admins (user_id uuid primary key references auth.users(id) on delete cascade);

create or replace function is_admin() returns boolean
language sql stable security definer as $$
  select exists(select 1 from admins where user_id = auth.uid())
$$;

-- Fuzzy lookups used by the upload form.
create or replace function similar_hymns(q text)
returns table(id bigint, name text, score real) language sql stable as $$
  select id, name, similarity(name_norm, normalize_ar(q)) s
  from hymns where similarity(name_norm, normalize_ar(q)) > 0.4
  order by s desc limit 5
$$;

create or replace function similar_tags(q text)
returns table(id bigint, name text, score real) language sql stable as $$
  select id, name, similarity(name_norm, normalize_ar(q)) s
  from tags where name_norm like '%' || normalize_ar(q) || '%'
     or similarity(name_norm, normalize_ar(q)) > 0.3
  order by s desc limit 6
$$;

-- Admin dashboard: pairs of hymns with near-identical names.
create or replace function similar_hymn_pairs()
returns table(a_id bigint, a_name text, b_id bigint, b_name text, score real) language sql stable as $$
  select a.id, a.name, b.id, b.name, similarity(a.name_norm, b.name_norm) s
  from hymns a join hymns b on a.id < b.id
  where similarity(a.name_norm, b.name_norm) > 0.5
  order by s desc limit 30
$$;

create or replace function merge_hymns(keep bigint, drop_id bigint) returns void
language plpgsql security definer as $$
begin
  if not is_admin() then raise exception 'admin only'; end if;
  update versions set hymn_id = keep where hymn_id = drop_id;
  insert into hymn_tags select keep, tag_id from hymn_tags where hymn_id = drop_id on conflict do nothing;
  delete from hymns where id = drop_id;
end $$;

create or replace function merge_tags(keep bigint, drop_id bigint) returns void
language plpgsql security definer as $$
begin
  if not is_admin() then raise exception 'admin only'; end if;
  insert into hymn_tags select hymn_id, keep from hymn_tags where tag_id = drop_id on conflict do nothing;
  delete from tags where id = drop_id;
end $$;

-- Row Level Security: everyone reads + inserts (uploads go live), only admins update/delete.
alter table hymns enable row level security;
alter table versions enable row level security;
alter table pages enable row level security;
alter table tags enable row level security;
alter table hymn_tags enable row level security;
alter table admins enable row level security;

do $$ declare t text; begin
  foreach t in array array['hymns','versions','pages','tags','hymn_tags'] loop
    execute format('create policy "read" on %I for select using (true)', t);
    execute format('create policy "insert" on %I for insert with check (true)', t);
    execute format('create policy "admin update" on %I for update using (is_admin())', t);
    execute format('create policy "admin delete" on %I for delete using (is_admin())', t);
  end loop;
end $$;
-- Non-admins can only create unapproved tags.
drop policy "insert" on tags;
create policy "insert" on tags for insert with check (approved = false or is_admin());
create policy "self read" on admins for select using (user_id = auth.uid());

-- Storage bucket for sheet images (public read, anyone uploads, admin deletes).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sheets', 'sheets', true, 5242880, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict do nothing;
create policy "sheets upload" on storage.objects for insert with check (bucket_id = 'sheets');
create policy "sheets admin delete" on storage.objects for delete using (bucket_id = 'sheets' and is_admin());

-- Starter tags.
insert into tags (name, approved) values
 ('حركة',true),('محبة',true),('العذراء',true),('تسبيح',true),('قيامة',true),
 ('ميلاد',true),('صليب',true),('توبة',true),('شكر',true),('أطفال',true);
