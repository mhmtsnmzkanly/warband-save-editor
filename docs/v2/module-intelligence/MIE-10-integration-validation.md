# MIE-10 — MIE Entegrasyon ve WMMX Opsiyonelliği Kapanışı

## Son entegrasyon çapraz kontrolü

**MIE-09.7 update (2026-12-06):** Positional candidate references now also include non-empty party-template member troop IDs. The 1.171 party-template definition documents the tuple's first field as troop ID; `-1` slots are excluded. Native/Big Diff fixtures resolve 78/78 and 123/123 populated member indices. Focused module tests passed 61/61; targeted Big Diff browser scenario passed 1/1; full serial regression passed 267/267 in 519.240 seconds; two absent-output builds matched at 1,347,711 bytes (SHA-256 `883ba798de38b251fca9fa76f3590961dc95de6c5980ccc330d80c3cb4042e74`). The existing faction reference relations remain included. All results remain candidate-only for custom modules and do not grant write eligibility.

**MIE-09.6 update (2026-12-06):** Generated ModuleDictionary v2 now contains bounded `references` summaries for troop source-faction and item merchandise-faction indices. Relation counts distinguish resolved positional-index candidates from unresolved indices; sampled examples include source token spans, target faction identity when found, and field provenance back to the analyzer plus compiled tables. The searchable Module Intelligence References section exposes summaries and samples; Technical Diagnostics reports only aggregate counts. Focused module tests passed 61/61, the Big Diff browser workflow passed 1/1, full serial regression passed 267/267 in 501.190 seconds, and two absent-output builds matched at 1,346,955 bytes (SHA-256 `242ea65fe440690b533865150f2a8a241005d7b09f3362479c234a7be4bf161c`). These are candidate index alignments only; they confer no profile identity, gameplay claim, or edit capability.

Native derlenmiş tabloları aynı fixture metinleriyle hem WMMX olmadan hem bundled `Native.wmmx` ile parse edildi. `troops`, `factions`, `item_kinds`, `parties`, operation IR uzunluğu, slot/call/group analizleri ve generated slot gözlemleri eşit çıktı. WMMX varlığında metadata provider `wmmx`, yokluğunda `none`; generated dictionary metadata projeksiyonu yalnız WMMX mevcutken bulunuyor. Böylece parser/analiz WMMX zorunluluğuna bağlı değilken legacy WMMX zenginleştirmesi korunuyor.

Farklı mod olarak Big Diff derlenmiş tabloları ayrı parser/IR ve profil kontrollerinden geçiyor. Big Diff/MISMATCH ve UNKNOWN için Native semantic action'larının kapalı kaldığı action, resolver ve browser regresyonlarında ayrıca korunuyor. Native kaynak fingerprint eşleşmesi `PARTIAL_MATCH`; WMMX kimlik farkı ve kaynak/oyun sürüm eşlemesi limitations olarak kalıyor. Native/Cultures compiled parser ve analiz ölçümleri, kaynak hashleri ve kısıtlar MIE-02–MIE-08 kanıt belgelerinde.

## Güvenlik ve dağıtım sınırı

Module parser/analiz worker'da statiktir; script çalıştırma yoktur. Sözlük, JSON import, WMMX import/export ve kullanıcı etiketi save'i kendiliğinden değiştirmez. Semantik action izni yalnız mevcut profile/capability evidence üzerinden değerlendirilir. Tek HTML Lime CSR build'i korunur; sunucu, .NET/Python runtime veya yeni dependency eklenmedi.

## Kapanış durumu

MIE-01–10 altyapı ve doğrulama paketleri `DONE_WITH_LIMITATIONS` seviyesinde kapanabilir. Bu, her mod için tam mekanik kapsama veya otomatik semantik write desteği iddiası değildir. Açık opcode arity sapmaları, lisans belirsizliği, byte-level fingerprint, token/data-flow seviyesinde alan provenance'ı, persistent cache, runtime/oyun testleri ve gerçek kampanya geçiş fixture'ları açık kanıt borcu olarak kalır. ModuleDictionary dosya/analiz kaynağına giden path-prefix provenance ile structural reference validation daha sonra eklenmiştir; sınırları ve kalan OE-13 işi `docs/v2/OPEN_EVIDENCE.md` içindedir. Detaylı son test sonucu `docs/v2/MASTER_PROGRESS.md` içindedir.
