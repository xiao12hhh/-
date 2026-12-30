# 数据结构课程设计

个人实践记录。包含20 种算法的网页与 Qt 可视化、校园巡检、仓颉画板的橡皮擦扩展，以及 Qt 和仓颉 HTTP 环境自检。

## 综合实验网页

按下方「三机协同巡检」与「20 项算法实验」的说明启动两个本地服务，打开 [综合实验网页](http://127.0.0.1:18748/course/#lab)。请使用 127.0.0.1，两个页面按本机地址和端口核对消息来源。

顶栏可切换「算法可视化」与「机器狗巡检」。巡检页同时显示 3D 校园和实时地图，点击左下角小窗交换主副视图。切离算法页会暂停播放并保留当前帧，返回后可以继续。巡检与 3D 校园共享仿真，切换页面时仿真继续运行，需停止时点击「暂停全部」。刷新网页会重置客户端视图。

在已安装 Playwright 和 Edge 的环境运行 `node patrol/workspace-test.cjs`，可检查切换、回退、进度保留与窄屏导航。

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

3. 打开 [机器狗巡检](http://127.0.0.1:18748/course/#patrol)，点击“开始巡检”。默认跟随 SPOT-02，点击编队卡片切换机器狗。右下角切换跟随、第一视角和全景。右上角可回正镜头、切换光照、进入沉浸模式或另开完整校园。按 Esc 退出沉浸模式。点击左下角小窗放大地图后可滚轮缩放。服务启动时清空随机行人并分区，初始为待命。SPOT-02 的首站在出生点，会先检测再出发。数据是仿真结果。进入完整校园修改任务后，队列会随之改变。

### 表 2-2 巡检应用演示

以下入口位于巡检网页，共用 Python 仿真服务。基础算法实验仍由仓颉服务向 Web 和 Qt 提供逐帧数据。

| 入口 | 演示方法与预期结果 |
| --- | --- |
| 双向日志 | 启动后选 SPOT-02，在出发点和网球场之间前后翻阅。游标沿前驱、后继移动，地图标出记录位置。 |
| 返航栈 | 让 SPOT-01 行走数秒再点原路返航。每次成功退一步才弹栈，受阻等待，低电量时优先返充。栈清空后待命。 |
| 任务调度 | 先追加常规任务，再模拟火情或冲突。双端队列将紧急任务插至队首并立即出发，到站检测后恢复原顺序。 |
| 空间树 | 通过左孩子右兄弟二叉树逐级选区域、建筑、楼层、房间并追加。室内层级为示例，导航只到建筑附近室外可行位置。 |
| 行人避碰 | 生成行人并开始巡检。AVL 按横坐标筛选，再计算行人与下一步线段的距离。命中时使旧路径失效，交给栅格规划器重算。 |
| 充电网络 | 自动回放、单步或拖动滑条查看 Kruskal 选边。橙线和站名标出最新连接。17 个点连成 16 条边，直线总长约 1814.6 米，按场景单位乘 10 估算，未考虑施工绕行。 |
| A* 与堆 | 选两站比较距离与综合代价，观察最小堆入堆、出堆、峰值和哈希判重。比较只做预览，“替换队列并出发”会更改所选机器狗任务。 |
| 历史索引 | 查询左闭右开时间区间，选填站点，查看 SQLite B 树索引执行计划。未到站时允许为空。 |

双向日志、队列和返航栈随仿真服务重启重置。到站历史保存在本机 `patrol/course.sqlite3`。返航栈保留完整轨迹，地图最多显示最近 500 步。

设置好 `CAMPUS_ROOT` 后运行 `python patrol/test_ops.py`，在临时库验证抢占恢复、重复到站、双向访问、障碍等待、原路返回、AVL 和 Prim 交叉校验。浏览器回归需另开终端，设置 `COURSE_PORT=18752`、`COURSE_DB` 为全新测试库路径后运行 `python patrol/serve.py`。安装 Playwright 和 Edge，设置 `LAB_SHOTS` 为已有截图目录，运行 `node patrol/ops-test.cjs`。此脚本会改变测试仿真队列。
4. 可用已安装 Playwright 和 Edge 的环境运行 `node patrol/test.cjs`，测试会启动并暂停仿真。服务用 Ctrl+C 关闭。数据库保存在本地 patrol/course.sqlite3。

分区按站点横坐标排序，再按数量切分。分区站点不重复，但不同机器狗的实际路径可能交叉，未保证里程均衡。

## 20 项算法实验 · 仓颉、D3.js 和 Qt

网页与 Qt 共用「线性结构与哈希」「排序算法」「树结构」「图算法」四组目录。中间看算法演示，右侧对照仓颉源码，底部拖动进度条定位步骤。取消「同步源码」可放大画布，重新勾选会回到当前步骤。手机上横向滑动顶部目录选算法，点击「放大」查看局部，再点「适应宽度」返回全图。

两个客户端提供 20 项算法、39 种操作。编号 01–07 是单链表、双向链表、栈、双端队列、哈希表、快速排序和堆排序。08–12 是树，13–20 是图。切换算法会载入示例，修改输入后点击「生成步骤」。支持单步回退、播放、调速和导出事件 JSON。参见[验收练习](lab/验收练习.md)。

勾选「同步源码」后，右侧显示当前步骤对应的仓颉语句、文件名和行号。窄屏网页会把代码移到图示下方。播放、回退和拖动进度条会更新高亮。每一帧对应一个算法事件，可能涵盖多条语句。面板隐藏空行、定位标记和记录事件的调用，保留源文件原始行号。例如默认快速排序第 27 帧左指针右移，对应 `i++`。

服务启动时从工作目录的 `server/src/` 下的 list、algorithms、tree、multi、graph 五个仓颉文件 读取源码。修改时保持语句旁的 `// @名称` 与 `step` 第一个参数一致，重新编译并重启服务。每帧的 `source.rows` 保存行号和原文，`source.active` 是高亮行在片段中的下标，从 0 开始。

栈、双端队列、哈希表和两种排序在 `lab/server/src/algorithms.cj` 中实现。栈和双端队列容量为 10。哈希表按集合处理键，用链地址法处理冲突。快速排序选区间首项为基准，堆排序使用大顶堆。数组下标从 0 开始。

`lab/server/src/list.cj` 用静态链表演示插入和删除，编号 0 表示 NULL。每步序列化一份独立快照，两个客户端分别向同一个仓颉服务请求步骤，播放进度相互独立。初始链表最多 10 个整数，元素范围 -999 至 999，位置从 1 开始。

树演示在 `tree.cj` 与 `multi.cj`。初始数据最多 10 个不重复的整数。普通二叉树按层序创建，位置从 1 开始，父位置 p 的左右孩子分别为 2p、2p+1。其他树按输入顺序插入。B 树为四阶，满页在下降前分裂。红黑树省略黑色空叶。树图下的 # 表示结点编号，AVL 树显示平衡因子。

图演示在 `graph.cj`。例如 `4,1-2-3,1-3-1,3-2-1,2-4-2` 表示 4 个顶点和 4 条边，第一条从 1 到 2、权重 3。允许 1–7 个顶点、0–99 的整数权重，不能输入自环或重复边。Prim、Kruskal 采用无向图，其余采用有向图。遍历从指定顶点开始，之后继续访问未访问的顶点。Floyd 每格斜线前后是距离和下一跳，∞ 表示不可达。

### 在 Windows 上复现

使用英文路径。将 lab/server 复制到工作目录下的 server，将 lab/web 复制到工作目录下的 web，并将 patrol/ui/d3.min.js 拷贝到该 web 文件夹。使用仓颉 1.2.1、stdx 1.2.1.1，调整 server/cjpm.toml 中 path-option 指向 dynamic/stdx，将该目录和仓颉运行库放入 PATH。下列命令从工作目录执行。

```powershell
Push-Location server
cjpm build
Pop-Location
.\server\target\release\bin\main.exe
```

访问 http://127.0.0.1:18750/ 。在另一个已配置 Qt 6、MSVC 和 CMake 的终端从仓库根目录运行以下命令，将 Qt 的 bin 目录加入 PATH。

```powershell
cmake -S lab/desktop -B build
cmake --build build --config Release
.\build\Release\ListLab.exe
```

使用 Visual Studio 生成器时程序在 Release 目录。NMake 单配置生成器直接输出到 build。

### 检查方法

在 12、24 中间插入 18。第 4 帧中 #1 和 #3 均指向 #2，从 head 还不能访问 18。第 5 帧中 #1 改为指向 #3。回退一步，应恢复第 4 帧。可在网页导出事件 JSON。

服务启动后运行 `node lab/check.cjs` 检验原有算法，`node lab/advanced.cjs` 检验树的结构约束、图算法结果和源码定位。装有 Playwright 和 Edge 时，运行 `node lab/test.cjs` 检查单链表，再运行 `node lab/webtest.cjs` 检查全部 39 种网页操作。Qt 程序传入 `--verify` 在隐藏窗口检查，退出码 0 表示通过。

### 仓颉配置示例

在工作目录下新建 server/cjpm.toml，按实际位置调整 stdx 相对路径。以下示例假定 stdx 文件夹与 server 平级。

```toml
[package]
  cjc-version = "1.2.1"
  name = "dsdemo"
  version = "1.0.0"
  output-type = "executable"

[target.x86_64-w64-mingw32.bin-dependencies]
path-option = ["../stdx/dynamic/stdx"]
```
