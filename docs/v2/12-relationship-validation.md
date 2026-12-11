# WP-01.3 — Relationship Validation

Bu belge Native kaynak davranışını, save'deki ham ilişkileri ve test edilen fixture gözlemlerini ayırır. İlişki taramaları salt okunurdur; hiçbir tutarsız değer onarılmadı.

## Player → character ilişkisi

Native kaynak zinciri `module_constants.py:slot_troop_player_relation=22`, `slot_lord_reputation_type=52`, `module_variables.py:player_honor` ve `module_scripts.py:troop_get_player_relation` / `change_player_relation_with_troop` sembollerinden oluşur.

| Adım | Kaynak davranışı |
|---|---|
| Saklanan temel | NPC'nin kendi `Troop.slots[22]` değeri. `trp_player` için bu slot genel relation matrisi değildir. |
| Reputation | Hedef troop `slots[52]` okunur. Native `lrep_*` sabitleri bu slotun yorumudur. |
| Honor katkısı | `lrep_quarrelsome` temel relation'a -3 ekler. Honor ≥ 0 iken upstanding/goodnatured için `store_div(player_honor, 3)`; honor < 0 iken upstanding/goodnatured için `/3`, martial için `/5`; diğer reputation'larda bonus yok. |
| Son değer | Baz ilişki + quarrelsome düzeltmesi + honor bonusu; sonra `val_clamp(..., -100, 101)`. Saklanan base değer, effective relation değildir. |
| İlişki değişimi | `change_player_relation_with_troop` player'ı hedef alamaz, soldiers range içindeki normal askerleri ve `-1` sentinel'ini atlar, `difference=0` için işlem yapmaz; base slotu değiştirip aynı clamp'i uygular. |

Kaynak script bölme adımında engine `store_div` operation'ını kullanır. `module_scripts.py` girdisi negatif tamsayı bölmesinin runtime rounding kuralını açıklamaz; C++/engine davranışı gerçek runtime'da test edilmedi. Bu nedenle honor negatif ve 3/5'e tam bölünmeyen değerlerde floor ile truncation arasında kesin uygulama iddiası yoktur. Clamp sınırları source operation parametrelerinde doğrulanmıştır; oyun içi efekt doğrulanmamıştır.

Fixture gözlemleri: `player_honor=3`; Native sembolleriyle bulunan 16 companion ve 6 başlangıç lordunun `slots[22]` base değerleri 0'dır; ulaşılabilen lady group kayıtlarında da base değer 0, bir `trp_nurse_for_lady` kaydı ise slots uzunluğu 0 olduğu için bu alanı taşımaz. Lordların örnek `slots[52]` değeri 0, companion reputation değerleri farklıdır. Kaynak formülü bu ham alanlardan effective relation üretir, ancak fixture için scriptin gerçek runtime çıktısını sağlayan bir game engine işlemi çalıştırılmamıştır.

## Character ↔ character ilişki matrisi

Native `troop_change_relation_with_troop` için:

1. Bir taraf player ise player-specific relation helper'ına yönlendirir.
2. Aynı troop id ise no-op yapar.
3. Mevcut `troop_get_relation_with_troop` sonucuna farkı ekler ve `-100..101` parametreleriyle `val_clamp` uygular.
4. Yeni değer 0 ise 1 yapar; kaynak yorumuna göre ayrı “met” slotu gerekmesin diyedir.
5. `slot_troop_relations_begin=0` olduğundan B troop ID'si A'nın slot indeksi, A troop ID'si de B'nin slot indeksidir; iki yöne aynı değer yazılır.
6. `troop_get_relation_with_troop` taraflardan biri `-1` ise 0 döndürür; player tarafı ise player effective relation helper'ını çağırır.

`module_constants.py` ayrıca `troop_slots_reserved_for_relations_start=165` der ve bu başlangıcın `id_troops`'a dayandığını, değişebileceğini belirtir; yorumda lords'ın yaklaşık 165'ten başladığı yazılıdır. Dolayısıyla `slot[0..164]` tüm troop indekslerine ait relation alanı diye yorumlanamaz: Native aynı düşük slotları occupation, renown, spouse vb. başka bilgiler için kullanıyor. Profile'da doğrulanmış rezerv başlangıcı ve target troop ID'si dışında relation etiketi verilmemeli.

Fixture taraması Native hero/leader ID aralığı 165..462 üzerinde yapıldı. Her iki troop slot dizisinde de karşılıklı index okunabilen **14,899** çift bulundu: **1,490** çiftin en az bir yönü sıfır dışı, gözlenen karşılıklı fark **0**. Diğer **29,354** aday çiftte taraflardan birinin slot dizisi kısaydı ve değer okunabilir/karşılaştırılabilir değildi. Test herhangi bir dizi genişletmiyor; slot 300'e player kaydında yazma girişimi `EditorSession` tarafından geçersiz yol olarak reddediliyor ve uzunluk 256 kalıyor. Bu sayımlar yalnızca bu fixture'ı tanımlar; genel Native invarianti değildir.

## Faction ↔ faction ve Player → Kingdom

Save şeması faction başına `Faction.relations[targetIndex]` float32 satırı saklar. Native `store_relation` ve `set_relation` operation'ları ile savaş/barış scriptleri bu satırlara erişir. Source call site'ları bir ordered pair işleyebilir; bu davranış tek başına iki yönün daima eşit olduğunu kanıtlamaz.

Fixture'daki 34 faction için 561 eşsiz faction çifti tarandı. **66** çiftte en az bir yön sıfır dışı; tüm çiftlerde `relations[a][b] === relations[b][a]`, asimetri yok. Hiçbir relation değeri normalize edilmedi veya yazılmadı.

`fac_player_faction` ile `fac_player_supporters_faction` ayrı kayıtlardır. Fixture `players_kingdom=0`; supporters faction `slot_faction_state=2` (Native `sfs_inactive`), `slot_faction_leader=0`. Altı NPC kingdom state 0 ve leader troop indeksleri 210..215'tir; fixture'da marshal slotları -1. Bu, current player kingdom ilişkisinin çözülebilir olmadığı anlamına gelir; oyuncunun `Inventory.faction_id=13` tek başına kingdom üyeliğini göstermez.

Native `set_player_relation_with_faction` ve `change_player_relation_with_faction_ex` player political relations için supporter/player faction relation girdilerini ve diğer kingdom'ları etkileyen yayılımı kullanır. Bu mekanizma tek bir player slotu veya yalnızca bir matrix elemanı olarak modellenemez; oyun işlemi uygulanmadı.

## Oyuncu, lord, lady, companion, ruler ve settlement örnekleri

| İlişki | Kaynak / save yolu | Bu fixture sonucu | Hazırlık |
|---|---|---|---|
| Player → lord / lady / companion | Hedef troop `slots[22]`; `slots[52]`; global `player_honor` | Companion/lord adaylarının temel slotları 0; effective değer kaynak formülünden hesaplanabilir, fakat runtime helper çalıştırılmadı. Bir lady helper troop slot dizisi boş. | Ham veri hazır; etkin değer runtime rounding ve profil eşlemesiyle doğrulanmalı. |
| Lord ↔ lord | Troop relation pair slots `[other troop index]` | Okunabilen Native hero ID çiftlerinde karşılıklı değerler eşit; bazı ilişkiler sıfır dışı. | Read-only scan için hazır; her troop kaydının slot uzunluğu ayrı sınır. |
| Lord → ruler | Lord'un mevcut faction membership'i → `Faction.slots[11]` leader → troop pair relation | Altı Native kingdom leader'ı source IDs 210..215 ile eşleşti; fixture lord occupation ve faction field değerleri mevcut. Relationship için pair slots okunmalı, ayrı liege relation alanı yok. | Hükümdar bağlantısı state/member değerleriyle; “lord→liege” semantiği derived. |
| Player → kingdom | `players_kingdom` symbol index, faction state/leader, player faction relation matrix | `players_kingdom=0`, supporters inactive; aktif player kingdom yok/atanmamış. | Oyuncu political relationship bu fixture'da resolve edilemiyor. |
| Kingdom ↔ kingdom | Faction relation matrix iki yönde | 66 unordered pair'de nonzero değer; bu save'de simetrik. | Salt-okunur matris incelemesi hazır; source genel simetri garantisi vermiyor. |
| Player → settlement | Settlement `Party.slots[26]` (`slot_center_player_relation`) | Alan Native/WMMX ile slot olarak tanımlı; farklı owner/lord ilişkisi değil. | Hedef settlement çözümü profile-based; gerçek oyun/UI etkisi test edilmedi. |

## Mülkiyet ve parti bağlantıları (salt okunur tarama)

Module sembollerinden Native candidate center ranges çözüldü: town index 21–42 (22), castle 43–90 (48), village 91–200 (110). 180 candidate save party'nin tamamı mevcut. `slot_town_lord=7` üzerinden 174 kayıt bir troop owner'a, 6 kayıt `-1` owner sentinel'ine sahip; geçersiz owner referansı yok. Owner troop `Inventory.faction_id` ile center `Party.faction_id` kıyaslamasında uyuşmazlık yok. Bu sonuç sentinel'in bütün kampanyalarda kesin anlamını kanıtlamaz.

110 köyün tamamında `slot_village_bound_center=120` değeri mevcut ve center party index'i mevcut save party record'una çözülüyor. Party save collection 480 giriş içeriyor: 453 present ve 27 absent optional record. Party slot type değerleri 3 town, 48 castle, 110 village, 70 kingdom hero party, 6 bandit lair; 3 present party type 0; 194 present kaydın slot dizisi boş olduğundan type alanı yok. Bunlar Native WMMX/type mapping kapsamında okunur, bilinmeyen partiler yeniden sınıflandırılmaz.

Lord kişisel mülkü owner troop index'i eşitliğiyle; krallık toprağı current faction eşitliğiyle sorgulanabilir. Faction ve owner bağı farklı alanlardır. Bu fixture'da player owner olarak görünmüyor. Transfer action'larının yan etkileri (party faction, center lord, bound villages/farmer parties, logs/AI) bu doğrulama kapsamında yürütülmedi.

## İşletme ve in-game kanıtı

Native `slot_center_player_enterprise=137`, production order 138, days 139, balance 140, input/output price 141–142; `town_enterprise` menu ve simple trigger bu alanları kullanır. Bu fixture'daki center adaylarının slots 137–142 alanları sıfır. Sıfırın universal “işletme yok” sentinel'i ya da owner işareti olduğu kanıtlanmadı. Gerçek işletme kaydı olmayan bu fixture ile type/state/balance/owner mapping test edilemez.

Warband executable ile kayıt açma/kaydetme yapılmadı. `ROUNDTRIP_VERIFIED`, `EDIT_REPARSE_VERIFIED`, `UNDO_REDO_VERIFIED` ve `EXPORT_VERIFIED` sonuçları serialization/editor yoluna aittir; hiçbiri `IN_GAME_VERIFIED` değildir.
