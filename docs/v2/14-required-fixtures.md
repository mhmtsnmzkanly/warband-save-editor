# WP-01.3 — Required Real Fixtures

Mevcut fixture'lar `10-native-fixture-inventory.md` içinde hash ve mod tablosu bilgisiyle kayıtlıdır. Yalnızca bir Native kaynak ID sırasıyla eşleşen save/mod seti var; Big Diff save `Diplomacy_4.litdum` içindir ve Native oyun mekaniği kanıtı olarak kullanılmaz.

## Gerekli dosya kaynağı

Her save ile mümkünse aynı kurulumdan şu dosyalar sağlanmalıdır:

- Save dosyasının değişmemiş kopyası; orijinal oyun klasörüne yazma yapılmamalı.
- Save'in kaydedildiği mod klasörünün `module.ini` dosyası ve uygulamanın istediği 16 compiled module tablosu.
- Mod için hazırlanmış WMMX metadata varsa aynı mod/build'e ait `.wmmx` dosyası.
- Ekran görüntüsü veya kısa metin notunda save'in oyun adı/mod adı, Native/Warband build bilgisi ve aşağıdaki kampanya durumu.
- Aynı kampanyadan önce/sonra çift save gerekiyorsa her ikisi ve aralarında kullanıcı tarafından yapılan oyun işleminin açıklaması.

Klasör veya exe'nin tamamı gerekmez. `module_version` ya da kayıt sayıları tek başına module provenance sayılmaz. Mevcut `sg00.sav` yanında `module.ini` adı Calradia ve WMMX name Native olduğu için mümkünse bu save'in tam olarak hangi oyun modundan alındığını belirtmek özellikle yararlı olur.

## Kampanya save durumları

| Gerekli save | Doğrulanacak konu | Mevcut durum |
|---|---|---|
| Character creation'dan hemen sonra / ilk gün | Header, `trp_player`, main party, initial level/XP/gold, başlangıç inventory ve sıfır/yok faction state | Mevcut fixture erken başlangıca benzer değerler taşıyor; campaign yaşı kullanıcı tarafından doğrulanmadı. |
| NPC kingdom'a katıldıktan sonra | `players_kingdom`, faction state/leader, player faction, relation matrix, lord roster | Eksik. |
| İlk fief verildikten sonra | Owner slot, current faction, player settlement relation, center ve bound village bağlantıları | Mevcut fixture'da oyuncu owner değil. Eksik. |
| Bağımsız oyuncu / hükümdar | Supporters faction state/leader, player faction, active kingdom, lord membership, ruler/marshal | Eksik. |
| Evli oyuncu ve evlilik öncesi nişanlı | spouse/betrothed reciprocal slotları, role/faction değişimleri | Eksik. |
| Companion party'si ve companion terfisi | `slto_player_companion` → lord/hero state, troop current faction, party link, relation slots | Eksik. |
| İşletme kurulurken, inşaat biterken ve üretim sürerken | Slot 137 type/presence, 138 order, 139 duration, 140 balance, 141–142 prices; owner bağı | Mevcut fixture'da 137–142 sıfır; gerçek işletme örneği yok. |
| Farklı item stack'leri ve modifier/durability | `Item._1`, hit_points, modifier, item kind, stack count, empty sentinel | Fixture'da `_1` değerleri sıfır; miktar semantiği çözülemiyor. Dolu stack ve hasarlı eşya örneği gerekli. |
| Inventory Management skill rank 0 ve yüksek | Kullanılabilir engine kapasitesi, food slot etkisi ve serialized 96 entry ayrımı | Fixture'da rank 0, fakat engine kapasitesi çalıştırılmadı. Rank karşılaştırmalı save + oyun içi kapasite ölçümü gerekli. |
| Pozitif/negatif honor ve farklı lrep reputation | `store_div` signed rounding, effective player relation, clamp ve relation display | Fixture honor 3; negatif honor yok. Negative honor ve upstanding/goodnatured/martial/quarrelsome hedefler gerekli. |
| Savaş öncesi/sonrası ve barış öncesi/sonrası | Faction matrix yönleri, war/peace script yan etkileri, siege/log state | Fixture matrix simetrik; state geçiş çifti yok. |
| Mağlup/inaktif kingdom | `slot_faction_state`, leader sentinel, territory/party state | Fixture'da altı NPC kingdom active; mağlup kingdom yok. |
| Player level artışı öncesi/sonrası | Header `player_level` ile `Troop.level` senkronu ve oyun yükleme ekranı | Yapay edit yalnız serialization alanlarının ayrı olduğunu gösterdi. Gerçek oyun save çiftine ihtiyaç var. |
| Dynamic/absent party örneği | Optional record presence, army leader, party ID/index ilişkisi | Fixture'da 480 record, 453 present ve 27 absent; başka campaign transition doğrulaması yok. |

## Oyun runtime doğrulaması gerekenler

Serializer round-trip ve export testleri oyun içi doğrulama yerine geçmez. Şunlar Warband oyununda kullanıcı tarafından kontrol edilmelidir:

- Export edilmiş altın/attribute/point/renown/honor değişiklikli save'i yüklemek; karakter ekranında doğru değerleri ve seviye/header görüntüsünü incelemek.
- Oyunu bu save'den yeniden kaydetmek, oluşan dosyayı uygulamada açmak ve değişmiş ham/hesaplanan alanları karşılaştırmak.
- Bir item miktarı/stack ve Inventory Management kapasitesini oyun ekranında ölçmek.
- Player relation display değerinin Native `troop_get_player_relation` formülüyle karşılaştırılması; özellikle negatif honor'da bölme sonucu.
- İşletme, fief transferi, faction değişikliği, marriage ve war/peace geçişlerini ilgili UI ve campaign state üzerinden kontrol etmek.

Bu WP'de Warband executable başlatılmadı. Dolayısıyla `IN_GAME_VERIFIED` sonucu yoktur.
