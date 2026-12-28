# 数据结构课程设计

个人实践记录。当前包含仓颉画板的橡皮擦扩展，以及 Qt 和仓颉 HTTP 环境自检。

## 画板扩展

基于课程讲义《第 2 节 画板 仓颉版》2.2–2.5 节的标准画板实现第 2.7 节扩展。仓库仅包含扩展部分，需自备课程标准版源码和配套 CUI、SDL。压缩包里的起始验证窗口不能直接应用补丁。

在 Windows PowerShell 中进入标准版工程根目录，将第一行路径改为本仓库的实际路径。建议先在副本上操作。

```powershell
$addon = 'E:\ds-course\paintboard'
git apply --ignore-space-change --check "$addon\eraser.patch"
if ($LASTEXITCODE -ne 0) { throw '请检查标准版源码是否匹配' }
git apply --ignore-space-change "$addon\eraser.patch"
Copy-Item "$addon\*.cj" src
cjpm build
```

画板已用仓颉 1.0.5 测试。确保运行库与编译器匹配。运行程序时传入 `--check-eraser` 可执行逻辑测试，退出码 0 表示通过。也可以在左侧选择橡皮擦，拖过两条笔迹，再点一次撤销，检查两笔是否同时恢复。图片和文本应保留。

## 环境自检

- `env-check/main.cpp` 使用 Qt 6 Widgets 和 WebSockets。用 CMake 构建后运行 `check.exe -platform offscreen` 验证离屏绘制。
- `env-check/httpcheck` 使用仓颉 1.2.1 和 stdx 1.2.1.1。将 stdx 的 dynamic 目录放到 env-check/stdx 下，将 dynamic/stdx 加入 PATH，在 httpcheck 目录运行 `cjpm run`。访问 http://127.0.0.1:18746/check 应返回 `DS HTTP OK`。
