-- Durey - Supabase şeması (sürüm 1)
-- Supabase Dashboard > SQL Editor'a yapıştırıp çalıştırın. Tekrar çalıştırmak güvenlidir (IF NOT EXISTS / OR REPLACE).
--
-- Tasarım: bölüm şablonu (scenes/chapters/chapter_1_ablonu_poc.md) alan alan tablolara ayrılır.
--   chapters              Künye + sahne kurulumu + karar sorusu + yayın durumu / rehber öğretmen onayı
--   chapter_characters    Sahnedeki karakterler (rol, açıklama, konum)
--   dialogue_nodes        Hikâye akışı (konuşan, duygu, metin, efekt)
--   choices               Karar seçenekleri + kısa/uzun vadeli etki + stat etkisi + geri bildirim + sonraki düğüm
--   chapter_versions      Her kayıttan önceki sürüm (geri yükleme)
--   assets                İçerik kütüphanesi: sound | image | background | character
--                         chapter_id NULL = ortak (her bölümde), dolu = yalnızca o bölüm
--   stat_definitions, emotions, choice_types   Sabit listeler (açılır menüler)
--   admins                Yazma yetkisi olan kullanıcılar
-- Oyun ve panel bölümü tek JSON olarak okur/yazar: chapter_json(id) ve save_chapter(json, rev).

-- ------------------------------------------------------------------ yetki
create table if not exists public.admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- ------------------------------------------------------------------ sabit listeler
create table if not exists public.stat_definitions (
  id               text primary key,
  label            text not null,
  min_value        int  not null default 0,
  max_value        int  not null default 100,
  higher_is_better boolean not null default true,
  sort             int  not null default 0
);
create table if not exists public.emotions (
  id    text primary key,
  label text not null,
  sort  int  not null default 0
);
create table if not exists public.choice_types (
  id    text primary key,
  label text not null,
  sort  int  not null default 0
);

insert into public.stat_definitions (id, label, min_value, max_value, higher_is_better, sort) values
  ('stress',      'Stres',           0, 100, false, 1),
  ('self_esteem', 'Özsaygı',         0, 100, true,  2),
  ('ally_trust',  'Empati / İlişki', 0, 100, true,  3)
on conflict (id) do nothing;

insert into public.emotions (id, label, sort) values
  ('neutral','Nötr',1), ('smug','Kendini beğenmiş',2), ('laughing','Gülen',3), ('tense','Gergin',4),
  ('sad','Üzgün',5), ('happy','Mutlu',6), ('angry','Kızgın',7), ('surprised','Şaşkın',8), ('scared','Korkmuş',9)
on conflict (id) do nothing;

insert into public.choice_types (id, label, sort) values
  ('passive','Pasif (Boyun Eğici)',1), ('aggressive','Agresif (Tepkisel)',2), ('assertive','Atılgan (Sınır Çizen)',3)
on conflict (id) do nothing;

-- ------------------------------------------------------------------ bölümler
create table if not exists public.chapters (
  id               text primary key check (id ~ '^CH[0-9]{2}_[A-Z0-9_]{1,40}$'),
  title            text not null default '',
  sort_order       int  not null default 0,
  -- Künye
  target_audience  text not null default '',
  theme            text not null default '',
  target_skill     text not null default '',
  notes            text not null default '',
  -- Sahne kurulumu
  location         text not null default '',
  background_id    text,
  ambient_sound_id text,
  initial_stats    jsonb not null default '{}'::jsonb,
  -- Karar düğümü
  decision_prompt  text not null default '',
  -- Yayın ve inceleme
  status           text not null default 'draft' check (status in ('draft','in_review','published')),
  reviewed_by      text not null default '',
  reviewed_at      date,
  rev              int  not null default 1,
  updated_at       timestamptz not null default now(),
  updated_by       uuid default auth.uid()
);

create table if not exists public.assets (
  id           text primary key check (id ~ '^[a-z0-9_]{2,40}$'),
  type         text not null check (type in ('sound','image','background','character')),
  chapter_id   text references public.chapters(id) on update cascade on delete restrict,  -- NULL = ortak
  label        text not null default '',
  storage_path text,          -- sound/image: 'media' kovasındaki yol
  mime         text,
  size_bytes   int,
  meta         jsonb not null default '{}'::jsonb,
  -- meta örnekleri:
  --   sound:      {"volume":0.6, "max_duration":3.5}
  --   background: {"image":"img_id", "focus":"45% 60%", "intro_sfx":"bell", "positions":{"far_left":{"x":0.15,"bottom":0,"height":0.72}}}
  --   character:  {"image":"img_id", "crop":[x,y,w,h] | null, "default_name":"Kerem"}
  created_at   timestamptz not null default now(),
  created_by   uuid default auth.uid(),
  updated_at   timestamptz,
  deleted_at   timestamptz
);
create index if not exists assets_scope_idx on public.assets (chapter_id, type) where deleted_at is null;

do $$ begin
  alter table public.chapters add constraint chapters_background_fk foreign key (background_id) references public.assets(id) on update cascade;
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.chapters add constraint chapters_ambient_fk foreign key (ambient_sound_id) references public.assets(id) on update cascade;
exception when duplicate_object then null; end $$;

create table if not exists public.chapter_characters (
  chapter_id   text not null references public.chapters(id) on update cascade on delete cascade,
  character_id text not null references public.assets(id) on update cascade,
  display_name text not null,
  role         text not null default '',
  description  text not null default '',
  position     text not null check (position in ('far_left','center_left','center','center_right','far_right')),
  sort         int  not null default 0,
  primary key (chapter_id, character_id),
  unique (chapter_id, position)
);

create table if not exists public.dialogue_nodes (
  chapter_id text not null references public.chapters(id) on update cascade on delete cascade,
  seq        int  not null,
  speaker    text not null,              -- 'narrator' ya da bu bölümün karakter ID'si
  emotion    text not null default 'neutral' references public.emotions(id),
  text       text not null,
  sfx_id     text references public.assets(id) on update cascade,
  primary key (chapter_id, seq)
);

create table if not exists public.choices (
  chapter_id        text not null references public.chapters(id) on update cascade on delete cascade,
  option_code       text not null check (option_code ~ '^OPT_[A-Z]$'),
  seq               int  not null,
  label             text not null,                         -- Oyuncu aksiyonu (seçim)
  choice_type       text not null references public.choice_types(id),  -- İletişim türü
  short_term_effect text not null default '',              -- Kısa vadeli etki
  long_term_effect  text not null default '',              -- Uzun vadeli / mekanik etki (açıklama)
  stats_impact      jsonb not null default '{}'::jsonb,    -- {"stress":25,"self_esteem":-20}
  unlocks           text not null default '',              -- Açılan kilit (örn. "Grup İçi Adalet")
  outcome_narrative text not null default '',              -- Geri bildirim: ne oldu
  feedback_note     text not null default '',              -- Farkındalık notu
  next_node         text not null default '',              -- Sonraki düğüm / bölüm (örn. CH02_OVERLOAD)
  sfx_id            text references public.assets(id) on update cascade,
  primary key (chapter_id, option_code),
  unique (chapter_id, seq)
);

create table if not exists public.chapter_versions (
  id         bigint generated always as identity primary key,
  chapter_id text not null references public.chapters(id) on update cascade on delete cascade,
  rev        int  not null,
  snapshot   jsonb not null,
  saved_at   timestamptz not null default now(),
  saved_by   uuid
);
create index if not exists chapter_versions_idx on public.chapter_versions (chapter_id, rev desc);

-- ------------------------------------------------------------------ bölüm <-> JSON
-- Oyunun okuduğu biçim (web/js/chapter_db.js bunu doğrular).
create or replace function public.chapter_json(p_id text) returns jsonb
language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'schema_version', 1,
    'chapter_id', c.id,
    'title', c.title,
    'sort_order', c.sort_order,
    'status', c.status,
    'rev', c.rev,
    'notes', c.notes,
    'review', jsonb_build_object('reviewed_by', c.reviewed_by, 'reviewed_at', c.reviewed_at),
    'metadata', jsonb_build_object('target_audience', c.target_audience, 'theme', c.theme, 'target_skill', c.target_skill),
    'scene_setup', jsonb_build_object(
      'location', c.location,
      'background_asset', coalesce(c.background_id, ''),
      'ambient_audio', coalesce(c.ambient_sound_id, ''),
      'initial_stats', c.initial_stats,
      'characters', coalesce((
        select jsonb_agg(jsonb_build_object('id', cc.character_id, 'name', cc.display_name, 'role', cc.role,
                                            'description', cc.description, 'position', cc.position) order by cc.sort)
        from public.chapter_characters cc where cc.chapter_id = c.id), '[]'::jsonb)),
    'dialogue_nodes', coalesce((
      select jsonb_agg(jsonb_build_object('id', 'N' || lpad(d.seq::text, 2, '0'), 'speaker', d.speaker, 'emotion', d.emotion,
                                          'text', d.text, 'sfx', coalesce(d.sfx_id, '')) order by d.seq)
      from public.dialogue_nodes d where d.chapter_id = c.id), '[]'::jsonb),
    'decision_node', jsonb_build_object(
      'prompt', c.decision_prompt,
      'choices', coalesce((
        select jsonb_agg(jsonb_build_object('id', o.option_code, 'label', o.label, 'type', o.choice_type,
          'short_term_effect', o.short_term_effect, 'long_term_effect', o.long_term_effect,
          'stats_impact', o.stats_impact, 'unlocks', o.unlocks,
          'outcome_narrative', o.outcome_narrative, 'feedback_note', o.feedback_note,
          'next_node', o.next_node, 'sfx', coalesce(o.sfx_id, '')) order by o.seq)
        from public.choices o where o.chapter_id = c.id), '[]'::jsonb)))
  from public.chapters c where c.id = p_id;
$$;

-- Tek işlemde kaydeder. p_rev = 0: yeni bölüm. Aksi halde rev eşleşmezse hata (başkası değiştirmiş).
create or replace function public.save_chapter(p jsonb, p_rev int) returns int
language plpgsql security invoker set search_path = public as $$
declare
  v_id  text := p->>'chapter_id';
  v_cur public.chapters;
  v_rev int;
  i     int;
  e     jsonb;
begin
  if not public.is_admin() then raise exception 'Yetki yok: yönetici olarak giriş yapın.' using errcode = '42501'; end if;
  select * into v_cur from public.chapters where id = v_id for update;
  if p_rev = 0 then
    if found then raise exception 'Bölüm % zaten var.', v_id using errcode = '23505'; end if;
    insert into public.chapters (id) values (v_id);
    v_rev := 1;
  else
    if not found then raise exception 'Bölüm % yok.', v_id using errcode = 'P0002'; end if;
    if v_cur.rev <> p_rev then
      raise exception 'Bu bölüm sen açtıktan sonra değiştirildi (%). Sayfayı yenileyip tekrar dene.', v_cur.updated_at using errcode = '40001';
    end if;
    insert into public.chapter_versions (chapter_id, rev, snapshot, saved_by) values (v_id, v_cur.rev, public.chapter_json(v_id), auth.uid());
    v_rev := v_cur.rev + 1;
  end if;

  update public.chapters set
    title            = coalesce(p->>'title', ''),
    sort_order       = coalesce((p->>'sort_order')::int, 0),
    notes            = coalesce(p->>'notes', ''),
    target_audience  = coalesce(p#>>'{metadata,target_audience}', ''),
    theme            = coalesce(p#>>'{metadata,theme}', ''),
    target_skill     = coalesce(p#>>'{metadata,target_skill}', ''),
    location         = coalesce(p#>>'{scene_setup,location}', ''),
    background_id    = nullif(p#>>'{scene_setup,background_asset}', ''),
    ambient_sound_id = nullif(p#>>'{scene_setup,ambient_audio}', ''),
    initial_stats    = coalesce(p#>'{scene_setup,initial_stats}', '{}'::jsonb),
    decision_prompt  = coalesce(p#>>'{decision_node,prompt}', ''),
    status           = coalesce(nullif(p->>'status', ''), 'draft'),
    reviewed_by      = coalesce(p#>>'{review,reviewed_by}', ''),
    reviewed_at      = nullif(p#>>'{review,reviewed_at}', '')::date,
    rev              = v_rev,
    updated_at       = now(),
    updated_by       = auth.uid()
  where id = v_id;

  delete from public.chapter_characters where chapter_id = v_id;
  i := 0;
  for e in select * from jsonb_array_elements(coalesce(p#>'{scene_setup,characters}', '[]'::jsonb)) loop
    i := i + 1;
    insert into public.chapter_characters (chapter_id, character_id, display_name, role, description, position, sort)
    values (v_id, e->>'id', coalesce(e->>'name', ''), coalesce(e->>'role', ''), coalesce(e->>'description', ''), e->>'position', i);
  end loop;

  delete from public.dialogue_nodes where chapter_id = v_id;
  i := 0;
  for e in select * from jsonb_array_elements(coalesce(p->'dialogue_nodes', '[]'::jsonb)) loop
    i := i + 1;
    insert into public.dialogue_nodes (chapter_id, seq, speaker, emotion, text, sfx_id)
    values (v_id, i, e->>'speaker', coalesce(nullif(e->>'emotion', ''), 'neutral'), coalesce(e->>'text', ''), nullif(e->>'sfx', ''));
  end loop;

  delete from public.choices where chapter_id = v_id;
  i := 0;
  for e in select * from jsonb_array_elements(coalesce(p#>'{decision_node,choices}', '[]'::jsonb)) loop
    i := i + 1;
    insert into public.choices (chapter_id, option_code, seq, label, choice_type, short_term_effect, long_term_effect,
                                stats_impact, unlocks, outcome_narrative, feedback_note, next_node, sfx_id)
    values (v_id, 'OPT_' || chr(64 + i), i, coalesce(e->>'label', ''), e->>'type',
            coalesce(e->>'short_term_effect', ''), coalesce(e->>'long_term_effect', ''),
            coalesce(e->'stats_impact', '{}'::jsonb), coalesce(e->>'unlocks', ''),
            coalesce(e->>'outcome_narrative', ''), coalesce(e->>'feedback_note', ''),
            coalesce(e->>'next_node', ''), nullif(e->>'sfx', ''));
  end loop;
  return v_rev;
end $$;

-- ------------------------------------------------------------------ RLS (satır güvenliği)
alter table public.admins             enable row level security;
alter table public.stat_definitions   enable row level security;
alter table public.emotions           enable row level security;
alter table public.choice_types       enable row level security;
alter table public.chapters           enable row level security;
alter table public.assets             enable row level security;
alter table public.chapter_characters enable row level security;
alter table public.dialogue_nodes     enable row level security;
alter table public.choices            enable row level security;
alter table public.chapter_versions   enable row level security;

-- Herkes (oyuncular): sabit listeleri, silinmemiş içeriği ve YAYINDAKİ bölümleri okur.
-- Yöneticiler: her şeyi okur ve yazar.
do $$
declare t text;
begin
  for t in select unnest(array['stat_definitions','emotions','choice_types']) loop
    execute format('drop policy if exists read_all on public.%I', t);
    execute format('create policy read_all on public.%I for select using (true)', t);
    execute format('drop policy if exists admin_write on public.%I', t);
    execute format('create policy admin_write on public.%I for all using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

drop policy if exists read_self on public.admins;
create policy read_self on public.admins for select using (user_id = auth.uid());

drop policy if exists read_published on public.chapters;
create policy read_published on public.chapters for select using (status = 'published' or public.is_admin());
drop policy if exists admin_write on public.chapters;
create policy admin_write on public.chapters for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists read_live on public.assets;
create policy read_live on public.assets for select using (deleted_at is null or public.is_admin());
drop policy if exists admin_write on public.assets;
create policy admin_write on public.assets for all using (public.is_admin()) with check (public.is_admin());

do $$
declare t text;
begin
  for t in select unnest(array['chapter_characters','dialogue_nodes','choices']) loop
    execute format('drop policy if exists read_visible on public.%I', t);
    execute format('create policy read_visible on public.%I for select using (exists (select 1 from public.chapters c where c.id = chapter_id and (c.status = ''published'' or public.is_admin())))', t);
    execute format('drop policy if exists admin_write on public.%I', t);
    execute format('create policy admin_write on public.%I for all using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

drop policy if exists admin_all on public.chapter_versions;
create policy admin_all on public.chapter_versions for all using (public.is_admin()) with check (public.is_admin());

grant execute on function public.chapter_json(text) to anon, authenticated;
grant execute on function public.save_chapter(jsonb, int) to authenticated;
grant execute on function public.is_admin() to anon, authenticated;

-- ------------------------------------------------------------------ dosya deposu (Storage)
-- 'media' kovası: herkes okur (oyun), yalnızca yöneticiler yükler/siler.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 15728640,
        array['image/png','image/jpeg','image/webp','audio/ogg','audio/mpeg','audio/wav','audio/x-wav'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists media_admin_insert on storage.objects;
create policy media_admin_insert on storage.objects for insert to authenticated with check (bucket_id = 'media' and public.is_admin());
drop policy if exists media_admin_update on storage.objects;
create policy media_admin_update on storage.objects for update to authenticated using (bucket_id = 'media' and public.is_admin());
drop policy if exists media_admin_delete on storage.objects;
create policy media_admin_delete on storage.objects for delete to authenticated using (bucket_id = 'media' and public.is_admin());
