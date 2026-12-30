package dsdemo
import std.collection.ArrayList

class TreeDemo {
    let kind: String
    let r: Replay
    let key = nums(12)
    let parent = nums(12)
    let child = nums(24)
    let red = nums(12)
    var root: Int64 = 0
    var count: Int64 = 0
    var order = ""
    var extra: Int64 = 0
    init(name: String) {
        kind = name
        r = Replay(name,treeCode)
    }
    func side(x: Int64): Int64 {
        if (child[parent[x]*2+1] == x) { 1 } else { 0 }
    }
    func setChild(p: Int64, d: Int64, x: Int64): Unit {
        if (p == 0) { root = x } else { child[p*2+d] = x }
        if (x > 0) { parent[x] = p }
    }
    func height(x: Int64): Int64 {
        if (x == 0) { return 0 }
        return 1+longer(height(child[x*2]),height(child[x*2+1]))
    }
    func balance(x: Int64): Int64 { height(child[2*x])-height(child[2*x+1]) }
    func layout(x: Int64, depth: Int64): Unit {
        if (x == 0) { return }
        layout(child[2*x],depth+1)
        let tone = if (kind != "rb") { "" } else if (red[x] == 1) { "red" } else { "black" }
        let note = if (kind == "avl") { "BF ${balance(x)}" } else { "#${x}" }
        r.point(x,key[x].toString(),r.cols,depth,tone,note)
        r.cols++
        for (d in 0..2) {
            let v = child[x*2+d]
            if (v > 0) { r.edge(x,v,0,"") }
        }
        layout(child[x*2+1],depth+1)
    }
    func step(site: String, op: String, caption: String, focus: Int64): Unit {
        r.clear()
        layout(root,0)
        if (extra != 0) { layout(extra,0) }
        r.result = if (order == "") { "结点数 ${r.cols}   ·   树高 ${r.levels}" } else { "中序   " + order }
        r.emit(site,op,caption,focus)
    }
    func inorder(x: Int64): Unit {
        if (x == 0) { return }
        inorder(child[2*x])
        order = words(order,key[x]) // @output
        step("output","visit","中序访问 ${key[x]}",x)
        inorder(child[2*x+1])
    }
    func run(input: ArrayList<Int64>, action: String, v: Int64, pos: Int64): String {
        if (kind != "binary" && kind != "bst" && kind != "avl" && kind != "rb") { return "未知树类型" }
        step("init","visit","从空树开始，依次接入初始结点",0)
        for (item in input) { // @init
            insert(item,count+1)
        }
        var message = "建树完成"
        if (action == "add") {
            if (input.contains(v)) { return "关键字已存在" }
            if (kind == "binary" && (pos <= count || pos > 2*count+1)) {
                return "层序位置已占用或父结点不存在，可选 ${count+1} 至 ${2*count+1}"
            }
            insert(v,pos)
            message = "插入完成"
        } else if (action == "del") {
            var x = root
            if (kind == "binary") {
                x = 0
                for (i in 1..(count+1)) {
                    step("scan","visit","层序查找 ${v}",i)
                    if (key[i] == v) { x = i; break } // @scan
                }
            } else {
                while (x != 0) {
                    step("search","compare","查找 ${v}，当前键 ${key[x]}",x)
                    if (key[x] == v) { break } // @search
                    x = child[x*2+(if (v > key[x]) { 1 } else { 0 })]
                }
            }
            if (x == 0) { message = "没有找到 ${v}" } else { erase(x); message = "已删除 ${v}" }
        } else if (action == "walk") {
            inorder(root)
            message = "中序遍历完成"
        }
        step("done","complete",message,root)
        return r.finish() // @done
    }
    func insert(v: Int64, pos: Int64): Unit {
        var p: Int64 = 0
        var d: Int64 = 0
        if (kind == "binary") {
            p = pos/2 // @parent
            d = pos%2
            if (p != 0) { step("parent","visit","定位父结点 #${p}，层序位置 ${pos}",p) }
        } else {
            var x = root
            while (x != 0) {
                p = x
                d = if (v < key[x]) { 0 } else { 1 } // @branch
                let dir = if (d == 0) { "左" } else { "右" }
                step("branch","compare","${v} 与 ${key[x]} 比较，向${dir}走",x)
                x = child[x*2+d]
            }
        }
        count++
        key[count] = v
        if (kind == "rb") { red[count] = 1 }
        setChild(p,d,count) // @attach
        step("attach","link","接入新结点 ${v}",count)
        if (kind == "avl") { rebalance(p) }
        if (kind == "rb") { fixInsert(count) }
    }
    func erase(id: Int64): Unit {
        var x = id
        if (child[x*2] != 0 && child[x*2+1] != 0) {
            var y = child[x*2+1]
            while (child[y*2] != 0) { y = child[y*2] } // @succ
            step("succ","select","双分支，找到中序后继 ${key[y]}",y)
            key[x] = key[y] // @copy
            step("copy","set","复制后继值，再摘除原后继",x)
            x = y
        }
        let p = parent[x]
        let d = side(x)
        let sub = longer(child[x*2],child[x*2+1])
        let msg = if (sub == 0) { "摘除叶结点" } else { "唯一子树接替原位置" }
        setChild(p,d,sub) // @cut
        step("cut","unlink",msg,p)
        if (kind == "avl") { rebalance(p) }
        if (kind == "rb" && red[x] == 0) { fixDelete(sub,p,d) }
    }
    // d is the side that rises: right child for a left rotation.
    func rotate(x: Int64, d: Int64): Int64 {
        let y = child[2*x+d]
        let p = parent[x]
        let old = side(x)
        let inner = child[2*y+1-d]
        let op = if (d == 1) { "rotateL" } else { "rotateR" }
        let name = if (d == 1) { "左旋" } else { "右旋" }
        child[2*y+1-d] = 0
        setChild(x,d,inner) // @transfer
        extra = y
        step("transfer",op,"${name} ① 转接中间子树，暂时分离 ${key[y]}",x)
        setChild(p,old,y) // @rise
        extra = x
        step("rise",op,"${name} ② ${key[y]} 上升接替原根",y)
        setChild(y,1-d,x) // @lower
        extra = 0
        step("lower",op,"${name} ③ 原根 ${key[x]} 下沉",x)
        return y
    }
    func rebalance(start: Int64): Unit {
        var x = start
        while (x != 0) {
            let bf = balance(x) // @bf
            step("bf","visit","向上检查 ${key[x]}，平衡因子 ${bf}",x)
            if (bf > 1 || bf < -1) {
                let d: Int64 = if (bf > 1) { 0 } else { 1 }
                let y = child[x*2+d]
                let zig = if (d == 0) { balance(y) < 0 } else { balance(y) > 0 } // @zig
                let typ = if (d == 0) { if (zig) { "LR" } else { "LL" } } else { if (zig) { "RL" } else { "RR" } }
                step("zig","select","${typ} 型失衡，准备旋转",x)
                if (zig) { rotate(y,1-d) }
                x = rotate(x,d)
            }
            x = parent[x]
        }
    }
    func paint(x: Int64, color: Int64): Unit {
        if (x == 0 || red[x] == color) { return }
        red[x] = color // @color
        let label = if (color == 1) { "红" } else { "黑" }
        step("color","recolor","结点 ${key[x]} 改为${label}色",x)
    }
    func fixInsert(id: Int64): Unit {
        var x = id
        while (red[parent[x]] == 1) {
            var p = parent[x]
            let g = parent[p]
            let d = side(p)
            let uncle = child[2*g+1-d]
            if (red[uncle] == 1) { // @uncle
                step("uncle","visit","父叔均红，变色后上溯",g)
                paint(p,0)
                paint(uncle,0)
                paint(g,1)
                x = g
            } else {
                if (side(x) != d) { p = rotate(p,1-d) }
                paint(p,0)
                paint(g,1)
                rotate(g,d)
                break
            }
        }
        paint(root,0)
    }
    func fixDelete(sub: Int64, start: Int64, dir: Int64): Unit {
        var x = sub
        var p = start
        var d = dir
        while (x != root && red[x] == 0) {
            var sib = child[p*2+1-d] // @double
            let at = if (d == 0) { "左" } else { "右" }
            step("double","visit","${key[p]} 的${at}侧双黑，检查兄弟 ${key[sib]}",sib)
            if (red[sib] == 1) {
                paint(sib,0)
                paint(p,1)
                rotate(p,1-d)
                sib = child[p*2+1-d]
            }
            if (red[child[2*sib]] == 0 && red[child[2*sib+1]] == 0) {
                paint(sib,1)
                x = p
                p = parent[x]
                d = side(x)
            } else {
                if (red[child[2*sib+1-d]] == 0) {
                    paint(child[2*sib+d],0)
                    paint(sib,1)
                    sib = rotate(sib,d)
                }
                paint(sib,red[p])
                paint(p,0)
                paint(child[2*sib+1-d],0)
                rotate(p,1-d)
                x = root
            }
        }
        paint(x,0)
    }
}
