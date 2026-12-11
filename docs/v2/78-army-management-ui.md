# WP-06.2 — Army Management UI

## Ekran

Player bölümünde **Army & Companions** görünümü eklendi. Ekran `createPartyResolver().getMainParty()` sonucunu kullanır; troop stack satırında kayıt adı/simgesi, total, wounded, ham stack flags ve Native prisoner-bit sonucu gösterilir. Mevcut stack adet/yaralı alanları için ayrı Review formu, before/after özeti, Apply ve Cancel akışı vardır. Apply tek undoable EditorSession editidir. Hero stack adedi kapalıdır; yaralı alanı toplam sınırıyla doğrulanır. Kayıt troop satırına tıklamak raw Troops explorer'a gider. Garrison/other-lord army listeleri henüz bu ekranda değildir.

Mahkûm ayrımı yalnız stack flag bitindeki Native `pmf_is_prisoner` eşlemesine dayalı adaydır. Hero/companion stack satırları companion üyeliği diye etiketlenmez. Herhangi bir stack editing, transfer, recruitment, capacity hesabı veya party lifecycle action'ı sunulmaz.

## Kapsam

Mevcut tek Native fixture'da main party bir saved hero stack içerir; bu sayı tüm save'ler için sabit değildir. Ekran yalnız save'deki mevcut stack satırlarını kullanır. Native uyumluluk yoksa raw data erişimi korunur ve semantik party ekranı unavailable olur. Action yalnız mevcut alanı yazar; recruitment, upgrade, transfer, capacity ve party lifecycle davranışı yoktur.

**Durum: DONE_WITH_LIMITATIONS.** Main-party stack görünümü, raw Troops bağlantısı ve WP-06.3 action preview/apply/cancel eklendi. Focused Chromium testi gerçek Apply/Undo round-trip'i doğrular. Companion ayrımı, garrison/prisoner yönetimi ve diğer party listeleri sonraki WP-06 alt işlerine bağlıdır.
