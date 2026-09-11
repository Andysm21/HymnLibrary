-- Run once in Supabase → SQL Editor (after 002).

-- Tag assignments can now wait for admin approval.
alter table hymn_tags add column if not exists approved boolean not null default true;
alter table hymn_tags add column if not exists added_by text;
alter table hymn_tags add column if not exists created_at timestamptz default now();

-- Site switch: off now (tags apply instantly), turn on at go-live from the admin panel.
create table if not exists settings (key text primary key, value boolean not null);
insert into settings (key, value) values ('require_tag_approval', false) on conflict do nothing;
alter table settings enable row level security;
create policy "read" on settings for select using (true);
create policy "admin write" on settings for all using (is_admin()) with check (is_admin());

-- While the switch is on, anything a non-admin adds starts unapproved.
create or replace function tag_link_approval() returns trigger
language plpgsql security definer as $$
begin
  if not is_admin() and (select value from settings where key = 'require_tag_approval') then
    new.approved := false;
  end if;
  return new;
end $$;

drop trigger if exists hymn_tags_approval on hymn_tags;
create trigger hymn_tags_approval before insert on hymn_tags
for each row execute function tag_link_approval();

create or replace function tag_approval() returns trigger
language plpgsql security definer as $$
begin
  if not is_admin() and (select value from settings where key = 'require_tag_approval') then
    new.approved := false;
  end if;
  return new;
end $$;

drop trigger if exists tags_approval on tags;
create trigger tags_approval before insert on tags
for each row execute function tag_approval();
