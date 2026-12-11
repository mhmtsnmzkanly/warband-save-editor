# WP-01.1 — Yetenek Envanteri

Bu envanter, mevcut save editörünün neleri yaptığına odaklanır; hedeflenen oyun yönetim/cheat davranışının var olduğunu varsaymaz. **Doğrulandı** uygulama kodundaki kabiliyeti, **Kısmi** yalnızca altyapı parçasının bulunduğunu, **Yok** aranan mekanik davranışının bulunmadığını belirtir.

## Sorgulama, düzenleme ve kaydetme

| Yetenek | Durum | Kanıt / kapsam |
|---|---|---|
| Save parse/serialize | Doğrulandı | `src/js/save.js:parseSavedGame`, `serializeSavedGame`, `verifySaveRoundTrip`; ortak bildirimsel schema. |
| Binary round-trip kontrolü | Doğrulandı | `compareBytes`; `verifySaveRoundTrip` ilk fark offset'i ve alan yolunu verir; worker parse sırasında round-trip yapar, export çıktısını da yeniden denetler. Bu belge testleri yeniden çalıştırmamıştır. |
| Tek alan düzenleme | Doğrulandı | `EditorSession.apply`, şema tipine göre primitive edit validation ve undo command oluşturur. UI `handlePropertyChange` benzeri delegated event işleyicisinden çağırır. |
| Aynı değerle çok alan düzenleme | Doğrulandı | UI seçiminden çoklu path düzenleme `applyBatch`'e çevirilir. |
| Farklı değerli çoklu edit grubu | Doğrulandı | `EditorSession.applyBatch(edits)` her path için dönüşüm/doğrulama yapar; batch tek undo komutu olarak tutulur. İki veya daha fazla edit bekler. |
| Toplu düzenleme | Kısmi | Çoklu seçili inspector alanlarında değer/flag/renk gibi ortak düzenleme yolları vardır. Genel amaçlı sorgu tabanlı toplu işlem/işlem planı API'si yok. |
| Atomik işlem | Kısmi | Batch'te bütün input'lar uygulanmadan önce doğrulanır; doğrulama hatası değişiklik yapmadan çıkar. Commit esnasındaki beklenmeyen bir runtime hatasına karşı transaction/rollback katmanı görünmüyor. |
| Başarısız commit'te otomatik geri alma | Yok / sınırlı | Edit doğrulama hatasında mutation öncesi hata; commit sırasında sonradan hata alırsa genel rollback protokolü bulunmuyor. |
| İşlem önizlemesi | Yok | Pending edit listesi ve field reset vardır; domain action önizleme veya diff plan nesnesi yok. |
| İlişkili kayıtları birlikte doğrulama | Kısmi | `validateGameModel` tüm şemalı entity referanslarını, tablo boylarını ve WMMX slot değerlerini tarar. Kingdom/owner/loyalty gibi çapraz oyun-domain kuralları yok. |
| Birden çok alanı tek Undo olarak alma | Doğrulandı | `applyBatch` ortak batch komutu pushes; `undo`/`redo` komut ağacını uygular. |
| Undo/Redo | Doğrulandı | `EditorSession.undo`, `redo`; UI kontrolleri, klavye kısayolları ve `applyHistory`. |
| Alanı başlangıca döndürme | Doğrulandı | `resetField`; başlangıç baseline'ı olan düzenlenmiş alan için ayrı undo komutu üretir. `resetSession` history'yi geri alır. |
| Değişiklik takibi | Doğrulandı | `dirtyPaths`, `isDirty`, `pendingEdits`; başlangıç değerlerinin clone'larıyla kıyaslama; kategori satırlarında dirty işareti. |
| Export | Doğrulandı | `src/js/app.js:exportSave`; mevcut save bytes'i overwrite etmez, doğrulanmış yeni kopya indirir ve library'ye modified bytes yazar. Worker editleri tekrar uygular ve çıktıyı round-trip eder. |
| Export'ta uzantı validator'ı | Doğrulandı | `extensions.runValidators` çağrılır; severity `error` dışa aktarmayı keser. Modelde başlangıçtaki issue'lar warning; yeni model issue'ları worker export'ta bloklanır. |

## Arama ve filtreleme

- Liste araması (`src/js/app.js` `visibleRows`) yalnızca satır `label` + `detail` metnini arar; alan/slot/değer içinde kategori çapında arama yapmaz. Sıralama `order`, `name`, `id` seçenekleridir.
- Entity reference seçicisi `entityReferenceEntries` üzerinden ilgili module listesi veya save party listesini arar; sonuçları kademeli tarar ve en fazla 50 seçenek gösterir. Bu, ilişki gezgini değildir.
- Extension `game.find(query, options)` `src/js/extensions.js:#find` içinde doğrudan entity collections üzerinde `id/name/title/party_id/text` alanlarını arar; varsayılan limit 200, üst sınır 2.000. Gömülü arbitrary property/slot taraması, domain tür filtrelemesi yoktur.
- Liste sanallaştırması `updateListWindow`; editör array alanlarını inspector'da sayfalayabilir. Bu UI performans tedbirleri oyun modelini lazy parse etmez.

## Semantik oyun bilgisi ve dönüşümler

| Soru / dönüşüm | Durum | Mevcut destek ve eksik olan |
|---|---|---|
| Oyuncu karakterini bulma | Kısmi | Header'da `player_name`, `player_level` gösterilir (`header.js`); header'daki oyuncu adı ile troops kaydı arasında resolver/kanıtlı ID bağlantısı yok. Troops satırında “Player” özel etiketi yok. |
| Lord/leydi ayrımı | Yok | Troop metadata, WMMX veya Native module source sembolleri otomatik role resolver olarak kullanılmıyor. Arşivdeki `module_troops.py` Native troop tanımları içerir; uygulama bunları parse etmiyor. |
| Krallık/faction ayrımı | Yok | Faction kayıtları ve slotları görünür; krallık olma testi/semantic enum yok. Native source `module_constants.py` içinde `slot_faction_leader` ve `slot_faction_state` tanımlar; bu semboller runtime'a alınmıyor. |
| Şehir/köy/kale ayrımı | Kısmi | Party kayıtları, module party tanımı ve WMMX slotları bulunabilir; `module_constants.py` `slot_party_type` ve center ile ilişkili slotlar tanımlar, fakat bunları yorumlayan resolver yok. |
| Lordun bağlı olduğu krallığı çözme | Kısmi ham referans | Faction ID/ref/slots yapısal olarak görüntülenebilir; `module_constants.py` içinde `slot_troop_leaded_party` “kingdom heroes” bağlamında tanımlıdır, ancak faction-parent/loyalty resolver yok. |
| Yerleşim sahibini çözme | Kısmi ham referans | Party/faction kayıtları ve party/faction slotları editlenebilir. Sahiplik alanının semantik yorumunu ve karşılıklı invariantı yapan servis yok. |
| Karakter envanteri çözme | Kısmi | `Inventory`/troop inventory item recordları şema ile parse edilir; item kind index'i module item tanımına gider. Ekipman slotu, giyilen öğe/taşınan eşya gibi anlamların hepsini açıklayan özel karakter görünümü yok. |
| Slot numarasını anlamlandırma | Kısmi | WMMX varsa metadata tipi/adı gösterilir; WMMX yokken yalnızca ham slot indeksi/değeri. Native `module_constants.py` slot isimleri runtime'da yüklenmez. |
| İlişkili kayda geçiş | Kısmi | Reference control ID/ad arar ve raw indeks seçtirir; bir kayda pin/open window yapılabilir. Reference'ı tıklayıp ilgili kategori ve hedef kayda gitme bağlantısı yok. |
| İlişki ve diplomasi | Kısmi ham değer | Faction relation dizisi ve diğer save alanları bulunabilir/düzenlenebilir; diplomasi eylemleri/war-peace state geçişi yok. |
| Bağlılık / hükümdarla ilişki | Kısmi ham değer | Troop/faction slotları ve referanslar düzenlenebilir; liege ilişkisi çözümleyicisi ve birlikte güncelleme yok. |
| Mülkiyet transferi | Yok | Editör primitive alanı değiştirebilir; transferin ilgili taraflarını senkronize eden action/validasyon/önizleme yok. |
| İşletme, ordu, garnizon | Yok | Bazı state'ler ham party/troop kayıtlarında yer alabilir; domain servisleri veya amaçlı yönetim ekranı yok. |

## İşlem API'sinin kesin sınırı

`EditorSession` field-level command history'dir; game action/service abstraction değildir. `applyBatch` batch validasyonunu ve tek undo adımını sağlar, ancak eylem öncesi açıklanabilir diff, bütün ilişkili kayıtların domain-validasyon kuralı, başarısız commit için genel rollback veya yeniden kullanılabilir transaction koordinatörü sağlamaz. Uzantı `api.editor.apply(path,value)` ile tek alan değiştirir; public extension API'de `applyBatch` için doğrudan metot görünmüyor.

Extension validator'ları validation raporuna ve export engeline katılabilir (`src/js/app.js:renderValidationReport`, `exportSave`). Mevcut örnek uzantı `src/js/example-extension.js` yalnızca troop sayımı/ortalama level ve JSON exporter sağlar; bu davranış role/lord/PC analizi değildir.
