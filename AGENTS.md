# Quy ước làm việc cho `tools/lunaris-sync`

1. **Tuân thủ quy chuẩn parse:** Mỗi khi parse hoặc cập nhật dữ liệu nhân vật, vũ khí, thánh di vật từ Lunaris (kể cả dữ liệu `unreleased`), luôn đọc và tuân thủ tuyệt đối [tools/lunaris-sync/src/prompts/kit-parser.md](tools/lunaris-sync/src/prompts/kit-parser.md).
2. **Danh sách tạm bỏ qua:** Tạm bỏ qua các entry của Băng Thần (`Tsaritsa` / `Cryo Archon` / `冰之女皇`) và `Danica`.
3. **Kiểm duyệt & biên dịch tự động:** Sau khi xuất file JSON vào `tools/lunaris-sync/data/parsed-kits/`, luôn tự động chạy `tools/lunaris-sync/src/validate-kits.ts` (kiểm tra 3 lớp: schema, numeric parity, regex cross-check) và `tools/lunaris-sync/src/compile-kits.ts` để xuất công thức ra thư mục tạm `tools/lunaris-sync/data/generated-formulas/`.
4. **Bảo vệ mã nguồn production:** Tuyệt đối không tự ý ghi đè vào `libs/gi/formula/src/data/` nếu chưa có xác nhận rõ ràng từ người dùng.
## Quy ước tích hợp `libs/gi/formula` (Beta `7.3.50`)

1. **Đơn vị & bảng hệ số:** `percent(x)` không tự chia 100 (`25%` = `percent(0.25)`); `talentSubscript` nhận mảng 15 hệ số thập phân (Lv.1–15).
2. **Accord / Grand Accord:** Tái sử dụng `accordActive` và `grandAccordBase` trong `libs/gi/formula/src/data/char/util.ts`; mọi Read node trên `team.common.*` phải dùng `.sum`.
3. **`ownBuff` / `customDmg` (`dst: null`):** Không nhân `destIsActive` (chỉ giữ node có `destIsActive` cho `teamBuff` live).
4. **Conditional & `addOnce`:** List conditional trong `conditionalEntries` truyền **index số** (`1`, `2`, ...), không truyền chuỗi; `addOnce(key, ...)` truyền sheet key nhân vật và gộp 1 lần gọi (`.map({ a: 1, b: 1 })`) nếu nhiều variant cấp chung 1 giá trị vào cùng `(key, bucket)`.
5. **Quy ước dấu:** `preRes` shred mang dấu **âm** (`-0.4`), `defRed_` mang dấu **dương** (`0.3`).
6. **Nguồn & bảo toàn live:** Tra numeric ID trong `tools/lunaris-sync/data/snapshots/7.3.50/en/charlist.json`, luôn đối chiếu cả `en/char/<id>.json` lẫn `chs/char/<id>.json`; gắn `// BETA ASSUMPTION:` chỗ có giả định; giữ 100% logic live và line ending gốc.
7. **Lệnh & debug trên Windows:** Chạy PowerShell tách riêng từng lệnh (không nối `;`). Chạy test lẻ bằng `cmd /c "set NX_SOCKET_DIR=C:\Users\lazul\.nx-sock& npx nx test gi-formula --testFile=<file> --output-style=static"`. Khi Pando ra `0`/`NaN`, dùng `calc.toDebug().compute(...)` bắt đúng node lỗi rồi xóa sạch log tạm.