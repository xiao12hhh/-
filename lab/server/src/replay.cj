package dsdemo
import std.collection.ArrayList
import std.convert.*

let graphCode = SourceMap("graph.cj")
let treeCode = SourceMap("tree.cj")
let multiCode = SourceMap("multi.cj")

func nums(n: Int64): Array<Int64> { Array<Int64>(n, {_ => 0}) }
func longer(a: Int64, b: Int64): Int64 { if (a > b) { a } else { b } }
func csv(a: String, b: String): String { if (a == "") { b } else { a + "," + b } }
func words(a: String, b: Int64): String { if (a == "") { b.toString() } else { a + "  " + b.toString() } }

class Replay {
    let kind: String
    let mapping: SourceMap
    let events = ArrayList<String>()
    var points = ""
    var edges = ""
    var table = ""
    var result = ""
    var levels: Int64 = 0
    var cols: Int64 = 0
    var directed = false
    init(name: String, code: SourceMap) {
        kind = name
        mapping = code
    }
    func clear(): Unit {
        points = ""
        edges = ""
        table = ""
        levels = 0
        cols = 0
    }
    func point(id: Int64, label: String, col: Int64, depth: Int64, tone: String, note: String): Unit {
        levels = longer(levels, depth + 1)
        points = csv(points, "[${id},\"${label}\",${col},${depth},\"${tone}\",\"${note}\"]")
    }
    func edge(u: Int64, v: Int64, weight: Int64, tone: String): Unit {
        edges = csv(edges, "[${u},${v},${weight},\"${tone}\"]")
    }
    func row(text: String): Unit { table = csv(table, "\"${text}\"") }
    func emit(site: String, op: String, msg: String, focus: Int64): Unit {
        let data = "{\"kind\":\"${kind}\",\"points\":[${points}],\"edges\":[${edges}],\"focus\":${focus}," +
            "\"levels\":${levels},\"cols\":${cols},\"directed\":${directed},\"table\":[${table}],\"result\":\"${result}\"}"
        events.add("{\"seq\":${events.size + 1},\"op\":\"${op}\",\"caption\":\"${msg}\",\"source\":${mapping.at(site)},\"data\":${data}}")
    }
    func finish(): String {
        var out = ""
        for (frame in events) { out = csv(out, frame) }
        return "[" + out + "]"
    }
}

func advanced(args: Array<String>, value: Int64): String {
    let pair = args[0].split("_")
    if (pair.size != 2) { return "未知操作" }
    let kind = pair[0]
    if (pair[1] == "run") { return GraphDemo(kind).run(args[3], value) }
    if (value < -999 || value > 999) { return "键值越界" }
    let input = ArrayList<Int64>()
    if (args[3].size > 0) {
        for (part in args[3].split(",")) {
            let v = Int64.tryParse(part) ?? 1000
            if (v < -999 || v > 999 || input.size >= 10) { return "最多 10 个整数，范围 -999 至 999" }
            if (input.contains(v)) { return "树中键值不能重复" }
            input.add(v)
        }
    }
    if (kind == "btree") { return MultiTree().run(input, pair[1], value) }
    return TreeDemo(kind).run(input, pair[1], value, Int64.tryParse(args[1]) ?? 0)
}
