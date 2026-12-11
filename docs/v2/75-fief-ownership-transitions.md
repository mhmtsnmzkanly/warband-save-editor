# WP-05.4 — Fief Ataması ve Mülkiyet Geçişleri

Native `give_center_to_lord`, `give_center_to_faction_aux`, player leave/join ve lord-faction geçişi incelemeleri docs 64, 66–69'da kayıtlıdır. Bu geçişler kişisel owner ve territory faction alanlarının yanında bound village/farmer party, lord/player durumları, garrison/army ilişkileri, notifications, AI ve campaign globals gibi bağımlılıklara dokunabilir. Salt `slot_town_lord` veya `Party.faction_id` yazmak tam transfer değildir.

`sg00.sav` yalnız tek durum snapshot'ıdır. Town/castle/village devirleri, aynı faction içi kişisel devir, cross-faction transfer, player ownership ve garrison etkileri için gerçek before/after/control save seti yoktur. Dynamic party ve stack bağımlılıkları WP-06'ya uzanır.

**Durum: DONE_WITH_LIMITATIONS (araştırma/karar).** `property.assignOwner`, `property.transferFief` ve territory-faction transition action'ları mevcut değildir ve eklenmemiştir. OE-01, OE-03, OE-04 ve OE-10 açık kalır; WP-06 party/stack resolver sonrası yeniden değerlendirilmelidir. Hiçbir `IN_GAME_VERIFIED` iddiası yoktur.
