"""Apply the reviewed QuickVocab physics senses to the standalone SQLite dictionary."""

import argparse
from collections import Counter, defaultdict
from contextlib import closing
import hashlib
import json
from pathlib import Path
import re
import sqlite3
import unicodedata

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data/physics/physics_en_vi.jsonl"
DB = ROOT / "dictionary_en_vi.db"
TABLES = ("words", "definitions", "word_definitions", "pronunciations")
POS = {"noun": {"N", "noun"}, "adj": {"A"}, "verb": {"V"}, "adv": {"adv"},
       "prep": {"E"}, "phrase": {"phrase"}, "abbrev": {"abbrev"}, "prefix": {"prefix"}}
APOSTROPHES = str.maketrans(dict.fromkeys("’‘ʼ´`", "'"))
VI_LABEL = re.compile(
    r"\((?:vật l[ýí]|toán(?: học)?|điện(?: học)?|hóa học|hoá học|"
    r"k[ỹĩ] thuật|quang học|cơ học|thiên văn học|l[ýí] học)\)"
)
VI_VARIANTS = (
    ("hoá", "hóa"), ("hoà", "hòa"), ("hoả", "hỏa"), ("thuỷ", "thủy"),
    ("tuý", "túy"), ("tuỳ", "tùy"), ("lý", "lí"), ("kỹ", "kĩ"),
    ("mô men", "mômen"), ("mô-men", "mômen"),
)
SENSES = """
    SELECT wd.id, d.pos, d.definition, wd.example, d.id AS definition_id, d.sub_pos
    FROM word_definitions wd JOIN definitions d ON d.id = wd.definition_id
    WHERE wd.word_id = ? AND d.definition_lang = 'vi' ORDER BY wd.id
"""
PRONUNCIATIONS = "SELECT id, ipa, region FROM pronunciations WHERE word_id = ? ORDER BY id"
ORPHANS = """SELECT id FROM definitions WHERE NOT EXISTS
             (SELECT 1 FROM word_definitions WHERE definition_id=definitions.id)"""
DUPLICATES = """SELECT word_id, definition_id, count(*) FROM word_definitions
                GROUP BY word_id, definition_id HAVING count(*) > 1"""
TABLE_QUERY = "SELECT count(*) FROM {}"


def require(condition, message):
    if not condition:
        raise ValueError(message)


def lookup_key(word):
    return " ".join(unicodedata.normalize("NFC", word).lower().translate(APOSTROPHES).split())


def definition_key(value):
    value = VI_LABEL.sub("", unicodedata.normalize("NFC", value).lower())
    for old, new in VI_VARIANTS:
        value = value.replace(old, new)
    return " ".join(value.strip(" .,;").split())


def fingerprint(pos, definition):
    content = json.dumps([pos, definition], ensure_ascii=False).encode("utf8")
    return hashlib.sha256(content).hexdigest()[:16]


def valid_ipa(value):
    if not re.fullmatch(r"/[^/]+/", value.strip()):
        return False
    inner = value.strip()[1:-1]
    return (inner[0] not in "-…" and not re.search(r"[\d,;!?=<>…\[\]]|\.\.\.", inner)
            and any(char.isalpha() for char in inner))


def read_inputs():
    with DATA.open(encoding="utf8") as source:
        records = [json.loads(line) for line in source]
    primary = {record["id"]: record for record in records if "variant_of" not in record}
    variants = [record for record in records if "variant_of" in record]
    require(len(primary) == len(records) - len(variants) == 2858 and len(variants) == 92,
            "Unexpected physics record count")
    require(all(record["variant_of"] == primary[record["id"]]["word"] for record in variants),
            "Variant without its canonical record")
    seen = set()
    for record in records:
        key = (lookup_key(record["word"]), record["pos"], definition_key(record["vi"]))
        require(key not in seen, f"Duplicate physics input: {key}")
        seen.add(key)
        require(record["db_pos"] in POS[record["pos"]] and record["vi"].strip()
                and record["example"].strip() and valid_ipa(record["ipa"]),
                f'Invalid physics record: {record["id"]}')
    return records


class Integration:
    def __init__(self, db):
        self.db = db
        self.words = defaultdict(list)
        for word_id, word in db.execute("SELECT id, word FROM words WHERE lang_code = 'en'"):
            self.words[lookup_key(word)].append(word_id)
        self.claimed = set()
        self.superseded = set()
        self.results = []

    def integrate(self, record):
        key = lookup_key(record["word"])
        word_ids = self.words[key]
        require(len(word_ids) <= 1, f"Ambiguous normalized headword: {key}")
        actions = []
        if word_ids:
            word_id = word_ids[0]
        else:
            word_id = self.db.execute(
                "INSERT INTO words (word, lang_code) VALUES (?, 'en')", (key,),
            ).lastrowid
            word_ids.append(word_id)
            actions.append("headwords_added")

        candidates = self.db.execute(SENSES, (word_id,)).fetchall()
        exact = [sense for sense in candidates if sense["pos"] == record["db_pos"]
                 and sense["definition"] == record["vi"]]
        prior = [sense for sense in candidates if "prior" in record
                 and fingerprint(sense["pos"], sense["definition"]) == record["prior"]]
        matches = exact or prior
        available = [sense for sense in matches if sense["id"] not in self.claimed]
        # Match existing duplicate links deterministically without creating another.
        # Prefer the link that already carries the reviewed example during replay.
        sense = min(available, key=lambda row: (row["example"] != record["example"], row["id"]),
                    default=None)
        require(sense is not None or not matches, f'Physics sense claimed twice: {record["id"]}')
        require(sense is not None or "prior" not in record,
                f'Reviewed sense missing or changed: {record["id"]} / {key}')
        if not sense or sense["definition"] != record["vi"] or sense["pos"] != record["db_pos"]:
            definition_id = self.definition(record["vi"], record["db_pos"],
                                            sense["sub_pos"] if sense else None)
            if sense:
                if sense["definition"] != record["vi"]:
                    actions.append("meanings_corrected")
                if sense["pos"] != record["db_pos"]:
                    actions.append("pos_corrected")
                references = self.db.execute(
                    "SELECT count(*) FROM word_definitions WHERE definition_id = ?",
                    (sense["definition_id"],),
                ).fetchone()[0]
                if references > 1:
                    actions.append("shared_definition_relinks")
                self.superseded.add(sense["definition_id"])
                self.db.execute("UPDATE word_definitions SET definition_id=? WHERE id=?",
                                (definition_id, sense["id"]))
            else:
                actions.extend(("senses_added", "examples_added"))
                sense_id = self.db.execute(
                    "INSERT INTO word_definitions (word_id, definition_id, example) VALUES (?, ?, ?)",
                    (word_id, definition_id, record["example"]),
                ).lastrowid
        if sense:
            sense_id = sense["id"]
            if sense["example"] != record["example"]:
                actions.append("examples_corrected" if (sense["example"] or "").strip()
                               else "examples_added")
                self.db.execute("UPDATE word_definitions SET example=? WHERE id=?",
                                (record["example"], sense_id))

        pronunciation_ids = self.pronunciation(word_id, record, actions)
        self.claimed.add(sense_id)
        self.results.append({
            "record": record["id"], "word": record["word"], "variant": "variant_of" in record,
            "word_id": word_id, "sense_id": sense_id, "pronunciation_ids": pronunciation_ids,
            "multiple_matches": len(available) > 1 or bool(exact and prior and prior[0] not in exact),
            "actions": actions,
        })

    def definition(self, gloss, pos, sub_pos):
        row = self.db.execute("""
            SELECT id FROM definitions WHERE definition=? AND pos=? AND sub_pos IS ?
            AND definition_lang='vi' ORDER BY id LIMIT 1
        """, (gloss, pos, sub_pos)).fetchone()
        if row:
            return row["id"]
        return self.db.execute("INSERT INTO definitions (definition,pos,sub_pos) VALUES (?,?,?)",
                               (gloss, pos, sub_pos)).lastrowid

    def pronunciation(self, word_id, record, actions):
        rows = self.db.execute(PRONUNCIATIONS, (word_id,)).fetchall()
        ipa, bad = record["ipa"], record.get("bad_ipa")
        changes = []
        if not rows or (record.get("keep_other_ipa") and any(row["ipa"] == bad for row in rows)
                        and not any(row["ipa"] == ipa for row in rows)):
            action = "ipa_alternatives_added" if rows else "ipa_added"
            actions.append(action)
            changes.append(self.db.execute(
                "INSERT INTO pronunciations (word_id, ipa) VALUES (?,?)", (word_id, ipa),
            ).lastrowid)
        for row in rows:
            if valid_ipa(row["ipa"]) and (row["ipa"] != bad or record.get("keep_other_ipa")):
                continue
            if self.db.execute(
                "SELECT 1 FROM pronunciations WHERE word_id=? AND ipa=? AND region IS ? AND id<>?",
                (word_id, ipa, row["region"], row["id"]),
            ).fetchone():
                self.db.execute("DELETE FROM pronunciations WHERE id=?", (row["id"],))
            else:
                self.db.execute("UPDATE pronunciations SET ipa=? WHERE id=?", (ipa, row["id"]))
            changes.append(row["id"])
            actions.append("ipa_corrected")
        return changes

    def validate(self, records, old_orphans, old_duplicates):
        self.db.executemany(
            "DELETE FROM definitions WHERE id=? AND NOT EXISTS "
            "(SELECT 1 FROM word_definitions WHERE definition_id=definitions.id)",
            [(row_id,) for row_id in sorted(self.superseded)],
        )
        require({row[0] for row in self.db.execute(ORPHANS)} == old_orphans,
                "Orphaned definitions changed outside the enrichment")
        require({tuple(row) for row in self.db.execute(DUPLICATES)} == old_duplicates,
                "Duplicate word–definition links changed")
        for record, result in zip(records, self.results, strict=True):
            sense = next(row for row in self.db.execute(SENSES, (result["word_id"],))
                         if row["id"] == result["sense_id"])
            require((sense["definition"], sense["pos"], sense["example"])
                    == (record["vi"], record["db_pos"], record["example"]),
                    f'Physics sense validation failed: {record["id"]}')
            require(any(valid_ipa(row["ipa"]) for row in
                        self.db.execute(PRONUNCIATIONS, (result["word_id"],))),
                    f'Physics IPA validation failed: {record["id"]}')
        require([tuple(row) for row in self.db.execute("PRAGMA integrity_check")] == [("ok",)],
                "SQLite integrity check failed")
        require(not self.db.execute("PRAGMA foreign_key_check").fetchall(), "Foreign key check failed")


def run(db, records, apply=False, verify=False):
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    db.execute("BEGIN IMMEDIATE")
    starting_changes = db.total_changes
    with db:
        before = {table: db.execute(TABLE_QUERY.format(table)).fetchone()[0] for table in TABLES}
        orphans = {row[0] for row in db.execute(ORPHANS)}
        duplicates = {tuple(row) for row in db.execute(DUPLICATES)}
        integration = Integration(db)
        for record in records:
            integration.integrate(record)
        integration.validate(records, orphans, duplicates)
        after = {table: db.execute(TABLE_QUERY.format(table)).fetchone()[0] for table in TABLES}
        writes = db.total_changes - starting_changes
        if verify:
            require(writes == 0, f"Expected zero writes, found {writes}")
        if not apply:
            db.rollback()

    counts = {"primary": Counter(), "variants": Counter()}
    for result in integration.results:
        group = "variants" if result["variant"] else "primary"
        counts[group].update(result["actions"] or ["unchanged"])
        if result["multiple_matches"]:
            counts[group]["multiple_matches"] += 1
    return {"before": before, "after": after, **counts, "writes": writes,
            "orphan_definitions": len(orphans), "duplicate_link_groups": len(duplicates),
            "records": integration.results}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("dry-run", "apply", "verify"))
    parser.add_argument("--database", type=Path, default=DB)
    parser.add_argument("--plan", type=Path, help="write the per-sense plan to JSON")
    args = parser.parse_args()
    db = args.database.resolve(strict=True)
    records = read_inputs()
    if args.command == "apply":
        with closing(sqlite3.connect(db.as_uri() + "?mode=rw", uri=True)) as destination:
            report = run(destination, records, apply=True)
    else:
        with closing(sqlite3.connect(":memory:")) as copy:
            with closing(sqlite3.connect(db.as_uri() + "?mode=ro", uri=True)) as source:
                source.backup(copy)
            report = run(copy, records, verify=args.command == "verify")
    if args.plan:
        args.plan.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
    print(json.dumps({key: value for key, value in report.items() if key != "records"}, indent=2))


if __name__ == "__main__":
    main()
