# WP-02.1 — Native Profile

## Kaynak kapsamı

Profil `mb_warband_module_system_1171.zip` içindeki Module System 1.171 kaynaklarına (`module_constants.py`, `header_troops.py`, `header_parties.py`, `ID_*.py`) ve mevcut `tests/fixtures/native_sav_and_module/Native.wmmx` dosyasına dayanır. Kaynak arşiv SHA-256: `b8d5095031ed2b9df0a4020097bea06b6137022a52cd24a9d5c6b575444b16e1`. Game version 1174 / module version 0, mevcut fixture gözlemidir; profilin kanıt kapsamı bunun ötesine genellenmez.

## Tanımlar

`nativeProfile` içinde compiled ID ile çözülen kimlikler: `troops.trp_player`, `parties.p_main_party`, `factions.fac_player_faction`, `factions.fac_player_supporters_faction` ve `variables.player_honor`, `player_right_to_rule`, `players_kingdom`. İndeksler sabit kodlanmaz. Global değişkenler `module.variables` içinden isimle çözülür.

Profil slotları kaynak sembol ve sürüm taşır. Troop slots: occupation 2, renown 7, leaded party 10, current center 12, player relation 22, spouse 30, betrothed 34, lord reputation 52, relation start 0; relation slots için reserved boundary 165. Faction slots: marshal 8, leader 11, state 21. Party slots: type 0, town lord 7, center player relation 26, village bound center 120. Enterprise slotları 137–142 arasında tanımlıdır. Kaynakta `slot_center_player_enterprise_consumption_order` ve `slot_center_player_enterprise_days_until_complete` ikisi de 139'dur; ilki “not used” açıklaması taşır. Bu alias bilinçli biçimde profile'da korunur, ikisine farklı anlam atfedilmez.

Enums `slto_*`, `sfs_*`, `spt_*`, `lrep_*`; troop ve prisoner stack flag değerleri ilgili header kaynaklarından kaydedilmiştir. Kaynak dosyaları/sürümü her item üzerinde bulunur. WMMX grupları (`$trp_kingdom_lords`, `$trp_kingdom_ladies`, `$p_towns`, vb.) WMMX profile grup metadata'sıdır; bunlar dynamic save role/party durumunun tek başına kanıtı sayılmaz.

## Referans uyumluluk

`referenceTables` WP-01.3'te kullanılan aynı `SHA256(UTF8(ids.join("\n")))` değerlerini saklar: troops 1,072; factions 34; parties 240; item_kinds 620; party_templates 63; variables 1,259. Uyumluluk gerekli sembolleri, save troop/faction/item sayımlarını, global-variable dizisinin compiled variable indekslerini kapsamasını, `trp_player` kaydını ve `p_main_party` içinde oyuncu troop'unu da kontrol eder. Native save global-variable dizisi 2,048 elemanlıdır; bu nedenle `variables.txt` satır sayısına eşit olması beklenmez. Save party sayısı dynamic olduğu için compiled `parties.txt` sayısıyla eşitlenmez.

Header'dan game version 1174 ve module version 0; `module.ini`/WMMX'ten Native isim/sürüm beklenir. İsim farkı gizlenmez. Native etiketli fixture'ın compiled sıraları eşleşir, ancak `module.ini` `Calradia`, WMMX adı `Native` olduğundan sonuç `PARTIAL_MATCH`'tir. WMMX yoksa uyumluluk kanıtı kısmi kalır. Aynı module_version veya tablo adedi farklı modları Native yapmaz; farklı fingerprint veya eksik identity `MISMATCH` verir. Hash eşitliği yalnız referans ID sırasını doğrular, scriptleri ve save provenance'ını değil.

## Capability ve sınırlamalar

Doğrudan parse edilen ve kontrollü edit yolu WP-01.3'te test edilen gold, attributes/puanlar, renown, honor ve right-to-rule capability'leri `EDIT_PIPELINE_VERIFIED` olarak etiketlenmiştir; runtime davranışı iddia edilmez. Skills/proficiencies, health/XP, equipment, relation components, kingdom/settlement mapping koşullu veya araştırma bekliyor. Item amount/capacity, effective relations ve enterprise lifecycle/ownership `NEEDS_RESEARCH` durumundadır. Resolver ve Game Actions bu profile dahil değildir.

Evidence status'ları (`SOURCE_VERIFIED`, `SCHEMA_VERIFIED`, `SAVE_VERIFIED`, `ROUNDTRIP_VERIFIED`, `EDIT_REPARSE_VERIFIED`, `UNDO_REDO_VERIFIED`, `EXPORT_VERIFIED`, `IN_GAME_VERIFIED`, `INFERRED`, `UNKNOWN`) ayrı kanıt etiketleridir. Kaynak dosyalarına referans `nativeProfile.evidenceReferences` ve her sembol/slot tanımında bulunur. Warband oyununda doğrulama yapılmadığından `IN_GAME_VERIFIED` hiçbir yerde atanmaz.
