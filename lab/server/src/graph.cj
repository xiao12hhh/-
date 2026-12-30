package dsdemo
import std.convert.*

let infCost: Int64 = 1000000
func costText(v: Int64): String { if (v == infCost) { "∞" } else { v.toString() } }

class GraphDemo {
    let r: Replay
    let kind: String
    var n: Int64 = 0
    let w = Array<Int64>(64, {_ => infCost})
    let chosen = nums(64)
    let state = nums(8)
    let a = nums(8)
    let b = nums(8)
    let q = nums(8)
    var first: Int64 = 0
    var last: Int64 = 0
    let dist = nums(64)
    let hop = nums(64)
    var middle: Int64 = 0
    var total: Int64 = 0
    var output = ""
    init(name: String) {
        kind = name
        r = Replay(name, graphCode)
        r.directed = name != "prim" && name != "kruskal"
    }
    func run(raw: String, start: Int64): String {
        let parts = raw.split(",")
        if (parts.size == 0) { return "请输入图" }
        n = Int64.tryParse(parts[0]) ?? 0
        if (n < 1 || n > 7) { return "顶点数为 1 至 7" }
        for (i in 1..parts.size) {
            let e = parts[i].split("-")
            if (e.size != 3) { return "每条边格式为 起点-终点-权重" }
            let u = Int64.tryParse(e[0]) ?? 0
            let v = Int64.tryParse(e[1]) ?? 0
            let weight = Int64.tryParse(e[2]) ?? -1
            if (u < 1 || u > n || v < 1 || v > n || u == v || weight < 0 || weight > 99) {
                return "端点须不同且在 1 到顶点数之间，权重 0 至 99"
            }
            if (w[u*8+v] != infCost) { return "请勿重复输入同一条边" }
            w[u*8+v] = weight
            if (!r.directed) { w[v*8+u] = weight }
        }
        if (kind == "topo" || kind == "critical") {
            dag()
        } else if (kind == "floyd") {
            floyd()
        } else if (kind == "kruskal") {
            kruskal()
        } else {
            if (start < 1 || start > n) { return "起点超出范围" }
            if (kind == "dfs" || kind == "bfs") {
                for (k in 0..n) {
                    let u = (start - 1 + k) % n + 1
                    if (state[u] == 0) {
                        if (kind == "dfs") { dfs(u) } else { bfs(u) }
                    }
                }
                r.result = "访问顺序  " + output
            } else if (kind == "prim" || kind == "dijkstra") {
                greedy(start)
            } else { return "未知图算法" }
        }
        step("done", "complete", r.result, 0, 0)
        return r.finish() // @done
    }

    func step(site: String, op: String, msg: String, x: Int64, y: Int64): Unit {
        r.clear()
        for (u in 1..(n+1)) {
            var tone = if (state[u] == 2) { "done" } else if (state[u] == 1) { "open" } else { "" }
            if (kind == "bfs" && state[u] > 0) { tone = "level${a[u]}" }
            if (kind == "kruskal") { tone = "level${rootOf(u)}" }
            if (kind == "floyd" && u == middle) { tone = "open" }
            r.point(u, u.toString(), 0, 0, tone, "")
            for (v in 1..(n+1)) {
                let p = u*8+v
                if (w[p] == infCost || (!r.directed && u > v)) { continue }
                var style = if (chosen[p] > 0 || (!r.directed && chosen[v*8+u] > 0)) { "done" } else { "" }
                if ((u == x && v == y) || (!r.directed && v == x && u == y) ||
                    (kind == "floyd" && y > 0 && ((u == x && v == middle) || (u == middle && v == y)))) {
                    style = "active"
                }
                r.edge(u, v, w[p], style)
            }
        }
        if (kind == "floyd") {
            r.row("行 → 列    距离 / 下一跳    k = ${middle}")
            var header = "     "
            for (j in 1..(n+1)) { header += "  ${j}   " }
            r.row(header)
            for (i in 1..(n+1)) {
                var row = "${i}  | "
                for (j in 1..(n+1)) {
                    let p = i*8+j
                    let h = if (hop[p] == 0) { "-" } else { hop[p].toString() }
                    let cell = costText(dist[p]) + "/" + h
                    row += "      "[0..(6 - cell.replace("∞","x").size)] + cell
                }
                r.row(row)
            }
        } else if (kind == "dfs" || kind == "bfs") {
            var pending = ""
            for (i in first..last) { pending = words(pending, q[i]) }
            r.row(if (kind == "dfs") { "递归栈  ·  右侧为栈顶" } else { "等待队列  ·  左侧为队首" })
            r.row("[  " + pending + "  ]")
            r.row("访问顺序")
            r.row(output)
            if (kind == "bfs") {
                var levels = ""
                for (i in 1..(n+1)) { if (state[i] != 0) { levels += "${i}:${a[i]}  " } }
                r.row("顶点 : 层号")
                r.row(levels)
            }
        } else {
            var title = "顶点    入度    最早 ve"
            if (kind == "prim") { title = "顶点    lowcost    adjvex" }
            if (kind == "dijkstra") { title = "顶点    距离       前驱" }
            if (kind == "kruskal") { title = "顶点    集合代表" }
            if (kind == "critical" && middle > 0) { title = "顶点    最迟 vl    最早 ve" }
            if (kind == "topo") { title = "顶点    入度" }
            r.row(title)
            for (u in 1..(n+1)) {
                let col = if (kind == "kruskal") { rootOf(u) } else { a[u] }
                let cell = costText(col)
                let pad = "           "[0..(11 - cell.replace("∞","x").size)]
                let other = if (kind == "kruskal" || kind == "topo") { "" } else { b[u].toString() }
                r.row(" ${u}      " + cell + pad + other)
            }
            if (kind == "topo" || kind == "critical") {
                var pending = ""
                for (i in first..last) { pending = words(pending, q[i]) }
                r.row("零入度队列   " + pending)
            } else if (!r.directed) { r.row("总权重   ${total}") }
        }
        if (op != "complete") { r.result = if (output == "") { msg } else { output } }
        r.emit(site, op, msg, if (y == 0) { x } else { y })
    }

    func dfs(u: Int64): Unit {
        q[last] = u // @push
        last++
        state[u] = 1
        step("push","push","顶点 ${u} 入栈",u,0)
        output = words(output,u) // @dfs
        step("dfs","visit","访问顶点 ${u}",u,0)
        for (v in 1..(n+1)) {
            if (w[u*8+v] < infCost && state[v] == 0) {
                chosen[u*8+v] = 1
                dfs(v)
                chosen[u*8+v] = 0
            }
        }
        state[u] = 2
        last-- // @pop
        step("pop","pop","${u} 的邻接点均已访问，出栈回溯",u,0)
    }

    func enqueue(v: Int64): Unit {
        q[last] = v // @queue
        last++
        state[v] = 1
        step("queue","enqueue","顶点 ${v} 加入队尾",v,0)
    }
    func bfs(start: Int64): Unit {
        enqueue(start)
        while (first < last) {
            let u = q[first] // @take
            first++
            step("take","dequeue","取出队首 ${u}",u,0)
            state[u] = 2
            output = words(output,u) // @bfs
            step("bfs","visit","访问第 ${a[u]} 层顶点 ${u}",u,0)
            for (v in 1..(n+1)) {
                if (w[u*8+v] < infCost && state[v] == 0) {
                    chosen[u*8+v] = 1
                    a[v] = a[u]+1
                    enqueue(v)
                }
            }
        }
    }
    func dag(): Unit {
        for (u in 1..(n+1)) {
            for (v in 1..(n+1)) {
                if (w[u*8+v] < infCost) { a[v]++ } // @degree
            }
        }
        step("degree","set","统计各顶点入度",0,0)
        for (i in 1..(n+1)) { if (a[i] == 0) { enqueue(i) } }
        while (first < last) {
            let u = q[first]
            first++
            state[u] = 2
            output = words(output,u) // @topo
            total = longer(total,b[u])
            step("topo","dequeue","输出零入度顶点 ${u}",u,0)
            for (v in 1..(n+1)) {
                let p = u*8+v
                if (w[p] == infCost) { continue }
                if (kind == "critical") {
                    b[v] = longer(b[v], b[u]+w[p]) // @early
                    step("early","relax","正推最早发生时间 ve[${v}] = ${b[v]}",u,v)
                }
                a[v]-- // @decrease
                step("decrease","set","移除 ${u} → ${v}，入度减一",u,v)
                if (a[v] == 0) { enqueue(v) }
            }
        }
        if (last != n) {
            r.result = "检测到环，无法完成拓扑排序" // @cycle
            step("cycle","visit",r.result,0,0)
            return
        }
        r.result = "拓扑序  " + output
        if (kind == "topo") { return }
        middle = 1
        for (u in 1..(n+1)) { a[u] = total }
        var k = n
        while (k > 0) {
            k--
            let u = q[k]
            for (v in 1..(n+1)) {
                let p = u*8+v
                if (w[p] == infCost) { continue }
                if (a[u] > a[v]-w[p]) { a[u] = a[v]-w[p] } // @late
                step("late","relax","逆推最迟发生时间 vl[${u}] = ${a[u]}",u,v)
            }
        }
        output = ""
        for (u in 1..(n+1)) {
            for (v in 1..(n+1)) {
                let p = u*8+v
                if (w[p] < infCost && b[u]+w[p] == a[v]) {
                    chosen[p] = 1 // @critical
                    output += "${u}→${v}  "
                    step("critical","select","时差为零，选中关键活动 ${u} → ${v}",u,v)
                }
            }
        }
        r.result = "工期 ${total} · 关键活动  " + output
    }
    func greedy(start: Int64): Unit {
        for (i in 1..(n+1)) { a[i] = infCost }
        a[start] = 0 // @start
        step("start","visit","从 ${start} 开始，其他代价设为无穷大",start,0)
        for (_ in 0..n) {
            var u: Int64 = 0
            a[0] = infCost
            for (j in 1..(n+1)) {
                if (state[j] == 0 && a[j] < a[u]) { u = j } // @minimum
            }
            if (u == 0) {
                if (kind == "prim") { r.result = "图不连通，无法生成全图最小生成树"; return }
                break
            }
            state[u] = 2
            if (b[u] > 0) { chosen[b[u]*8+u] = 1 }
            total += a[u]
            step("minimum","select","确定当前代价最小的顶点 ${u}，代价 ${a[u]}",b[u],u)
            for (v in 1..(n+1)) {
                let weight = w[u*8+v]
                let candidate = if (kind == "prim") { weight } else { a[u]+weight }
                if (state[v] == 0 && candidate < a[v]) {
                    a[v] = candidate // @relax
                    b[v] = u
                    step("relax","relax","经 ${u} 更新顶点 ${v}，代价 ${candidate}",u,v)
                }
            }
        }
        if (kind == "prim") { r.result = "最小生成树总权重 ${total}" }
        else {
            r.result = "从 ${start} 出发的距离"
            for (i in 1..(n+1)) { r.result += "  " + costText(a[i]) }
        }
    }
    func rootOf(u: Int64): Int64 {
        var k = u
        while (a[k] != k) { k = a[k] }
        return k
    }
    func kruskal(): Unit {
        let order = nums(64)
        var count: Int64 = 0
        for (u in 1..(n+1)) {
            a[u] = u
            for (v in (u+1)..(n+1)) {
                let p = u*8+v
                if (w[p] == infCost) { continue }
                var j = count
                while (j > 0 && w[order[j-1]] > w[p]) {
                    order[j] = order[j-1]
                    j--
                }
                order[j] = p // @sort
                count++
            }
        }
        step("sort","visit","按权值升序排列 ${count} 条边",0,0)
        var used: Int64 = 0
        for (i in 0..count) {
            let p = order[i]
            let u = p/8
            let v = p%8
            let left = rootOf(u)
            let right = rootOf(v)
            step("check","compare","依次检查 ${u} — ${v}，权重 ${w[p]}",u,v)
            if (left == right) { // @check
                step("check","compare","同属集合 ${left}，舍弃成环边",u,v)
                continue
            }
            a[right] = left // @union
            chosen[p] = 1
            used++
            total += w[p]
            step("union","select","合并集合 ${left} 与 ${right}",u,v)
            if (used == n-1) { break }
        }
        r.result = if (used == n-1) { "最小生成树总权重 ${total}" } else { "图不连通，最小森林权重 ${total}" }
    }
    func floyd(): Unit {
        for (i in 1..(n+1)) {
            for (j in 1..(n+1)) {
                let p = i*8+j
                dist[p] = if (i == j) { 0 } else { w[p] }
                if (dist[p] < infCost) { hop[p] = j }
            }
        }
        for (k in 1..(n+1)) {
            middle = k // @via
            step("via","visit","允许经过中间顶点 ${k}",k,0)
            for (i in 1..(n+1)) {
                for (j in 1..(n+1)) {
                    let p = i*8+j
                    let candidate = dist[i*8+k]+dist[k*8+j]
                    if (candidate < dist[p]) {
                        dist[p] = candidate // @shorten
                        hop[p] = hop[i*8+k]
                        for (t in 0..64) { chosen[t] = 0 }
                        // Rows after i have not yet been relaxed through k.
                        var h = i
                        for (target in [k,j]) {
                            for (_ in 0..n) {
                                if (h == target) { break }
                                let next = hop[h*8+target]
                                chosen[h*8+next] = 1
                                h = next
                            }
                        }
                        step("shorten","relax","${i} 经 ${k} 到 ${j}，距离缩短为 ${candidate}",i,j)
                    }
                }
            }
            for (t in 0..64) { chosen[t] = 0 }
        }
        middle = 0
        r.result = "全源最短路完成 · ∞ 表示不可达，斜线后为下一跳"
    }
}
