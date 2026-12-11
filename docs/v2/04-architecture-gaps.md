# WP-01.1 — Mimari Boşluklar ve Genişletilebilirlik

Bu belge yeni oyun yönetim/cheat hedefi için mevcut çekirdeğin üzerine eklenmesi gereken sınırları listeler. **Doğrulandı** kaynakta görülen durum; **Çıkarım/öneri** mevcut sözleşmelerden çıkan düşük müdahaleli olası genişleme yoludur. Bu iş paketinde hiçbir altyapı eklenmemiştir.

## Hedef katmanlarla uyum

| Gelecek katman | Uygunluk | Mevcut temelin yeniden kullanımı | Eksik / risk |
|---|---|---|---|
| Game Data Resolver | Uygun, henüz yok | `game` + `activeModule`, entity reference türleri, WMMX ve Native Module System arşivindeki ID/slot/operation tanımları. | Kayıt kimliği ve indekslerin mod/sürümle eşlenmesi; PC, lord, fief, kingdom, owner, inventory gibi semantik ilişkilerin güven düzeyiyle çözülmesi. Mod override'ları/base Native varsayımlarını bozabilir. |
| Game Services | Uygun, henüz yok | `EditorSession.get`, `schemaAt`, `applyBatch`, `validate` ve extension read-only query yüzeyi. | Semantik sorgular ile güncelleme ayrılmalı; servislerin UI/Lime bağımsız olması; birbiriyle tutarlı değişiklikleri tanımlayan ve domain-validasyonuna sokan API. |
| Game Actions | Kısmi temel | `EditorSession.applyBatch` birden fazla alanı tek undo öğesi yapar; extension exporter/tool altyapısı mevcut. | “Karaktere altın ekle”, “fief devret”, “krallık ilişkisini değiştir” gibi eylem nesnesi; önizleme, önkoşul, diff, uygulama, hata/rollback ve tek undo. `applyBatch` field validation ile sınırlandırılmış, operasyon seviyesi işlem değil. |
| Game Profiles | Uygun, henüz yok | Module settings, entity ID'leri, WMMX slot metadatası, module source zip'teki Native sabitleri. | Native, Warband sürümü ve mod override'larını açık profilde birleştirmek; profile uyumluluk/kanıt kaynağı ve versioning; isim/ID'leri koda gömmemek. |
| Amaçlı edit ekranları | Yüksek uygunluk | Genel `renderPropertyNode`, `renderRecordFields`, `categoryEntries`, Inspector pencereleri ve `EditorSession` korunabilir. | Form verisi preview/validation sonrası Editor API'den geçmeli. Semantik resolver/service olmadan yeni ekranlar yalnızca ham alanları tekrar paketler ve yanlış işlem riski taşır. |

## Önemli boşluklar ve teknik riskler

1. **Mekanik bilgisi çalışma zamanına bağlı değil.** `mb_warband_module_system_1171.zip` işlem kodu tanımları, module kaynak kayıtları, sabitler ve process scriptleri içeriyor. `module_constants.py` içinde örneğin `slot_party_type`, `slot_faction_leader`, `slot_faction_state`, `slot_center_original_faction` ve `slot_troop_leaded_party` sembolleri görüldü. Ancak uygulama bunu import etmez; `parseModule` derlenmiş 16 dosyayı okur. Kaynak kod sembolleri ancak ayrı analizden geçirilip doğrulanmış Profile/Metadata'ya dönüştürülürse kullanılabilir.
2. **İsim ve pozisyon eşlemesi domain kimliği değildir.** Save dizisi indeksi ile module tanımı eşleştirilir. Modda eklenen/yeniden sıralanan içerik, Native indeks sabitlerini geçersiz kılabilir. Sadece Native source'dan alınan sabitlerle özel mod işlemi güvenli sayılmaz.
3. **Player kimliği header ile bağlanmamış.** Header oyuncu adını taşır; uygulama save troop dizisindeki PC kaydını resolver ile kanıtlamaz. Aynı ad/level tek başına kimlik değildir.
4. **Slotlar mod bağımlı ve belirsiz olabilir.** WMMX slot adlarını/tiplerini seçili module tanımına göre sağlar. Native metadata'yı başka moda uygulamak yanlış slot anlamı ve yanlış düzenleme riski oluşturur. Ham değer kaybolmamalı; metadata kaynağı ve eşleşme güveni görünür olmalıdır.
5. **Validator alan/şema odaklıdır.** Referans aralıklarını ve collection boylarını denetler fakat “faction is kingdom”, lord bağlılığı, owner transferi, inventory uygunluğu gibi oyun kurallarını bilmiyor. Hatalı ama encode edilebilir editler geçebilir.
6. **Batch mutation'ın commit aşamasında genel rollback yok.** Bütün düzenlemeler önceden doğrulansa da beklenmeyen mutation/observer/validation hataları için transaction katmanı açıkça görünmüyor. Oyun eylemleri bu garantiyi varsaymamalı.
7. **Uzantı API'si read-only query ve tek edit sağlar.** `game.find` yüzeyseldir; `editor.apply` tek path/value. Daha gelişmiş API için güvenli `resolver`/`services` enjekte edilmesi ve değişikliklerin yine command history doğrulamasından geçmesi gerekir. Uzantı validator'ı ise uygun bir kalite kapısıdır.
8. **Kaynak arşivi runtime kodu değildir.** Arşivde Python kaynakları bulunması bunların tarayıcıda yürütülebileceği anlamına gelmez. Yeni proje hedefi saf istemci JS olduğundan kaynak tanımlarını güvenli bir build-time araştırma/metadata süreciyle ele almak gerekir; uygulamada `eval` veya Python çalıştırma yolu yoktur.
9. **Bütün module semantiği yoktur.** Parser bazı compiled tables okur; menüler, scripts, triggers/operations gibi davranış kaynaklarını semantik forma dönüştürmez. Save'deki trigger kayıtları source operation programı değildir.
10. **Güven kanıtı eksik.** Kullanıcı Native save/module dosyalarını sağlar; bu denetimde oyun executable'ı başlatma, gerçek save üzerinde oyun testi, mod çeşitlerinde semantik doğrulama yapılmadı. `docs/FEATURE_PARITY.md` eski editör parity durumunu takip eder; yeni game mechanics hedefini onaylamaz.

## Önerilen düşük müdahaleli ekleme sırası

1. **WP-01.2 — Native veri/kimlik kanıt tablosu:** Native save şemasındaki kayıtlar ile `mb_warband_module_system_1171.zip` içindeki `module_*.py`, `ID_*.py`, `module_constants.py`, `header_operations.py` ve `process_*.py` sembollerini yalnızca statik inceleyerek kavram/slot/ref haritası çıkar. Her kuralda source symbol, game/module version, arşiv kapsamı, güven seviyesi ve doğrulama durumu yazılsın. Henüz uygulama davranışına bağlamayın.
2. **WP-02 — Game Profile formatı ve Native profile:** İlk profile schema/metadata olarak tanımla; Native indeks/slot varsayımları açıkça sürüm bağlamlı kalsın. Derlenmiş module verisiyle sayım/ID eşleşmesi kontrol edilsin, uyuşmazlıkta semantik action kapansın. Özel modun otomatik Native sayılması engellensin.
3. **WP-03 — Resolver salt okunur prototipi:** Resolver yalnızca sorgu yapsın: player, troop role, party/site type, faction/kingdom, owner ve referans ilişkilerini güven/kanıt bilgisiyle döndürsün. Belirsiz sonuçları sessizce varsaymasın. Test fixture'ları mevcut testlere eklenmeden/edilmeden önce ayrı iş paketinde doğrulama kapsamı kararlaştırılsın.
4. **WP-04 — Game Services ve Action plan sözleşmesi:** UI'dan bağımsız, typed input + precondition + preview diff + domain validation + Editor command application sözleşmesi tanımla. İlk örnek salt-okunur analiz olabilir; mutasyon birden fazla kaydı tek Undo adımı yapmalı.
5. **WP-05 — Amaçlı ekranlar:** Resolver ve action sözleşmeleri doğrulandıktan sonra karakter/krallık/fief gibi ekranları genel schema editor'ın üzerine ince UI katmanı olarak ekle. Ham Game Data kategorisi korunur; tüm mutasyonlar EditorSession hattında kalır.

Bu sıralama öneridir, onaylanmış tasarım değildir. Bu WP'nin doğrulanmış bulgusu, mevcut schema/editor/worker/validation altyapısının korunup genişletilebileceği; fakat oyun aksiyonlarının mevcut field editor'ı ile aynı şey olmadığıdır.
