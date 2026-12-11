# MIE-02 — Compiled Script Table Validation

## Additional independently maintained module tree — Economy Mod

On 2026-12-06, the current project `parseModule()` pipeline was run on the public [Economy Mod for Mount & Blade: Warband](https://github.com/mbw-economy/Economy-Mod-for-Mount-and-Blade--Warband) tree pinned at commit `0c8109dc44226d451005aadce12ef8584f122979`. The 32 `.txt` tables plus its real `module.ini` (33 files total) were read from a temporary checkout under `/tmp`; no input files were copied into this project. All 33 diagnostics reported `parsed`. The module identifies itself as `Calradia`, sets `compatible_with_warband=1`, and declares version bounds `1000`–`1011`.

The MIE-09.2 parse produced 79,889 operation rows; all were recognized by the current registry. Static analysis reports 7,889 recognized slot operations, 2,938 fixed-slot groups, 527 dynamic slot uses, 86 dynamic-slot groups, 145 direct slot data flows and 99 flow groups; 20,910 branch/loop/call boundaries cleared tracked reads. Call analysis reports 565 scripts, 4,718 nodes and 3,975 calls, with zero unresolved calls and zero recursive components. The generated dictionary measures 25,757,474 bytes / 1,780,322 expanded nodes and imports/re-exports byte-identically. These are static observations, not proof of in-game meaning or compatibility with a particular save.

Before the MIE-09.1 boundary change, the generated ModuleDictionary measured 25,800,097 bytes. Under MIE-09.1 it measured 25,756,890 bytes / 1,780,272 nodes; MIE-09.2 measures 25,757,474 bytes / 1,780,322 nodes and imported/re-exported byte-identically. Its exact module name and compatibility settings were retained. The repository tree has no root `README` or license-named file; this validation therefore makes no redistribution claim. Inputs remain outside the workspace and are not bundled. This check broadens compiled-module parsing evidence to an additional independent module tree; it does not validate its campaign save, runtime behavior, edit safety or all files used by a complete game installation.

### Pinned input SHA-256 manifest

| File | SHA-256 | File | SHA-256 |
|---|---|---|---|
| `actions.txt` | `f6c788973f5c219c17eeb8e1fb1f9f3061746f480ddef660fc638d66ae0437e3` | `conversation.txt` | `083cdf9b8d828cd34a3a84ed2cfdca5efc61401b2406edaed9c844f891109690` |
| `dialog_states.txt` | `3e94b5a6ef0ecf4ba0fb89915b7fccd40008a017506efe49234ebfecf921bc6d` | `factions.txt` | `dfe3ed021b88392dfaad3f3925f32b699e5b07f4619f210eb49a8a0528e306c9` |
| `info_pages.txt` | `c346c003814a5c5b1b23d278543dbb01d67c708ef968c7c28f1e78afabdbf729` | `item_kinds1.txt` | `45db711848ee70c1ac4556795959e1176bd596860eebfb174dfe54dd536b5443` |
| `map_icons.txt` | `4119207dcfc29e6aba0472d955c32a7da693cf34f5824fed8db0f320bd0bb484` | `menus.txt` | `a2ad5fdadbaedb75690c4e00530bed020a1a5548ca26342827629d01ca9c1876` |
| `meshes.txt` | `491288761b5d33eea41723ed6018790b8ec0eb30073e7e7a502aedf5a0685fa2` | `mission_templates.txt` | `3580d04616c740edc0d8759bcf207e32098cf5137d4da0b2d3524e62511e47ba` |
| `module.ini` | `e0673ee92b2f099d937cbc6f9ba77e71b50d189cf082ba9f5ea67e0287e64730` | `music.txt` | `c8cb8b58ac6afc3233d3c2535af9bfc0be671991a132ca746a098ec8f8c1cb68` |
| `particle_systems.txt` | `4f15863737cd218ff9ef216df5f78aadd71479f8940ff35b96fdd03488fecc14` | `parties.txt` | `b89ccc66b2f30d9e73eb1ae1fda0dae0535d44ccc203dc38ae3b5003b504f98b` |
| `party_templates.txt` | `bdc9063aea427f40c59bdb03264e8fead32fe5a0573bdaef1e48313f603821f6` | `postfx.txt` | `dd895716b15b3d1af9c0309ad6e0b0d439d298ffc2fafba937a52f0ecb5630c4` |
| `presentations.txt` | `579448e2a896c71539edaef807afd331915347861dc8aabf6d35c7d4aad00cf3` | `quests.txt` | `d3d41d798de3f4fdff29f80b5453c18934f23495752cb12ed361c5ae06c6d1e7` |
| `quick_strings.txt` | `5f5db566f1ac0e3911f768c713fdea2b2a4885356f6099bf4099c70fabf6c7a5` | `scene_props.txt` | `841f4243bb7e7d4da2ee6b1e76f3efd680e2a4f041d8840c749b26e64edee224` |
| `scenes.txt` | `fbac482fc437c2d04029ba9cd89141e999ebf6fa33ed75c177a0a91ed48f3501` | `scripts.txt` | `3236293ceba96ef01648a75ad51feb2b368ea09e835e3219fda3ad9165c8dc90` |
| `simple_triggers.txt` | `e63ef8bf6b18e8618842c59f0c8cf909e04f04b741cbb8c00d19072137353fb3` | `skills.txt` | `6b363e901fc9433449d9100d70c336e04d98826f8420f394768f34cd7cfd566d` |
| `skins.txt` | `45a7d5f5b145b4494f23b64961731afe2eefd6e909d472606fd7c32ef7f2c28c` | `sounds.txt` | `0debd263ee7c71ff70b53e61beae58d91159b7ee1477a2614bb73765585cfa41` |
| `strings.txt` | `87507d60c3fc36db0f295cf025bb617571470750e73ffe87f56462c7859aa77b` | `tableau_materials.txt` | `ebc497e9244639be850716b44b50277e5b3c76f3b57f9b2200e95de1ad6f9dad` |
| `tag_uses.txt` | `a1f856adee1d3ba51b81d3b74bd9904d735257018cb7805f44443777863b2c53` | `triggers.txt` | `f0cd5dfef2f255e33644ee25c1eff9f0e8b380800adac011f0c0db9291db1a7f` |
| `troops.txt` | `8bd16fa7a25c984c599ffd5d146d42ecc94794baaafa29189f6107ea21d09ea1` | `variable_uses.txt` | `95dc5bbae1c48112601708f8dbe54561a14f91acc6a81e91ecc94233199972ad` |
| `variables.txt` | `5567a27d47b821c2913ebc53794d31f2cc3521343a8a874901d1006275300bf2` | | |

## Result

The raw parsers for `scripts.txt`, `simple_triggers.txt`, `triggers.txt`, `conversation.txt`, and `mission_templates.txt` were run against complete compiled tables from two public module trees. All ten files parsed successfully. The files were fetched read-only to `/tmp` for validation and were not added to the project or redistributed.

| Module source | Revision | Parsed records: scripts / simple triggers / triggers / dialogs / mission templates |
|---|---|---:|
| [Pavolab/warband `native`](https://github.com/Pavolab/warband/tree/native) | `f5cee762269f7527b2b264ae840c609765706bbd` | 610 / 110 / 25 / 2773 / 50 |
| [Warband_Cultures compiled Module tables](https://github.com/astroventures/Warband_Cultures/tree/b4908f591b4e90678b1b812131db0e86d129311f/WarbandCulturesMod/Module) | `b4908f591b4e90678b1b812131db0e86d129311f` | 655 / 110 / 25 / 2773 / 50 |

The different script count confirms a distinct compiled script table. Both inputs contain operands larger than JavaScript's safe integer range. Initial validation caught that and the mission-template entry groups' per-line framing; the implementation now keeps each operand as its raw decimal string and parses entry groups row by row.

## SHA-256 of validation inputs

| Table | Native tree | Warband Cultures tree |
|---|---|---|
| `scripts.txt` | `4ebf34ca89b17f66e8569fe22aa1070a1d548c9e0a0c33fddd933d9448ea2aa8` | `054be5af5df3b8daf7a71ff25f8462b0aa4e5aad8b37bb2d5ccdc97f910e1957` |
| `simple_triggers.txt` | `cbaf7da184d5490fbd48116f722c957f7321620c4d3e1b6e06f618609119fb06` | `dc496ba7844d13a75e6f5a9b98b9f3a1432936b9605373924047cc97b6fcf969` |
| `triggers.txt` | `89f540d1232c341609e7d79eb8c29aba36afc160b24173d97b30cd2bcd0dc2ae` | `4a4ae3e48eba6ae595b0fb3b9b6cb7bf6a9332ed279665026ed003173480964e` |
| `conversation.txt` | `8750ab3b92bceb3a72b284a3b3c72d6f9de35f90cc14d25ed5c11a143456e1df` | `dbe76195389863eb2108a9848f579a9bbe41fefdaf477b73b9dc11fcdc7efd39` |
| `mission_templates.txt` | `1b683db77d6d7e6c4162434cb0f97adcf7225754150dcb11c6fa926db7deb316` | `47519b7a3dc042eb0781893e0de6b9791b2d0038ee553574c665c91886fd8f84` |

## Additional optional tables — Warband Cultures

The same pinned Warband Cultures revision also contains compiled `skills.txt` and `sounds.txt`. Both new parsers consumed the complete files successfully:

| Table | Parsed records | SHA-256 |
|---|---:|---|
| `skills.txt` | 42 skills | `6b363e901fc9433449d9100d70c336e04d98826f8420f394768f34cd7cfd566d` |
| `sounds.txt` | 366 samples; 200 sound definitions | `f23fd844ed2a3ee6a68d0212dec14cbe140cb0dd89c0af831e5c7d7c1f6878c2` |
| `presentations.txt` | 56 presentations; 131 presentation triggers | `3591c74dae036fad25996f19c355480c679e440dc48be59fc803460bc0809c5b` |
| `scene_props.txt` | 1,046 scene props; 100 prop triggers | `6cbcc879991232af1511cd7639b74cf716739172a944ad5a019b550473d38c39` |
| `music.txt` | 74 track rows | `c8cb8b58ac6afc3233d3c2535af9bfc0be671991a132ca746a098ec8f8c1cb68` |
| `postfx.txt` | 9 post-processing definitions | `dd895716b15b3d1af9c0309ad6e0b0d439d298ffc2fafba937a52f0ecb5630c4` |
| `actions.txt` | 670 action sets; 689 animation frames | `c318db54b3edf18239fb95d621e79b10698f1554da4c24c93be03b62a82f5c8d` |

The `skins.txt` parser consumed the complete pinned Warband Cultures file (2 skins) and retained each full raw record and its source lines. SHA-256: `45a7d5f5b145b4494f23b64961731afe2eefd6e909d472606fd7c32ef7f2c28c`. Native 1.171 `process_skins.py` establishes its nested count and line framing; no skin field semantics were inferred.

These are additional single-tree compiled-file checks. `sounds.txt` uses the Native Module System 1.171 version-3 framing; `skills.txt` has no version header and follows the processor's five-token row output; `presentations.txt` follows the version-1 header, per-record trigger count and raw trigger-block format; `scene_props.txt` follows the version-1 header, per-record trigger count and interval/operation rows; `music.txt` is a count plus three raw fields per track; `postfx.txt` has a version-1 header and twelve numeric parameters per definition; `actions.txt` is a count followed by action headers and declared groups of ten raw frame fields. Its `none` placeholder records have no frame rows. Semantic values were not inferred beyond fields directly emitted by the processors.

## Required-table enrichment — local Native fixture

## Complete different-module parse — Warband Cultures

All fifteen `.txt` files among the required root tables were downloaded read-only from the pinned [Warband Cultures module tree](https://github.com/astroventures/Warband_Cultures/tree/b4908f591b4e90678b1b812131db0e86d129311f/WarbandCulturesMod/Module) and passed together through `parseModule()`. The source tree does not contain `module.ini`; the validation supplied a minimal in-memory `module_name` setting for that configuration file only. Every one of the seventeen supported optional tables was also supplied and reported `parsed`; the new `tableDiagnostics` summary reported their counts and detected versions/statuses. This verifies a different compiled module's table set, but does not establish module.ini compatibility or gameplay semantics. The parsed required-table counts are: 38 factions, 6 info pages, 620 items, 189 map icons, 217 menus, 555 meshes, 60 particle systems, 240 parties, 63 party templates, 91 quests, 554 scenes, 3,429 strings, 55 tableaus, 1,174 troops, and 1,442 variables.

| Warband Cultures table | SHA-256 |
|---|---|
| `factions.txt` | `9ca2e5487bd118cd3dbf7626a8ba827271d47e1bd040dbe8df69f72f25eb3e04` |
| `info_pages.txt` | `c346c003814a5c5b1b23d278543dbb01d67c708ef968c7c28f1e78afabdbf729` |
| `item_kinds1.txt` | `2b6bc947de48f3812087d4d3db74830438691de9dd4ae013dae3195af8895454` |
| `map_icons.txt` | `4119207dcfc29e6aba0472d955c32a7da693cf34f5824fed8db0f320bd0bb484` |
| `menus.txt` | `8b3fc522018a702a062dbd8b964298400d0ea4d1ac13848cce8ea9313b696b0d` |
| `meshes.txt` | `a7491052941c53f006de56f8a1ec1862be30143953a0290c98ab1b93ad6aa43c` |
| `particle_systems.txt` | `4f15863737cd218ff9ef216df5f78aadd71479f8940ff35b96fdd03488fecc14` |
| `parties.txt` | `b90a1b9e1fb02f1cede859fd42a58306aea68de49d43d8e8c7e865ae307eb98c` |
| `party_templates.txt` | `b911edd13974e2af36371f0d064aa7f6aa79fa260e5e35b78f7b4c8de49c3089` |
| `quests.txt` | `d3d41d798de3f4fdff29f80b5453c18934f23495752cb12ed361c5ae06c6d1e7` |
| `scenes.txt` | `dbcd43ee301e3940f6ecf2e820211a7a85cec1e94c40d6f649068c30ff84a21c` |
| `strings.txt` | `bc9df062847fce45f9fce8ef886caeac03241784e10bef352a70ca470043d835` |
| `tableau_materials.txt` | `753c87a202b0a40d2efa5bfd24137cda6615d7465aa28de33cf4ea7723eb2956` |
| `troops.txt` | `ca30a4e0a976ad21cd71f2768cd8f74089e540e3e6e5a438c17f873deb86cdbd` |
| `variables.txt` | `dffa5e69f45101cfc8cbc3fd79df3be42780b9fbc4d2dcc8e84ad14675415150` |

The files are not bundled in the workspace.

The auxiliary generated tables include `dialog_states.txt` (1,354 ordered states; SHA-256 `6b7140b022947b021568b7fc541aba2efae3fe4229d130204f03052f75561403`), `quick_strings.txt` (881 rows; SHA-256 `72dd34645a8d39c7a7fd81d41d793f0639dcccfb9acdfd52ed1a38c76361ec50`), `variable_uses.txt` (1,442 rows; SHA-256 `b383279ad86412827f96222f8f688cfa9293e84509c25212670946c411f4cbf0`), and `tag_uses.txt` (26 empty rows, no usage triples; SHA-256 `a1f856adee1d3ba51b81d3b74bd9904d735257018cb7805f44443777863b2c53`). Native `process_dialogs.py` and `process_operations.py` establish the output framing. Empty tag-use data is retained as raw rows and is not evidence of no references.

The expanded `factions.txt` parser was run against the bundled 34-faction Native module table. It retained 34 ordered relation values per faction, raw relation decimals, flags, color, rank lists, and their source lines. The fixture table SHA-256 is `9e4723b64a58498ab0c3335798ed076a804510f073b359ce7f1d821c4d25ba2b`. This checks the parser against the project's local fixture; it does not assert those relations are gameplay-effective or validate every module version.

The expanded `parties.txt` parser was run against the complete local Native table (240 records). It retains every first-row field token, member count, bearing and source lines while continuing to expose the established ID/name properties. The fixture table SHA-256 is `0c195e1d237e944c2b49026404cf8d34426ea88abd9ec1e462776e8b9a977cf4`. Raw positions, flags, AI references and member subfields are preserved without assigning unverified meanings.

The expanded `map_icons.txt` parser was run against the complete local Native table (189 records), including three icons with trigger blocks. It retains all nine header tokens and parses each declared trigger operation block with source lines. The fixture table SHA-256 is `125f42eab804c0eb1f168d6b718112ef3ceeb9d676ba088660b2c60b795909a7`. The fields remain raw except the ID and framing counts; this does not claim icon behavior or opcode meaning.

The expanded `party_templates.txt` and `quests.txt` parsers were run against the full local Native tables (63 templates and 91 quests). Templates retain the four raw header fields and six variable-width member tuples, including `-1` sentinels; quest rows retain flags and description strings as compiled. Their SHA-256 values are `267e83bf88546b0ca120e9e3121cb357316c448fe00e997ee8f88ce99eb7383f` and `bb39c8bdc9a4e9c63a3ae880b499a00845844ad4ed2a2502c69d198eed80daab`, respectively. No quest state or gameplay interpretation is inferred from static definitions.

The expanded `meshes.txt` and `info_pages.txt` parsers were run against the complete local Native tables (555 meshes and 6 information pages). Mesh flags, base mesh token and all nine numeric parameters are retained with raw decimals; information-page text is preserved as its compiled token. Their SHA-256 values are `06557bc8ae51fb20772786bdd42ca4fcb34db172b6218ae5e86ec9d993a3c4c9` and `d65ab66e496d3370a23f4c3609b84b98cbac738896f365eb11ce6fa6b1332ef6`, respectively.

The expanded `particle_systems.txt` parser was run against the complete local Native table (60 systems). It retains each nine-field header, five four-field curve rows, seven-field emission row, two-field angular row, and their source lines. Its SHA-256 is `2502ed06ae13cfe0d15b3ce7f5d087af5e8b04001dd1c5e6dcafd96a329eaccf`. Numeric payloads remain raw strings alongside framing fields; no particle behavior is inferred.

The `scenes.txt` parser was run against the complete local Native table (554 scenes). Each scene retains its 11-field raw header, passage indices, chest troop indices, terrain token, and source lines. The table SHA-256 is `dc9aa3e20a14ba945b0b82bb3c1e847b69dd83c6708466b32bd8ad2c18febcb6`. Counts and indices are checked as framing; no terrain or scene behavior is inferred.

The expanded `troops.txt` parser was run against the complete local Native table (1,072 troops). It retains the emitted header tokens and all five payload rows with their source lines while preserving established ID, name, flags, and static faction fields. SHA-256: `88759beb3d38c1eeb288388231d448eed96dca0a5c657af007a06e0a906310fe`. Native Module System 1.171 `process_troops.py` emits these rows as inventory, attributes, weapon proficiencies, packed skills, and face keys; the parser leaves them raw and makes no gameplay interpretation.

The expanded `item_kinds1.txt` parser was run against the complete local Native table (620 items). It retains the full raw definition, merchandise faction rows, raw trigger lines and source positions while keeping its established decoded static fields. SHA-256: `ea25347d0ea80be6bce6cb5c6283d1d02a3a3ad73b17fd8b9dcdcf4bbd9be183`. Native Module System 1.171 `process_items.py` confirms this version-3 row/faction/trigger framing. Trigger operations remain raw and are never executed.

The expanded `menus.txt` parser was run against the complete local Native table (217 menus and 554 menu items). It retains menu headers, raw menu/item condition and consequence operations, text/door tokens, and source lines. SHA-256: `f9eafdb33df9692a4947be742cf9a1df8278c4b1fe16454506013aad342b236a`. Native Module System 1.171 `process_game_menus.py` and `process_operations.py` establish the framing. Operation semantics remain undecoded and instructions are never executed.

The expanded `strings.txt` and `tableau_materials.txt` parsers were run against complete local Native tables (3,399 strings and 55 tableaus). Strings retain raw fields and source lines. Tableau records retain nine raw header fields and operation blocks with source locations; operations are not executed. SHA-256 values: `e9898b16f0a4d11e97bc5f8f56a64397286e113a086c4af993f599746b5dc590` and `40b4570746d3d2cf3fd0aead6bfa46c1a6bd0d1781f278de1523f41c942a987e`, respectively. Native `process_strings.py`, `process_tableau_materials.py` and shared `process_operations.py` confirm framing.

## Evidence scope and remaining work

This establishes parser framing against actual files from two module trees for the five operation-table families, and against one actual module tree for skills, sounds, presentations, scene props, music, postfx and animation actions. It does not validate opcode meanings, source-to-compiled operation identity, every Warband version, or game behavior. The parsers intentionally do not execute instructions. Existing compiled entity parsers still discard some fields and generally lack source spans; troop payload semantics, Native skin tables, and other optional outputs remain outside this parser slice.

The Native repository has an Apache-2.0 `LICENSE`. The Warband Cultures tracked tree contains the compiled tables but no top-level `module.ini` or license file. Neither repository's compiled tables are bundled here.


## Parser-v4 party tuple check — pinned Warband Cultures source

The current parser-v4 party framing was rechecked against the pinned Warband Cultures `parties.txt` at commit `b4908f591b4e90678b1b812131db0e86d129311f`. The downloaded file was used read-only from `/tmp` and not added to the project. SHA-256 matched the earlier full-table validation: `b90a1b9e1fb02f1cede859fd42a58306aea68de49d43d8e8c7e865ae307eb98c`. `parseModuleFile("parties.txt", text)` parsed all 240 records; the member-count field index (21), tuple start (22), and width (4) agreed in every record. All 16 member tuples (64 tuple tokens), all 240 count tokens, and their source columns mapped to the original rows. This is parser-framing evidence only; no party-member values were interpreted.


## Complete parser-v4 rerun — pinned Warband Cultures tree

At the same commit, all 15 available required `.txt` tables and all 17 supported optional tables were fetched read-only to `/tmp/warband-cultures-parser-v4` and passed together through the current `parseModule()` implementation. Since the pinned module tree has no `module.ini`, the validator supplied only an in-memory `module_name` setting. The parser reported all 17 optional tables as `parsed`; required record counts matched the prior validation (38 factions, 6 info pages, 620 items, 189 map icons, 217 menus, 555 meshes, 60 particle systems, 240 parties, 63 party templates, 91 quests, 554 scenes, 3,429 strings, 55 tableaus, 1,174 troops and 1,442 variables). `parties.txt` retained tuple contract 21/22/4; its SHA-256 matched the pinned value above. No downloaded table was added to the repository. This verifies current parser framing against the pinned compiled tree, not game semantics, all mod versions, or `module.ini` compatibility.
