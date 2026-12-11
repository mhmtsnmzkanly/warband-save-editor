# WP-01.1 — Mevcut Mimari

Bu belge mevcut uygulama kodunun denetimidir. **Doğrulandı** etiketi kaynak kodda doğrudan görülen davranışı, **Çıkarım** etiketi ise kodun gösterdiği verilerden türetilen ancak uygulamanın ayrıca garanti etmediği yorumu belirtir.

## Katmanlar ve sorumluluklar

| Bileşen | Sorumluluk ve başlıca semboller | İlişkiler |
|---|---|---|
| Binary Reader / Writer | `src/js/binary.js`: `BinaryReader`, `BinaryWriter`, `BitFieldReader`, `BitFieldWriter`, `encodeText`, `compareBytes`, `float32Bits`. `DataView` ile little-endian varsayılanı; dosya sınırı kontrolleri, offset ve alan yolu takibi, ham baytlar, karakter kodlaması ve BigInt tabanlı 64 bit değerler. | Schema katmanına bayt okuma/yazma ve hata/karşılaştırma sağlar. |
| Save Parser / Serializer | `src/js/save.js`: `parseSaveHeader`, `parseSavedGame`, `serializeSavedGame`, `verifySaveRoundTrip`, `validateSaveFileSize`. 128 MiB üst sınırı; tam çözümleme için module zorunlu; beklenmeyen dosya sonu reddedilir; tur dönüşü alan yoluyla ilk bayt farkını raporlar. | `Binary*`, `schema.js`, `header.js`, `records.js` kullanır. |
| Save Schema | `src/js/schema.js`: `value`, `record`, `optionalRecord`, `nullable`, `custom`, `array`, `readRecord`, `writeRecord`, `validateSchemaValue`. Sıralı, bildirimsel alan tanımları; koşul, sürüm, sabit/değişken/dinamik uzunluk, referans ve bit alanı davranışları. | `src/js/records.js` şemaları hem okumada hem yazmada kullanılır; `src/js/validation.js` tür denetiminde kullanır. |
| Save kayıtları / oyun veri modeli | `src/js/records.js`: `recordSchemas`, `savedGameSchema`, `allRecordSchemas`, `eligiblePlayerStackCount`. Parserın ürettiği iç içe JavaScript nesnesi ve diziler; `SavedGame` şemasının tek bir sıralı kök modeli. | Editor bu nesneyi kanonik değiştirilebilir model olarak tutar. Kategori ekranları aynı nesnenin alt yollarını görüntüler. |
| Module Parser | `src/js/module.js`: `REQUIRED_MODULE_FILES`, `selectModuleFiles`, `readModuleDirectory`, `parseModuleIni`, `parseModuleFile`, `parseModule`. 16 gerekli kök dosyayı seçer; seçili mod metin tablolarından statik entity tanımları ve settings oluşturur. | Save şeması koşullarını, ID/ad eşlemesini ve referans kontrollerini besler. Kayıt verisinin yerine geçmez. |
| WMMX Metadata | `src/js/wmmx.js`: `parseWmmx`, `getSlotsFor`, `getSlotAt`, `resolve`; no Native WMMX is bundled at runtime. The copy under `tests/fixtures/native_sav_and_module/Native.wmmx` is test-only; runtime metadata is user-supplied. Güvenli ve sınırlı XML sözlüğünü okur: enum/flag, grup aralıkları ve slot tip/adları. `src/js/wmmx-generator.js:generateWmmxFragments`, `src/js/app.js:generateWmmxFile` seçilen constants metninden desteklenen statik integer atamalarını WMMX parçalarına dönüştürür; Python çalıştırmaz. | Mod entity tanımlarına göre yorumlanır; editörde slot ad/tip ve slot doğrulama bilgisi sunar. Olmayan metadata boş semantik anlamına gelir. Üreteç tam Module System yorumlayıcısı değildir; desteklenmeyen ifadeleri raporlar. |
| Entity referansları | Alan tipinde `reference(codec, entityType)` (`src/js/schema.js`), şemalarda `ref(...)` (`src/js/records.js`); `entityReferenceEntries`, `createEntityReferenceControl`, `updateReferenceSuggestions` (`src/js/app.js`); `validateEntityReferences` (`src/js/validation.js`). | Sayısal indeksler mod tanımlarına veya save içindeki party dizisine bağlanır. Arayüz arama seçicisi gösterir; seçilen kayda otomatik gezinme sağlamaz. |
| Editor API | `src/js/editor.js`: `EditorSession`, `apply`, `setOptionalRecordPresent`, `applyBatch`, `undo`, `redo`, `resetField`, `resetSession`, `validate`, `validateChanges`, `pendingEdits`, `dirtyPaths`, `subscribe`. Değişiklik, tarihçe, başlangıç değerleri ve validasyon takibini merkezileştirir. | UI ve eklentiler mutasyonu bu API'den geçirir; çıktı Worker'da özgün kaydı yeniden parse edip düzenlemeleri uygular. |
| Doğrulama | `src/js/validation.js`: `validatePrimitiveEdit`, `validateGameModel`, `validateEntityReferences`, `validateWmmxSlots`; ayrıca `schema.js` içindeki `validateSchemaValue`. | Sayısal/kodlama/tür kısıtları, yapısal referans indeksleri, module tablo uzunluğu ve metadata ile tanımlı slot kuralları. Oyun mekaniği geçiş kuralları değil. |
| Extension API | `src/js/extensions.js`: `ExtensionRegistry`; `register/activate/deactivate`, `game.get/getEntities/find`, `editor.apply`, `registerTool`, `registerPanel`, `registerCategory`, `registerValidator`, `registerExporter`, olaylar ve cleanup. | Yalnızca uygulama kodunda açıkça kaydedilen güvenilir uzantılar çalışır. `src/js/example-extension.js` örneği `troop-summary` uzantısını kaydeder. |
| Lime CSR ve UI | `src/js/app.js` `createStore`/`mount` kullanır; `src/index.template.html` içindeki `tpl-app`, `for data-live`, `partial`, `slot` ve `data-model` bağları; `src/js/i18n.js` sözlüğü. | Store UI izdüşümüdür. Kanonik `game` ve `EditorSession` modül kapsamındaki değişkenlerdir; bütün save modeli Store'a kopyalanmaz. |
| Worker / dağıtım | `src/js/save-worker.js`, `src/js/save-worker-client.js`; `scripts/build.mjs`, `dist/index.html`. Parser, doğrulama ve serialize işi Worker'da çalıştırılır; üretim build'i tek HTML oluşturur. | Ana thread UI yanıt verir; worker kodu build ile paketlenir. |

## MIE-01 güncellemesi (2026-12-04)

`src/js/module-dictionary.js` artık `warbender-module-dictionary` format sürümü 1 zarfı ve kaynağı değiştirilebilir `metadataProvider` tanımlar. `parseModule()` ve save worker bu zarfı oluşturur. Eski `module.metadata` ve `parseWmmx()` sözleşmesi korunur; validation yeni provider'ı tercih edip eski modül nesneleri için uyumluluk yolunu sürdürür. Boş provider slot anlamı üretmez. Bu katman henüz otomatik metadata keşfi yapmaz; uygulama arayüzündeki WMMX odaklı akış MIE-09'a kadar kalır.

## Veri akışı

1. `src/js/app.js` kullanıcı dosyasını seçer, `parseSaveHeader` ile başlığı okur; `module.js` seçilen mod dosyalarını parse eder.
2. `processSaveInWorker` üzerinden `save-worker.js`, `verifySaveRoundTrip` çağırır. Bu işlem save'i gerçek şemayla parse eder, yeniden serialize eder, byte karşılaştırması yapar ve ayrıca `validateGameModel` çalıştırır.
3. Parse sonucu `game` değişkeninde, seçili module `activeModule`'da tutulur. `EditorSession` aynı `game` nesnesini alır; Lime Store'a yalnızca görünüm, liste satırı, seçim, filtre, arama, durum ve sayaç verileri yazılır.
4. `categoryEntries` ve `getEntryPath` bir kategori satırını kanonik modeldeki kayda/alan yoluna eşler. `renderRecordFields` şemaya göre görünüm üretir; UI etkileşimi `EditorSession.apply`/`applyBatch` üzerinden uygulanır.
5. Export sırasında `exportSave` geçerli editleri, module tanımlarını ve başlangıç uyarılarını `exportSaveInWorker`'a verir. Worker özgün save'i tekrar parse eder, editleri uygular, yeni doğrulamayı yapar, serialize eder ve çıktı için yeniden round-trip kontrolü uygular.

## Mevcut mimarinin sınırı

**Doğrulandı:** Bu, sağlam bir binary/schema/save-editör çekirdeği ve UI katmanıdır. Kodda oyunun olay/işlem kodlarını çalıştıran Warband mekanik motoru veya genel amaçlı karakter/krallık/yerleşim resolver servisi bulunmuyor. Modül kaynak arşivi (`mb_warband_module_system_1171.zip`) diskte mevcut olsa da runtime tarafından import edilmiyor; `module.js` yalnızca derlenmiş metin tablolarını okuyor.

**Çıkarım:** Bu katmanların üzerine ayrı resolver ve oyun hizmetleri eklemek mümkün görünüyor; ayrıntılı boşluklar `04-architecture-gaps.md` içindedir. Bu denetim bir entegrasyon veya oyun içi doğrulama gerçekleştirmemiştir.
