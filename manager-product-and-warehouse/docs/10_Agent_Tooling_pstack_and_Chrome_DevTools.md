# 10. Agent Tooling: pstack + Chrome DevTools

Tài liệu này dành cho **Antigravity (agy)** và **Codex**. Đây chỉ là công cụ hỗ trợ làm việc, không thêm tính năng sản phẩm. Mọi quy tắc trong `AGENTS.md` (Scope Guard, TDD, không FK/CHECK, ranh giới thư mục) vẫn thắng khi xung đột với bất kỳ skill nào ở đây.

## 1. Đã cài gì, ở đâu

| Thành phần | Vị trí | Dùng chung cho |
|---|---|---|
| 18 skill pstack (chọn lọc) | `.agents/skills/` (project) | agy + Codex |
| 8 skill Chrome DevTools | `.agents/skills/` (project) | agy + Codex |
| MCP server `chrome-devtools` | `~/.gemini/antigravity/mcp_config.json` và `~/.codex/config.toml` | mỗi client một khai báo |
| CLI `chrome-devtools` | npm global (`chrome-devtools-mcp@1.16.0`) | terminal của cả hai |
| `skills-lock.json` | gốc repo | theo dõi version skill pstack |

MCP khởi chạy bằng: `node <npm-global>\chrome-devtools-mcp\out\Default\gen\src\bin\chrome-devtools-mcp.js --no-usage-statistics --isolated --workspace=d:\doan2026\DC-Post --workspace=<TEMP>`

- `--isolated`: mỗi phiên dùng profile Chrome tạm. Tránh tranh chấp khi agy và Codex chạy cùng lúc, và không lộ đăng nhập thật.
- `--workspace`: cho phép tool ghi file (screenshot, trace) vào repo và thư mục temp. Client không gửi "roots" nên mặc định chỉ ghi được vào temp.
- `--no-usage-statistics`: tắt gửi thống kê về Google.
- Khởi động lại agy và Codex sau khi cài để MCP được nạp.

## 2. pstack: dọn AI slop và kiểm chứng

### Cách gọi

Các skill pstack đặt `disable-model-invocation: true`, nên agent **không tự chạy**, bạn phải gọi tên.

- Antigravity: `/unslop`, `/blast-radius ...` (hoặc nói "dùng skill unslop").
- Codex: `$unslop`, `$blast-radius ...`.

### Skill đã cài

| Nhóm | Skill | Dùng khi |
|---|---|---|
| Dọn slop | `unslop` | Viết lại văn bản có "giọng AI" (README, PR description, commit message). Luật nhắm vào tiếng Anh, không áp mù quáng cho tài liệu tiếng Việt. |
| Dọn slop | `no-comments` | Xóa comment thừa trong diff. Chạy xong **bắt buộc đọc `git diff`**, giữ comment về luật nghiệp vụ và ràng buộc bên ngoài. |
| Dọn slop | `principle-subtract-before-you-add` | Trước khi thêm code: có xóa/đơn giản hóa được không? |
| Kiểm chứng | `blast-radius` | Diff nhỏ nhưng nghi ngờ phá chỗ khác. Phải chứng minh bằng chạy code thật. (Gọi kèm `arena`, `how`, `why`, `unslop`.) |
| Kiểm chứng | `interrogate` | Review đối kháng trước khi merge. Chỉ giữ finding đã được chạy chứng minh. |
| Kiểm chứng | `principle-prove-it-works` | Trước khi nói "xong": chạy artifact thật, không chỉ "compile được". |
| Kiểm chứng | `principle-test-behavior-not-implementation` | Khi viết/sửa test. |
| Kiểm chứng | `principle-fix-root-causes` | Khi sửa bug: truy về nguyên nhân gốc, không vá triệu chứng. |
| Kiểm chứng | `benchmark-checklist` | Trước khi báo số đo hiệu năng. |
| Kiểm chứng | `create-verification-skill`, `maintain-verification-skill` | Sinh và bảo trì skill `verify-<app>` điều khiển app như người dùng (kết hợp Chrome DevTools). |
| Quy trình | `show-me-your-work` | Việc dài/không giám sát: ghi log quyết định TSV để người duyệt kiểm tra. |
| Quy trình | `correct` | Sau khi bị sửa cùng một lỗi nhiều lần: biến lỗi đó thành lint/type/test. |
| Hỗ trợ | `how`, `why`, `bro` | Giải thích kiến trúc, lý do thiết kế, diễn đạt lại cho dễ hiểu. |
| Hỗ trợ | `arena` | Chạy N phương án song song rồi ghép phần tốt nhất. |
| Nguyên tắc | `principle-boundary-discipline` | Giữ ranh giới module/layer. |

**Cố ý không cài:** `poteto-mode` và `tdd` của pstack (xung đột với quy trình Superpowers TDD bắt buộc và với việc không tự lập kế hoạch), `architect`/`figure-it-out` (trùng với `docs/05..09`). Cần thêm: `npx skills add backnotprop/pstack -a codex -a antigravity --copy -y -s <tên>`.

### Vòng làm việc đề xuất (đặt pstack vào quy trình có sẵn)

1. **Superpowers TDD:** viết test fail trước, code tối thiểu, test pass.
2. `go test ./...` (và `npm test` cho frontend) xanh.
3. **Dọn:** `no-comments` trên diff, `principle-subtract-before-you-add` nếu thấy code phình. Đọc lại `git diff`.
4. **Soi rủi ro** (thay đổi chạm nhiều nơi: usecase, repository, migration): `blast-radius`. Trước merge: `interrogate`.
5. **Chứng minh thật** (UI/API): dùng Chrome DevTools ở mục 3, theo `principle-prove-it-works`.
6. **Superpowers `verification-before-completion`:** chạy lại `go test ./...`, xác nhận output mới rồi mới báo xong.
7. Tài liệu/PR/commit message: `unslop` (bản tiếng Anh).

Việc dài và không giám sát: thêm `show-me-your-work`. Lặp lại một lỗi: `correct`.

## 3. Chrome DevTools: điều khiển và debug Chrome thật

Có hai cách dùng, cùng bộ tool:

| | MCP (`chrome-devtools` trong tool list) | CLI (`chrome-devtools <tool> ...`) |
|---|---|---|
| Dùng khi | Agent tự gọi tool trong hội thoại | Chạy từ terminal, viết script, hoặc client không nạp MCP |
| Trình duyệt | Chrome riêng của MCP, khởi chạy khi tool đầu tiên cần | Daemon nền riêng, headless mặc định, giữ trạng thái giữa các lệnh |
| Dừng | Đóng theo phiên | `chrome-devtools stop` (bắt buộc khi xong) |

Hai bên là hai Chrome khác nhau, không chia sẻ trang đang mở.

### Quy tắc dùng tool (cả hai client)

- Thứ tự: `navigate_page` / `new_page` → `wait_for` → `take_snapshot` → `click`/`fill` → kiểm tra lại.
- `new_page` giữ trang `about:blank` ban đầu (pageId 1), trang mới là pageId 2. **Đọc danh sách `## Pages` trong output rồi truyền đúng `pageId`**. Dùng `list_pages` khi không chắc.
- Ưu tiên `take_snapshot` (văn bản, có `uid` để click). Chỉ `take_screenshot` khi cần xem giao diện.
- Output lớn (ảnh, trace, snapshot): dùng `filePath` và ghi vào thư mục được phép (repo hoặc temp). Không commit ảnh smoke test.
- Chỉ mở `localhost` và site công khai. **Không đăng nhập tài khoản thật**, không dán token/cookie: MCP lộ toàn bộ nội dung trình duyệt cho agent.
- Tool trong `docs/tool-reference` cần cờ riêng (`--categoryNetworkMocks`, `--categoryExtensions`) chưa bật. Chỉ bật khi thật sự cần.

### Công thức cho DC-Post

Địa chỉ: Docker frontend `http://localhost:3000` (Nginx proxy `/api/`, `/health` tới `api:8082`), hoặc Vite dev `http://localhost:5173` (proxy sang `localhost:8082`).

1. **Xác minh giao diện sau khi sửa frontend:** mở trang → `take_snapshot` → thao tác (tạo đơn, nhập kho...) → `list_console_messages` (không được có error) → `take_screenshot`.
2. **Đối chiếu API với `docs/04_API_Specification.md`:** sau thao tác, `list_network_requests` rồi `get_network_request` để xem method, status, body có khớp spec không (đặc biệt lỗi 4xx/5xx từ rule nghiệp vụ trong `internal/usecase/`).
3. **Debug lỗi runtime:** `list_console_messages` (stack trace có source map), `set_logpoints "src/file.tsx:42 'x', x"` thay vì sửa code để log.
4. **Hiệu năng:** `lighthouse_audit` hoặc `performance_start_trace` / `performance_stop_trace` / `performance_analyze_insight`. Skill `debug-optimize-lcp` hướng dẫn cải thiện LCP.
5. **Khả năng truy cập:** skill `a11y-debugging`.
6. **Responsive:** `resize_page` hoặc `emulate` (mobile, mạng chậm).
7. **Rò rỉ bộ nhớ:** skill `memory-leak-debugging` (heap snapshot).
8. **Lỗi kết nối MCP/Chrome:** skill `troubleshooting`.

Ví dụ CLI (PowerShell):

```powershell
chrome-devtools start --headless
chrome-devtools navigate_page 1 --url http://localhost:3000
chrome-devtools take_snapshot 1
chrome-devtools list_network_requests 1
chrome-devtools take_screenshot 1 --filePath "$env:TEMP\ui.png"
chrome-devtools stop
```

Lệnh hay dùng thêm: `--output-format=json` (cho script), `--rpc-timeout=5m` (lighthouse/heap snapshot nặng), `--sessionId=<uuid>` (cô lập khi chạy song song), `--idleTimeout=30m` trên `start` (tự đóng khi rảnh).

Skill Chrome DevTools không bị khóa gọi tay, agent tự dùng khi ngữ cảnh khớp (`chrome-devtools`, `chrome-devtools-cli`, `a11y-debugging`, `debug-optimize-lcp`, `memory-leak-debugging`, `cookie-debugging`, `inspect-in-devtools`, `troubleshooting`).

### Prompt mẫu

- "Mở http://localhost:3000, tạo một đơn hàng thử, rồi báo lỗi console và mọi request /api/ trả về 4xx hoặc 5xx."
- "Chạy lighthouse cho trang danh sách đơn hàng, đưa 3 vấn đề đáng sửa nhất."
- `/blast-radius thay đổi trạng thái đơn trong usecase` rồi xác minh bằng Chrome DevTools.

## 4. Cập nhật, gỡ, xử lý sự cố

**Cập nhật Chrome DevTools** (skill phải khớp version, nếu không có thể gọi tham số cũ):

```powershell
npm i chrome-devtools-mcp@latest -g
Copy-Item "$(npm root -g)\chrome-devtools-mcp\skills\*" .agents\skills\ -Recurse -Force
```

Đường dẫn entry trong hai file cấu hình MCP không đổi khi cập nhật bản vá. Nếu Node/npm prefix đổi, sửa lại đường dẫn.

**Cập nhật pstack:** `npx skills update` ở gốc repo (đọc `skills-lock.json`).

**Gỡ:** `codex mcp remove chrome-devtools`; xóa khối `chrome-devtools` trong `mcp_config.json`; `npm rm -g chrome-devtools-mcp`; `npx skills remove <tên>`.

| Triệu chứng | Cách xử lý |
|---|---|
| Tool không xuất hiện | Khởi động lại client. Codex: `codex mcp get chrome-devtools`. |
| CLI treo hoặc không kết nối | `chrome-devtools stop`, chạy lại. |
| "path restricted to temp" | Ghi file vào repo hoặc `%TEMP%` (đã có `--workspace`), hoặc kiểm tra cờ `--workspace`. |
| Chrome không tìm thấy | Thêm `--executablePath="C:\Program Files\Google\Chrome\Application\chrome.exe"`. |
| Timeout khi khởi động (Codex) | Tăng `startup_timeout_sec` trong `~/.codex/config.toml`. |

## 5. GitNexus: Code Knowledge Graph

Antigravity và Codex dùng chung index GitNexus của `DC-Post` trong `.gitnexus/`. Git bỏ qua thư mục này. Cả hai client khai báo MCP `gitnexus` qua stdio và gọi trực tiếp bản npm global `gitnexus@1.6.9` bằng Node.js.

```powershell
node "C:\Users\Admin\AppData\Roaming\npm\node_modules\gitnexus\dist\cli\index.js" mcp
```

Antigravity đọc `~/.gemini/antigravity/mcp_config.json`. Dùng `codex mcp get gitnexus` để kiểm tra đăng ký bên Codex. Mở phiên mới sau khi cập nhật cấu hình để client nạp MCP. Nếu có nhiều repo đã index, chọn `DC-Post` trong lời gọi MCP.

Chạy các lệnh CLI từ gốc repo.

| Tác vụ | Tool MCP | Lệnh CLI |
|---|---|---|
| Kiểm tra trạng thái và làm mới index sau thay đổi lớn | `list_repos` liệt kê repo đã index | `gitnexus status`, `gitnexus analyze` |
| Xem caller, callee và luồng của một symbol | `context` | `gitnexus context GetPublicTracking` |
| Đánh giá phạm vi ảnh hưởng trước khi sửa symbol | `impact` với `direction: "upstream"` | `gitnexus impact GetPublicTracking --direction upstream` |
| Tìm luồng theo khái niệm | `query` | `gitnexus query "public tracking"` |
| Đối chiếu diff với symbol và luồng trước khi commit | `detect_changes` | `gitnexus detect-changes --scope all` |
| Tìm đường đi giữa hai symbol | `trace` | `gitnexus trace <symbol-nguồn> <symbol-đích>` |
| Truy vấn graph bằng Cypher | `cypher` | `gitnexus cypher "<truy vấn Cypher>"` |

Khi nhiều symbol trùng tên, CLI `context` và `impact` nhận `--file` hoặc `--uid`. Với MCP, dùng `file_path` hoặc UID (`uid` cho `context`, `target_uid` cho `impact`). Ví dụ kiểm tra phương thức trong `ShipmentUsecase`.

```powershell
$trackingFile = 'manager-product-and-warehouse/internal/usecase/shipment_usecase.go'
gitnexus context GetPublicTracking --file $trackingFile
gitnexus impact GetPublicTracking --file $trackingFile --direction upstream
```

Bản Windows offline hiện thiếu extension FTS. Tìm kiếm từ khóa bằng `query` có thể trả về thiếu kết quả ở cả CLI lẫn MCP. Dùng `context` và `impact` khi biết tên symbol, `trace` để lần đường gọi, hoặc `cypher` để truy vấn trực tiếp graph. Các tool MCP tương ứng dùng được khi thiếu FTS.
