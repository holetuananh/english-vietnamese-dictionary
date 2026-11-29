# 📖 CSDL Từ điển Anh–Việt Offline & Miễn Phí (SQLite)

**Tiếng Việt** | [English](README.en.md)

**Cơ sở dữ liệu từ điển tiếng Anh – tiếng Việt ngoại tuyến (offline) và miễn phí** với 106,555 từ và cụm từ tiếng Anh cùng 160,139 định nghĩa chi tiết. Đặc biệt tối ưu với **100% cặp từ–định nghĩa có câu ví dụ và 100% độ bao phủ phát âm IPA**, kích thước siêu nhẹ chỉ khoảng 42.9 MiB, không cần kết nối internet.

Giải pháp hoàn hảo cho các ứng dụng học từ vựng (flashcards), dự án xử lý ngôn ngữ tự nhiên (NLP), AI, và tích hợp mobile/web app.

![SQLite](https://img.shields.io/badge/SQLite-Database-blue)
![Words](https://img.shields.io/badge/Words-104.8k+-green)
![Definitions](https://img.shields.io/badge/Definitions-158.3k+-orange)
![IPA](https://img.shields.io/badge/IPA-100%25-green)
![Examples](https://img.shields.io/badge/Examples-175.7k+-purple)
![License](https://img.shields.io/badge/License-CC%20BY--SA%204.0-blue)

> [!IMPORTANT]
> **Điểm khác biệt cốt lõi:** Phiên bản này được làm phong phú hoàn toàn với tổng cộng **177,683 câu ví dụ** cho tất cả các cặp từ–định nghĩa (đã nâng cấp và thay thế 18,636 ví dụ từ dạng mảnh/cụm từ thành các câu hoàn chỉnh chứa chính xác từ mục từ), làm giàu toàn diện phrasal verbs, idioms và các cụm động từ cốt lõi, sửa đổi nhiều lỗi mục từ và bổ sung phiên âm IPA còn thiếu. Ngoài ra, tệp SQLite được tối ưu hóa chỉ còn khoảng 42.9 MiB.

---

## ✨ Tính Năng Nổi Bật

- 📚 **106,555 từ và cụm từ tiếng Anh** với định nghĩa tiếng Việt đầy đủ.
- 🔤 **160,139 định nghĩa tiếng Việt** chính xác.
- 🔊 **110,506 phiên âm IPA** trên tất cả các từ (độ bao phủ IPA đạt 100%).
- 💬 **177,683 câu ví dụ** (độ bao phủ 100% - mỗi cặp từ–định nghĩa có một câu ví dụ).
- 🚀 **Siêu nhẹ (42.9 MiB)**: Dễ dàng tích hợp vào các ứng dụng di động.
- 📦 **Không phụ thuộc**: Tương thích mọi ngôn ngữ lập trình (Python, Node.js, C#, Java, Flutter...).
- 🔓 **100% Ngoại tuyến (Offline)**: Không cần gọi API hoặc kết nối internet.
- ✅ **Chất lượng Production**: Đã qua kiểm tra chính tả, biên tập dữ liệu và kiểm tra tính toàn vẹn của SQLite.

Đợt làm giàu từ vựng vật lý đại cương tích hợp **2.858 bản ghi theo mục từ, từ loại và nghĩa** thuộc 39 chủ đề. Đợt này bổ sung **1.666 mục từ chính**, **1.880 nghĩa vật lý** và sửa **70 nghĩa hiện có**. Các biến thể chính tả bổ sung thêm **60 mục từ**, **68 nghĩa** và sửa thêm **11 nghĩa**. Phạm vi gồm cơ học, sóng và dao động, nhiệt động lực học, điện và từ, quang học, vật lý lượng tử và thuyết tương đối, vật lý nguyên tử và hạt nhân, vật liệu và bán dẫn, cùng vật lý thực nghiệm. Xem [báo cáo tích hợp](data/physics/integration_report.md).

## 📊 Thống Kê Dữ Liệu

- **Cặp từ-định nghĩa:** 177,683
- **Câu ví dụ:** 177,683 (độ bao phủ 100%)
- **Phiên âm IPA:** 110,506 (độ bao phủ 100%, 0 bản ghi bị thiếu)
- **Kích thước CSDL:** khoảng 42.9 MiB

> [!TIP]
> Xem thêm tại [`stats.md`](stats.md) để biết chi tiết quá trình làm sạch dữ liệu và tối ưu hóa database.

## 💻 Trường Hợp Sử Dụng (Use Cases)

- 📖 **Từ điển Ngoại tuyến** – Xây dựng app tra từ không cần internet.
- 🎓 **Công cụ Học tiếng Anh** – App Flashcard, Spaced Repetition (SRS), bài tập trắc nghiệm.
- 🤖 **Xử lý ngôn ngữ tự nhiên (NLP) & AI** – Dữ liệu huấn luyện mô hình, dịch thuật, đánh giá model.
- 👨‍💻 **Tích hợp phần mềm** – Plugin cho text editor, extension trình duyệt, script tự động.

## 📚 Nguồn Dữ Liệu & Ghi Công

Dự án được xây dựng dựa trên bản gốc của **[Từ điển MinhQND](https://github.com/minhqnd/dictionary)** (CC BY-SA 4.0), kèm theo các nâng cấp mạnh mẽ:

- Bổ sung và nâng cấp các câu ví dụ thân thiện với người học (độ bao phủ 100%, nâng cấp 18,636 ví dụ từ dạng mảnh/cụm từ thành câu hoàn chỉnh chứa chính xác từ mục từ).
- Chuẩn hóa và thêm phiên âm IPA.
- Sử dụng **[OVDP](https://sourceforge.net/projects/ovdp/)** để sửa đổi hơn 15,000 mục từ tiếng Anh bị lỗi.
- Bổ sung hơn 1,350 thành ngữ (idioms) và hơn 3000 cụm từ tiếng Anh thông dụng với định nghĩa và ví dụ tự nhiên, kèm phiên âm chuẩn.
- Dọn dẹp dữ liệu: loại bỏ nhiều từ không hợp lệ và các định nghĩa không còn sử dụng và liên quan. Chuẩn hóa và điền đầy đủ tất cả các phiên âm IPA tiếng Anh bị thiếu.

**Nguồn tham khảo gốc:** Từ điển MinhQND, Wiktionary, vntk/dictionary, Từ điển Tiếng Việt Hồ Ngọc Đức, WikDict.
Xem [`ATTRIBUTION.md`](ATTRIBUTION.md) để đọc đầy đủ các giấy phép liên quan.

## 🚀 Tải Xuống

Chỉ cần tải xuống [tệp cơ sở dữ liệu `dictionary_en_vi.db`](dictionary_en_vi.db) trong repo.

```bash
# Cài đặt sqlite3 nếu máy bạn chưa có
# macOS: brew install sqlite
# Ubuntu/Debian: sudo apt-get install sqlite3
# Windows: Tải từ https://www.sqlite.org/download.html

sqlite3 dictionary_en_vi.db
```

## 🛠️ Ví Dụ Sử Dụng (Truy vấn SQL)

<details>
<summary><b>1. Tra Cứu Từ Cơ Bản</b></summary>

```sql
-- Lấy tất cả định nghĩa của một từ
SELECT d.definition, d.pos, d.sub_pos, wd.example
FROM words w
JOIN word_definitions wd ON w.id = wd.word_id
JOIN definitions d ON wd.definition_id = d.id
WHERE w.word = 'hello'
ORDER BY d.pos;
```

</details>

<details>
<summary><b>2. Tra Cứu Kèm Phát Âm IPA và Ví Dụ</b></summary>

```sql
-- Lấy từ cùng với phiên âm IPA (Anh-Anh, Anh-Mỹ) và câu ví dụ
SELECT w.word, p.ipa, p.region, d.definition, d.pos, wd.example
FROM words w
LEFT JOIN pronunciations p ON w.id = p.word_id
JOIN word_definitions wd ON w.id = wd.word_id
JOIN definitions d ON wd.definition_id = d.id
WHERE w.word = 'run'
ORDER BY p.region, d.pos;
```

</details>

<details>
<summary><b>3. Tìm Kiếm Theo Tiền Tố (Autocomplete)</b></summary>

```sql
-- Tìm từ bắt đầu bằng 'un...'
SELECT DISTINCT w.word
FROM words w
WHERE w.word LIKE 'un%'
LIMIT 20;
```

</details>

<details>
<summary><b>4. Tìm Kiếm Trong Nội Dung Định Nghĩa</b></summary>

```sql
-- Tìm các từ có chứa từ khóa 'animal' trong định nghĩa
SELECT w.word, d.definition, d.pos
FROM words w
JOIN word_definitions wd ON w.id = wd.word_id
JOIN definitions d ON wd.definition_id = d.id
WHERE d.definition LIKE '%animal%'
LIMIT 10;
```

</details>

## ❓ Câu Hỏi Thường Gặp (FAQ)

- **Q: Tôi có thể dùng cho dự án thương mại không?**  
  A: Có, nhưng tuân thủ giấy phép CC BY-SA 4.0. Bạn phải ghi công (`ATTRIBUTION.md`) và phần dữ liệu phái sinh cũng phải mở mã nguồn tương tự.
- **Q: Format của database là gì?**  
  A: Định dạng SQLite 3 tiêu chuẩn, chạy được trên mọi thư viện hỗ trợ SQLite (như `sqlite3` trong Python, Node.js, hay Room trong Android).

## 📄 Giấy Phép & Tác Giả

Cơ sở dữ liệu và kho lưu trữ này được cấp phép dưới **Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)**. Chi tiết [tại đây](https://creativecommons.org/licenses/by-sa/4.0/).

**Tác giả**: [Skypedia](mailto:skypediacode@gmail.com)

**📊 [Xem Thống Kê](stats.md) | 📄 [Xem Database Schema](schema.sql)**
