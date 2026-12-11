# MIE-09 — Module Intelligence UI ve Metadata Editor

## Panel

Tools içindeki Module Intelligence paneli aktif compiled module fingerprint'ini ve per-file `parsed`/`missing` durumlarını gösterir. Inspector bölümleri entities, globals, slots, groups, enums, flags, scripts, evidence, conflicts, sources, overrides ve diagnostics içerir. Arama seçili collection üzerinde yapılır; listede ilk 100 eşleşme gösterilir. Kaynak konumu/evidence ref gibi kayıt alanları JSON metni olarak gösterilir ve metin `textContent` üzerinden yazılır.

Dictionary JSON export/import desteklenir. İçe alınmış dictionary yalnız inspector içindir; active module veya save resolver'ına uygulanmaz. JSON import, MIE-07 boyut, derinlik, sayı ve format kontrollerinden geçer. Opsiyonel WMMX export yalnız desteklenen metadata mevcutsa açılır; WMMX dosyası ile ayrı kayıp raporu indirilir. Aktif modun entities bölümünde, aynı şema indeksinde mevcut bir save kaydı varsa Data Explorer'a ham kayıt bağlantısı gösterilir. Bu bağlantı yalnız aynı tablo indeksine gider; mod/save kimliğinin eşleştiğini iddia etmez. İçe alınmış dictionary üzerinden ham bağlantı sunulmaz.

## Metadata override

Kullanıcı target key, display label ve açıklama girebilir. Override generated dictionary içinde `user-override` kaynağı olarak görünür. Bu değişiklik yalnız metadata görünümüdür; save modeline yazılmaz, Game Action/capability oluşturmaz ve save Undo/Redo geçmişine karışmaz. Ayrı Undo/Redo kontrolleri metadata override snapshot'larını geri yükler; bu geçmiş bellekte tutulur ve mod bağlamı değiştiğinde sıfırlanır. Kalıcı override saklama yoktur.

## Worker ve cache kontrolleri

Panel, aktif mod için yeniden analiz ve devam eden analizi iptal kontrolleri sağlar. Aşama durumu fingerprint veya analiz aşamasını söyler; yüzde ilerleme göstermez. Cache temizleme yalnız bu oturumun bounded in-memory cache'ini boşaltır. İptal edilmiş/eski worker sonuçları aktif module context'e uygulanmaz.

## Doğrulama ve bilinen eksikler

Tarayıcı testleri mod fingerprint'ini, display override'ı ve ayrı Undo/Redo'yu, entities satırından aynı indeksli ham Data Explorer kaydına geçişi, JSON export/import, cache clear, WMMX metadata kullanımı, XML export ve kayıp raporu indirmelerini doğrular. Test/build ve tam regresyon sonucu `docs/v2/MASTER_PROGRESS.md` içindedir.

Şimdilik slot/global/script kanıtından belirli save alanına deep link, alan bazında kaynak karşılaştırma görünümü, açıklama/etiket dışı type/group editörü ve çok büyük koleksiyonlarda virtualization yoktur. Kullanıcı override'ı güvenli yazma yetkisi veya doğrulanmış profile anlamı yaratmaz.
