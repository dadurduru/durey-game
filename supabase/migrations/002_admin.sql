-- Yönetici kullanıcısını yetkilendirir.
-- ÖNCE: Dashboard > Authentication > Users > "Add user" > "Create new user"
--   Email: admin@example.com   Password: admin123   [x] Auto Confirm User
-- (Panelde kullanıcı adı "admin" yazılır; panel bunu admin@example.com'a çevirir.)
-- SONRA bu dosyayı SQL Editor'da çalıştırın.
insert into public.admins (user_id)
select id from auth.users where email = 'admin@example.com'
on conflict (user_id) do nothing;

-- Kontrol: 1 satır dönmeli
select u.email, a.created_at from public.admins a join auth.users u on u.id = a.user_id;
