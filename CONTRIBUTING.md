# Contributing

Thank you for helping improve the English–Vietnamese dictionary. / Cảm ơn bạn đã góp phần cải thiện từ điển Anh–Việt!

## Reporting data problems

The quickest way to help is to report wrong or missing data:

1. Look the word up in the [online dictionary](https://tudienenvi.vercel.app/).
2. Open a **[Dictionary data correction](https://github.com/skypediacode/english-vietnamese-dictionary/issues/new?template=data-correction.yml)** issue with the headword, the current text and your proposed correction.

Please give a source for corrections where possible. All contributed data is published under [CC BY-SA 4.0](LICENSE), so only submit text you wrote yourself or that is compatibly licensed. Do not copy from copyrighted dictionaries.

## Changing the database

`dictionary_en_vi.db` is the authoritative data source. If you open a pull request that changes it:

- Keep the existing schema (see [`schema.sql`](schema.sql)) so that existing users' queries keep working.
- Describe what changed and how (a script in `scripts/database/` is preferred over manual edits).
- Run `python scripts/database/optimize_dictionaries.py` (integrity check, `ANALYZE`, `VACUUM`).
- Update the statistics in `README.md`, `README.en.md` and `stats.md` if counts change.

The website rebuilds automatically from the database on every push to `main`.

## Working on the website

The website lives in [`web/`](web/README.md):

```bash
cd web
pnpm install --frozen-lockfile
pnpm run build:db  # derive the web database from ../dictionary_en_vi.db (Python 3)
pnpm run build     # build web/dist
pnpm run dev       # http://localhost:8080/, rebuilds and reloads the page when src/ changes
pnpm run serve     # http://localhost:8080/
pnpm test          # end-to-end checks in headless Chrome
```

Keep it dependency-light: plain HTML, CSS and JavaScript, with no frameworks.
