# WP-01.2 — Entity Identity Map

Bu harita Native 1.171 tanımlarını mevcut save modeline bağlar. Kanıt etiketleri docs/v2/05-native-source-index.md içinde tanımlıdır.

## Kimlik çözümleme ilkeleri

1. Native ID'leri bir profile kaynak olur; indeks anlamı seçili compiled module tablosuyla doğrulanmadan uygulanmaz.
2. Save entity index'i ile module entity index'i eşleştirilir. Farklı uzunluk/ID diziliminde Native profile eşleşmesi reddedilmelidir. validateGameModel bazı koleksiyon sayılarını ve ref aralıklarını denetler; tüm ID dizilimini veya save'in mod provenance'ını kanıtlamaz.
3. Header karakter adı yedek sinyaldir, anahtar değildir. Ad değişebilir ve benzersiz olma garantisi yoktur.
4. Statik source rol adayları (trp_npc1..16, trp_kingdom_1_lord, ID ranges) ile runtime slot/faction/party durumu ayrı okunur. Bir entity birden fazla role sahip olabilir.

## Oyuncu kimliği ve kampanya durumu

| Kavram | Native source kanıtı | Mevcut save verisi | Native çözüm kuralı ve kanıt |
|---|---|---|---|
| Oyuncu karakteri | ID_troops.py:trp_player=0; module_parties.py main party tanımı trp_player içerir; header_troops.py:tf_hero; scriptlerde trp_player özel durumları. SOURCE_VERIFIED | game.troops[i], Troop record; header game.header.player_name/player_level. | module.entities.troops içinde id === "trp_player" olan entry indeksi i bulunur; game.troops[i] adaydır. Module/save uyumu ve hero flag gibi statik alanlar kontrol edilir. Header adı corroboration'dır. Fixture'da i=0, header LunaGPT6, save troop 0 ile module trp_player eşleşiyor (SAVE_VERIFIED, yalnız bu fixture). Native index 0 genellenemez. |
| Oyuncu partisi | ID_parties.py:p_main_party=0; module_parties.py main_party başlangıç stack'inde trp_player bulunur ve sabit kayıt sırasını değiştirmemeyi söyler. SOURCE_VERIFIED | game.parties.items[n], Party optional record; stacks[*].troop_id; Party.party_id. | Compiled party tablosunda main_party (save biçiminde p_main_party) bulunmalı; save stack'inde resolved player troop index'i bulunmalı. Fixture'da party 0 p_main_party, stack troop 0 (SAVE_VERIFIED). Party index'i sabitlenmemeli. |
| Oyuncunun kingdom/faction'ı | Compiled variables.txt sembolü players_kingdom; ID_factions player factions/kingdoms; scripts $players_kingdom, fac_player_supporters_faction, slot_faction_leader/state kullanır. SOURCE_VERIFIED | game.global_variables[i], i=module.variables.findIndex(id === "players_kingdom"); Faction.slots. Fixture'da değişken index'i 415. | Sembolün global variable index'i çözülüp değer faction index'i olarak okunur; 0 Native scriptlerde unassigned/no kingdom branch'inde kullanılır. Faction state/leader ile çapraz kontrol gerekir. fac_player_faction (13) ile fac_player_supporters_faction (14) ayrı ID'dir. SOURCE_VERIFIED, SCHEMA_VERIFIED, fixture index/value için SAVE_VERIFIED. |
| Oyuncu bağımsız mı? | module_constants.py kingdoms_begin=fac_player_supporters_faction, npc_kingdoms_begin=fac_kingdom_1; module_scripts.py activate_player_faction/player_join_faction/give_center_to_lord. | players_kingdom; supporters faction slot_faction_state/leader; player troop/faction. | Tek boolean alan yok. Faction range, state ve leader birlikte yorumlanmalı. players_kingdom==0 tek başına bağımsızlık kanıtı değildir; başlangıç/atanmamış state'leri ayırmaz. INFERRED composite resolver. |
| Oyuncunun hükümdarı | slot_faction_leader=11; scripts faction_get_slot çağırır. | game.factions[factionIndex].slots[11]; WMMX type troop; hedef troop ref. | Oyuncu kingdom'ı çözüldüyse leader slot'u okunur. Leader trp_player ise oyuncu hükümdardır; başka troop ise o ruler'dır. Inactive/defeated faction için canlı ruler etiketi verilmez. SOURCE_VERIFIED, SCHEMA_VERIFIED. Fixture'da kingdom 0 olduğundan ruler çözülemez. |
| Player supporters faction | fac_player_supporters_faction=14; kingdoms_begin bu faction'tan başlar; script_activate_player_faction state/leader/players_kingdom alanlarını günceller. | game.factions[14].slots, faction relation vector ve players_kingdom. | Özel faction entity'si; varlığı kingdom'ın active olduğu anlamına gelmez. State ve leader gerekir. SOURCE_VERIFIED, SCHEMA_VERIFIED. |
| Yoldaşlar | trp_npc1..16 (ID 194..209); companions_begin/end; slto_player_companion=5; source companions become lords diyor. | game.troops[index], Troop.slots[2] occupation; main party stacks troop refs; slot_troop_leaded_party. | ID/range candidate kümesi; occupation ve party membership mevcut görevi bildirir. Yoldaş partide değilken görevde/pasif olabilir; tek alandan kesinleşmez. SOURCE_VERIFIED, SCHEMA_VERIFIED. |
| Oyuncunun eşi | slot_troop_spouse=30, slot_troop_betrothed=34; evlilik scripti iki spouse slotunu birbirine yazar. | game.troops[player].slots[30] veya [34]. | Spouse ref'i doğrulanır ve karşı troop spouse slotunun player index'i gösterip göstermediğine bakılır. Betrothed eş değildir. SOURCE_VERIFIED, SCHEMA_VERIFIED. |
| Player fiefleri | slot_town_lord=7, center ranges; give_center_to_lord owner/faction slotlarını yazar. | game.parties.items[*].slots[7]; slots int64; party type/faction/ID. | Center olduğu profile ile doğrulanmış party'lerden slot_town_lord === playerIndex seçilir. Faction alone owner değildir. Köy için slot_village_bound_center ayrıca bağlı yerleşimi gösterir. SOURCE_VERIFIED, SCHEMA_VERIFIED. |
| Player işletmeleri | slot_center_player_enterprise=137, production/duration/balance 138–142; Native town_enterprise ve periodic trigger okur/günceller. | Center Party slots[137..142]; slot 137 WMMX item_kind tipi. | Center kayıtlarında slot ve production alanları aranır. Bu slots'ta owner troop/faction ID yok; “player enterprise” anlamı Native source yorumudur. Type/presence sentinel'i ayrıca doğrulanmalı. SOURCE_VERIFIED, SCHEMA_VERIFIED; owner semantiği INFERRED. |

## Karakter kimlikleri ve sınıflandırma

Native'de tek bir role enum'u yoktur. ID ranges, troop definition flags, slot_troop_occupation, faction/leader, leaded-party, spouse/lady slots ve güncel save state birlikte değerlendirilir.

| Tür | Kaynak sinyalleri ve çözümleme | Dinamiklik / güven sınırı |
|---|---|---|
| Player | trp_player; compiled ID resolve; main party stack; header corroboration. | Native profile'da güçlü. Fixed index değil. Fixture verified. |
| King / Ruler | Faction slot_faction_leader + slot_faction_state; trp_kingdom_1_lord..6_lord başlangıç ID'leri. | Runtime leader slot'u esas alınır; lord ID adı tek başına güncel kralı belirlemez. |
| Lord / Vassal | occupation slto_kingdom_hero=2; Native lords/active_npcs ranges; faction; slot_troop_leaded_party=10. | Dynamic. Hero/party leader/vassal durumları eş anlamlı değildir; captives/inactive lord party-less olabilir. |
| Lady | $trp_kingdom_ladies group; kingdom_ladies_begin/end; slto_kingdom_lady=6; courtship/spouse slots. | Native candidate group, role state dynamic; her female troop lady değildir. |
| Companion | trp_npc1..16; companions_begin/end; slto_player_companion=5; player party membership. | Native range modda değişir; companion lord olabilir veya partiden ayrılabilir. |
| Claimant | trp_kingdom_1_pretender..6_pretender; pretenders_begin/end; slto_inactive_pretender=9; slot_troop_original_faction=14; slot 78. | Identity Native-static, aktif rol/state dynamic. |
| Merchant | Native town merchant groups and tf_is_merchant. slto_merchant value in module_constants is commented out, not active enum. | Shopkeeper/caravan/traveler roles differ; single reliable active role field yok. |
| Village Elder | $trp_village_elders group; center slot_town_elder=25. | Profile group + village slot; Native ID order mod-dependent. |
| Guild Master | Source uses town mayors / town roles; no universal serialized guild_master field found. | UNKNOWN whether the product concept maps exactly to Native mayor/quest giver. |
| Other NPC | active_npcs/hero ranges, named groups, tf_hero, ID and occupation. | Catch-all can overlap with tags; profile-dependent. |
| Regular Soldier | soldiers_begin/end, module_troops definitions, stack membership, troop_is_hero op. | Hero flag and template+context help; entity template vs current party role differ. |
| System Troop | WMMX/source helper groups: temp arrays, chests, logs, trainers, startup merchants and source-specific helpers. | Native heuristic; not every out-of-range ID is system. |
| Unclassified | No profile rule, unknown id or conflicting indicators. | Safe default: preserve raw values, show evidence, do not guess. |

header_troops.py tf_hero=0x10 distinguishes a Native troop definition marked hero; it does not distinguish Player/King/Lord/Lady/Companion/Claimant. Save Troop.flags exists, while module definition flags and runtime occupation remain distinct inputs. Tags should be allowed to overlap.

## Kingdom/faction identity

Native ID_factions.py assigns fac_player_faction=13, fac_player_supporters_faction=14, fac_kingdom_1..6=15..20, fac_kingdoms_end=21. module_constants.py sets kingdoms_begin to player_supporters and npc_kingdoms_begin to fac_kingdom_1. Thus the player supporters faction is a special kingdom-range member; the generic player faction is outside that range. Numeric block is Native-specific.

slot_faction_state=21 values: sfs_active=0, sfs_defeated=1, sfs_inactive=2, sfs_inactive_rebellion=3, sfs_beginning_rebellion=4. slot_faction_leader=11 and slot_faction_marshall=8. Source scripts query/change states. Presence or name alone does not identify an active kingdom. Other factions include neutral/commoners/outlaws/cultures/merchants. SOURCE_VERIFIED, SCHEMA_VERIFIED; numeric ranges Native-only.

## Party, settlement, and absence identity

Native slot_party_type=0 values include spt_castle=2, spt_town=3, spt_village=4, spt_kingdom_caravan=11, spt_kingdom_hero_party=13, spt_village_farmer=15, spt_ship=16, spt_cattle_herd=17, spt_bandit_lair=18. This is not a complete taxonomy of patrols, bandit mobile parties or player party. p_main_party is resolved by module ID, not spt.

| Kind | Strongest Native resolution | Limitation |
|---|---|---|
| Town/Castle/Village | Compiled static party ID and matched profile group; save Party.slots[0] type and flags; WMMX $p_towns/$p_castles/$p_villages/$p_centers. | Native p_town_1..22, p_castle_1..48, p_village_1..110 are source ranges, not universal IDs. |
| Player party | Compiled ID main_party and save stack with resolved player troop. | Native party index 0 must not be hard-coded without symbol match. |
| Lord army | spt_kingdom_hero_party or matching party template; troop slot_troop_leaded_party points to live party; occupation/faction context. | Runtime-created party indices live in save parties.items and may not have a module parties.txt row. |
| Caravan | spt_kingdom_caravan plus template/definition and faction. | Mods can use different templates/types. |
| Patrol | pt_patrol_party, leader/faction/AI state; no dedicated base spt_patrol. | Template/slot behavior is mod-dependent; behavior changes over time. |
| Bandit | Static camp, bandit template/region/lair type, faction and stack composition. | Several separate Native types and generated parties; no universal single-field rule. |
| Other mobile party | Non-center/non-system record with profile type/template/flags/position. | Fallback, not a positive semantic class. |
| System party | Native p_temp_* / casualty / backup IDs, disabled flags and source usage. | Native/profile-specific. |
| Inactive/absent | Party optionalRecord: present=false means absent; present=true means serialized record. Original presence marker is preserved by schema. | An array slot with absent record is not a live party. |

## Profile identity checks needed later

- Compare selected module IDs/counts with profile symbols/groups; disable semantic labels on mismatch.
- Resolve each ref in its own collection: troop/faction/item refs against corresponding module tables; parties against live save parties.items, which includes dynamically created parties.
- Link module trp_player → save troop record → main-party stack. Header name confirms but does not replace this link.
- Return multiple tags with evidence/confidence; conflicting/unknown entities remain unclassified.
