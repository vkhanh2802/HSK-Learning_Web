# Dữ liệu gốc

`hsk30.json` là danh sách từ **HSK 3.0 cấp 1–4** đang dùng (2000 mục: 300 / 200 / 500 / 1000 mục mới mỗi cấp), trích từ PDF
[HSK 考试大纲](https://hsk.cn-bj.ufileos.com/3.0/%E6%96%B0%E7%89%88HSK%E8%80%83%E8%AF%95%E5%A4%A7%E7%BA%B21219.pdf)
(中外语言交流合作中心, phát hành 2025-11, thực hiện 2026-07), trang PDF 80–132; `page` là trang PDF của mục đó.
Một chữ có thể có nhiều mục (多音字): `data/vocab/` chỉ giữ một mục, ở cấp thấp nhất. Bản quyền đề cương thuộc cơ quan phát hành.

Các file dưới đây là bản HSK 2.0 cũ, chỉ còn dùng để tra bộ thủ và nghĩa tiếng Anh.

`hsk1.json` … `hsk4.json` là danh sách từ HSK 2.0 (mỗi file chỉ chứa từ mới của cấp đó), tải nguyên bản từ
<https://github.com/drkameleon/complete-hsk-vocabulary> — thư mục `wordlists/exclusive/old/`, giấy phép MIT.
Không sửa tay các file này; mọi bổ sung (pinyin chuẩn, nghĩa Việt, ví dụ) nằm trong `data/vocab/`.

`hsk2012-l2.tsv` … `hsk2012-l4.tsv` là danh sách **chính thức HSK 2012** cấp 2–4 (file `HSK Official With Definitions 2012 L2–L4.txt`
trong <https://github.com/glxxyz/hskhsk.com>, thư mục `data/lists/`, giấy phép MIT). Mỗi dòng: giản thể, phồn thể, pinyin số,
pinyin có dấu, nghĩa tiếng Anh (cách nhau bằng tab). 
