# WP-04.4 — MIE ve Unified Dictionary ile Siyasi Geçişlerin Yeniden Değerlendirilmesi

## Amaç ve karar

WP-04.4 kaynak araştırması 64–68 numaralı belgelerde zaten yapılmıştı. MIE kapanışı yeni bir güvenli siyasi write seti sağlamadı; yeni katkı, Native compiled scriptlerde slot/call kullanımını namespaced ve source-located statik bulgu olarak karşılaştırabilmek, dictionary conflict/evidence'ını taşımak ve WMMX olmadan analiz üretebilmek oldu. Bu sonuçlar önceki kararları değiştirmiyor: siyasi transition action'ları kullanılabilir değil; `kingdoms.membership` capability unresolved; hiçbir geçiş `SAVE_VERIFIED`, `EDIT_REPARSE_VERIFIED` veya `IN_GAME_VERIFIED` seviyesine çıkmadı.

## Geçiş ve MIE bulgusu

| Geçiş | MIE/Native kaynak bağı | Dictionary/Resolver sonucu | Kampanya kanıtı | Karar |
|---|---|---|---|---|
| Lord allegiance / `script_change_troop_faction` | MIE-05 seçili Native compiled script: 183 operation, 12 direct call, troop/faction/party slot işlemleri 10 get / 20 set / 14 compare; MIE-04 genel Native envanterinde 8,001 slot op ve 172 farklı representation çatışması | Slot kimliği namespace + entity scope ile korunur; group/prefix/flag bulguları adaydır. MIE statik dictionary'yi kaynakta sayılan center, bound-village, spouse, prisoners, quests, marshal, relation ve AI yan etkilerinin tamamına dönüştürmez | Tek Native campaign snapshot; before/after ve işlemsiz kontrol yok | Kapalı. Doğrudan `Troop.faction_id` transfer değildir; WP-05 ownership ve WP-06 party bağımlılığı açık |
| Player join / `script_player_join_faction` | MIE-05 compiled node: 93 operation, 7 call, 3 get / 6 set / 3 compare | `$players_kingdom`, supporters faction, player faction, homage, main party ve kişisel mülk için source-level kullanım tek bir doğrulanmış membership alanına indirgenemez. `players_kingdom=0` bağımsızlık kanıtı değildir | Independent, mercenary, vassal, ruler geçiş çifti yok | Kapalı; membership capability `UNKNOWN` |
| Player leave / `script_player_leave_faction` | MIE-05 compiled node: 67 operation, 7 call, 4 get / 2 set / 4 compare | Tutulan/geri verilen mülk branches ve globals/relations/spouse/quest etkileri ayrı. MIE-06 literal/prefix gözlemi branch semantiği belirlemez | Fief retention / return çiftleri yok | Kapalı; yarım `players_kingdom` yazımı yok |
| Companion promotion | MIE-03/05 opcode/IR ve ID audit statik companion/script kimliğini bulmaya yardım eder; MIE-05 tek bir tam Native promotion contract göstermedi | Occupation, statik companion identity, dynamic party lifecycle, faction, fief ve relation bir arada doğrulanmıyor | Genuine promotion before/after yok | Kapalı; bağımsız party lifecycle kanıtı WP-06'ya bağlı |
| Marshal appointment/removal | MIE-05 script call graph kaynak çağrılarını ve slot etkilerini gösterir; MIE-04 fief/party scopes ayrı tutar | Faction marshal slotu tek başına old/new party flags, relation, campaign issue ve AI değişikliklerini kapsamaz | Atama/kaldırma çifti yok | Kapalı |
| Ruler replacement | MIE operation IR ve çağrı zinciri yalnız aday kaynak/alan yolları verir | Faction leader/state, occupation, marshal, membership, fiefs ve AI için generic invariant doğrulanmadı | Gerçek succession/rebellion route çifti yok | Generic action kapalı |
| Player faction activation | Source crosswalk `script_activate_player_faction` olarak 64'te kayıtlı; MIE bulguları compiled revision pairing doğrulamıyor | Supporters state/leader, name/color, player kingdom, banner/oath, war/party/prisoner/quest akışı tek field edit değil | Genuine inactive→active pair yok | Kapalı |

MIE-05 script sayıları kullanılan Native compiled operation fixtures için doğrudur; onların checked-in Native 1.171 kaynak arşiviyle birebir build kökeni doğrulanmamıştır. MIE-04/06 sonuçları otomatik dictionary candidate evidence'tır; gerçek transition sonucu değildir. WMMX var/yok Native parity testi parser ve analiz parity'sini kanıtlar, campaign davranışını değil.

## Save Comparison Tool ile fixture durumu

`tools/compare-saves.mjs` ve toplama protokolü 65/67 belgelerinde. Var olan `sg00.sav` tek snapshot (SHA-256 `bc1dcf30539d5455981c51cd0f39d7fc042c549e44e7e284b945441f037259c8`), transition çifti değil. Big Diff yalnız negatif compatibility fixture (SHA-256 `89241a573b5bb3144dc953a49de2364b122dbf64d15777eb762248b45ed40f9f`). İki fixture üzerinde MIE dictionary/script analizinin çalışması politik olay kanıtı sayılmaz. Asıl before/after/control campaign dosyaları kullanıcıdan bekleniyor; dosyalar gelene kadar OPEN_EVIDENCE OE-01 açık.

## Capability ve sonraki bağımlılıklar

- `src/js/game/actions/political-readiness.js` executable olmayan readiness raporu olarak kalır; action registry'de transfer/join/leave/promotion/marshal/ruler mutation yoktur.
- Mevcut direct character/relationship/faction relation/settlement relation action'ları yalnız kendi alan-özel capability'siyle çalışır; siyasi geçiş yerine geçmez.
- MIE-10 sonrasında da Native profile `PARTIAL_MATCH`; Big Diff `MISMATCH`, bilinmeyen profil `UNKNOWN` kalır.
- WP-05 ownership/center/bound village ve WP-06 party/stack lifecycle verileri tamamlanmadan bunlara bağlı siyasi action için eksik dependency listesi sürdürülecek.

**WP-04.4 yeniden değerlendirme durumu: DONE_WITH_LIMITATIONS.** MIE crosswalk tamamlandı; desteklenebilir mutation bulunmadığı için action eklenmedi. Gerçek campaign fixture ve runtime doğrulaması gelene kadar geçişler kapalıdır.
