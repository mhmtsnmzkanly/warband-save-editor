# WP-01.2 — Native Kaynak Dizini

## Kaynak kimliği ve sürüm

| Bilgi | Değer |
|---|---|
| Arşiv | mb_warband_module_system_1171.zip |
| Boyut / SHA-256 | 1,387,976 bytes / b8d5095031ed2b9df0a4020097bea06b6137022a52cd24a9d5c6b575444b16e1 |
| Arşiv içi Module System klasörü | Module_system 1.171/ |
| README | Module_system 1.171/Readme.txt kendisini “Mount&Blade Module System” olarak tanımlar; README oyun build numarası veya tarih sağlamaz. |
| Sürüm kapsamı | SOURCE_VERIFIED: Module System kaynak paketi 1.171. Bu sayı save header game_version değeriyle aynı alan değildir. |
| Native metadata test fixture | tests/fixtures/native_sav_and_module/Native.wmmx, name="Native", version="0"; dosya yorumunda version'ın header module_version ile eşleşmesinin beklendiği, Native'de bu alanın 0 olduğu belirtilir. src/js/wmmx.js:parseWmmx okur. |

Çalışma ağacındaki Native fixture'ı salt okunur Node çağrısıyla mevcut parseModule ve parseSavedGame fonksiyonlarından geçirildi: tests/fixtures/native_sav_and_module/sg00.sav 3,052,790 bytes, header game_version=1174, module_version=0; fixture module troops.txt ve save troops sayısı 1,072; module troop index 0 trp_player; parties index 0 p_main_party, save party 0'ın stack'i troop 0'ı içeriyor. Header player_name ile save main-party name aynı string. Bu gözlem yalnızca bu fixture için SAVE_VERIFIED sayılır; header adı tek başına kimlik kanıtı değildir. Gerçek oyun başlatılmadı; bu aşamada round-trip veya oyun içi yükleme yapılmadı.

## İncelenen kaynak grupları

| Dosya(lar) | Sembol ve işlev kanıtı | Resolver/Profile için değeri |
|---|---|---|
| ID_troops.py, ID_factions.py, ID_parties.py, ID_party_templates.py, ID_items.py | Native sembol → build edilmiş indeks. Örnek: trp_player=0; fac_player_faction=13, fac_player_supporters_faction=14, fac_kingdom_1..6=15..20, fac_kingdoms_end=21; p_main_party=0; p_town_1=21, p_castle_1=43, p_village_1=91; itm_no_item=0. | Native indekslerini tanımlar; başka modda bu sayılar ve aralıklar sabit değildir. Derlenmiş mod tablosundaki ID/indeksle eşleştirmek gerekir. module.js runtime'da ID_*.py okumaz. |
| module_troops.py, header_troops.py, header_skills.py, header_items.py | Troop tanım alanları; tf_hero=0x10, tf_inactive=0x20, tf_is_merchant=0x1000 gibi flag'ler. module_troops.py statik name, faction, equipment, attributes, proficiencies, skills ve face tanımını içerir. | Başlangıç tanımları ve flag sözlüğü; tek başına dinamik rol/faction/ilişki değildir. |
| module_factions.py, module_parties.py, module_party_templates.py, module_items.py | Native faction/party/template/item kayıtları. module_parties.py sabit başlangıç party kayıtlarının sırasının değiştirilmemesi gerektiğini söyler; town/castle/village tanımlarında pf_town/pf_castle/pf_village kullanılır. module_items.py item tanımını ve statik özellikleri içerir. | Compiled .txt tabloları mod-spesifik ad/ID eşlemesini verir. src/js/module.js yalnızca compiled tabloların bir alt kümesini okur. |
| module_constants.py | slot_troop_occupation=2, slot_troop_renown=7, slot_troop_leaded_party=10, slot_troop_cur_center=12, slot_troop_player_relation=22, slot_troop_spouse=30, slot_troop_betrothed=34, slot_troop_relations_begin=0; slot_town_lord=7, slot_village_bound_center=120, slot_center_player_enterprise=137; slot_faction_leader=11, slot_faction_state=21; sfs_*, slto_*, spt_*. | Slot numaralarının Native anlamını ve enum kodlarını verir. Save'deki slots dizisiyle yorumlanır; WMMX ilgili subset'i sunar. Native'e özgüdür, modda değişebilir veya çakışabilir. |
| module_scripts.py | troop_change_relation_with_troop, troop_get_relation_with_troop, troop_get_player_relation, change_player_relation_with_troop; give_center_to_faction, give_center_to_faction_aux, give_center_to_lord, change_troop_faction, appoint_faction_marshall, diplomacy_start_war_between_kingdoms, diplomacy_start_peace_between_kingdoms, player_join_faction. | İsimleri ve gerçek slot/operation kullanımlarını doğrular. Uygulama bu scriptleri yürütmez. |
| module_game_menus.py | town_enterprise, fief seçimi, evlilik ve krallığa katılma akışları troop/faction/party alanlarını kullanır. town_enterprise slot_center_player_enterprise değerini okur ve enterprise sahnesini seçer. | Ekran davranışını saklanan state alanına bağlar; bu araştırmada tüm event yan etkileri port edilmedi. |
| module_triggers.py, module_simple_triggers.py | Enterprise gün kalan süresi slot_center_player_enterprise_days_until_complete ile güncellenir; diğer kampanya state'leri de periyodik değişir. | Alanların dinamik olabileceğini gösterir; mevcut değer gelecekteki trigger sonucunu hesaplamaz. |
| header_operations.py | set_relation, store_relation, troop_get_xp, troop_get_inventory_capacity, troop_get_inventory_slot, troop_get_inventory_slot_modifier, troop_set_inventory_slot, troop_set_faction, party_set_faction, troop_is_hero, store_troop_gold. | Engine operation kullanımını gösterir. Bunlar JS runtime'a veya save şemasına otomatik alan eklemez. |
| process_*.py, header_*.py, ID_*.py | Source tuple'larını compiled .txt'ye dönüştüren process aşamaları; operation, flag ve type sabitleri; symbol-index eşlemesi. | ID ve compiled tablo aynı profile/build'den eşleştirilmelidir. Python kaynakları tarayıcıda çalıştırılmaz. |
| tests/fixtures/native_sav_and_module/Native.wmmx | Native groups: $trp_kingdom_heroes_including_player, $trp_npcs, $trp_kingdom_lords, $trp_kingdom_pretenders, $trp_kingdom_ladies, $p_towns/$p_castles/$p_villages/$p_centers; troop/faction/party/center slot adları ve tipleri. | Test-only Native metadata fixture. src/js/wmmx.js grup/aralık, typed slot ve enum tanımlarını sağlar; başka mod profili yerine geçmez. |

## Uygulamanın mevcut data yolu

- src/js/records.js save alanlarını bildirir: Troop.slots int64 array; Party optional record ve slots; Faction.slots ve relations float32 array; Inventory, Item, TroopStack, EquippedItems; savedGameSchema içindeki global variables ve party/troop dizileri.
- src/js/module.js:REQUIRED_MODULE_FILES 16 compiled table/ayar dosyası okur. troops.txt: index/id/name/namePlural/flags; factions.txt: index/id/name; parties.txt: index/id/name; variables.txt: index/id. module_scripts.py/module_constants.py/ID_*.py parser girdisi değildir.
- tests/fixtures/native_sav_and_module/Native.wmmx slot ad/type/group sağlar; source code'un tüm kurallarını, yan etkileri veya mod override'larını kapsamaz.
- src/js/wmmx-generator.js:generateWmmxFragments desteklediği statik integer atamalarından metadata parçaları üretir; Python ifadelerini çalıştırmaz ve Module System compiler'ı değildir.

## Kanıt sözlüğü ve sınırlar

SOURCE_VERIFIED kaynak script/operation kullanımının doğrulandığını; SCHEMA_VERIFIED alanın records.js ile eşlendiğini; SAVE_VERIFIED alanın gerçek fixture save parse'ında görüldüğünü; INFERRED kaynak/şema kanıtlarından çıkarım yapıldığını; UNKNOWN güvenilir eşlemenin bulunmadığını belirtir. Bir kavram birden fazla etiket taşıyabilir.

Kaynak sürümü Native Module System 1.171'dir. Fixture game_version=1174 olduğundan iki sürüm numarası eşitlenmemiştir. Fixture script davranışını oyun yürütücüsünde doğrulamadık. Native kaynak güçlü bir temel olsa da modlarda sıra, slot, template, flag, source script ve trigger değişebileceği için otomatik özel-mod garantisi vermez.
