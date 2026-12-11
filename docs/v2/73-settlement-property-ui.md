# WP-05.2 — Yerleşim ve Mülk Yönetimi Ekranı

## Mevcut arayüz

Kingdom Management içindeki Territories tablosu zaten Kingdom Resolver verisini kullanıyor: dinamik town/castle/village listeleri, faction bağlantısı, kişisel sahip adayı, köyün bağlı merkezi, durum/conflict bilgisi, filtreler ve ham party kaydına geçiş. Character Management içindeki fief listeleri bu aynı territory satırlarını karaktere bağlar. Player Relationships içindeki Settlements görünümü merkez tarafındaki oyuncu ilişki değerini gösterir; owner ilişkisiyle karıştırılmaz.

WP-05.2 için Player gezinmesine **Properties & Settlements** girişi eklendi. Bu giriş mevcut ortak Territory listesine yönlenir, Player owner-link aday filtresini seçer ve ekranda bunun yalnız kayıtlı owner bağlantısı olduğunu açıklar. Kullanıcı tüm yerleşimleri görmek için owner filtresini değiştirebilir. Böylece aynı entity için ayrı ve tutarsız bir ikinci view model oluşturulmaz.

## Kapsam ve sınırlar

Bu ilk arayüz yalnız WP-05.1'in Native kingdom-family center kapsamını gösterir. Player-owned sonucu, party owner slotunun `trp_player` değerine çözülmesidir; oyun içi mülkiyet doğrulaması değildir. Non-kingdom center faction'ları ve diğer party grupları bu sorguya dahil değildir. Refah, wealth, siege, garrison ve prisoner değerleri gösterilmiyor; bunların semantiği WP-06/07 ve gerçek kampanya kanıtına bağlıdır. Yerleşim ilişki eylemi mevcut Relationship ekranında ve kendi eligibility kurallarıyla kalır.

**Durum: IN_PROGRESS.** Navigasyon, Player owner-link filtresi ve aday uyarısı eklendi. `npm run build` başarılı; Chromium browser regresyonu 1/1 geçti. Daha geniş center kapsamı ve property detayları sonraki alt işlerde ele alınacak.
