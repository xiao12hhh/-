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

## 三机协同巡检

`patrol/` 用 D3.js 7 展示机器狗实时位置、近期轨迹、A* 规划路径和循环巡检队列。与 [Campus-patrol](https://github.com/xiao12hhh/Campus-patrol/tree/c1b4c0ad8e704b7bf2a4d4d13911ce2b3c1117d9) 共用校园数据、AVL 分区算法、仿真引擎和 3D 页面。只在本机运行，无需上传模型。

1. 准备上述校园工程，按其说明安装 Python 依赖并构建前端，确认 dist/index.html 已生成。
2. 在本仓库根目录用 PowerShell 运行以下命令，将第一行替换为校园工程实际路径。

```powershell
$env:CAMPUS_ROOT = 'E:\Campus-patrol'
python patrol/serve.py
```

3. 打开 http://127.0.0.1:18748/course/ ，点击“开始巡检”。点右侧机器狗切换队列，滚轮缩放地图。右上角可打开同一仿真的 3D 校园。服务启动时清空随机行人并分区，初始为待命。SPOT-02 的首站在出生点，会先检测再出发。数据是仿真结果。进入 3D 页面修改任务后，队列会随之改变。
4. 可用已安装 Playwright 和 Edge 的环境运行 `node patrol/test.cjs`，测试会启动并暂停仿真。服务用 Ctrl+C 关闭。数据库保存在本地 patrol/course.sqlite3。

分区按站点横坐标排序，再按数量切分。分区站点不重复，但不同机器狗的实际路径可能交叉，未保证里程均衡。
