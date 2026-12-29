package dsdemo
import std.collection.ArrayList
import std.convert.*

// 静态链表：0 表示空指针，结点编号与元素值无关。
class Cell {
    let value: Int64
    var next: Int64 = 0
    var prev: Int64 = 0
    var live = true
    init(v: Int64) { value = v }
}

class Trace {
    let cells = ArrayList<Cell>()
    var head: Int64 = 0
    var tail: Int64 = 0
    var doubly = false
    var seq: Int64 = 0
    var frames = ""
    init() { cells.add(Cell(0)) }

    func link(id: Int64, target: Int64): Unit {
        if (id == 0) { head = target } else { cells[id].next = target }
    }

    func step(site: String, op: String, caption: String, focus: Int64, detached: Int64): Unit {
        var nodes = ""
        for (i in 1..cells.size) {
            let n = cells[i]
            if (!n.live) { continue }
            if (nodes.size > 0) { nodes += "," }
            nodes += "{\"id\":${i},\"value\":${n.value},\"next\":${n.next},\"prev\":${n.prev}}"
        }
        if (seq > 0) { frames += "," }
        seq += 1
        let kind = if (doubly) { "double" } else { "single" }
        let data = "{\"kind\":\"${kind}\",\"head\":${head},\"tail\":${tail},\"nodes\":[${nodes}],\"focus\":${focus},\"detached\":${detached}}"
        frames += "{\"seq\":${seq},\"source\":${listSource.at(site)},\"op\":\"${op}\",\"caption\":\"${caption}\",\"data\":${data}}"
    }

    func run(raw: String): String {
        let args = raw.split(";")
        doubly = args[0] == "dinsert" || args[0] == "ddelete"
        let insert = args[0] == "insert" || args[0] == "dinsert"
        if (args[3].size > 0) {
            for (part in args[3].split(",")) {
                let v = Int64.tryParse(part) ?? 1000
                if (v < -999 || v > 999 || cells.size > 10) { return "请输入最多 10 个整数，范围为 -999 到 999" }
                link(cells.size - 1, cells.size)
                cells.add(Cell(v))
                if (doubly) {
                    cells[cells.size - 1].prev = tail
                    tail = cells.size - 1
                }
            }
        }
        let pos = Int64.tryParse(args[1]) ?? 0
        let v = Int64.tryParse(args[2]) ?? 1000
        if (pos < 1 || pos > cells.size || (!insert && pos == cells.size)) { return "操作位置越界，位置从 1 开始" }
        if (insert && (v < -999 || v > 999)) { return "插入值须为 -999 到 999 的整数" }
        step("head", "visit", "从头指针开始定位第 ${pos} 个位置", 0, 0)
        var prev: Int64 = 0
        var cur = head // @head
        for (i in 1..pos) {
            prev = cur
            cur = cells[cur].next // @advance
            step("advance", "visit", "访问第 ${i} 个结点，值为 ${cells[prev].value}", prev, 0)
        }
        let field = if (prev == 0) { "head" } else { "#${prev}.next" }
        if (insert) {
            let id = cells.size
            cells.add(Cell(v)) // @create
            step("create", "set", "创建结点 #${id}，写入 ${v}，暂未接入链表", id, id)
            cells[id].next = cur // @next
            let target = if (cur == 0) { "NULL" } else { "#${cur}" }
            step("next", "link", "① 新结点.next → ${target}，原链保持不变", id, id)
            if (doubly) {
                cells[id].prev = prev // @prev
                step("prev", "link", "② 写入新结点的前驱，编号 0 表示空指针", id, id)
            }
            link(prev, id) // @forward
            step("forward", "link", "${field} → #${id}，新结点接入正向链", prev, 0)
            if (doubly) {
                if (cur == 0) { tail = id } else { cells[cur].prev = id } // @backward
                step("backward", "link", "更新后继的前驱或尾指针，反向链已接通", id, 0)
            }
        } else {
            let right = cells[cur].next // @selectNode
            step("selectNode", "select", "选中待删除结点 #${cur}，保留它的后继", cur, 0)
            link(prev, right) // @bypass
            step("bypass", "unlink", "${field} 跳过 #${cur}，接续原后继", prev, cur)
            if (doubly) {
                if (right == 0) { tail = prev } else { cells[right].prev = prev } // @repair
                step("repair", "unlink", "反向链跳过 #${cur}，随后释放该结点", right, cur)
            }
            cells[cur].live = false
        }
        if (doubly) {
            var back = tail
            while (back != 0) {
                step("reverse", "visit", "从尾部逆向核对 #${back}，值为 ${cells[back].value}", back, 0)
                back = cells[back].prev // @reverse
            }
        }
        step("done", "complete", "操作完成，沿 head 检查结点顺序", -1, 0)
        return "[" + frames + "]" // @done
    }
}
