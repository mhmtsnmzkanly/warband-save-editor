# WP-08.2 — Inventory Creation, Capacity & Item Amount

**Status: DONE_WITH_LIMITATIONS (research/decision).** Rechecked the inventory schema, Native profile gates, existing item catalog/actions and prior save/source evidence. The save has 96 serialized inventory entries; this is not usable capacity. Native exposes an engine `troop_get_inventory_capacity` operation and Inventory Management skill, but no local game runtime or controlled saves establish capacity/locked slot behavior. `Item._1` is a raw uint8 whose fixture values are all zero; it is not established as quantity. `hit_points` remains raw uint16 with item-dependent meaning. The empty item sentinel `item_kind_id=-1` is separated from compiled `itm_no_item`.

Existing move/swap/remove/equip/unequip/modifier actions remain available under their tested Native/player profile gates and explicit slot selection. No Add Item/spawn/duplicate action, automatic empty-slot selection, amount editor, or capacity display was added. Item defaults, stacking, requirement enforcement versus slot structural compatibility, and engine behavior still need actual campaign/source-linked validation. OE-06 and OE-10 remain OPEN.

Evidence: `docs/v2/07-game-data-map.md`, `11-save-mapping-validation.md`, `21-inventory-resolver.md`; inventory UI/action regressions in the full suite. This package makes no gameplay-equivalent claim.

## 2026-12-15 · Separate bag records

The new inventory.addItem action supersedes the earlier registration decision for baseline Native bag slots. The [inventory reference](https://mountandblade.fandom.com/wiki/Inventory) reports 30 starting slots. The [Warband manual](https://forumcontent.paradoxplaza.com/public/29550/Warband_Manual_English.pdf#page=20) and local module_skills.py describe six extra slots per skill point. The editor uses the first 30 bag records and excludes bonus capacity until checked in a running game. This is a conservative range, not a measurement of the engine's current capacity.

The Native fixture test checks unmodified troop inventory examples across categories. Eligible records have zero in the unknown byte. Plain shields and horses match the table hit points. Other supported types have zero stored hit points. Modified shields and horses can differ, so their creation is blocked. Empty records can retain old modifiers and hit points. The editor resets both using the selected definition and leaves the unknown byte untouched. Nonzero unknown bytes disqualify an empty slot.

Food, ammunition and remaining uses still need controlled engine saves. Count creates independent records. It never sets stack amounts. Obtain before and after saves for buying one full item, consuming one unit, a partial refill and moving the item between slots. Record the displayed quantity at each step. Repeat with a modified shield and a horse to establish durability adjustments. Test additional capacity by filling the bag at two Inventory Management levels.

### Diplomacy_4.litdum 1.7 — sınırlı eşya ekleme

Big Diff örneğinde 1174/0 başlık, Michael (28), parti 0 ve ilk yığındaki tek oyuncu ile 96 gözlü çanta tutarlı. İlk 30 gözün 15'i boş. `observed.js` sıralı 1035 eşyanın kimlik, bayrak, değiştirici maskesi ve dayanıklılığını, 1079 birliğin kimlik ve bayraklarını, 251 partinin kimliklerini SHA-256 ile eşler. Bu denetim kayıt kökenini veya betik eşdeğerliğini kanıtlamaz.

Yalnızca ticari (header_items.py, itp_merchandise 0x10000), sade ve başka bir birlik kaydında aynı alanlarla bulunan uygun örnekler kullanılabilir. Çelişen örnekler elenir. Düzenlenmiş satırlar kaynak olamaz. Testte moda özgü itm_white_gambeson1 (292) 12 ve 13'e eklenir. Yeniden açılan dosyada bu iki gözü eski haline döndürmek özgün baytları verir. Native yetkileri açılmaz. Oyun içi sonuç bilinmiyor.
