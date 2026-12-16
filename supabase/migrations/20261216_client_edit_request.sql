-- ============================================================================
-- Bestari Graduation · Pengajuan Edit Data dari Portal Klien (request_edit)
-- Jalankan SEKALI di Supabase > SQL Editor bila tabel portal_submissions punya
-- CHECK constraint pada kolom action. Aman dijalankan ulang.
-- ============================================================================

do $$
declare
  c record;
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.portal_submissions'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%action%'
  loop
    execute format('alter table public.portal_submissions drop constraint %I', c.conname);
  end loop;

  alter table public.portal_submissions
    add constraint portal_submissions_action_check
    check (
      action in (
        'start_selection',
        'submit_selection',
        'complete_final',
        'submit_feedback',
        'skip_feedback',
        'request_edit'
      )
    );
end $$;
