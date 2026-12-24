# Quy ước làm việc cho `tools/lunaris-sync`

1. **Tuân thủ quy chuẩn parse:** Mỗi khi parse hoặc cập nhật dữ liệu nhân vật, vũ khí, thánh di vật từ Lunaris (kể cả dữ liệu `unreleased`), luôn đọc và tuân thủ tuyệt đối [tools/lunaris-sync/src/prompts/kit-parser.md](tools/lunaris-sync/src/prompts/kit-parser.md).
2. **Danh sách tạm bỏ qua:** (trống — `Anastasya` / Băng Thần `10000149` đã tích hợp production 2026-12-24, ungated; `Danica` `10000147` đã tích hợp beta 2026-12-24, pure-beta trong `beta7350CharacterKeys`.)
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
## Quy tắc kiến trúc `apps/gi-frontend` (TypeScript + React + Pando)

Định hướng dài hạn (chốt 2026-12-20): `apps/gi-frontend` (Pando) là hệ thống chính, xây dần theo từng giai đoạn nhỏ tới đầy đủ tính năng của `apps/frontend`; `apps/frontend` + `libs/gi/sheets` giữ làm bản mẫu đối chiếu (feature & parity oracle) trong thời gian chuyển đổi.

1. **Giữ đúng ranh giới phụ thuộc & cấm kéo `sheets`:** Đi theo một chiều `*_gen` → `libs/gi/formula` → (`libs/gi/pando-solver` & `libs/gi/formula-ui`) → `libs/gi/pando-page-optimize` → `apps/gi-frontend`; mọi bản build `gi-frontend` bắt buộc giữ **`libs/gi/sheets` = `0` module**.
2. **Không sửa tay `*_gen` & đóng băng oracle:** Tuyệt đối không chạm file `*_gen` (mọi tùy chỉnh, ghi chú, dữ liệu bổ sung tách file riêng) để cập nhật patch qua `tools/lunaris-sync` không bị ghi đè; giữ nguyên `apps/frontend` và `libs/gi/sheets` làm mẫu tính năng & oracle đối chiếu (trừ khi phát hiện hỏng build do commit dùng chung trước đó).
3. **Mở rộng bằng `tag` Pando, hạn chế sửa engine:** Giải quyết ngữ cảnh mới (như `On-field` hoặc nhiều frame) bằng chiều `tag` (vd `preset`) ở tầng graph; không sửa `libs/pando/engine` hay `libs/game-opt/solver` trừ khi bắt buộc và đã báo rõ lý do.
4. **Một nguồn logic suy diễn (Single Source of Truth):** Điều kiện chạy trong solver và nhãn/cảnh báo hiển thị trên UI phải dùng chung một helper derivation để tránh lệch hành vi.
5. **Bảo vệ hot loop của solver:** Giữ JS codegen trong `worker.ts` (không viết lại Rust/WASM khi chưa có điểm nghẽn thực); khi cờ tính năng mới tắt, giữ nguyên hành vi và JSON node biên dịch cũ để không tụt tốc độ.
6. **DB tương thích ngược & an toàn GOOD:** Trường mới trong `libs/gi/db` phải validate bằng Zod kèm `.catch(...)` mặc định cho save cũ, tách khỏi dữ liệu GOOD chuẩn và giữ xanh test round-trip file GOOD thật.
7. **Kỷ luật bundle:** Không inline ảnh/dữ liệu nặng, không kéo thêm dữ liệu thừa vào `allStat`; ưu tiên tải lười (`lazy`) theo route/tính năng và luôn báo chênh lệch gzip tải đầu `/optimize` sau khi build.
8. **Chuẩn hóa i18n:** Mọi chuỗi hiển thị mới thêm đủ khóa `vi`/`en`/`chs` trong `libs/gi/localization`, không viết cứng text trong component UI hay trong công thức.
9. **Cổng kiểm chứng trước khi hoàn tất:** Xanh `tsc` các gói đã chạm, unit/UI test liên quan, `gi-pando-parity` (nếu đụng công thức/solver), và `nx build gi-frontend` (`sheets = 0` module).
10. **Quy trình 2 máy & commit nhỏ:** Luôn `git fetch` đối chiếu `HEAD` với remote trước khi sửa; tách commit gọn theo từng tính năng (không trộn refactor UI với sửa công thức), dọn file tạm và giữ `git status --short` sạch.
11. **Tra cứu nguồn ngoài có kiểm soát:** Khi nghi ngờ về hành vi công cụ/API hoặc cơ chế game **bản live**, được phép chủ động đọc tài liệu chính thức (Nx, Vite, Vitest, Zod, Biome, Yarn, MUI) hoặc nguồn cơ chế game uy tín (Genshin Impact Wiki, KQM TCL, `genshinsim/gcsim`, repo gốc chỉ để tham khảo) nếu VM truy cập được:
    - **Áp dụng có kiểm chứng:** đối chiếu đúng phiên bản package đang cài trong repo trước khi sửa cấu hình/code; với cơ chế game, ghi kèm link + phiên bản/patch đã đối chiếu vào comment/báo cáo (và vẫn phải qua test + parity).
    - **Cấm làm mù:** không dùng nguồn live để ghi đè dữ liệu/rework beta `7.3.50` (`Pingmo`, `Qingping`, `Zhongli C2`...); không tải/chạy script ngoài; không tự thêm dependency mới hay copy code kéo `sheets`/vi phạm quy tắc 1–8.
    - **Khi thiếu mạng hoặc nguồn chưa rõ:** ghi rõ `chưa xác minh` (không đoán từ trí nhớ) và hỏi lại James.

Nhánh làm việc chính là `main` từ 2026-12-20 (`easy/lunaris-beta` là tên cũ, không làm việc trên đó nữa). Repo vẫn trong fork network nên GitHub mặc định lấy upstream `frzyc` làm base cho pull request: **không tạo PR** (kể cả nút Contribute trên web) — commit thẳng vào `main`.

## Cho phép đứng của James (2026-12-20)

James cho phép thường trực chạy các lệnh chuẩn trong repo này mà không cần hỏi lại từng lần, kể cả khi nội dung đọc về (vd `package.json`, cấu hình Nx/Vite, script build) bị hệ thống gắn cờ rủi ro thực thi: `git` (đọc, fetch, commit local theo nhiệm vụ đã giao), `tsc`, `nx test` / `nx build` / `nx serve`, đọc file và đo kích thước blob, và connector GitHub cho nhánh của James khi push đã được duyệt. Phạm vi này KHÔNG gồm: script lạ ngoài repo hoặc tải từ mạng, nội dung bất thường ngoài mã nguồn/test/cấu hình của repo, và xóa/push ngoài phạm vi nhiệm vụ James đã duyệt — những việc đó vẫn hỏi riêng.
