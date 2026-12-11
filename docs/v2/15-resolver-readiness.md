# WP-01.3 — Resolver Readiness

Bu tablo gelecekteki Native Game Profile / read-only Resolver için araştırma hazır olma durumunu gösterir. Resolver veya profile kodu bu WP'de oluşturulmadı.

## Durum tanımları

- **READY — read-only mapping:** Kaynak sembolü, save yolu ve bu fixture'da çapraz kontrol yeterli; yalnız bu module profile eşleştiğinde anlamlıdır.
- **CONDITIONAL:** Alan okunabilir, fakat mod/ID/slot sınırları veya ilişki yorumu profile guard gerektirir.
- **NOT READY:** Temel semantik kanıtı, kampanya fixture'ı ya da runtime doğrulaması eksik.

## Kavram tablosu

| Kavram | Veri çözümü | WP-01.3 kanıtı | Durum | Resolver için koşul / eksik |
|---|---|---|---|---|
| Player troop identity | `trp_player` compiled symbol → save `troops[index]` | Source/compiled ID sırası beş namespace'de eşit; troop 0 ana parti stack'inde | CONDITIONAL | ID sıra/profile uyumu doğrulanmalı; index 0 sabitlenmemeli. |
| Player party | `p_main_party` → save `parties.items[index]`; stack'te player troop | Mevcut fixture'da present ve tek player stack'i var | CONDITIONAL | Save party collection dynamic olabilir; module index ve present state doğrula. |
| Player display name | Header `player_name`; main party `name`; Troop rename alanı varsa onu ayrıca oku | Header/party aynı; Troop `renamed=false`, name override yok | CONDITIONAL | UI/display precedence ve tekrar eden isim durumu açıkça belirlenmeli. |
| Level | `Troop.level` ve `header.player_level` ayrı | İkisi başlangıçta 1; Troop-only edit header'ı güncellemez | NOT READY for one canonical level | Alanları ayrı göster; oyun hangi alanı otorite sayıyor ve export'ta ikisi de değişmeli mi doğrulanmalı. |
| Gold | `troops[player].inventory.gold` | 280 parse, EditorSession 321, Undo/Redo, worker export 321 | READY — read-only mapping; editing path verified | Gold değişimi bu alanla sınırlı; oyun içi yükleme yok. |
| Attributes / points | `Troop.attributes.*`, `attribute_points`, `skill_points`, `proficiency_points` | Değerler parse edildi; strength/point edits reparse ve history testinden geçti | READY — read-only mapping; direct field edits serializer verified | Game caps/effect ve in-game behavior doğrulanmalı. |
| Skills / proficiencies | `Troop.skills.*`, `Troop.proficiencies.*` | Current packed values ve float bits parse/round-trip | CONDITIONAL | Skill IDs/caps, module overrides ve displayed effective rank/bonusları profil kaynaklarından çözülmeli. |
| Experience / health | `Troop.inventory.experience/health`; separate player stack XP model | Fixture values 207 / 48; exact untouched bytes survive round-trip | CONDITIONAL | Engine `troop_get_xp`, health lifecycle/scaling ve version differences çözümlenmeli. |
| Renown | `slot_troop_renown=7` → `Troop.slots[7]` | 100n; kontrollü edit/undo/redo | READY — Native slot mapping | Yalnız Native profile + slot length guard; custom module slot collision riski var. |
| Honor / right to rule | `module.variables` symbol → `game.global_variables[index]` | `player_honor=3`, `player_right_to_rule=0`; edits reparse/history | READY — Native global mapping | Variable ID/order matched module'dan çözülmeli; semantik display/runtime check pending. |
| Player faction vs kingdom | `Inventory.faction_id`, `players_kingdom`, faction state/leader | 13 vs 0; supporters faction inactive; source IDs match | CONDITIONAL | Bu fixture'da `Inventory.faction_id` current troop allegiance kabul edilmemeli; independent/joined/ruler saves gerekli. |
| Faction leader/state/marshal | Faction `slots[11]`, `slots[21]`, `slots[8]` | Altı NPC kingdom active, leaders 210–215, marshal -1 | READY — raw Native slot mapping | State enum/provenance profile'dan; UI aksiyonu ve side effects kapsam dışı. |
| Kingdom vassal roster | Troop occupation/faction/leader links; dynamic role tags | Sample lord occupation/faction values; 127 occupation records reported in WP-01.2, but no role transition fixture | CONDITIONAL | `Inventory.faction_id` meaning and promoted companion/kingdom switch save pairs gerekli. |
| Player / NPC relations | Player `slots[22]`, reputation `slots[52]`, honor global; pair relation matrix | Companions/lords base values 0; Native hero pair scan 14,899 comparable, zero asymmetry in fixture | CONDITIONAL | Signed `store_div` runtime rounding, empty-slot availability, correct role range; never fill or repair missing/asymmetric values. |
| Faction relations | `Faction.relations[target]` | 66 nonzero pairs, all two-way equal in this fixture | READY — raw matrix reading | Treat each direction independently; symmetry is observed, not universal invariant. |
| Settlement classification | `p_town_*`, `p_castle_*`, `p_village_*` + `Party.slots[0]` | 22/48/110 records resolve and expected type values match | READY — matched Native read-only profile | Require compiled symbol order match and present optional record. No UI game action. |
| Settlement owner | `Party.slots[7]` troop reference/sentinel | 174 valid owners, 6 `-1`, no invalid owner | CONDITIONAL | `-1` sentinel meaning and all transfer states need more campaign samples; validate ref namespace. |
| Settlement faction/territory | `Party.faction_id`; derived filter by faction | Owner/faction mismatches 0 in this fixture; player owns no center | CONDITIONAL | Current allegiance vs owner are separate; validate player fief and capture/transfer saves. |
| Village bound center | `Party.slots[120]` party reference | 110 village links all resolve to present records | READY — matched Native read-only profile | Profile slot mapping and party reference validation required. |
| Army leader / roster / prisoners | `Troop.slots[10]`; Party stacks and prisoner flags | Parser paths exist, 27 absent parties and dynamic save rows observed | CONDITIONAL | Need active/inactive and prisoner/army transition examples; do not infer leader from stack order. |
| Inventory item references | `Inventory.inventory_items[*].item_kind_id` → module item index | 96 entries; two resolve; `-1` empty; `itm_no_item` index 0 distinct | READY — read-only item reference mapping | Module item sequence must match; `-1` cross-version coverage is missing. |
| Equipment | `EquippedItems` ten named fields; item refs/modifiers/hit points | All ten fields parsed; references and modifier enums resolve | CONDITIONAL | Slot meaning supported by schema; runtime availability, wear and game item-type effects not tested. |
| Item amount / capacity | `Item._1`; engine capacity operations; `inventory_management` skill | `_1` all zero; schema stores 96 entries; skill rank 0 | NOT READY | Need stack save + skill-level and game UI capacity validation; no amount edit. |
| Enterprise | Center slots 137–142 | All zero in candidate centers; no business example | NOT READY | Need enterprise owner/presence sentinel and in-progress/completed saves. |
| Spouse / betrothed | Troop slots 30/34 | Schema/source slots known, no married campaign verified | NOT READY for current-campaign relationship | Need paired marriage states and reciprocal reference checks. |
| UI current location | Player party position; NPC center/party slots | Save fields parse; no cross-check against game map | CONDITIONAL | World-map screenshot/runtime observation and moved-party saves needed. |
| Complex Game Actions | Native scripts and their cross-record effects | Source scripts reveal multi-field side effects; no action implementation | NOT READY | Separate action-specific research/test package; do not expose as simple field edit. |

## Genel karar

Resolver için **kimlik çözme ve doğrudan scalar alanları okuma** (gold, attribute, point, renown, global values) bir eşleşmiş Native profile altında başlanabilecek kanıta sahiptir. Bu sonuç profile'ın uygulanmış veya bütün Native/mod sürümlerinde doğrulanmış olduğu anlamına gelmez.

Krallık üyeliği, rol sınıflandırması, effective relations, işletmeler, item stack/capacity, spouse ve transfer semantiği henüz oyun verisi ve/veya runtime kanıtı bekliyor. Bunlara dayanarak production semantic labels veya Game Actions geliştirilmemelidir.

Bir sonraki aşamadan önce öneri: gerekli kampanya örnekleri tamamlanınca ayrı bir WP'de yalnızca Native `Game Profile` veri tanımı tasarlansın; Resolver kodu için şartlar (ID sırası, WMMX/module name mismatch, kısa slot dizileri, boş kayıtlar ve belirsiz anlamda fail-closed) o tasarıma acceptance kriteri olarak eklensin.
