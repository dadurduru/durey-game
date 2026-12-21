# Oturum Devri (Handoff)

- Kullanıcı oturumu bitirmek/kapatmak istediğini belirttiğinde (ör. "çıkıyorum", "kapatıyorum", "bugünlük bu kadar", "devam ederiz", /exit yazmadan önce) önce `/handoff:save` becerisini çalıştır; devir notunu `.claude/handoff/active.md` dosyasına yaz. Onay sorma, doğrudan kaydet.
- Yeni oturum açıldığında `handoff:pickup` en son kaydedilen handoff'u sunar; kaldığımız yerden oradan devam et.
- Handoff metinleri Türkçe yazılsın.
