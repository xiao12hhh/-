package dsdemo
import std.collection.ArrayList

// Minimum degree 2: split full pages before descending, repair underflow after deletion.
class Page {
    let keys = nums(4)
    let kids = nums(5)
    var size: Int64 = 0
    func put(i: Int64, v: Int64, right: Int64): Unit {
        var k = size
        while (k > i) {
            keys[k] = keys[k-1]
            kids[k+1] = kids[k]
            k--
        }
        keys[i] = v // @put
        kids[i+1] = right
        size++
    }
    func drop(i: Int64): Unit {
        size-- // @drop
        for (j in i..size) {
            keys[j] = keys[j+1]
            kids[j+1] = kids[j+2]
        }
        kids[size+1] = 0
    }
}

class MultiTree {
    let r = Replay("btree",multiCode)
    let pages = Array<Page>(24,{_ => Page()})
    var root: Int64 = 1
    var count: Int64 = 1
    var leaves: Int64 = 0
    func layout(x: Int64, depth: Int64): Unit {
        let page = pages[x]
        let first = leaves
        if (page.kids[0] == 0) { leaves++ }
        else {
            for (i in 0..(page.size+1)) {
                let kid = page.kids[i]
                layout(kid,depth+1)
                r.edge(x,kid,0,"")
            }
        }
        var text = ""
        for (i in 0..page.size) { text = csv(text,page.keys[i].toString()) }
        if (text == "") { text = "∅" }
        r.point(x,text,first+leaves-1,depth,"","#${x}")
    }
    func step(site: String, op: String, msg: String, x: Int64): Unit {
        r.clear()
        leaves = 0
        if (pages[root].size != 0 || pages[root].kids[0] != 0) { layout(root,0) }
        r.cols = 2*leaves
        r.result = "四阶 B 树   ·   树高 ${r.levels}   ·   每页最多 3 键"
        r.emit(site,op,msg,x)
    }
    func splitPage(p: Int64, i: Int64): Unit {
        let id = pages[p].kids[i]
        let left = pages[id]
        let median = left.keys[1] // @middle
        step("middle","select","结点已满，选中间键 ${median}",id)
        count++
        let right = pages[count]
        right.size = 1
        right.keys[0] = left.keys[2]
        right.kids[0] = left.kids[2]
        right.kids[1] = left.kids[3]
        left.size = 1
        pages[p].put(i,median,count) // @split
        step("split","split","上提 ${median}，分成左右两页",p)
    }
    func locate(x: Int64, v: Int64): Int64 {
        let page = pages[x]
        var i: Int64 = 0
        while (i < page.size && page.keys[i] < v) { i++ } // @locate
        step("locate","compare","在 #${x} 中定位 ${v}，下标 ${i}",x)
        return i
    }
    func insert(v: Int64): Unit {
        if (pages[root].size == 3) {
            count++
            pages[count].kids[0] = root
            root = count
            splitPage(root,0)
        }
        var x = root
        while (pages[x].kids[0] != 0) {
            var i = locate(x,v)
            if (pages[pages[x].kids[i]].size == 3) {
                splitPage(x,i)
                if (v > pages[x].keys[i]) { i++ }
            }
            x = pages[x].kids[i]
        }
        pages[x].put(locate(x,v),v,0)
        step("put","link","向叶页写入 ${v}",x)
    }
    func repair(x: Int64, i: Int64): Unit {
        let p = pages[x]
        let id = p.kids[i]
        let empty = pages[id]
        if (i > 0 && pages[p.kids[i-1]].size > 1) {
            let left = pages[p.kids[i-1]]
            empty.put(0,p.keys[i-1],empty.kids[0])
            empty.kids[0] = left.kids[left.size]
            p.keys[i-1] = left.keys[left.size-1] // @borrowLeft
            left.size--
            step("borrowLeft","set","左兄弟借键，父分隔键下移",id)
        } else if (i < p.size && pages[p.kids[i+1]].size > 1) {
            let right = pages[p.kids[i+1]]
            empty.put(0,p.keys[i],right.kids[0])
            p.keys[i] = right.keys[0] // @borrowRight
            right.kids[0] = right.kids[1]
            right.drop(0)
            step("borrowRight","set","右兄弟借键，父分隔键下移",id)
        } else {
            let j = if (i > 0) { i-1 } else { i }
            let keep = p.kids[j]
            let left = pages[keep]
            let right = pages[p.kids[j+1]]
            left.put(left.size,p.keys[j],right.kids[0]) // @merge
            for (t in 0..right.size) { left.put(left.size,right.keys[t],right.kids[t+1]) }
            p.drop(j)
            step("merge","merge","下拉分隔键，合并相邻两页",keep)
        }
    }
    func erase(x: Int64, v: Int64): Unit {
        let p = pages[x]
        let i = locate(x,v)
        let found = i < p.size && p.keys[i] == v
        if (p.kids[0] == 0) {
            if (found) {
                p.drop(i)
                step("drop","unlink","移除叶键 ${v}，检查是否下溢",x)
            }
            return
        }
        let y = p.kids[i]
        var target = v
        if (found) {
            var page = pages[y]
            while (page.kids[0] != 0) { page = pages[page.kids[page.size]] }
            target = page.keys[page.size-1]
            p.keys[i] = target // @prior
            step("prior","set","用前驱 ${target} 替换内部键",x)
        }
        erase(y,target)
        if (pages[y].size == 0) { repair(x,i) }
    }
    func run(input: ArrayList<Int64>, action: String, v: Int64): String {
        for (item in input) { insert(item) }
        var msg = "建树完成"
        if (action == "add") {
            if (input.contains(v)) { return "关键字已存在" }
            insert(v)
            msg = "插入完成"
        } else if (action == "del") {
            erase(root,v)
            if (pages[root].size == 0 && pages[root].kids[0] != 0) {
                root = pages[root].kids[0] // @shrink
                step("shrink","set","空根收缩，树高减一",root)
            }
            msg = if (input.contains(v)) { "删除完成" } else { "未找到该键" }
        }
        step("done","complete",msg,root)
        return r.finish() // @done
    }
}
