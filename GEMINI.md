# Quy ước làm việc cho `tools/lunaris-sync`

1. **Tuân thủ quy chuẩn parse:** Mỗi khi parse hoặc cập nhật dữ liệu nhân vật, vũ khí, thánh di vật từ Lunaris (kể cả dữ liệu `unreleased`), luôn đọc và tuân thủ tuyệt đối [tools/lunaris-sync/src/prompts/kit-parser.md](tools/lunaris-sync/src/prompts/kit-parser.md).
2. **Danh sách tạm bỏ qua:** Tạm bỏ qua các entry của Băng Thần (`Tsaritsa` / `Cryo Archon` / `冰之女皇`) và `Danica`.
3. **Kiểm duyệt & biên dịch tự động:** Sau khi xuất file JSON vào `tools/lunaris-sync/data/parsed-kits/`, luôn tự động chạy `tools/lunaris-sync/src/validate-kits.ts` (kiểm tra 3 lớp: schema, numeric parity, regex cross-check) và `tools/lunaris-sync/src/compile-kits.ts` để xuất công thức ra thư mục tạm `tools/lunaris-sync/data/generated-formulas/`.
4. **Bảo vệ mã nguồn production:** Tuyệt đối không tự ý ghi đè vào `libs/gi/formula/src/data/` nếu chưa có xác nhận rõ ràng từ người dùng.
