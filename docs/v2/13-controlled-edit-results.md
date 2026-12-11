# WP-01.3 — Controlled Edit Results

Bu belge yalnız test için yapılan düzenlemeleri kaydeder. Testler gerçek fixture'ı değiştirmez; her değişiklik bellekte parse edilmiş model ve ayrı `/tmp` browser download çıktısı üzerinde yapılır.

## Değişiklik matrisi

| Save yolu | Başlangıç | Test değeri | Serialize + reparse | Undo / Redo | Güvenlik kapsamı |
|---|---:|---:|---|---|---|
| `troops.0.inventory.gold` | 280 | 321 | Node EditorSession ve Chromium UI worker export sonrası 321 | Undo başlangıç modeline döner; redo aynı output'u üretir | Worker çıktısı yalnız hedef alan byte-range'leri değiştirdi; source fixture SHA-256 değişmedi. |
| `troops.0.attributes.strength` | 9 | 10 (Node), 12 (worker) | İki yol da hedef değeri yeniden parse etti | Node değişikliği Undo/Redo ile sınandı; browser worker için edit önce undo/redo yapılıp sonra export edildi | Worker'da Agility ve XP aynı kaldı; byte diff hedef iki alanla sınırlı. |
| `troops.0.attribute_points` | 0 | 1 | Yeniden parse edildi | Evet | Değişen baytlar alan range'i içinde. |
| `troops.0.skill_points` | 0 | 1 | Yeniden parse edildi | Evet | Değişen baytlar alan range'i içinde. |
| `troops.0.proficiency_points` | 0 | 1 | Yeniden parse edildi | Evet | Değişen baytlar alan range'i içinde. |
| `troops.0.slots.7` (Native renown) | 100n | 101n | Yeniden parse edildi | Evet | Serialized slot array byte-range'inde beklenen index değişti; slot dizisinin uzunluğu değişmedi. |
| `global_variables[308]` (`player_honor`) | 3n | 4n | Yeniden parse edildi | Evet | `module.variables` symbol index'iyle çözülür; tüm array range'inde sadece edit byte farkı oluştu. |
| `global_variables[159]` (`player_right_to_rule`) | 0n | 1n | Yeniden parse edildi | Evet | `module.variables` symbol index'iyle çözülür; tüm array range'inde sadece edit byte farkı oluştu. |
| `troops.0.level` | 1 | 2 | Troop level 2, header player_level 1 olarak tekrar okundu | Bu kontrolü yapan testte Undo/Redo yapılmadı; test ayrı alan davranışını doğrular. | Header ve Troop level bağımsız serialized alanlar; production davranışı değiştirilmedi. |

## Round-trip sonuçları

- Original Native fixture parse edildi ve `serializeSavedGame` ile modelden yeniden üretildi; byte farkı **yok**.
- Yeniden üretilen original tekrar parse edildi ve `verifySaveRoundTrip` başarılı.
- Kontrollü Node düzenlemelerinde output tekrar parse edildi; hedef alanların yeni değerleri doğrulandı.
- Herhangi bir byte farkı için `context.fieldRanges` içindeki en küçük enclosing schema alanı bulunur. Test, değişen byte'ın düzenlenen alan dışına çıkmasını hata kabul eder. `global_variables` ve değişken uzunluklu `slots` alanlarında kayıtlı byte range'i dizi alanının bütünü olduğundan element offset'i ayrı path olarak raporlanmaz; test yine de hedef array range'i dışındaki byte'ları reddeder.
- Tüm değişiklikler ters sırada Undo edildiğinde yeniden serialize edilen model original fixture ile byte eşit olur; Redo edildiğinde edited çıktı ile byte eşit olur.

## Worker export

`tests/native-mapping-browser.test.js` şu gerçek tarayıcı yolunu kullanır: uygulamayı `file://` ile açar, Native fixture module/save dosyalarını seçer, troop 0 özellik panelinde gold/Strength değiştirir, Undo/Redo kullanır ve **Export Save** butonunu çalıştırır. Butonun üretim worker yolu çıktı üretir; test bu dosyayı aynı module tablolarıyla parse eder, tekrar round-trip yapar, hedef iki alanı doğrular ve unrelated Agility/XP'yi karşılaştırır. Original save dosyasının SHA-256 değeri export öncesi ve sonrası aynıdır. Bu `EXPORT_VERIFIED` kanıtıdır; Warband'ın dosyayı açtığı anlamına gelmez.

## Açık sorun / değiştirilmeyen production davranışı

Header'daki `player_level` ve troop kaydındaki `level` aynı initial değer 1 olsa da bağımsız alanlardır. Yalnız troop level değiştirilen testte header otomatik güncellenmedi. Bu, serializer'ın gözlenen davranışıdır; oyunun save selection ekranında veya devam eden kampanyada hangi alanın otoritatif olduğu **UNKNOWN** kalır. WP-01.3 bunu düzeltmedi.

Kontrollü düzenlemeler item miktarı `_1`, inventory kapasitesi, faction/kingdom üyeliği, relation, ownership, marriage, diplomacy veya enterprise state alanlarını değiştirmedi; bu anlamlar yeterince kanıtlı değildir.
