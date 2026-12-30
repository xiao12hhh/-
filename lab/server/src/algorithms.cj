package dsdemo
import std.convert.*

class Lab {
    let a = Array<Int64>(11, {_ => 0})
    var n: Int64 = 0
    var kind = ""
    var frames = ""
    var seq: Int64 = 0
    var cap: Int64 = 10
    var compares: Int64 = 0
    var swaps: Int64 = 0
    var ranges = ""
    var pivot: Int64 = -1
    var heapSize: Int64 = 0
    var bucket: Int64 = -1
    var key: Int64 = 0

    func step(site: String, op: String, caption: String, i: Int64, j: Int64): Unit {
        if (op == "compare") { compares++ }
        var items = ""
        for (k in 0..n) {
            if (k > 0) { items += "," }
            items += a[k].toString()
        }
        let data = "{\"kind\":\"${kind}\",\"a\":[${items}],\"i\":${i},\"j\":${j},\"cap\":${cap}," +
            "\"compares\":${compares},\"swaps\":${swaps},\"ranges\":[${ranges}]," +
            "\"pivot\":${pivot},\"heapSize\":${heapSize},\"bucket\":${bucket},\"key\":${key}}"
        if (seq > 0) { frames += "," }
        seq++
        frames += "{\"seq\":${seq},\"source\":${algorithmsSource.at(site)},\"op\":\"${op}\",\"caption\":\"${caption}\",\"data\":${data}}"
    }

    func run(raw: String): String {
        let args = raw.split(";")
        if (args.size != 4) { return "请求参数不完整" }
        let action = args[0]
        if (action == "insert" || action == "delete" || action == "dinsert" || action == "ddelete") {
            return Trace().run(raw)
        }
        let value = Int64.tryParse(args[2]) ?? 1000
        if (action.contains("_")) { return advanced(args, value) }
        if (value < -999 || value > 999) { return "请输入 -999 到 999 的整数" }
        if (args[3].size > 0) {
            for (s in args[3].split(",")) {
                let v = Int64.tryParse(s) ?? 1000
                if (n == 10 || v < -999 || v > 999) { return "最多输入 10 个整数，范围 -999 到 999" }
                a[n] = v
                n++
            }
        }
        if (action == "quick" || action == "heap") {
            kind = action
            if (n == 0) { return "请至少输入一个待排序的整数" }
            if (kind == "quick") {
                step("begin", "visit", "从整个数组开始，每轮取区间首项为基准", -1, -1)
                quick(0, n - 1) // @begin
            } else {
                heap()
            }
            step("finish", "complete", "升序排列完成，共比较 ${compares} 次，交换 ${swaps} 次", -1, -1)
        } else if (action == "put" || action == "find" || action == "erase") {
            kind = "hash"
            cap = 5 // @buckets
            let input = Array<Int64>(n, {i => a[i]})
            n = 0
            step("buckets", "visit", "从 5 个桶开始，按输入顺序建立哈希集合", -1, -1)
            for (v in input) { hashOp("put", v) }
            let note = hashOp(action, value) // @hashResult
            step("hashResult", "complete", note, -1, -1)
        } else if (action == "push" || action == "pop" || action == "drain") {
            kind = "stack"
            if (action == "drain" && n > 0) {
                while (n > 0) { ends(false, false, value) }
            } else {
                ends(false, action == "push", value)
            }
            step("finish", "complete", "栈中剩余 ${n} 个元素，右侧为栈顶", -1, -1)
        } else if (action == "frontIn" || action == "backIn" || action == "frontOut" || action == "backOut" || action == "alternate") {
            kind = "deque"
            if (action == "alternate") {
                ends(true, true, value)
                ends(false, false, value)
                ends(false, true, value)
                ends(true, false, value)
            } else {
                ends(action == "frontIn" || action == "frontOut", action == "frontIn" || action == "backIn", value)
            }
            step("finish", "complete", "双端队列操作完成，当前长度 ${n}", -1, -1)
        } else { return "未知操作" }
        return "[" + frames + "]" // @finish
    }

    func ends(front: Bool, adding: Bool, value: Int64): Unit {
        let stack = kind == "stack"
        let side = if (stack) { "栈顶" } else if (front) { "队首" } else { "队尾" }
        let name = if (stack) { "栈" } else { "队列" }
        let idx = if (front && n > 0) { 0 } else { n - 1 } // @endIndex
        step("endIndex", "visit", "检查${side}，当前长度 ${n} / ${cap}", idx, -1)
        if (adding) {
            if (n == cap) { // @full
                step("full", "visit", "${name}已满，拒绝写入，原数据保持不变", idx, -1)
                return
            }
            let p = if (front) { 0 } else { n } // @position
            step("position", "visit", "准备在${side}放入 ${value}", p, -1)
            var k = n
            while (k > p) {
                a[k] = a[k - 1]
                k--
            }
            a[p] = value // @write
            n++
            let op = if (stack) { "push" } else { "enqueue" }
            step("write", op, "${side}写入 ${value}，长度增加到 ${n}", p, -1)
        } else {
            if (n == 0) { // @empty
                step("empty", "visit", "${name}为空，无法取出元素", -1, -1)
                return
            }
            let v = a[idx] // @read
            step("read", "visit", "读取${side}的 ${v}", idx, -1)
            for (k in (idx + 1)..n) { a[k - 1] = a[k] }
            n-- // @remove
            let op = if (stack) { "pop" } else { "dequeue" }
            let p = if (front && n > 0) { 0 } else { n - 1 }
            step("remove", op, "从${side}取出 ${v}，长度减为 ${n}", p, -1)
        }
    }

    // Bucket heads and next links index the compact insertion-order array.
    let heads = Array<Int64>(11, {_ => -1})
    let links = Array<Int64>(11, {_ => -1})
    func address(v: Int64): Int64 { return (v % cap + cap) % cap }

    func reindex(): Unit {
        for (b in 0..cap) { heads[b] = -1 }
        var i = n
        while (i > 0) {
            i--
            let b = address(a[i])
            links[i] = heads[b]
            heads[b] = i
        }
    }

    func hashOp(action: String, v: Int64): String {
        key = v
        bucket = address(v) // @address
        step("address", "visit", "h(${v}) = ${v} mod ${cap} = ${bucket}，定位桶", -1, -1)
        var k = heads[bucket]
        var tail: Int64 = -1
        while (k >= 0) {
            step("equals", "compare", "比较桶 ${bucket} 中的 ${a[k]} 与 ${v}", k, -1)
            if (a[k] == v) { // @equals
                if (action == "erase") {
                    for (p in (k + 1)..n) { a[p - 1] = a[p] }
                    n--
                    reindex() // @unlink
                    step("unlink", "unlink", "断开键 ${v}，同桶其余结点保持原顺序", -1, -1)
                    return "已删除键 ${v}"
                }
                if (action == "find") { return "桶 ${bucket} 中找到键 ${v}" }
                step("duplicate", "visit", "键 ${v} 已存在，跳过重复插入", k, -1)
                return "键 ${v} 已存在" // @duplicate
            }
            tail = k
            k = links[k]
        }
        if (action != "put") { return "桶 ${bucket} 中未找到键 ${v}" }
        if (n + 1 > cap) { // @grow
            step("grow", "visit", "继续插入将使装填因子超过 1，准备扩容", -1, -1)
            cap = 11
            reindex() // @rehash
            bucket = address(v)
            step("rehash", "set", "桶数从 5 增至 11，已有键全部按新模数重新分桶", -1, -1)
            tail = heads[bucket]
            while (tail >= 0 && links[tail] >= 0) { tail = links[tail] }
        }
        if (tail < 0) { heads[bucket] = n } else { links[tail] = n } // @append
        links[n] = -1
        a[n] = v
        n++
        step("append", "link", "将 ${v} 追加到桶 ${bucket} 的链尾", n - 1, -1)
        return "已插入键 ${v}，共 ${n} 个不同键"
    }

    func exchange(i: Int64, j: Int64): Unit {
        let temp = a[i]
        a[i] = a[j]
        a[j] = temp
        swaps++
    }

    func quick(lo: Int64, hi: Int64): Unit {
        if (lo >= hi) { return }
        let outer = ranges
        if (ranges.size > 0) { ranges += "," }
        ranges += "[${lo},${hi}]"
        pivot = lo
        let v = a[lo] // @pivot
        var i = lo
        var j = hi
        step("pivot", "pickPivot", "区间 [${lo}, ${hi}]，选首项 ${v} 为基准", i, j)
        while (i < j) {
            while (i < j) {
                step("rightCheck", "compare", "从右找小于 ${v} 的数，检查 ${a[j]}", i, j)
                if (a[j] < v) { break } // @rightCheck
                j-- // @rightMove
                step("rightMove", "move", "右指针左移到 ${j}", i, j)
            }
            while (i < j) {
                step("leftCheck", "compare", "从左找大于 ${v} 的数，检查 ${a[i]}", i, j)
                if (a[i] > v) { break } // @leftCheck
                i++ // @leftMove
                step("leftMove", "move", "左指针右移到 ${i}", i, j)
            }
            if (i < j) {
                exchange(i, j) // @swap
                step("swap", "set", "交换下标 ${i} 和 ${j} 的元素", i, j)
            }
        }
        pivot = i
        if (lo != i) { exchange(lo, i) } // @place
        step("place", "place", "指针相遇，基准 ${v} 归位到下标 ${i}", i, i)
        quick(lo, i - 1)
        quick(i + 1, hi)
        ranges = outer
        pivot = -1
    }

    func sift(start: Int64): Unit {
        var parent = start
        while (2 * parent + 1 < heapSize) {
            var child = 2 * parent + 1
            if (child + 1 < heapSize) {
                step("larger", "compare", "比较左右孩子，选择较大的一个", child, child + 1)
                if (a[child + 1] > a[child]) { child++ } // @larger
            }
            step("parentCheck", "compare", "比较父结点 ${a[parent]} 与较大孩子 ${a[child]}", parent, child)
            if (a[parent] >= a[child]) { break } // @parentCheck
            exchange(parent, child) // @sink
            step("sink", "set", "父结点下沉到下标 ${child}", parent, child)
            parent = child
        }
    }

    func heap(): Unit {
        heapSize = n
        var k = n / 2 // @build
        step("build", "visit", "从最后一个非叶结点开始，自底向上建立大顶堆", -1, -1)
        while (k > 0) {
            k--
            step("subtree", "visit", "调整以 ${k} 为根的子树", k, -1)
            sift(k) // @subtree
        }
        while (heapSize > 1) {
            heapSize--
            exchange(0, heapSize) // @extract
            step("extract", "set", "堆顶最大值 ${a[heapSize]} 归入有序区，缩小堆", 0, heapSize)
            sift(0)
        }
        heapSize = 0
    }
}
