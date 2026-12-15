# WP-02.1 — Profile Compatibility Results

## Değerlendirme kuralı

`evaluateProfileCompatibility()` tüm Native reference tablo adet/fingerprint'lerini, gerekli ID sembollerini, save'in static tablo sayımlarını ve player/main-party bağlantısını; ayrıca header game/module version, `module.ini module_name`, WMMX name/version alanlarını değerlendirir. Global-variable array, compiled variables indekslerini kapsamalıdır; aynı uzunluk şartı yoktur. Her kontrol `matched` veya `mismatched` içinde açıklanır. Eksik veri uyarı olarak kalır. Party save koleksiyonu dynamic olduğundan `parties.txt` sayısıyla karşılaştırılmaz.

| Fixture / koşul | Sonuç | Açıklama |
|---|---|---|
| `tests/fixtures/native_sav_and_module/sg00.sav` + bundled Native WMMX | `PARTIAL_MATCH` | Six reference fingerprints/symbols/structure and versions match; `module.ini=Calradia`, WMMX=`Native`. Name mismatch is surfaced, not corrected. |
| Aynı Native fixture, yalnız test girdisinde module name `Native` ve matching WMMX | `MATCHED_REFERENCE` | All configured reference checks match. This does not establish script identity or save provenance. |
| `tests/fixtures/sg00-big-diff-module.sav` + `big-diff-module/` | `MISMATCH` | Troops, parties, item kinds, party templates and variables differ; same module version 0 is not treated as a match. |
| Native troops sırası permute edilmiş, count sabit | `MISMATCH` | Ordered ID fingerprint differs. |
| Required identity absent | `MISMATCH` | Missing symbol and relevant table mismatch reported; capabilities disabled. |
| Metadata absent, ID tables otherwise exact | `PARTIAL_MATCH` | Metadata warning; direct symbol dependencies remain usable; WMMX-derived names are not asserted. |
| Profile ID unknown / no evidence | `UNKNOWN` | No profile is selected; no profile capabilities are returned. |
| Module version conflicts with reference | `MISMATCH` | Explicit version mismatch remains decisive even when ID order matches. |

Fingerprint is implemented synchronously with `TextEncoder` and SHA-256 integer rounds; it needs neither `crypto.subtle` nor an HTTP origin. Node test confirms the standard SHA-256 `abc` vector and the browser test bundles the production function into Chromium, where it is evaluated without WebCrypto. Full app remains a bundled single HTML document for `file://`.

## Fallback and next package boundary

Profile evaluation runs after the current parse succeeds and emits `profile:evaluated` for opt-in extensions. It does not change parser success, save bytes, read-only fallback, existing category screens or edit/export gates. On `MISMATCH` or `UNKNOWN`, all Native capabilities are disabled. On `PARTIAL_MATCH`, only capability entries whose declared direct identity/table dependencies are present and whose evidence status permits reading or verified field editing can be enabled; unresolved mechanics remain disabled.

Future Resolver work may consume `compatibility.matchedDependencies`, but must still perform per-record bounds, sentinel, optional-record, namespace, and BigInt checks. It must not infer game mechanic equivalence from table hashes. Required next evidence includes positive/negative game-version/module variants and campaign fixtures for player kingdom/fiefs, married player, item stacks/capacity, and enterprise states. This document does not begin that Resolver work.

## 2026-12-15 · Tek eşya kimliği deneyi

Native kaydında eşya sayısını koruyup yalnız bir kimliği değiştirdik. Değişiklikten önce 57 yeteneğin tamamı kapanıyordu. Bağımlılık denetiminden sonra 41 yetenek etkin kaldı. Genel MISMATCH uyarısı görünür. Eşya tablosuna bağlı envanter değişiklikleri ve işletme eşleştirmeleri kapalı kalır. Oyuncu ve ana parti bağı, asker ve parti tabloları, kayıt yapısı, sürümler ve altın alanı doğrulanır. İkinci bir belirleyici uyuşmazlık istisnayı kaldırır.

Chromium testinde 280 → 450 değişikliğinde yalnızca bir bayt değişti. Ayrı bir test önizleme, geri alma, yineleme, yeniden açma ve eksik alanları denetledi. Oyun içinde denenmedi.
