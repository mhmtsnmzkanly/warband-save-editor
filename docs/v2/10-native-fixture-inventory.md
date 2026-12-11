# WP-01.3 — Native Fixture Inventory

Bu envanter save, compiled module, kaynak paketi ve WMMX sürümlerini ayrı kaydeder. Module version ve entity sayıları tek başına save/mod eşleşmesini kanıtlamaz.

## Kaynak ve fixture kimlikleri

| Artifact | Sürüm / kimlik | Boyut | SHA-256 | Eşleşme durumu |
|---|---|---:|---|---|
| Native Module System arşivi | Module System 1.171; `Module_system 1.171/` | 1,387,976 bytes | `b8d5095031ed2b9df0a4020097bea06b6137022a52cd24a9d5c6b575444b16e1` | Kaynak sürümü doğrulandı. Oyun save sürümünden ayrıdır. |
| Native etiketli fixture save | `tests/fixtures/native_sav_and_module/sg00.sav`; game_version 1174; module_version 0 | 3,052,790 bytes | `bc1dcf30539d5455981c51cd0f39d7fc042c549e44e7e284b945441f037259c8` | Parser/serializer round-trip başarılı. Save header'ında mod adı bulunmuyor. |
| Native fixture derlenmiş tablolar | `tests/fixtures/native_sav_and_module/`; `module.ini module_name=Calradia`; `compatible_with_warband=1`; `compatible_multiplayer_version_no=1170` | 16 gerekli dosya | Bu envanter testleri tablo ID sıra fingerprint'lerini korur; save dosyasıyla birlikte bulunan fixture. | Native Module System 1.171 `ID_*.py` ile troop, faction, party, item ve party-template sıraları 0 farkla eşleşiyor. `module_name` WMMX adıyla aynı değil. |
| Native WMMX metadata | `tests/fixtures/native_sav_and_module/Native.wmmx`; WMMX moduleName `Native`; version `0`; 35 custom type | — | Yalnızca test fixture metadata | Save module_version 0 ile sürüm alanı aynı; WMMX name `Native` ile `module.ini` `Calradia` farklı. Parser WMMX adını doğrulanmış mod kimliği olarak kullanmaz. |
| Big Diff gerçek fixture | `tests/fixtures/sg00-big-diff-module.sav`; game_version 1174; module_version 0; `big-diff-module/module.ini module_name=Diplomacy_4.litdum` | 10,434,111 bytes | `89241a573b5bb3144dc953a49de2364b122dbf64d15777eb762248b45ed40f9f` | Round-trip mevcut testlerde başarılı. Native kampanya örneği değildir; karşılaştırma fixture'ı olarak envantere alındı. |

Big Diff module fixture'ında da 16 gerekli compiled tablo bulunur; bu fixture için `tests/fixtures/native_sav_and_module/Native.wmmx` eşleşen metadata değildir. Her iki save'in `module_version=0` olması tek başına aynı mod olduklarını göstermez.

## Derlenmiş mod tablo sayıları

| Tablo | Native etiketli fixture | Big Diff fixture |
|---|---:|---:|
| factions | 34 | 34 |
| info_pages | 6 | 9 |
| item_kinds | 620 | 1,035 |
| map_icons | 189 | 203 |
| menus | 217 | 276 |
| meshes | 555 | 645 |
| particle_systems | 60 | 70 |
| parties | 240 | 251 |
| party_templates | 63 | 85 |
| quests | 91 | 96 |
| scenes | 554 | 672 |
| strings | 3,399 | 4,178 |
| tableau_materials | 55 | 54 |
| troops | 1,072 | 1,079 |
| variables | 1,259 | 1,342 |

`parseModule` 16 dosyanın hepsini parse etti. Save modelindeki troop/faction koleksiyonları Native fixture için 1,072/34; party kayıtları 480'dir. Party save sayısının static `parties.txt` sayısından farklı olması dynamic runtime party kayıtlarının bulunduğunu gösterir.

## Sembolik ID sırası doğrulaması

Compiled tabloların her satırdaki `id` dizisi, `mb_warband_module_system_1171.zip` içindeki karşılık gelen `ID_*.py` içindeki sayısal sırayla karşılaştırıldı. Fingerprint, ID'lerin UTF-8 yazılıp aralarına tek `\n` konarak hesaplanan SHA-256 değeridir.

| Tablo | Count | İlk / son ID | Native compiled ID sıra SHA-256 | ID_*.py farkı |
|---|---:|---|---|---:|
| troops | 1,072 | `trp_player` / `trp_coop_companion_equipment_sets_end` | `5af0185af1aabe14e7ca54dd7c70bc30274cee783c40b22a2b415409207e99df` | 0 |
| factions | 34 | `fac_no_faction` / `fac_ccoop_all_stars` | `57b95f2ad9c9e85f4faf18a2ae6cbec169323137f038d4a59c5459ce0002c924` | 0 |
| parties | 240 | `p_main_party` / `p_reserved_5` | `b40b4f659245d5a284d6d069c9c50606ea454d87d9692415343a3259a7c7cb6e` | 0 |
| item_kinds | 620 | `itm_no_item` / `itm_ccoop_new_items_end` | `6d1e66a995acf7a3bb873dab6a17a90dfb79cb54d65b43f05a89b8d5f43bd962` | 0 |
| party_templates | 63 | `pt_none` / `pt_leaded_looters` | `56d07e009d6600843ff80e4892f4bef3935217efb08eee225e1ddec523aba850` | 0 |

Bu, compiled tabloların belirtilen beş namespace'inde Module System 1.171 ID sırasına güçlü kaynak kanıtıdır. Save'in bu exact module ile hangi oyun sürecinde üretildiğini veya oyunun WMMX metadata'sını kullandığını kanıtlamaz.

Diğer compiled entity ID listeleri de iki fixture için fingerprint'lendi; hash girdisi aynı `id\n` sırasıdır. Böylece fixture mod listeleri kayıtlarda eksiksiz karşılaştırılabilir.

| ID listesi | Native fixture count / SHA-256 | Big Diff count / SHA-256 |
|---|---|---|
| factions | 34 / `57b95f2ad9c9e85f4faf18a2ae6cbec169323137f038d4a59c5459ce0002c924` | 34 / `57b95f2ad9c9e85f4faf18a2ae6cbec169323137f038d4a59c5459ce0002c924` |
| info_pages | 6 / `995549e0dae72ce5ecdc4266975b484e39d13b7d63b2b739492fc3e581617bf1` | 9 / `835c4fa8e44d30efb321836d2c7bcf4fc468a951f5615131163739945b1bb3ab` |
| item_kinds | 620 / `6d1e66a995acf7a3bb873dab6a17a90dfb79cb54d65b43f05a89b8d5f43bd962` | 1,035 / `70381995307270538b0d44c696a5a7d8a2e40283bfc9d6ae0586359f7411e009` |
| map_icons | 189 / `b60f83d5251cf2cfa4ce2c361f84089ac1346c3fabdd699bf6a5a01598002e7d` | 203 / `e6c325bce81df05a64643503ac2aae45a472f9f854726103a444ea0ea90e8119` |
| menus | 217 / `3feda4ab94e3c833fb1b3de7bb46118fa6be1c8769fc773bcbd6cbf0ab36e4b0` | 276 / `1dc5b81f2463b75e159d538f4a401cd1e98adf71f92523d9eeebbebbe90aa841` |
| meshes | 555 / `92d784d00351dfd17b10010f70f1fd818928129ed8c80ea31cc6042977dc76d8` | 645 / `0b5c324c9969608b8532ff08380b14deddf8f64daa06eddc557408e62800ddb0` |
| particle_systems | 60 / `15ab5f0d8dd9aaec0804a7db280db2349b74119c2827bb911bafd4de67e5d964` | 70 / `16a1274f476d588c634af7657328e6999739eeb28b12c6977ef64abb2652e84c` |
| parties | 240 / `b40b4f659245d5a284d6d069c9c50606ea454d87d9692415343a3259a7c7cb6e` | 251 / `4e62ebe4da327fb5392f2a7357aa237bb5715038445d5dd012e4a1563ac46999` |
| party_templates | 63 / `56d07e009d6600843ff80e4892f4bef3935217efb08eee225e1ddec523aba850` | 85 / `377360f25876cb5681a04e334c632425195b2786972a993cc0c91e9361fb29d6` |
| quests | 91 / `8269c1da6077b652ff3918d0cdef1e6c112958dd948b05bb708e67f941125f2a` | 96 / `234fd9a988210618dae0a8d0744118f73b713ed65136dd8cf936ae6e97b36035` |
| scenes | 554 / `ab5916464acd0100456f01fdfb7633b56ba8d6d4e9a40bfb2406bd0daca10852` | 672 / `6cdf379d0b7cbbc4396e0677f9f12731ec9ac08fad4d7b2b3fad4c8a6e00b193` |
| strings | 3,399 / `5afb7e4644bf57ecd518ba71036a5627edb8b809c57581c9e0fb04ee598001c2` | 4,178 / `27a155675ff79e67839dc96a75a55475e0bd120c66d8fa1643590c37adcbf69d` |
| tableau_materials | 55 / `3e215df72613b723bc2f8c78448ce1c5e14bdde7a36bdd5c702869917d70c0b2` | 54 / `d76639aa147fa900632fe58e21a979e4d6ba684f3d213ea2c6a3d6d7d4d2f94a` |
| troops | 1,072 / `5af0185af1aabe14e7ca54dd7c70bc30274cee783c40b22a2b415409207e99df` | 1,079 / `5d96e082364918688622f2a63b4020c97221c3f6e05808687d3b3100fb10d448` |
| variables | 1,259 / `2b8b5f070aafb7ccce2f78edc055102613e2ebaaebb19e3e2b7d4d0e4c5f2e2b` | 1,342 / `0475f229db72d089778ce5ec53eabd9609809c448690c07c4a980119d92dade5` |

## Save'de gözlenen oyuncu ve kampanya

| Kavram | Gözlem | Kanıt kapsamı |
|---|---|---|
| Player | `module.entities.troops` içinde `trp_player` index 0; `game.troops[0]` çözülüyor. | Bu fixture'da `SAVE_VERIFIED`; sabit index kuralı değil. |
| Player party | `p_main_party` compiled index 0; save party 0 mevcut ve troop 0'ı tek stack olarak içeriyor. İsim `LunaGPT6`. | Bu fixture'da `SAVE_VERIFIED`. |
| Header adı/seviye | Header player name ve main-party name `LunaGPT6`; troop level 1 ve header player_level 1. | Bu fixture'da `SAVE_VERIFIED`; her durumda tek alanın kopyası olduğu kanıtlanmıyor. |
| Oyuncu kampanya durumu | Global `players_kingdom` index 415 değer 0; `player_honor` index 308 değeri 3; `player_right_to_rule` index 159 değeri 0. | Değerler fixture için SAVE_VERIFIED. `players_kingdom=0` tek başına bağımsızlık durumu değildir. |
| Faction/renown | Player inventory faction_id 13 (`fac_player_faction`); troop slot 7 renown 100; slot 22 relation base 0. | SAVE_VERIFIED; inventory faction field'in bütün sürümlerde current membership anlamı olduğu kanıtlanmıyor. |
| Household / relations | Troop kayıtlarında Native occupations, relation slots ve spouse fields mevcut. Fixture evli oyuncu, active player kingdom veya player-owned fief senaryosu kanıtı sağlamıyor. | Sadece ham save verisi. Kampanya statüleri geniş fixture setiyle doğrulanmalı. |
| Enterprise | Native candidate center kayıtlarında slots 137–142 tarandı; hiçbiri sıfır dışı değildi. | İşletme mekanikleri için doğrulama yok; bu, işletme yokluğunun Native sentinel kuralını kanıtlamaz. |

## WMMX uyumluluğu

- Test fixture `tests/fixtures/native_sav_and_module/Native.wmmx` parse ediliyor, 35 custom type ve troop/party gruplarını sağlıyor.
- WMMX version 0, fixture header `module_version=0` ile aynı; WMMX name `Native`, compiled module `module.ini` name `Calradia` ile farklı.
- Module System 1.171 ID eşleşmeleri WMMX Native grup aralıklarının index bağlamına uygun olduğunu destekler; WMMX metadata ile save modunun provenance'ını kanıtlamaz.
- Test sırasında mevcut app metadata kullanıldı; WMMX'yi değiştirip mod uyumlu hale getirmek gibi bir işlem yapılmadı.

## Kampanya durumu kapsama açığı

Mevcut gerçek kayıtlar bir Native etiketli fixture ve bir Big Diff (`Diplomacy_4.litdum`) fixture'ıdır. İkisi de game_version 1174/module_version 0 ve başlangıç benzeri oyuncu durumundadır. Bu fixture seti bağımsız kral, evli player, player fiefi/işletmesi, mağlup faction veya farklı savaş/barış senaryoları için yeterli değildir. Gereken save durumları `14-required-fixtures.md` içinde listelenir.
