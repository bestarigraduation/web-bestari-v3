-- ============================================================================
-- Bestari Graduation · Portal FG + Google Calendar + Pengecekan RAW
-- Jalankan SEKALI di Supabase > SQL Editor SEBELUM versi web baru dipasang.
-- Aman dijalankan ulang (memakai IF NOT EXISTS).
-- ============================================================================

-- 1. Status alur kerja FG per klien (cek RAW, ID acara Calendar, antrean kunci folder)
alter table public.clients
  add column if not exists fg_workflow jsonb;

-- 2. Detail lengkap klien untuk Portal Tim FG (WA, Instagram, add-on, folder RAW, progres RAW)
alter table public.fg_sessions
  add column if not exists fg_detail jsonb;

-- 3. Email, WhatsApp, dan pilihan Google Calendar per fotografer
alter table public.studio_settings
  add column if not exists photographer_profiles jsonb not null default '{}'::jsonb;

-- 4. Izinkan aksi baru 'mark_raw_uploaded' dari Portal Tim FG.
--    Bila kolom action punya CHECK constraint lama (hanya 2 aksi), constraint itu diganti.
do $$
declare
  c record;
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.fg_updates'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%action%'
  loop
    execute format('alter table public.fg_updates drop constraint %I', c.conname);
  end loop;

  alter table public.fg_updates
    add constraint fg_updates_action_check
    check (action in ('mark_photo_session', 'mark_jpg_uploaded', 'mark_raw_uploaded'));
end $$;

-- 5. Periksa kebijakan RLS tabel fg_updates. Bila ada kebijakan INSERT yang membatasi
--    nilai action (mis. "action in ('mark_photo_session','mark_jpg_uploaded')"),
--    tambahkan 'mark_raw_uploaded' ke kebijakan tersebut.
select policyname, cmd, qual, with_check
from pg_policies
where schemaname = 'public' and tablename = 'fg_updates';
