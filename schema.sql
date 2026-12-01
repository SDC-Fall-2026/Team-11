-- Student profiles. One row per signed-in user.
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  major text,
  year text,
  completed_courses text[] default '{}',
  current_courses text[] default '{}',
  interests text[] default '{}',
  role text default 'underclassman' check (role in ('underclassman', 'upperclassman')),
  created_at timestamptz default now()
);

-- The CS courses we cover.
create table public.courses (
  code text primary key,
  title text not null,
  credits text,
  terms_offered text,
  source_url text,
  checked_on date
);

-- Prerequisites. Same group_no = OR. Different group_no = AND.
create table public.prereqs (
  id bigint generated always as identity primary key,
  course_code text not null,
  group_no int not null,
  option_code text not null
);

-- Major requirements.
create table public.requirements (
  id bigint generated always as identity primary key,
  major text not null,
  category text not null,
  course_code text not null,
  needed_count int default 1
);

-- Questions students post.
create table public.questions (
  id bigint generated always as identity primary key,
  author_id uuid references auth.users(id) on delete set null,
  course_code text,
  title text not null,
  body text,
  created_at timestamptz default now()
);

-- Answers from upperclassmen (from the site or the Google Form).
create table public.answers (
  id bigint generated always as identity primary key,
  question_id bigint references public.questions(id) on delete cascade,
  author_id uuid references auth.users(id) on delete set null,
  course_code text,
  body text not null,
  author_year text,
  approved boolean default false,
  source text default 'site' check (source in ('site', 'form')),
  created_at timestamptz default now()
);

-- Pieces of web pages and answers the chatbot searches.
create table public.chunks (
  id bigint generated always as identity primary key,
  content text not null,
  source_url text,
  source_type text check (source_type in ('official', 'student')),
  course_code text,
  embedding vector(1536)
);

-- Lock every table until we write rules that open it up.
alter table public.profiles enable row level security;
alter table public.courses enable row level security;
alter table public.prereqs enable row level security;
alter table public.requirements enable row level security;
alter table public.questions enable row level security;
alter table public.answers enable row level security;
alter table public.chunks enable row level security;

create or replace function public.match_chunks(
  query_embedding vector(1536),
  match_count int default 5,
  filter_type text default null
)
returns table (
  id bigint,
  content text,
  source_url text,
  source_type text,
  course_code text,
  similarity float
)
language sql stable
set search_path = public, extensions
as $$
  select c.id, c.content, c.source_url, c.source_type, c.course_code,
         1 - (c.embedding <=> query_embedding) as similarity
  from public.chunks c
  where c.embedding is not null
    and (filter_type is null or c.source_type = filter_type)
  order by c.embedding <=> query_embedding
  limit match_count;
$$;

alter table public.chunks drop constraint if exists chunks_source_type_check;
alter table public.chunks add constraint chunks_source_type_check
  check (source_type in ('official', 'student', 'community'));
-- Profiles are private: a signed-in user can only read, add and update their own row.
drop policy if exists "read own profile" on public.profiles;
drop policy if exists "insert own profile" on public.profiles;
drop policy if exists "update own profile" on public.profiles;

create policy "read own profile" on public.profiles
  for select to authenticated
  using (auth.uid() = id);

create policy "insert own profile" on public.profiles
  for insert to authenticated
  with check (auth.uid() = id);

create policy "update own profile" on public.profiles
  for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);
drop policy "post own question" on public.questions;
create table public.usage_counts (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  kind text not null,
  count int not null default 0,
  primary key (user_id, day, kind)
);
alter table public.usage_counts enable row level security;

create or replace function public.use_quota(p_user uuid, p_kind text, p_limit int)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  new_count int;
begin
  insert into public.usage_counts (user_id, day, kind, count)
  values (p_user, (now() at time zone 'America/Chicago')::date, p_kind, 1)
  on conflict (user_id, day, kind)
  do update set count = usage_counts.count + 1
  where usage_counts.count < p_limit
  returning count into new_count;
  return new_count is not null;
end;
$$;

revoke execute on function public.use_quota(uuid, text, int) from public, anon, authenticated;