# WP-05.3 — Doğrudan Yerleşim Eylemleri

## Yeniden değerlendirme

Yerleşim ilişkisi düzenleme kanıtı ve uygulaması WP-03.5'ten yeniden kullanıldı. Native `slot_center_player_relation` slot 26, `script_change_player_relation_with_center` kullanımı ve `val_clamp` üst sınırı ile `[-100, 99]` save aralığı kaynakta tanımlıdır. Mevcut action yalnız uygun Native, mevcut town/village kaydında var olan int64 slotunu değiştirir; preview, tek transaction, undo/redo ve export/reparse kapsamı testlidir. Castle direct edit ayrı kanıt olmadığı için kapalıdır.

Bu action owner, faction, prosperity, production, recruitment, garrison veya fief değeri değiştirmez. Kaynak scriptin volunteer, talk-state ve notification etkileri çalıştırılmaz; bu bir gameplay-equivalent eylem değildir. Yeni ekonomik/owner slot action'ı eklemek için yeterli alan eşlemesi ve gerçek fixture bulunmadı.

**Durum: DONE_WITH_LIMITATIONS.** Uygun doğrudan relation edit korunmuştur. Castle/economic/ownership mutations kapalı kalır; OE-03 ve OE-07 açık.
