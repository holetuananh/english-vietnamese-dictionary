# Từ điển Anh–Việt & Cơ sở dữ liệu SQLite

**Tiếng Việt** | [English](README.en.md)

**Từ điển Anh–Việt** miễn phí, mã nguồn mở, gồm hai phần: **từ điển trực tuyến** tra cứu nhanh và **cơ sở dữ liệu SQLite** tải về cho lập trình viên. Dữ liệu có 106.555 từ và cụm từ tiếng Anh, 177.683 nghĩa tiếng Việt, câu ví dụ tiếng Anh cho mọi nghĩa và phiên âm IPA cho mọi mục từ.

### 🔎 [Mở từ điển online → skypediacode.github.io/english-vietnamese-dictionary](https://skypediacode.github.io/english-vietnamese-dictionary/)

[![Deploy website](https://github.com/skypediacode/english-vietnamese-dictionary/actions/workflows/pages.yml/badge.svg)](https://github.com/skypediacode/english-vietnamese-dictionary/actions/workflows/pages.yml)
![Entries](https://img.shields.io/badge/entries-106%2C555-green)
![Senses](https://img.shields.io/badge/senses-177%2C683-orange)
![IPA](https://img.shields.io/badge/IPA%20coverage-100%25-green)
![License](https://img.shields.io/badge/license-CC%20BY--SA%204.0-blue)

[![Ảnh chụp màn hình từ điển Anh–Việt online với mục từ “record”](.github/assets/screenshot.png)](https://skypediacode.github.io/english-vietnamese-dictionary/?q=record)

---

## ✨ Từ điển Anh–Việt online

Trang web là trang tĩnh trên GitHub Pages. Từ điển chạy ngay trên trình duyệt, không cần máy chủ, tài khoản, quảng cáo hay theo dõi người dùng.

- **Tìm kiếm tức thì, gợi ý khi gõ**: tra từ, cụm động từ và thành ngữ (không phân biệt hoa thường), điều hướng bằng bàn phím.
- **Mục từ đầy đủ**: phiên âm IPA (ghi UK/US khi dữ liệu có), từ loại, các nghĩa tiếng Việt đánh số và câu ví dụ cho từng nghĩa.
- **Phát âm** bằng giọng đọc sẵn có của trình duyệt (Web Speech API), có giọng Anh–Anh và Anh–Mỹ nếu thiết bị hỗ trợ.
- **Liên kết chia sẻ**: mỗi mục từ có URL riêng, ví dụ [`?q=give+up`](https://skypediacode.github.io/english-vietnamese-dictionary/?q=give+up).
- **Gợi ý khi không tìm thấy**: dạng gốc có trong từ điển (vd. *happier → happy*) và các từ gần giống.
- **Cụm từ liên quan**: các cụm bắt đầu bằng từ đang tra (vd. *give → give up, give in…*).
- **Dùng ngoại tuyến (tùy chọn)**: tải từ điển một lần (~28 MB) để tra không cần mạng.
- **Giao diện sáng/tối**: theo cài đặt hệ thống, có thể chuyển thủ công.

Cách hoạt động: SQLite được biên dịch sang WebAssembly ([sql.js-httpvfs](https://github.com/phiresky/sql.js-httpvfs)) và chạy trong Web Worker. Mỗi truy vấn chỉ tải các trang dữ liệu 4 KiB cần thiết qua HTTP Range request, thường khoảng 16–32 KiB cho một lần tra, thay vì tải toàn bộ cơ sở dữ liệu. Chi tiết kiến trúc, số liệu đo và cách build: [`web/README.md`](web/README.md).

## 📊 Thống kê dữ liệu

| Chỉ số | Số lượng |
| --- | --- |
| Mục từ tiếng Anh (`words`) | 106.555 |
| …trong đó cụm nhiều từ (cụm động từ, thành ngữ, cụm từ) | 10.295 |
| Định nghĩa tiếng Việt (`definitions`) | 160.139 |
| Cặp từ–định nghĩa / nghĩa (`word_definitions`) | 177.683 |
| Câu ví dụ | 177.683 (100% số nghĩa) |
| Phiên âm IPA (`pronunciations`) | 110.506 (mọi mục từ đều có) |
| Kích thước tệp | ~42,9 MiB (SQLite 3, UTF-8, page size 4096) |

Đợt làm giàu từ vựng vật lý đại cương tích hợp **2.858 bản ghi theo mục từ, từ loại và nghĩa** thuộc 39 chủ đề. Đợt này bổ sung **1.666 mục từ chính**, **1.880 nghĩa vật lý** và sửa **70 nghĩa hiện có**. Các biến thể chính tả bổ sung thêm **60 mục từ**, **68 nghĩa** và sửa thêm **11 nghĩa**. Xem [báo cáo tích hợp](data/physics/integration_report.md).

> [!TIP]
> Xem [`stats.md`](stats.md) để biết chi tiết quá trình làm sạch dữ liệu và tối ưu hóa cơ sở dữ liệu.

## 🚀 Tải xuống

- **Tải trực tiếp:** [`dictionary_en_vi.db`](https://github.com/skypediacode/english-vietnamese-dictionary/raw/main/dictionary_en_vi.db) (~42,9 MiB)
- **Dòng lệnh:**

```bash
curl -L -o dictionary_en_vi.db \
  https://github.com/skypediacode/english-vietnamese-dictionary/raw/main/dictionary_en_vi.db
sqlite3 dictionary_en_vi.db "SELECT COUNT(*) FROM words;"
```

- **Clone repo:** `git clone https://github.com/skypediacode/english-vietnamese-dictionary.git`

## 🗂️ Cấu trúc cơ sở dữ liệu

DDL đầy đủ kèm chú thích: [`schema.sql`](schema.sql).

```text
words ──< word_definitions >── definitions
  │
  └──< pronunciations
```

| Bảng | Cột | Ghi chú |
| --- | --- | --- |
| `words` | `id`, `word`, `lang_code` | Mục từ tiếng Anh (`lang_code = 'en'`). Phần lớn viết thường; danh từ riêng giữ chữ hoa (`Monday`, `English`). Chỉ mục duy nhất trên `(word, lang_code)`. |
| `definitions` | `id`, `definition`, `pos`, `sub_pos`, `definition_lang` | Nội dung định nghĩa tiếng Việt và mã từ loại. |
| `word_definitions` | `id`, `word_id`, `definition_id`, `example` | Mỗi dòng là một nghĩa; thứ tự `id` là thứ tự nghĩa. `example` là câu ví dụ tiếng Anh. |
| `pronunciations` | `id`, `word_id`, `ipa`, `region` | Phiên âm IPA. `region` có thể trống (`UK`, `uk`, `BrE`, `US`, `NAmE`, `General-American`, `Received-Pronunciation`, …). |

**Mã từ loại (`definitions.pos`)**: `N` danh từ, `V` động từ, `A` tính từ, `D` phó từ, `E` giới từ, `C` liên từ, `P` đại từ, `O` thán từ, `M` số từ, `Z` phụ tố, `S` cụm từ, `X` khác/viết tắt. Các đợt bổ sung sau dùng thêm nhãn: `idiom`, `phrase`, `name`, `adv`, `noun`, `verb`, `adj`, `abbrev`, `prefix`, `pron`.

## 🛠️ Ví dụ truy vấn SQL

<details open>
<summary><b>1. Tra một từ (các nghĩa theo đúng thứ tự)</b></summary>

```sql
SELECT d.pos, d.definition, wd.example
FROM words w
JOIN word_definitions wd ON wd.word_id = w.id
JOIN definitions d ON d.id = wd.definition_id
WHERE w.word = 'hello'
ORDER BY wd.id;
```

</details>

<details>
<summary><b>2. Phiên âm của một từ</b></summary>

```sql
SELECT p.ipa, p.region
FROM words w
JOIN pronunciations p ON p.word_id = w.id
WHERE w.word = 'computer';
```

</details>

<details>
<summary><b>3. Tìm theo tiền tố / autocomplete (dùng chỉ mục)</b></summary>

```sql
-- Điều kiện khoảng dùng được idx_words_unique; LIKE 'un%' sẽ quét toàn bảng
-- vì LIKE không phân biệt hoa thường còn chỉ mục thì có.
SELECT word
FROM words
WHERE word >= 'un' AND word < 'uo'
ORDER BY word
LIMIT 20;
```

</details>

<details>
<summary><b>4. Tra không phân biệt hoa thường</b></summary>

```sql
SELECT id, word FROM words WHERE word = 'monday' COLLATE NOCASE;
-- trả về cả "monday" và "Monday"
```

</details>

<details>
<summary><b>5. Tìm trong nội dung định nghĩa tiếng Việt</b></summary>

```sql
SELECT w.word, d.definition
FROM words w
JOIN word_definitions wd ON wd.word_id = w.id
JOIN definitions d ON d.id = wd.definition_id
WHERE d.definition LIKE '%động vật%'
LIMIT 10;
```

</details>

<details>
<summary><b>6. Cụm động từ và thành ngữ bắt đầu bằng một từ</b></summary>

```sql
SELECT word FROM words
WHERE word >= 'give ' AND word < 'give!'
ORDER BY word;
-- give a hand, give away, give back, give in, give up, …
```

</details>

## 👩‍💻 Tích hợp vào ứng dụng

**Python** (thư viện chuẩn):

```python
import sqlite3

con = sqlite3.connect("file:dictionary_en_vi.db?mode=ro", uri=True)

def lookup(word):
    return con.execute(
        """SELECT d.pos, d.definition, wd.example
           FROM words w
           JOIN word_definitions wd ON wd.word_id = w.id
           JOIN definitions d ON d.id = wd.definition_id
           WHERE w.word = ? ORDER BY wd.id""",
        (word,),
    ).fetchall()

print(lookup("beautiful"))
# [('A', 'Đẹp; hay.', 'That is a beautiful sunset over the lake.'), ...]
```

**Node.js** ([better-sqlite3](https://github.com/WiseLibs/better-sqlite3)):

```js
import Database from 'better-sqlite3';

const db = new Database('dictionary_en_vi.db', { readonly: true });
const senses = db.prepare(`
  SELECT d.pos, d.definition, wd.example
  FROM words w
  JOIN word_definitions wd ON wd.word_id = w.id
  JOIN definitions d ON d.id = wd.definition_id
  WHERE w.word = ? ORDER BY wd.id`);

console.log(senses.all('give up'));
```

**Ứng dụng di động / bộ nhớ chỉ đọc:** tệp đang ở chế độ journal WAL của SQLite. Nếu đóng gói trong assets chỉ đọc của ứng dụng, hãy chuyển một lần bằng `sqlite3 dictionary_en_vi.db "PRAGMA journal_mode=DELETE;"` (hoặc sao chép sang bộ nhớ ghi được trước khi mở).

## 💻 Trường hợp sử dụng

- 📖 **Từ điển**: ứng dụng và website từ điển online hoặc offline.
- 🎓 **Công cụ học tiếng Anh**: flashcard, lặp lại ngắt quãng (SRS), trắc nghiệm.
- 🤖 **NLP & AI**: từ vựng song ngữ, dữ liệu đánh giá, thử nghiệm dịch máy.
- 👨‍💻 **Tích hợp phần mềm**: plugin trình soạn thảo, extension trình duyệt, script tự động.

## 📚 Nguồn dữ liệu & ghi công

Dự án được xây dựng dựa trên bản gốc **[Từ điển MinhQND](https://github.com/minhqnd/dictionary)** (CC BY-SA 4.0), với các cải tiến:

- Bổ sung và nâng cấp câu ví dụ thân thiện với người học (độ bao phủ 100%, nâng cấp 18.636 ví dụ dạng mảnh thành câu hoàn chỉnh chứa chính xác mục từ).
- Chuẩn hóa và bổ sung phiên âm IPA.
- Dùng **[OVDP](https://sourceforge.net/projects/ovdp/)** để sửa hơn 15.000 mục từ tiếng Anh bị lỗi.
- Bổ sung hơn 1.350 thành ngữ và hơn 3.000 cụm động từ thông dụng với nghĩa tiếng Việt tự nhiên, ví dụ và phiên âm chuẩn Oxford.
- Dọn dẹp dữ liệu: loại bỏ từ không hợp lệ và định nghĩa không còn liên kết; điền đầy đủ phiên âm IPA còn thiếu.

**Nguồn tham khảo gốc:** Từ điển MinhQND, Wiktionary, vntk/dictionary, Từ điển Tiếng Việt Hồ Ngọc Đức, WikDict.
Xem [`ATTRIBUTION.md`](ATTRIBUTION.md) để đọc đầy đủ các giấy phép liên quan.

## ❓ Câu hỏi thường gặp

- **Tôi có thể dùng cho dự án thương mại không?**
  Có, nếu tuân thủ CC BY-SA 4.0: ghi công (xem `ATTRIBUTION.md`) và chia sẻ dữ liệu phái sinh theo cùng giấy phép.
- **Định dạng cơ sở dữ liệu là gì?**
  SQLite 3 tiêu chuẩn, dùng được với mọi thư viện SQLite (Python `sqlite3`, Node.js, Room trên Android, `sqflite` trên Flutter…).
- **Có tra Việt → Anh được không?**
  Website hiện chỉ tra mục từ tiếng Anh. Bạn có thể tìm trong nội dung định nghĩa tiếng Việt bằng SQL (ví dụ 5), nhưng chưa có chỉ mục riêng cho tiếng Việt.

## 🤝 Đóng góp

Mọi góp ý sửa nghĩa, câu ví dụ hay phiên âm đều rất đáng quý. Xem [CONTRIBUTING.md](CONTRIBUTING.md) và báo lỗi qua [GitHub Issues](https://github.com/skypediacode/english-vietnamese-dictionary/issues) (có mẫu sẵn cho sửa dữ liệu và lỗi website).

## 📄 Giấy phép & tác giả

Cơ sở dữ liệu và kho mã nguồn được cấp phép theo **[Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)](https://creativecommons.org/licenses/by-sa/4.0/)**.

**Tác giả**: [Skypedia](mailto:skypediacode@gmail.com)

**📊 [Thống kê](stats.md) · 📄 [Schema](schema.sql) · 🌐 [Từ điển online](https://skypediacode.github.io/english-vietnamese-dictionary/)**
