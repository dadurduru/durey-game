-- API rollerine tablo erişimi (GRANT).
-- Yeni Supabase projelerinde SQL ile oluşturulan tablolar anon/authenticated rollerine otomatik açılmaz;
-- açılmazsa REST API 403 (permission denied) döner. Kim neyi görür/yazar sorusunu yine RLS kuralları
-- (001_init.sql) belirler: oyuncular yalnızca yayındakini okur, yazma yalnızca admins tablosundakilere açık.
grant usage on schema public to anon, authenticated;

grant select on public.stat_definitions, public.emotions, public.choice_types,
                public.chapters, public.assets, public.chapter_characters,
                public.dialogue_nodes, public.choices
  to anon, authenticated;

grant insert, update, delete on public.stat_definitions, public.emotions, public.choice_types,
                                public.chapters, public.assets, public.chapter_characters,
                                public.dialogue_nodes, public.choices
  to authenticated;

grant select, insert on public.chapter_versions to authenticated;
grant select on public.admins to authenticated;

-- Storage: dosyayı üzerine yazma (upsert) ve listeleme için yöneticiye okuma izni de gerekir.
drop policy if exists media_admin_select on storage.objects;
create policy media_admin_select on storage.objects for select to authenticated using (bucket_id = 'media' and public.is_admin());
