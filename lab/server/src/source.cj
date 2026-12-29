package dsdemo
import std.fs.{File, Path}
import std.collection.{HashMap, ArrayList}

// Resolve named statements once at startup. Hide trace plumbing, keep original line numbers.
let listSource = SourceMap("list.cj")
let algorithmsSource = SourceMap("algorithms.cj")

class SourceMap {
    let snippets = HashMap<String, String>()
    init(file: String) {
        let lines = String.fromUtf8(File.readFrom(Path("server/src/" + file))).replace("\r", "").split("\n")
        let rows = ArrayList<String>()
        let anchors = HashMap<String, Int64>()
        for (i in 0..lines.size) {
            if (lines[i].size == 0) { continue }
            let parts = lines[i].split(" // @")
            let code = parts[0]
            if (code.size == 0 || code.contains("step(")) { continue }
            if (parts.size == 2) { anchors[parts[1]] = rows.size }
            let text = code.replace("\\", "\\\\").replace("\"", "\\\"").replace("\t", "    ")
            rows.add("[${i + 1},\"${text}\"]")
        }
        for ((key, index) in anchors) {
            let first = if (index > 6) { index - 6 } else { 0 }
            let end = if (index + 7 < rows.size) { index + 7 } else { rows.size }
            var body = ""
            for (k in first..end) {
                if (k > first) { body += "," }
                body += rows[k]
            }
            snippets[key] = "{\"file\":\"${file}\",\"active\":${index - first},\"rows\":[${body}]}"
        }
    }
    func at(key: String): String { return snippets[key] }
}
