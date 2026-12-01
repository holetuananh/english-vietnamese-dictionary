"""Build the read-only, web-optimised SQLite file served by the online dictionary.

The source of truth is ``dictionary_en_vi.db`` in the repository root. It is
opened read-only and never modified. This script derives a compact database
that the browser can query efficiently with HTTP Range requests:

* ``entry``  - one row per headword, with all of its pronunciations and senses
               packed into a single JSON document (preserving source order).
* ``lookup`` - a small ``WITHOUT ROWID`` index keyed by the case-folded
               headword, used for exact lookup, prefix autocomplete and
               related-expression queries.

A lookup therefore touches only two B-trees instead of four tables, which keeps
the number of HTTP requests per search low.

Usage:
    python web/scripts/build_web_db.py <source.db> <out_dir>

Writes ``<out_dir>/dict-<hash>.sqlite3`` and ``<out_dir>/dict-meta.json``.
"""

from __future__ import annotations

import gzip
import hashlib
import json
import os
import sqlite3
import sys
import unicodedata
from collections import defaultdict

PAGE_SIZE = 4096  # must match requestChunkSize in the web worker config


def fold(word: str) -> str:
    """Case-fold and normalise a headword. Mirrors ``fold()`` in web/src/db.js."""
    w = unicodedata.normalize("NFC", word)
    w = w.replace("’", "'").replace("‘", "'")
    return " ".join(w.split()).lower()


def main(src_path: str, out_dir: str) -> None:
    os.makedirs(out_dir, exist_ok=True)
    src = sqlite3.connect(f"file:{src_path}?mode=ro", uri=True)

    words = src.execute("SELECT id, word FROM words WHERE lang_code = 'en'").fetchall()

    prons: dict[int, list] = defaultdict(list)
    for word_id, ipa, region in src.execute(
        "SELECT word_id, ipa, region FROM pronunciations ORDER BY word_id, id"
    ):
        prons[word_id].append([ipa, region] if region else [ipa])

    senses: dict[int, list] = defaultdict(list)
    for word_id, pos, sub_pos, definition, example in src.execute(
        """
        SELECT wd.word_id, d.pos, d.sub_pos, d.definition, wd.example
        FROM word_definitions wd
        JOIN definitions d ON d.id = wd.definition_id
        ORDER BY wd.word_id, wd.id
        """
    ):
        sense = {"p": pos, "d": definition}
        if sub_pos:
            sense["sp"] = sub_pos
        if example:
            sense["e"] = example
        senses[word_id].append(sense)

    stats = {
        "words": src.execute("SELECT COUNT(*) FROM words").fetchone()[0],
        "definitions": src.execute("SELECT COUNT(*) FROM definitions").fetchone()[0],
        "senses": src.execute("SELECT COUNT(*) FROM word_definitions").fetchone()[0],
        "examples": src.execute(
            "SELECT COUNT(*) FROM word_definitions WHERE example IS NOT NULL AND example <> ''"
        ).fetchone()[0],
        "pronunciations": src.execute("SELECT COUNT(*) FROM pronunciations").fetchone()[0],
        "multiWord": src.execute("SELECT COUNT(*) FROM words WHERE word LIKE '% %'").fetchone()[0],
        "sourceBytes": os.path.getsize(src_path),
    }
    src.close()

    tmp_path = os.path.join(out_dir, "dict.tmp.sqlite3")
    if os.path.exists(tmp_path):
        os.remove(tmp_path)
    out = sqlite3.connect(tmp_path)
    out.execute(f"PRAGMA page_size = {PAGE_SIZE}")
    out.execute("PRAGMA journal_mode = DELETE")
    out.executescript(
        """
        CREATE TABLE entry (
            id   INTEGER PRIMARY KEY,
            word TEXT NOT NULL,
            data TEXT NOT NULL
        );
        CREATE TABLE lookup (
            key  TEXT NOT NULL,
            word TEXT NOT NULL,
            id   INTEGER NOT NULL,
            PRIMARY KEY (key, word)
        ) WITHOUT ROWID;
        CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT) WITHOUT ROWID;
        """
    )

    # Insert in key order so that alphabetically adjacent entries (e.g. "give",
    # "give in", "give up") share pages, which benefits related-entry queries.
    rows = sorted(((fold(w), w, wid) for wid, w in words), key=lambda r: (r[0], r[1]))
    for new_id, (key, word, wid) in enumerate(rows, start=1):
        data = {"s": senses.get(wid, [])}
        if prons.get(wid):
            data["i"] = prons[wid]
        out.execute(
            "INSERT INTO entry (id, word, data) VALUES (?, ?, ?)",
            (new_id, word, json.dumps(data, ensure_ascii=False, separators=(",", ":"))),
        )
        out.execute("INSERT INTO lookup (key, word, id) VALUES (?, ?, ?)", (key, word, new_id))

    out.executemany("INSERT INTO meta (k, v) VALUES (?, ?)", [(k, str(v)) for k, v in stats.items()])
    out.commit()
    out.execute("ANALYZE")
    out.commit()
    out.execute("VACUUM")
    integrity = out.execute("PRAGMA integrity_check").fetchone()[0]
    assert integrity == "ok", integrity
    assert out.execute("PRAGMA page_size").fetchone()[0] == PAGE_SIZE
    assert out.execute("PRAGMA journal_mode").fetchone()[0] == "delete"
    out.close()

    with open(tmp_path, "rb") as f:
        raw = f.read()
    digest = hashlib.sha256(raw).hexdigest()[:12]
    # GitHub Pages serves this file gzip-compressed to full (non-Range) downloads.
    gzip_bytes = len(gzip.compress(raw, compresslevel=6))
    name = f"dict-{digest}.sqlite3"
    final_path = os.path.join(out_dir, name)
    for old in os.listdir(out_dir):
        if old.startswith("dict-") and old.endswith(".sqlite3"):
            os.remove(os.path.join(out_dir, old))
    os.replace(tmp_path, final_path)

    meta = {"file": name, "bytes": os.path.getsize(final_path), "gzipBytes": gzip_bytes, "stats": stats}
    with open(os.path.join(out_dir, "dict-meta.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)
    print(json.dumps(meta, indent=2))


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
