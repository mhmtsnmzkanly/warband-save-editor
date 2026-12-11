# WP-06.1 — Party ve Army Resolver

## Mevcut model ve yeni resolver

Save şeması her party stack için troop ID, toplam adet, yaralı adedi ve flag alanı tutar. Bu stack kayıtları compiled troop definitions değildir. Player main-party için paralel deneyim/upgrade alanları koşullu ayrı bir liste olarak serialize edilir; bu Native fixture'da böyle bir ek liste mevcut değildir. `Party` kaydı optional'dır; Native referans modülünde 240 statik party satırına karşı save tablosunda 480 kayıt, bunların 453'ü present ve 27'si absent'tir. Kalan indeksler dynamic save party olabilir ve statik mod sembolü taşımayabilir.

`src/js/game/resolvers/parties.js` yeni salt okunur `createPartyResolver()` API'sini sunar:

- `listParties({present})` statik ve dynamic save satırlarını, presence durumunu ve stack-row count'u korur.
- `getParty(reference)` parti adı, varsa compiled static identity, kayıtlı faction adayı, profile destekli party type slotu, ham davranış/object ID ve stack listesi verir.
- `getMainParty()` sembol `p_main_party` üzerinden seçilir.
- Stack sonuçları troop referansını, count/wounded, ham flags, Native `pmf_is_prisoner` bit adayını ve mevcutsa player-party ek alanlarını ayrı taşır. `wounded > total`, invalid count veya çözülemeyen troop ID sessizce düzeltilmez.

## Kanıt ve limitler

Yorumlama Native profile ve eşleşmiş party/troop tablolarına bağlıdır; MISMATCH/UNKNOWN semantik çıktıyı kapatır. Stacksiz optional/absent party kaydı oluşturulmaz. Dynamic party indeksinde compiled symbol yokluğu açık gösterilir. Ham AI behavior değerleri semantik AI davranışına çevrilmez. Party commander/leader slotu bu pakette tahmin edilmez; army üyeliği, capacity ve party ID reuse kuralları doğrulanmış değildir.

Garrison ve prisoner stack ayrımı, merkez party içindeki stack flag adayını raporlamakla sınırlıdır. Garrison transfer, recruitment, upgrade, new stack ve party lifecycle action'ı yoktur. Native fixture bir aktif hareketli ordu veya farklı kampanya ordularının davranış doğrulaması değildir.

## Doğrulama

`tests/party-resolver.test.js` present/absent/dynamic party ayrımını, stack–troop namespace ayrımını, sayım invariant uyarısını, prisoner bitini ve MISMATCH fallback'i kapsar. `npm run build` başarılı; odaklı test 3/3 ve son seri tam regresyon **228/228** (645.4 saniye) geçti.

**Durum: DONE_WITH_LIMITATIONS.** Resolverın temel party/stack kapsamı tamamlandı. Lider/owner ilişkileri, army UI, geniş kampanya kanıtı ve WP-06.2–06.6 işleri sınırlama ve sonraki paket olarak kayıtlı.
