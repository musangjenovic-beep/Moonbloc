create table public.studio_projects (
  owner_id uuid not null references auth.users (id) on delete cascade,
  project_id text not null,
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (owner_id, project_id)
);

alter table public.studio_projects enable row level security;

grant select, insert, update, delete on public.studio_projects to authenticated;

create policy "Users can read their own studio projects"
  on public.studio_projects for select to authenticated
  using ((select auth.uid()) = owner_id);

create policy "Users can create their own studio projects"
  on public.studio_projects for insert to authenticated
  with check ((select auth.uid()) = owner_id);

create policy "Users can update their own studio projects"
  on public.studio_projects for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy "Users can delete their own studio projects"
  on public.studio_projects for delete to authenticated
  using ((select auth.uid()) = owner_id);
