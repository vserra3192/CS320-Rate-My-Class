begin;

alter table public."Reviews"
  add column if not exists workload_out_of_class smallint
    check (workload_out_of_class between 1 and 5),
  add column if not exists author_profile_id uuid
    references public.profiles (id) on delete set null;

create index if not exists reviews_author_profile_id_idx
  on public."Reviews" (author_profile_id);

commit;
