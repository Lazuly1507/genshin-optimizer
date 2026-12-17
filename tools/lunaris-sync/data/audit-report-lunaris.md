# Báo cáo audit Lunaris — beta/unreleased

**Trạng thái:** Bản nháp để duyệt, chưa sửa công thức production\
**Nguồn:** Lunaris API, Unreleased bật — beta `7.3.50` (upcoming `7.4`) đối chiếu live `7.3.0`\
**Thời điểm refresh:** `2026-12-17T05:57:07.853Z` (UTC)

## Kết quả tổng hợp

| Loại | Mới trong beta | Đã có nhưng detail đổi | Ghi chú |
|---|---:|---:|---|
| Nhân vật | 2 | 11 | Bao gồm thay đổi kỹ năng, thiên phú và cung mệnh; 10 nhân vật cũ có thêm `passives.p4` liên quan Accord/Grand Accord. |
| Vũ khí | 2 | 1 | Sync report ban đầu bỏ sót vũ khí đổi detail nhưng không đổi list; đã bù bằng diff detail toàn bộ 262 vũ khí. |
| Thánh di vật | 0 | 1 | Bộ 15050 đổi mô tả 4 món; list không đổi nhưng detail có cập nhật. |
| **Tổng** | **4** | **13** | **17 entity có delta** sau khi bù detail vũ khí. |

Roster nguồn: 143 character ID, 262 weapon ID, 68 artifact set. Báo cáo sync chính thức ghi 4 mới, 12 sửa, 457 không đổi; diff detail vũ khí toàn roster tìm thêm `Torrents of Spring` (ID 12517), nên tổng delta thực tế là 17 thay vì 16. Không có entity bị xóa trong roster.

Theo `GEMINI.md`, đã loại Danica (ID `10000147`) khỏi phạm vi audit; Tsaritsa/Cryo Archon không có trong roster phiên bản này. Character ID `10000134` có entry “Traveler” nhưng thiếu cả detail EN lẫn CHS theo domain roster report, nên không thể audit nội dung kỹ năng của entry đó.

## Entity có cập nhật

### Nhân vật

| ID — nhân vật | Detail đổi ở Lunaris beta | Đối chiếu với công thức cũ trong `libs/gi/formula` |
|---|---|---|
| `10000026` — Xiao | P1/P2; thêm P4; C1/C2/C4/C6 | Có `char/Xiao.ts`; chưa có logic cho P4/Accord và các phần mới trong cung mệnh. |
| `10000030` — Zhongli | Thêm P4; C1/C2/C4/C6 | Có `char/Zhongli.ts`; chưa có logic cho Accord P4 và các hiệu ứng mới ở C1/C2/C4/C6. `p4*` trong file hiện tại là nhánh thiên phú A4 cũ, không phải `passives.p4` mới. |
| `10000036` — Chongyun | Thêm P4; C6 | Có `char/Chongyun.ts`; chưa có logic cho phối hợp đòn đánh/Accord mới ở P4 hoặc phần mới của C6. |
| `10000037` — Ganyu | Burst/P2; thêm P4; C1/C2/C4/C6 | Có `char/Ganyu.ts`; chưa thấy logic cho P4/Accord và các điều kiện/hiệu ứng mới trong burst, P2, cung mệnh. |
| `10000042` — Keqing | Đánh thường/P2; thêm P4; C1/C2/C4/C6 | Có `char/Keqing.ts`; chưa thấy logic cho P4/Accord và các bổ sung trong P2/cung mệnh. |
| `10000046` — Hu Tao | Burst/P1/P2; thêm P4; C1/C2/C4/C6 | Có `char/HuTao.ts`; chưa thấy logic cho P4/Accord và các phần mới của kỹ năng/cung mệnh. |
| `10000048` — Yanfei | Thêm P4; C6 | Có `char/Yanfei.ts`; chưa thấy logic cho P4/Accord và phần bổ sung C6. |
| `10000060` — Yelan | Đánh thường/P2; thêm P4; C1/C2/C4/C6 | Có `char/Yelan.ts`; chưa thấy logic cho P4/Accord và các điều kiện/hiệu ứng mới của cung mệnh. |
| `10000063` — Shenhe | P2; thêm P4; C1/C2/C4/C6 | Có `char/Shenhe.ts`; chưa thấy logic cho P4/Accord và các thay đổi mới của quill/cung mệnh. |
| `10000093` — Xianyun | P1/P2; thêm P4; C1/C2/C4/C6 | Có `char/Xianyun.ts`; chưa thấy logic cho P4/Accord và các phần mới trong P1/P2/cung mệnh. |
| `10000149` — Anastasya | Burst description, hyperlink metadata và sửa tên trong quote; không thấy path `params` thay đổi | Không có `char/Anastasya.ts`; chưa có formula sheet để đối chiếu. |
| `10000142` — Pingmo | Entity mới, 49 hệ số được trích từ beta | Không có `char/Pingmo.ts`; chưa có formula cũ. |
| `10000144` — Qingping | Entity mới, 39 hệ số được trích từ beta | Không có `char/Qingping.ts`; chưa có formula cũ. |

Trong 10 formula file của nhân vật cũ, logic hiện có vẫn tham chiếu các tham số/talent cũ qua `allStats.char.skillParam`; kiểm tra source không thấy nhánh `Accord`/`Enlightenment` tương ứng với các P4 mới. Vì vậy không nên coi formula cũ là đã mô hình hóa các cơ chế beta này. Bản audit này là đối chiếu source/diff tĩnh, chưa chạy calculator oracle cho từng hit.

### Vũ khí

| ID — tên hiển thị từ Lunaris | Beta delta | Đối chiếu formula |
|---|---|---|
| `12517` — Torrents of Spring | Detail EN đổi câu R1–R5 (điều kiện “gains Attendant’s Measure” được tách thành câu sau); thông số số học không đổi. CHS detail không đổi. Bị bỏ sót bởi sync vì list entry không đổi. | Không tìm thấy formula file `TorrentsOfSpring.ts` hoặc tham chiếu ID trong `libs/gi/formula`; không có công thức cũ tại chỗ để so sánh. |
| `13518` — “Weapon: Polearm” (tên thật không được Lunaris API cung cấp) | Vũ khí beta mới; ATK 674, CRIT Rate 22.1%. Passive có ATK buff khi dùng E/Q, hoàn 2 Energy và Elemental DMG Bonus từ hit đánh thường/trọng kích/tấn công khi đáp; Liyue mở rộng buff sang nhân vật gần đó. | Không có formula file/ID trong formula source; nội dung passive chưa được mô hình hóa ở đó. |
| `13519` — “Weapon: Polearm” (tên thật không được Lunaris API cung cấp) | Vũ khí beta mới; ATK 476, CRIT DMG 110.3%. Passive tăng HP; tạo khiên kích hoạt Geo Contract, tăng DMG theo Max HP, có giới hạn và tăng thêm nếu người trang bị thuộc Liyue. | Không có formula file/ID trong formula source; nội dung passive chưa được mô hình hóa ở đó. |

### Thánh di vật

| ID — bộ | Beta delta | Đối chiếu formula |
|---|---|---|
| `15050` — Empyrean Sojourn (遥天奉翠华引) | 4 món giữ +25% DMG E/Q cho người trang bị; thêm +30% All Elemental DMG Bonus trong 10 giây cho đồng đội Enlightened ở gần khi E/Q của người trang bị trúng địch (kể cả khi off-field). | `artifact/EmpyreanSojourn.ts` đã có 25% self E/Q và nhánh beta +30% all-element cho `target.common.enlightened`, có `addOnce`. Khớp loại buff, trị số và recipient; trigger/duration 10 giây hiện là manual toggle `set4Beta` (mặc định tắt), không được mô phỏng tự động theo hit/timer. Cần người duyệt lưu ý đây là overlay thủ công. |

## Kiểm tra song ngữ và ngoại lệ upstream

- So sánh CHS beta/live cho cả 3 roster phát hiện 19 detail khác nhau, gồm các entity ở bảng trên và các khác biệt locale-only. Không có thêm vũ khí đổi detail trong CHS ngoài hai vũ khí beta mới.
- Jean (`10000003`) có các key `const7`–`const12` trong beta; đây là dữ liệu cung mệnh ngoài phạm vi hợp lệ, bị bỏ qua và đã có cảnh báo upstream trong sync report.
- Hai Traveler Cryo (`10000005_CRYO`, `10000007_CRYO`) chỉ khác `hyperlinks`; không thấy khác biệt description/params từ diff CHS.
- Có 80 cảnh báo phân loại trong sync report, gồm câu chưa được template nhận dạng và ZH/EN conflict. Theo quy ước, không tự đoán các loại hiệu ứng đó; cần review thủ công trước khi đưa vào formula. Xem danh sách từng quote ở `sync-report.md`.
- Domain roster report ghi 2.538 unresolved descriptions. Đây là bằng chứng roster/detail đã được thu thập, không phải bằng chứng toàn bộ cơ chế đã được parse/model hóa.

## Phương pháp và giới hạn

1. Refresh trực tiếp Lunaris với `--snapshot --domain-report --refresh`; source xác nhận `7.3.50` vs `7.3.0`, sync errors = 0.
2. Diff đầy đủ detail EN của 262 vũ khí, không chỉ list: phát hiện 1 detail hiện hữu thay đổi và 2 vũ khí mới. Diff CHS beta/live cho 143 character IDs, 262 weapon IDs, 68 artifact IDs; các beta payload đã có trong cache được tái sử dụng.
3. Đọc file formula liên quan, kiểm tra coverage/nhánh điều kiện hiện có; không sửa `libs/gi/formula/src/data/` và không chạy calculator test.
4. Không xuất JSON mới vào `parsed-kits/`, nên không chạy `validate-kits.ts`/`compile-kits.ts` (đây là gate sau bước xuất JSON theo GEMINI.md).

Các dữ liệu sync được cập nhật tại `beta-overlay.json`, `sync-report.md`, `domain-roster-report.json` và raw snapshots dưới `snapshots/7.3.50/`. Báo cáo này chỉ đề xuất các điểm cần review; chưa áp dụng thay đổi formula.
