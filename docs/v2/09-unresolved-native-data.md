# WP-01.2 — Unresolved Native Data and Verification Needs

Bu belge, Native Module System 1.171 kaynakları, mevcut save şeması ve eldeki Native fixture ile çözülemeyen veya yalnızca kısmen doğrulanan noktaları listeler. Buradaki “unresolved” ifadesi alanın save'de hiç bulunmadığını değil, genel ve güvenilir çözüm kuralının henüz kanıtlanmadığını anlatabilir.

## Gerçek save ve oyun doğrulaması

| Konu | Mevcut kanıt | Açık kalan nokta | Gerekli doğrulama |
|---|---|---|---|
| Native save eşleşmesi | `tests/fixtures/native_sav_and_module/sg00.sav` parser ile açıldı; header game_version=1174, module_version=0; Native module tablosu 1,072 troop içeriyor. `trp_player` ↔ save troop 0, `p_main_party` ↔ save party 0 ve party stack troop 0 bağlantıları gözlendi. | Kaynak paketi Module System 1.171; bu, fixture'ın tam kaynak build'inden derlendiğini kanıtlamaz. Module version 0 tek başına mod kimliği değildir. | Aynı mod klasörünün sürüm/build bilgisi ve eşleşen gerçek save'ler; ID/index dizileri ve WMMX profili karşılaştırması. |
| Fixture'daki runtime değerleri | `players_kingdom` global variable index 415'te 0; player honor 3, right-to-rule 0; troop 0 level 1, inventory gold 280, experience 207, health 48, faction_id 13, slot 7 = 100 ve slot 22 = 0. | Tek bir save state; farklı kampanya durumları ve Native build'leri kapsamaz. | Başlangıç, bağımsız oyuncu, hükümdar, mağlup krallık, evlilik, mülk ve işletme içeren ayrı save seti. |
| Round-trip / oyun açma | Bu iş paketinde test çalıştırılmadı; parser'ı salt okunur biçimde fixture incelemek için kullandık. | Bayt düzeyinde round-trip, düzenleme güvenliği ve Warband içi açılma kanıtı yok. | Ayrı doğrulama paketi: parse→serialize byte compare ve kontrollü edit/reparse; daha sonra gerçek oyunda yükle/kaydet/yeniden aç. Başarısızsa “doğrulandı” olarak işaretleme. |

## Kimlik ve sınıflandırma belirsizlikleri

| Kavram | Açık nokta | Şu an güvenli yaklaşım |
|---|---|---|
| Player | `trp_player` sembolü kaynakta var ve fixture'da troop 0 ile eşleşti; başka profile'da troop index 0 garantisi yok. Header adı/player level tek başına kimlik değildir. | Eşleşen module ID tablosunda `trp_player` çöz, aynı save indeksindeki Troop'u main-party stack'i ve header ile çapraz kontrol et. Çelişkide profile semantic resolver'ı durdursun. |
| Oyuncu bağımsızlığı / hükümdarlığı | `players_kingdom=0` birden fazla “yok/atanmamış” akışında kullanılabilir. Supporters faction state, faction leader, player faction ve oyuncunun mevcut fiefleri birlikte değerlendirilmelidir. | Tek boolean veya tek global üzerinden hüküm verme; state/leader/ownership birleşimini “belirsiz” durumu koruyarak çöz. |
| Lord, lady, companion, claimant | Native ID grupları ve `slto_*` occupation başlangıç/kampanya rolünü farklı biçimlerde bildirir. Yoldaş lord olabilir; inactive pretender veya party'siz lord hâlâ kimlik grubundadır. | ID group, current occupation, faction, party link ve source role slots'u ayrı kanıtlar olarak sun; birden çok rol etiketine izin ver. |
| Merchant / Guild Master | `tf_is_merchant` ve Native town role groups bazı tanımları gösterir; tüm tüccarlar/quest giver'lar için tek aktif rol alanı veya genel guild-master slotu doğrulanmadı. | Native profile'a özgü tanıma; doğrulanmayanları Other NPC/Unclassified bırak. “Guild Master” teriminin Native oyun kavramına eşlemesi UNKNOWN. |
| Sıradan asker / system troop | `tf_hero`, source ID group'ları ve party stack context'i sinyal verir; bütün modlar için eksiksiz ve çakışmasız sınıflandırıcı değildir. | Static troop tanımını current party role'ünden ayır. Profilde kural yoksa kesin sınıf verme. |
| Faction kingdom status | Native kingdom ID aralıkları özel faction'ları ve NPC krallıklarını ayırır; ID aralığı tek başına aktif/mağlup/inaktif durumu göstermez. | `slot_faction_state`, `slot_faction_leader`, player faction globals ve güncel relation/party durumunu matched profile ile yorumla. Numeric aralıkları başka modlara taşımama. |
| Party type / absence | `slot_party_type` ve Native template/ID'leri çoğu yerleşim ve bazı mobil partileri ayırır. Patrol için ayrı `spt_*` değeri yoktur; runtime oluşturulan parti static `parties.txt` satırına sahip olmayabilir. Optional save record absent olabilir. | Module party ID, party type/template, save record varlığı, flags ve stack/leader ilişkisini birlikte kullan. Bilinmeyen/dinamik partiyi silme veya statik tabloya zorla eşleme. |

## Save şeması ve değer yorumlama boşlukları

| Alan / kavram | Açık nokta ve risk | Gerekli takip |
|---|---|---|
| Troop faction | Module troop faction'ı başlangıç tanımıdır. Save şemasında bağımsız `Troop.faction` alanı yok; `Troop.inventory.faction_id` mevcut ve fixture'da 13. Bunun her oyun sürümünde güncel troop allegiance semantiği olduğu kanıtlanmadı. | Birden çok kampanya durumunda source `troop_set_faction`, parser, serializer ve oyun içi değer karşılaştırması; alanı geçici olarak profile doğrulamalı kabul et. |
| Troop slots | C# şeması `Troop.slots` değerlerini int64 olarak korur; Native.wmmx yalnızca tanımlı slot alt kümesini isimlendirir. Native fixture'da troop slot uzunlukları değişkendir (player 256, başka kayıtlar 512 veya daha kısa/boş). | Her erişimde bounds-check; kısa diziyi sıfırlarla genişletip yazma. Tanımsız slotları byte/semantic koruma açısından ayrıca round-trip ile doğrula. |
| İlişki slot matrisi | Native script non-player troop çiftini yazarken iki slotu aynı değere ayarlar; eski veya bozuk save iki yönün eşit olduğunu kanıtlamaz. Player relation ayrı slot ve honor/reputation hesabı kullanır. | Her yönü bağımsız oku; disagreement raporla. Effective player relation'ı source formülüyle hesapla ve saklanan base değerden ayrı göster. |
| Faction relation matrix | Şema faction başına float32 relation array sağlar. Script işlemleri `store_relation` / `set_relation` ile ordered pair kullanır; tüm save state'lerinde simetri kanıtlanmadı. | Matrisin karşılıklı elemanlarını gerçek save setinde kıyasla; savaş/barış scriptlerinin tüm yan etkilerini ayrı analiz etmeden tek relation edit'i güvenli sayma. |
| Troop experience | Troop inventory state içinde `experience` alanı, ayrıca party troop stack'lerinde experience ile ilgili alanlar ve engine `troop_get_xp` operation'ı var. Bunların kapsam/semantiği aynı kabul edilemez. | Deneyim kazanma/upgrade akışlarını ve serializer alanlarını Native runtime ile karşılaştır; hangi API'nin hangi entity XP'sini döndürdüğünü profile bazında belirle. |
| Inventory slotu / item stack | Şema her Inventory için 96 `Item` ve 10 equipment alanı tanımlar; engine `troop_get_inventory_capacity` ve slot operation'ları vardır. Kullanılabilir kapasite, boşluk ve stack miktarının save `_1` alanındaki anlamı genel olarak net değil. | Native item inventory operation ve item modifier usage'ını izleyip kontrollü save örnekleriyle `_1`, modifier, capacity, food/weapon semantics'i eşleştir. |
| Boş item | Fixture'da `Item.item_kind_id=-1`; source ID_items'ta `itm_no_item=0`. İsim benzerliğinden eşitlik çıkarılamaz. | -1 sentinel'i fixture verified olarak tut; diğer game version/mod saves üzerinde doğrula. `itm_no_item` compiled item row'u olarak ayrı ele al. |
| Faction ID, party ID ve troop ID referans uzayı | Aynı sayısal değer farklı koleksiyonlarda farklı entity olabilir; parties save indeksi dynamic olabilir; `party_id` raw identity ve collection index'i aynı olmayabilir. | `src/js/records.js` serialized refs ile parser index mapping'ini alan alan takip et; join'i yalnız doğru namespace üzerinden yap ve her referans hedefini doğrula. |
| Party absence / active state | `Party` optional record yapısında absent marker var; Native scriptlerin `party_is_active` davranışı serialized presence bit'inin tüm sürümlerde birebir aynısı olduğu kanıtlanmadı. | Active/inactive sentinel'lerini ve optional record'ı karşılaştıran kontrollü save/runtime araştırması. |
| Character current location | `slot_troop_cur_center`, `slot_troop_leaded_party` ve player party position farklı anlamlar taşır; askerler ve şehir içindeki NPC'ler için her zaman güncel lokasyon slot'u olmayabilir. | Source set/clear call sites ve gerçek save örnekleriyle her rol için geçerlilik sentinel'ini çıkar. |
| Enterprise owner/presence | Native slot 137 ürün/item bilgisini, 138–142 üretim state'ini taşır. Açık troop/faction owner referansı yok; “player enterprise” adı kaynak mekanik semantiğine dayanır. Slot 137 sentinel/presence kuralı tüm durumlarda doğrulanmadı. | Town enterprise build, run, completion ve abandonment akışlarını trace et; farklı işletme türleri ve durumlarından save alarak owner/presence semantiğini belirle. |
| Honor ve right to rule | Bunlar Native `module_variables.py` / compiled variables içinde isimli global değişkenlerdir; Troop attribute değeri değildir. İndeks mod/build'e bağlıdır. | Runtime global table'dan ID ile çöz; `src/js/module.js` değişken tablosu ile save global_variables index'lerini eşleştiğini doğrula. |
| Attribute/skill/proficiency limitleri | Alanlar şemada okunuyor; game mechanics'teki cap, perk/trait modifikasyonları ve görünür değer kaynak kod tanımı ile her zaman aynı değil. | `header_skills.py`, operations ve script/UI kullanımını ayrıca profille; ham değeri koruyup computed/display value'yu ayrı üret. |
| Personality | `Party.personality` party AI değeri; lord morality/reputation `slot_lord_reputation_type` gibi troop slotlarında. Benzer isimler aynı kavram değildir. | Her UI kavramını kaynak operation'ına bağlayan tipli profil tanımı; raw party AI ile character reputation'ı ayır. |

## Özel mod uyumluluğu riskleri

- `ID_*.py` sıraları derleme çıktısına özeldir; yeni modda troop/faction/item/party sıraları ve sembolik isimler değişebilir.
- Native Module System kaynaklarında bulunan script/slot davranışları bir modun kendi kaynak koduna sahip olduğuna kanıt değildir. Derlenmiş `.txt` tabloları genellikle script gövdelerini içermez.
- `Native.wmmx` özel mod slot anlamı veya group aralığı yerine kullanılamaz. Mod WMMX metadata'sı bulunmayabilir, eksik olabilir veya farklı build'e ait olabilir.
- Bir slot aynı numarada başka modda farklı amaçla kullanılabilir. Sadece `Native.wmmx` üzerinden yazma işlemine izin verilmemeli.
- Module/save sayısı uyumu tek başına index kimliği veya semantic profile uyumunu kanıtlamaz; sembol adları varsa sıra karşılaştırması ve provenance gerekir.
- Native hardcoded range'ler (ör. troop/party/faction ranges) aday üretmek içindir; doğrulanmış profile olmadan özel modlarda kesin sınıflandırma değildir.
- `give_center_to_lord`, faction transferi, diplomacy, marriage ve enterprise source akışları birden çok slot, relation, faction, global, party, trigger/log/AI state değiştirebilir. Tek alanı doğrudan set etmek bu oyun işlemlerini yeniden üretmez.

## Kanıt durumu özeti

- **SOURCE_VERIFIED:** Native 1.171 kaynak kodundaki sembol ve ilgili script/operation kullanımını doğruladığımız bulgular.
- **SCHEMA_VERIFIED:** Alanın mevcut `src/js/records.js` ve ilişkili parser modelinde temsil edildiği bulgular.
- **SAVE_VERIFIED:** Yalnız mevcut Native fixture'da gerçekten parse edilip gözlenen değerler. Bu etiket tüm Native sürümlere veya modlara genellenemez.
- **INFERRED:** Kaynak ve şema ilişkilerinden çıkarılan fakat runtime/fixture çapraz kontrolü eksik çözüm kuralı.
- **UNKNOWN:** Mevcut kaynak ve şema ile güvenilir cevap verilemeyen eşleme.

Bu WP kapsamında `node` ile yapılan salt-okunur parse gözlemleri bir test koşusu değildir. Test paketi değiştirilmedi/çalıştırılmadı; gerçek oyunu başlatıp save açma veya oyun içinde değer kontrolü yapılmadı.

## Önerilen sonraki araştırma paketi

**WP-01.3 — Native Save State Mapping and Runtime Validation** önerilir. Yeni resolver veya Game Profile koduna başlamadan önce şu çıktıları hedeflesin:

1. Kaynağı ve mod kimliği bilinen Native save fixture'ları için alan bazlı fixture envanteri; farklı kampanya durumlarında `players_kingdom`, faction state/leader, occupation, spouse, center owner, party presence, enterprise ve inventory değerleri.
2. Parser modelindeki her kritik alan için `module symbol → compiled module index → save path/slot → reference namespace` eşleme çizelgesi.
3. Aynı verinin module statik tanımı ve save runtime değerinin ayrıldığı bir uyumluluk matrisi; özellikle troop faction, XP, item amount/sentinel, slot uzunluğu ve party active state.
4. Test paketi ayrı ve açıkça yetkilendirilmiş bir sonraki iş kapsamında: gerçek serializer round-trip byte comparison ve bir kontrollü edit/reparse testi. Oyun kurulumu erişilebilir olduğunda ayrıca oyun içi açma/kaydetme doğrulaması.
5. Her doğrulanamayan Native veya mod-spesifik kural için semantic resolution'ın duracağı koşullar.

WP-01.3 tamamlanınca Game Profile/Resolver tasarımı hazırlanabilir. Resolver implementasyonu bu önerinin kapsamına dahil değildir.
