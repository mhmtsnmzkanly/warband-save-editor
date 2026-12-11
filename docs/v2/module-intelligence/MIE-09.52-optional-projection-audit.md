# MIE-09.52 — Opsiyonel tablo portable projection denetimi

**Durum: DONE (2026-12-11).** Her `SUPPORTED_OPTIONAL_MODULE_FILES` parser çıktısı, üretilen `ModuleDictionary.entities` projeksiyonu veya paketli source payload ile karşılaştırıldı. Tanımlı alanların ve source satırlarının atılmaması hedeflendi; payload formatı bilinmeyen tablo işlemlerini çalıştırmaz veya semantik anlam atamaz.

| Derlenmiş tablo | Portable karşılık | Korunan içerik |
|---|---|---|
| `scripts.txt` | `scripts`, `scriptsOperationSourceJson` | Script ID/sırası ve çağrı özeti; parametre/header span'leri, count token'ı, operation satırları ve operand span'leri |
| `simple_triggers.txt` | `simpleTriggersSourceJson` | Sıra, interval token/span, operation-block count ve ham operation satırları/span'leri |
| `triggers.txt` | `triggersSourceJson` | Sıra, üç timing token/span'i, iki operation-block count'u ve ham operation satırları/span'leri |
| `conversation.txt` | `conversation`, `conversationMetadataJson`, `conversationOperationSourceJson` | Dialog alanları/text/voiceover; satır/span, koşul ve consequence count'ları ile ham operasyonlar |
| `mission_templates.txt` | `mission_templates`, `mission_templatesNestedSourceJson` | Header ve description, grup/triggers sayıları; entry-group alanları/span'leri; timing, block count ve operasyonlar |
| `skills.txt` | `skills` | ID, ad, attribute, max-level, açıklama, ham alanlar ve token span'leri |
| `sounds.txt` | `sounds`, `sound_samples` | Ses/sample ham alanları, sayılar, kimlikler, source satırları ve span'ler |
| `presentations.txt` | `presentations`, `presentationsTriggerSourceJson` | Header ham alan/span'leri, trigger sayısı ve interval/count/ham operasyon payload'u |
| `scene_props.txt` | `scene_props`, `scene_propsHeaderTokenLineageJson`, `scene_propsTriggerSourceJson` | Header alanları/span'leri ve her trigger'ın interval/count/ham operasyon payload'u |
| `music.txt` | `music` | Tüm satır alanları ve token span'leri |
| `postfx.txt` | `postfx` | Header, numeric ve ham parameter alanları ile tüm span'ler |
| `actions.txt` | `actions` | Header alanları/span'leri ve her frame'in on ham token'ı, satırı ve span'leri |
| `skins.txt` | `skins` | Tam framed raw lines/span'ler, nested count/projection ve face texture girdileri, constraint satırları, beard count'ın source satırı |
| `dialog_states.txt` | `dialog_states` | Her satırdaki ID ve token span'i; boş/whitespace satırları da sıra olarak saklanır |
| `quick_strings.txt` | `quick_strings` | ID/text ham alanları ve token span'leri |
| `variable_uses.txt` | `variable_uses`, `variableUsesSourceJson` | Ham satır, parse edilmiş sayım, sıra, source satırı ve token span'i |
| `tag_uses.txt` | `tag_uses`, `tagUsesSourceJson` | Ham satır, parse edilmiş girdiler, sayım/sıra ve her token span'i; boş satırlar tutulur |

Audit sırasında `skins.txt` parser'ının `rawConstraints` ve `beardCountSource` alanlarının portable projeksiyonda eksik olduğu bulundu. MIE-09.52 ile `rawConstraintsJson` ve `beardCountSourceLine` eklendi; importer constraint framing/count'unu ve beard sayısının kaynak satırını doğruluyor. Önceki raw lines ve token spans aynen tutuluyor. ModuleDictionary wire/cache identity v32.

## MIE-10 entegrasyon kabulü

Native compiled tabloları ve analiz sonuçları WMMX varken/yokken eşdeğer; WMMX provider/projection değişimi açıkça korunuyor. Big Diff/MISMATCH ve UNKNOWN için Native semantik action blokları mevcut testlerle doğrulanıyor. MIE-01–10 reusable altyapısı `DONE_WITH_LIMITATIONS` düzeyinde kapanabilir. Bunun ötesindeki kabul için eksik olanlar yerel parser işi değil: tam eşleşen mod/save fixture'ları, kontrollü before/after/control kampanya geçişleri, oyun/platform round-trip'i ve uygulanabilir 1.171 redistribution terms.

## Doğrulama

- Kaynak çapraz kontrolü: `src/js/module.js`, özellikle parser kayıtları ve `createGeneratedModuleDictionary()`; import doğrulamaları `src/js/module-dictionary-io.js`.
- `node --max-old-space-size=3072 --test tests/module.test.js`: **71/71**.
- `node --max-old-space-size=3072 --test --test-concurrency=1 tests/*.test.js`: **277/277** (1,318.631 s).
- İki `npm run build`: **1,407,163 bytes**, SHA-256 `d11d214519e014ac550ee8f7179ca2a71a595a7ebf8909cfd2baeffb233910c3`.
