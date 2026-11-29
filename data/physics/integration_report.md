# General physics integration

[QuickVocab Phase 5](https://github.com/skypediacode/quickvocab/commit/a9a89ea830c9ad5a704b1022ce0eaf283fe1d679) is the reference. The comparison used QuickVocab's pre-integration commit `a3f2a7d1d2d7eb2a096b3a39e60548c9144ff572` and the standalone baseline `388adc0826300912e5b0311c089e0e70494b065f` (database blob `2ade48f6f0141754aa2be383d96e8ff273bba92e`).

Both baselines use the same four-table SQLite schema, POS conventions, shared definition rows, per-link examples, and per-headword IPA rows. QuickVocab started with 95,698 headwords, 146,956 definition rows, 164,790 sense links, and 98,954 pronunciation rows. The standalone baseline contained all those headword spellings plus 9,131 additional entries, including forms such as `books`, `walked`, `played`, and `taken`. Twelve of the additional entries were physics targets with existing inflection senses. The standalone IPA table also had broader regional coverage. Every one of QuickVocab's 596 explicit English–Vietnamese legacy sense reviews resolved by content in the standalone baseline.

| Standalone database | Before | After |
| --- | ---: | ---: |
| English headwords | 104,829 | 106,555 |
| Vietnamese definition rows | 158,307 | 160,139 |
| Word–definition links (senses) | 175,735 | 177,683 |
| IPA pronunciation rows | 108,776 | 110,506 |
| Sense links with English examples | 175,735 | 177,683 |

| Dry-run and applied action | Primary records | Variant records | Total |
| --- | ---: | ---: | ---: |
| Records validated | 2,858 | 92 | 2,950 |
| Headwords added | 1,666 | 60 | 1,726 |
| Physics senses added | 1,880 | 68 | 1,948 |
| Existing Vietnamese meanings corrected | 70 | 11 | 81 |
| POS labels corrected | 25 | 0 | 25 |
| First IPA rows added | 1,666 | 60 | 1,726 |
| Alternative IPA rows added | 3 | 1 | 4 |
| Existing IPA rows corrected | 10 | 0 | 10 |
| English examples added | 1,880 | 68 | 1,948 |
| Existing English examples replaced | 962 | 24 | 986 |
| Shared definition relinks | 12 | 2 | 14 |
| Records already represented, with no writes | 15 | 0 | 15 |
| Ambiguous matches or unresolved records | 0 | 0 | 0 |

Actions can overlap. QuickVocab added 1,678 primary headwords. The standalone integration reused the 12 existing entries and added their physics senses alongside their legacy forms. It validated all 89 spelling pairs, including `centre of mass` / `center of mass` and `Schrödinger equation` / `Schrodinger equation`. It matched QuickVocab's 1,880 primary and 68 variant sense additions.

## Method and validation

- The portable [overlay](physics_en_vi.jsonl) contains the Phase 5 Vietnamese meanings, POS, and examples, including its 11 gloss qualifiers and 12 IPA overrides. The final meanings, POS, and examples were cross-checked against all 2,950 selected sense links in the committed QuickVocab database. The overlay records English sense context and fingerprints of reviewed legacy gloss and POS pairs. It uses the standalone database's lowercase keys for new headwords and keeps existing spellings.
- The overlay includes targeted offline repairs to 147 pronunciation proposals. For example, `Newton's laws of motion` had a misread vowel in `laws`, and `fluorescence` was truncated. Each adjusted proposal retains the original value as `source_ipa`. Existing valid accents were retained. Where needed, as with `contract` and `micrometer`, a physics pronunciation was added alongside the existing one. The schema associates IPA with the headword. Variants share the original English example.
- The integration reused compatible definitions and relinked only the selected senses. It inserted 1,924 definition rows and removed 92 superseded rows after their last link was released. All 158,215 surviving baseline definition rows matched exactly. The baseline's 412 existing unlinked definitions and 17 duplicate link groups retained their original identities and counts.
- The before/after SQL audit preserved every original headword, all original sense-link IDs, and all original senses and IPA rows under the 9,131 standalone-only headwords. Only the 987 planned existing sense links and 10 planned pronunciation rows changed. The audit also checked schema, POS, Vietnamese meaning, example association, IPA coverage, foreign keys, and SQLite integrity. Replay on the baseline reproduced all four data tables row for row. An injected failure after writes verified rollback. The repeat dry run reported **zero writes**. There was no standalone test suite. The existing database optimizer completed successfully.
- Updated both READMEs, bilingual statistics, schema notes, attribution, and the distributed SQLite file. The final database is 44,953,600 bytes (42.9 MiB), with an example on all 177,683 sense links and IPA on all 106,555 headwords. The repository distributes this SQLite file directly.

## Reproduction

Run these commands from the repository root with Python 3.10 or later. Use the standalone baseline above for a fresh replay.

```sh
python scripts/database/integrate_physics.py dry-run --plan physics-plan.json
python scripts/database/integrate_physics.py apply
python scripts/database/optimize_dictionaries.py
python scripts/database/integrate_physics.py verify
```

The dry run evaluates the full transaction on an in-memory snapshot. `verify` requires the same transaction to produce zero writes. The overlay uses the repository's [CC BY-SA 4.0 license](../../LICENSE) and [attribution](../../ATTRIBUTION.md).
