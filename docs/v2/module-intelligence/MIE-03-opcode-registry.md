# MIE-03 — Opcode Registry & Script Decoder

## Durum

**DONE_WITH_LIMITATIONS.** Çözümleme statik ve salt okunurdur; derlenmiş oyun komutları hiçbir aşamada yürütülmez.

## Kaynak ve köken

- Kaynak: TaleWorlds Warband Module System 1.171 içindeki `header_operations.py` ve `header_common.py`.
- Resmî indirme/dokümantasyon yönlendirmesi: [TaleWorlds Warband sayfası](https://www.taleworlds.com/en/games/warband), [Module System Readme](https://www.taleworlds.com/mb_module_system.html).
- Yerel denetim kopyasının SHA-256 değerleri: `header_operations.py` = `534f6be2354fb27096f0d8d2ac19f0a99c21b23def45a2734f965dfd4e1941d2`; `header_common.py` = `e94efca6639e687935c90fc05eaf7c2048bfffe411a53a2aae4f485f3e471d32`.
- İncelenen 1.171 ZIP arşivinin iki README dosyası yalnızca resmi dokümantasyon/indirme sayfasına yönlendiriyor; arşivde lisans veya yeniden dağıtım izni yok. [TaleWorlds Warband sayfası](https://www.taleworlds.com/en/Games/Warband) Module System indirmesini listeliyor fakat erişilebilen sayfa metninde 1.171 için lisans şartı bulunmuyor. Bulunan [Mod Tools License Agreement](https://www.taleworlds.com/en/static/mtla) Bannerlord için; Warband 1.171'e uygulanabilir olduğuna dair kanıt yok ve bu incelemede Warband lisansı yerine kullanılmadı. Bu nedenle Python kaynak dosyaları, yorumları veya kodu dağıtıma eklenmedi. `src/js/module-opcode-data.js` sembol/numara/imza/etiketlerden oluşan türetilmiş kayıt olsa da bu nitelik yeniden dağıtım hakkını kanıtlamaz. Hak sahibi tarafından yayımlanmış Warband şartları veya açık izin olmadan dağıtım uygunluğu **çözümlenmemiştir**; release incelemesinde açık risk olarak kalmalıdır.
- Ek inceleme (2026-12-05): GitHub'daki [Sea-Monster/WarbandModuleSystem](https://github.com/Sea-Monster/WarbandModuleSystem) deposu `1171` branch'inde kök MIT lisansı taşıyor. İndirilen `header_operations.py` ve `header_common.py`, yerel TaleWorlds 1.171 arşivindeki karşılıklarıyla satır düzeyinde birebir eşleşti. Depo ilk commit tarihi ve MIT bildirimi uploader tarafından sunuluyor; dosya geçmişi upstream kod üzerindeki hak sahipliğini veya yeniden lisanslama yetkisini bağımsız doğrulamıyor. Bu nedenle kaynak keşfi olumlu fakat redistribüsyon hakkı kanıtı olarak kabul edilmedi; WP-08.6 release koşulu ve OE-11 açık kalıyor. Lisans metni [1171 branch LICENSE](https://github.com/Sea-Monster/WarbandModuleSystem/blob/1171/LICENSE) içindedir.
- Resmî kaynakların yeniden kontrolü (2026-12-05): [TaleWorlds Warband sayfası](https://www.taleworlds.com/en/Games/Warband) Module System'i Warband için modül üretme dosyaları olarak listeliyor ve güncel kararlı sürüm olarak 1.174'ü belirtiyor; erişilebilir metinde Module System 1.171 lisansı veya ayrı dağıtım izni yok. [TaleWorlds MTLA](https://www.taleworlds.com/en/static/mtla) başlığı ve hükümleri Mount & Blade II: Bannerlord mod araçlarını kapsıyor, Warband 1.171 için kapsam/izin kanıtı oluşturmuyor. Bu sayfalar yeni hak kanıtı sağlamadığından OE-11 ve dağıtım sınırı değişmedi. Bu kayıt hukuki yorum veya izin iddiası değildir.
- Resmî kaynakların yeniden kontrolü (2026-12-06): TaleWorlds'in [Warband ürün sayfası](https://www.taleworlds.com/en/Games/Warband) 1.174 sürümünü ve Warband modülü üretmeye yarayan Module System indirmesini listeliyor; erişilebilir sayfa metni 1.171 kaynaklarının yeniden dağıtım şartlarını veya iznini vermiyor. [Güncel MTLA](https://www.taleworlds.com/en/static/mtla) kapsam başlığında Mount & Blade II: Bannerlord diyor. 1.171 arşivindeki README'ler de yerel incelemede lisans vermemişti. Sonuç: bu kaynaklar izin kanıtı oluşturmuyor; OE-11 açık kalıyor. Bu, hukuki yorum değildir.
- Resmî arşiv kimliği yeniden doğrulaması (2026-12-06): [TaleWorlds 1.171 ZIP indirmesi](https://download.taleworlds.com/mb_warband_module_system_1171.zip) SHA-256 `b8d5095031ed2b9df0a4020097bea06b6137022a52cd24a9d5c6b575444b16e1`; arşivde 129 öğe ve lisans/notice dosyası yok. İçindeki `header_operations.py` ve `header_common.py`, yukarıda kayıtlı kaynak hash'leriyle eşleşti. README'ler resmi dokümantasyona yönlendiriyor fakat yeniden dağıtım şartı içermiyor. Bu, incelenen dosyaların resmî arşivle aynı olduğunu doğrular; izin sağlamaz ve OE-11'i kapatmaz.
- Resmî koşullar yeniden kontrolü (2026-12-07): TaleWorlds'in güncel [Warband sayfası](https://www.taleworlds.com/en/Games/Warband) 1.174'ü ve Warband modülü geliştirme dosyası olarak Module System'i listeliyor, ancak erişilebilir metinde 1.171 için yeniden dağıtım izni sunmuyor. Güncel [Mod Tools License Agreement](https://www.taleworlds.com/en/static/mtla) başlığı ve kapsamı Bannerlord'a ait. Dolayısıyla OE-11 açık; bu kaynak incelemesi hukuki yorum veya izin iddiası değildir.

## Kapsam

- 1.171 başlıklarından 1.054 opcode numarası ve 25 operand etiketi derleme zamanında dönüştürüldü. Açık imzalı 917 opcode için tam operand sayısı; 64 opcode için opsiyonel aralık kaydedildi. İmzası kaynakta belirgin olmayanlar `null` kalır. `call_script` değişken sayıda argüman alabilir; alt sınırı 1 olarak tutulur.
- `header_common.py` içindeki 56 bit değer alanı ve 1–25 etiketleri kullanılarak operandlar literal, register, global/local veya adlandırılmış entity namespace olarak ayrıştırılır. Raw token ve ondalık string korunur; `BigInt` dönüşümü hassasiyeti kaybettirmez.
- `neg` (`0x80000000`) ve `this_or_next` (`0x40000000`) opcode modifier'ları kaynakta doğrulandı. Bilinmeyen opcode ve etiketler ham değerleriyle kalır.
- `parseModule()` şimdi derlenmiş operation bloklarından `operationIR` üretir. IR dosya, kayıt yolu/kimliği, sıra, kaynak satırı/sütunu, opcode, modifier, operand türleri, ham değerler, imza bilgisi ve sınırlı kontrol-akışı ipuçlarını taşır. Bu ipuçları tam branch/loop analizi değildir.

## Derlenmiş dosya doğrulaması

MIE-02'de sabitlenmiş tam Native ve Warband Cultures `scripts.txt`, `simple_triggers.txt`, `triggers.txt`, `conversation.txt`, `mission_templates.txt` tabloları yeniden işlendi:

| Kaynak | Operation sayısı | Tanınan opcode | Bilinmeyen opcode | Kaynak imzasıyla sayı uyuşmazlığı |
|---|---:|---:|---:|---:|
| Native compiled tables | 62.860 | 62.860 | 0 | 338 |
| Warband Cultures compiled tables | 64.165 | 64.165 | 0 | 338 |

Hash ve revision kayıtları [MIE-02 doğrulama kaydında](MIE-02-compiled-table-validation.md) tutulur. Uyuşmazlıklar IR'de raporlanır ve parser'ı durdurmaz. İki ağaçta aynı 338 kayıt ve aynı 48 opcode imzası uyuşmazlığı gözlendi; 45'i sabit sayı kaydı, 3'ü aralık kaydıdır. Sabit sayı grubundaki 331 kaydın 240'ında derlenmiş operand sayısı registry sayısından düşük, 91'inde yüksektir. Aralık grubundaki 7 kayıt üç opcode'a aittir ve kaydedilmiş aralıkların alt sınırının altındadır. Bu tekrar, iki ağacın bağımsız kaynak/derleme kanıtı olmadığı için tek başına motor sözleşmesini kanıtlamaz; ikisi de aynı Native tabanlı kodu paylaşabilir.

### 338 uyuşmazlığının sınıflandırılması (2026-12-05)

- Sayım yalnız MIE-02'de hash'leri sabitlenmiş beş operation tablosuyla yapıldı: `scripts.txt`, `simple_triggers.txt`, `triggers.txt`, `conversation.txt` ve `mission_templates.txt`. Parser IR'sindeki dosya adı, kaynak satırı ve opcode temel alınarak tekrar sayıldı; ek operation tabloları (ör. presentations/tableaus) bu toplama dahil edilmedi.
- Her iki ağaçta toplam 62.860 / 64.165 operation ve 338 arity mismatch; opcode kümeleri ve mismatch sayıları birebir aynı çıktı. 48 farklı opcode görüldü. 1.171 `header_operations.py` açıklamaları bazı opcode'larda isteğe bağlı parametreleri köşeli parantezle gösteriyor (ör. `spawn_item`, `agent_deliver_damage_to_agent`, `change_screen_exchange_members`); diğer açıklamalar ise derlenmiş çağrı sayısıyla uyuşmuyor (ör. `jump_to_scene`: açıklamada iki parametre, gözlenen bir operand). Bu nedenle mevcut tekil `operandCount`/`operandRange` kaydı, gözlenen bütün derlenmiş biçimleri açıklamıyor.
- Kompiler kaynak kodu operation opcode'unu, çağrıda verilen argüman sayısını ve argümanları ayrı ayrı yazar. Derlenmiş tablolar bu sayım/framing sözleşmesiyle başarıyla çözümlendi. Bu, oyunun her varyantı kabul ettiğini veya parametrelerin davranışını kanıtlamaz.
- Registry imzaları bu kanıttan hareketle genişletilmedi: derlenmiş kullanım örnekleri gerçek motor arity sınırlarını ya da opsiyonelliğin tüm geçerli aralığını tek başına kanıtlayamaz. Mismatch'ler de parse hatası olarak yorumlanmamalı. Kesin motor semantiği için sürüme eşlenmiş engine kanıtı veya kontrollü oyun testi gerekir.
- Bu çalışma opcode imza uyuşmazlığını **gözlem ve sınıflandırma düzeyinde** tamamladı; engine semantiği, diğer sürümler ve modların özel opcode kümeleri hâlâ doğrulanmadı. Kaynak lisansı/yeniden dağıtım konusu ayrıca açık.

## Doğrulama ve açık sınırlar

- `node --test tests/module.test.js`: **32/32 geçti**.
- `npm run build`: başarılı.
- Parser/IR karşılaştırması iki modun beş tam operation tablosunda yapıldı; mod kaynak scriptleriyle satır satır kaynak eşlemesi veya oyun içinde davranış doğrulaması yapılmadı.
- 338 opcode arity uyuşmazlığının iki derlenmiş ağaçta da aynı 48 opcode'da tekrar ettiği sınıflandırıldı; registry kaydı kanıt yetersizliğinden değiştirilmedi. Engine arity/opsiyonellik semantiği, diğer sürümler ve özel opcode kümeleri ayrıca doğrulanmalı.
- WSE ve diğer motor/mod opcode uzantıları için registry/version algılama henüz yoktur. Tanınmayan değerler Native adına eşlenmez.
- `module.opcodeAnalysis` ve Diagnostics teknik JSON raporu bilinmeyen opcode numaralarını tekrar sayılarıyla listeler. Liste yalnızca 1.171 registry'sinde çözülemeyen adayları gösterir; engine/mod sürümünü belirlemez ve özel opcode seti kanıtı değildir. Operation operandları ve yerel path'ler rapora eklenmez.
- Analiz; her unknown ID için deterministik sıklık, toplam bilinen/bilinmeyen operation, opcode başına bildirilen arity ve gözlenen operand-count dağılımı verir. Arity raporu yalnız imza sayısını ve operand adetlerini içerir, değerleri içermez. `MODULE_OPCODE_ANALYSIS_VERSION` cache anahtarı rapor şeması değişikliklerini eski session-cache girdilerinden ayırır. Diagnostics v2 için `node --test tests/module.test.js`: **46/46**, Native Diagnostics browser/report assertion: **1/1**, `npm run build`: başarılı; paket kapanışı `node --test --test-concurrency=1 tests/*.test.js`: **252/252** (397.5 saniye).
- IR'nin geniş modlarda bellek maliyeti ve daha büyük tabloların performansı ayrıca ölçülmelidir. Branch hedefleri, loop eşleşmeleri, script çağrı argümanları ve entity ID çözümleme tam analiz edilmez.
- Warband 1.171 kaynak/başlık verisinin ve ondan türetilmiş opcode registry'nin dağıtım şartı çözümlenmemiştir. TaleWorlds'in erişilebilir sayfası yalnız indirme sunuyor; güncel Mod Tools şartları Bannerlord'a özgü. Hak sahibinden Warband için geçerli lisans/izin kanıtı alınana veya veri bağımsız, izinli kaynaktan yeniden oluşturulana kadar dağıtım uygunluğu açık risk olarak kalır.
