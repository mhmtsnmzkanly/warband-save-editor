# WP-02.1 — Game Profile Architecture

## Sınır ve sorumluluk

Game Profile, compiled module ve save'de bulunan kimlikleri Native veya bir modun semantik kurallarıyla ilişkilendiren salt okunur bir tanımdır. Profile kodu HTML/DOM/Lime CSR, binary reader/writer, save parser/serializer, schema veya `EditorSession` import etmez. Save modelinin sahibi mevcut core'dur; profil yalnızca değerlendirme ve gelecekteki okuma kuralları sağlar.

Kod: `src/js/game/profiles/registry.js`, `compatibility.js`, `capabilities.js`, `native.js`, `index.js`. Uygulama `src/js/app.js` içindeki `presentParsedSave()` sırasında `gameProfileRegistry.evaluate()` çağırır ve `profile:evaluated` extension event'ini yayınlar. Bu değişiklik hiçbir UI kontrolü veya oyun verisi yazımı eklemez. Profile değerlendirmesi başarısız olsa da mevcut parse/edit akışının sonucu değiştirilmez.

## Sözleşme ve Registry API

Bir profile sabit `id`, `title`, `version`, `source`, `compatibility`, `referenceTables`, `identities`, `slots`, `enums`, `capabilities` ve kanıt referansları taşır. `validateProfileDefinition()` biçim, kimlik, referans fingerprint'i ve capability durumlarını kontrol eder. `createProfileRegistry({ evaluateCompatibility })` şu işlemleri sağlar:

```js
registry.register(profile);       // doğrula, immutable sakla, çakışmada hata ver
registry.get("native");          // profile veya null
registry.list();                  // salt okunur liste
registry.validate(profile);       // hata metinleri
registry.evaluate({ profileId, game, module, metadata });
```

`evaluate()` `{ profile, compatibility, capabilities }` döndürür. Tanınmayan ID `UNKNOWN` uyumluluk ve boş capability haritası döndürür; exception ile save açma işlemini kesmez. Uygun bulunan profile tanımları yalnız uygulamanın içine sabitlenmiş güvenilir modüllerden kaydedilmelidir. Harici script çalıştırma veya dinamik profile yükleme yoktur.

Uyumluluk `MATCHED_REFERENCE`, `PARTIAL_MATCH`, `MISMATCH` veya `UNKNOWN` sonucudur; eşleşen/çelişen kanıtları ve uyarıları taşır. `MATCHED_REFERENCE` yalnız tanımlı tablo sıraları, semboller, sürümler, mod adı, metadata ve save yapısı birlikte eşleşince kullanılır. Global variable save dizisi compiled `variables.txt` ile aynı uzunlukta olmak zorunda değildir; gerekli compiled indeksleri kapsaması kontrol edilir. Bu durum script eşdeğerliği ya da save kökeni garantisi değildir. Hash, UTF-8 `id` değerleri araya tek LF konarak alınır. `fingerprintIds()` kendi senkron SHA-256 implementasyonunu kullanır; WebCrypto veya HTTP origin gerektirmez.

## Capability sistemi

Capability tanımları `READABLE`, `CONDITIONALLY_READABLE`, `EDIT_PIPELINE_VERIFIED`, `IN_GAME_VERIFIED`, `UNSUPPORTED`, `NEEDS_RESEARCH` düzeylerinden birini, kanıt etiketlerini, profile bağımlılıklarını ve sınırlama notunu içerir. `resolveCapabilities()` aynı kanıtları koruyup `enabled` ve gerekçesini ekler. Profil uyuşmazlığında / belirsizliğinde Native'e özgü capability'ler devre dışı kalır. `EDIT_PIPELINE_VERIFIED`, yalnız WP-01.3'te test edilmiş mevcut `EditorSession` alan yollarını belirtir; yeni bir Game Action değildir. Hiçbir Native capability `IN_GAME_VERIFIED` değildir.

Capability haritası sadece değerlendirme sonucudur; kanonik oyun modelini kopyalamaz veya değiştirmez. Slot için gelecekteki Resolver, hedef kaydın namespace ve indeksini doğrulamalı, `slots[index]` sınır dışıysa hata/unknown döndürmeli, array'i uzatmamalı, `BigInt` değerlerini dönüştürmeden korumalı, `-1` gibi sentinel'i referans saymamalı ve optional/absent party kaydını kontrol etmelidir. Bilinmeyen değerler sıfırlanamaz.

## Yeni profile ekleme

1. Kaynak/sürüm ve güvenilir compiled referansları araştırıp yeni `src/js/game/profiles/<id>.js` tanımı oluşturun.
2. Her tablo için gerçek ordered-ID SHA-256 ve adet sağlayın; kimlik namespace'ini açıkça yazın.
3. Her slot, enum ve capability'ye source/evidence/reference ekleyin. Kanıt yoksa `NEEDS_RESEARCH` veya `UNKNOWN` kullanın.
4. Profile'ı `src/js/game/profiles/index.js` içinde kayıt edin. Registry veya parser değişikliği gerekmez.
5. Bir fixture için pozitif ve negatif compatibility testleri ekleyin. ID sırası aynı olsa bile mekanik eşdeğerliği iddia etmeyin.

## Veri güvenliği

Profile tanımları registry kayıt anında derin dondurulur. Compatibility sadece ID listelerini, yapı sayımlarını, version/name alanlarını ve gerekli player/main-party bağlantısını okur. Save parse/serialize, EditorSession, worker export, Undo/Redo ve UI event akışları profile koduna bağlı değildir. Compatibility result profile-aware UI için kullanılabilecek immutable evidence nesnesidir; bu WP'de kullanıcıya gösterilmez.
