# WP-05.5 — Toplu Mülk İşlemleri ve Kapanış

WP-03.6 Composite Action Plan, registered settlement relationship actions'larını duplicate/path conflict kontrolleri, all-or-nothing preview, bir EditorSession transaction, rollback ve Undo/Redo ile topluca çalıştırabiliyor. Bunlar sadece uygun town/village merkezindeki direct player relation slot edits'tir. Composite'te sahip değiştirme veya territory faction değiştirme action'ı yoktur.

Mülkiyet geçişleri için shared bound-village, garrison/party, duplicate center ve dependency-order etkileri kampanya kayıtlarıyla doğrulanmadı. Dolayısıyla bulk owner/faction operation eklenmedi. Resolver, owner-faction aday uyuşmazlığını raporlar; düzeltmez.

**Durum: DONE_WITH_LIMITATIONS.** Doğrulanmış bağımsız direct relation işlemleri mevcut composite altyapısını kullanır. Ownership/bulk political transferler OE-03/OE-01/OE-04 açık olduğu için kapalıdır. WP-05'in UI/resolver/direct-write yüzeyi kısmi olarak tamamlandı; bütün mülkiyet mekanikleri desteklenmiyor.
