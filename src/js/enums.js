const indexed = (names) => names.map((name, value) => ({ name, value }));

export const gameEnums = Object.freeze({
  AIBehavior: Object.freeze([
    { name: "ai_bhvr_hold", value: 0 }, { name: "ai_bhvr_travel_to_party", value: 1 },
    { name: "ai_bhvr_patrol_location", value: 2 }, { name: "ai_bhvr_patrol_party", value: 3 },
    { name: "ai_bhvr_track_party", value: 4 }, { name: "ai_bhvr_attack_party", value: 4 },
    { name: "ai_bhvr_avoid_party", value: 5 }, { name: "ai_bhvr_travel_to_point", value: 6 },
    { name: "ai_bhvr_negotiate_party", value: 7 }, { name: "ai_bhvr_in_town", value: 8 },
    { name: "ai_bhvr_travel_to_ship", value: 9 }, { name: "ai_bhvr_escort_party", value: 10 },
    { name: "ai_bhvr_driven_by_party", value: 11 },
  ]),
  ItemModifier: Object.freeze(indexed([
    "imod_plain", "imod_cracked", "imod_rusty", "imod_bent", "imod_chipped", "imod_battered", "imod_poor", "imod_crude", "imod_old", "imod_cheap",
    "imod_fine", "imod_well_made", "imod_sharp", "imod_balanced", "imod_tempered", "imod_deadly", "imod_exquisite", "imod_masterwork", "imod_heavy", "imod_strong",
    "imod_powerful", "imod_tattered", "imod_ragged", "imod_rough", "imod_sturdy", "imod_thick", "imod_hardened", "imod_reinforced", "imod_superb", "imod_lordly",
    "imod_lame", "imod_swaybacked", "imod_stubborn", "imod_timid", "imod_meek", "imod_spirited", "imod_champion", "imod_fresh", "imod_day_old", "imod_two_day_old",
    "imod_smelling", "imod_rotten", "imod_large_bag",
  ])),
  MapTrackFlags: Object.freeze([{ name: "mtf_battleground", value: 16 }, { name: "mtf_spotted", value: 32 }]),
});

export const gameFlags = Object.freeze({
  PartyFlags: Object.freeze([
    ["pf_label_small", 0], ["pf_disabled", 0x100], ["pf_is_ship", 0x200], ["pf_is_static", 0x400],
    ["pf_label_medium", 0x1000], ["pf_label_large", 0x2000], ["pf_always_visible", 0x4000], ["pf_default_behavior", 0x10000],
    ["pf_auto_remove_in_town", 0x20000], ["pf_quest_party", 0x40000], ["pf_no_label", 0x80000], ["pf_limit_members", 0x100000],
    ["pf_hide_defenders", 0x200000], ["pf_show_faction", 0x400000], ["pf_is_hidden", 0x1000000],
    ["pf_dont_attack_civilians", 0x2000000], ["pf_civilian", 0x4000000],
  ].map(([name, value]) => ({ name, value }))),
  TroopFlags: Object.freeze([
    ["tf_male", 0], ["tf_female", 1], ["tf_undead", 2], ["tf_hero", 0x10], ["tf_inactive", 0x20], ["tf_unkillable", 0x40],
    ["tf_allways_fall_dead", 0x80], ["tf_no_capture_alive", 0x100], ["tf_mounted", 0x400], ["tf_is_merchant", 0x1000], ["tf_randomize_face", 0x8000],
    ["tf_guarantee_boots", 0x100000], ["tf_guarantee_armor", 0x200000], ["tf_guarantee_helmet", 0x400000], ["tf_guarantee_gloves", 0x800000],
    ["tf_guarantee_horse", 0x1000000], ["tf_guarantee_shield", 0x2000000], ["tf_guarantee_ranged", 0x4000000], ["tf_guarantee_polearm", 0x8000000],
    ["tf_unmoveable_in_party_window", 0x10000000],
  ].map(([name, value]) => ({ name, value }))),
});
