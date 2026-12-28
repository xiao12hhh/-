package paint
import cui.*

let ERASER_RADIUS: Float32 = 10.0

func eraserRole(model: PaintModel): ButtonRole {
    match (model.tool.value) {
        case ToolMode.Eraser => ButtonRole.Primary
        case _ => ButtonRole.Normal
    }
}

func nearSegment(p: Point, a: Point, b: Point, radius: Float32): Bool {
    let dx = b.x - a.x
    let dy = b.y - a.y
    let len2 = dx * dx + dy * dy
    var t: Float32 = 0.0
    if (len2 > 0.0) {
        t = min(1.0, max(0.0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
    }
    let ex = p.x - a.x - t * dx
    let ey = p.y - a.y - t * dy
    ex * ex + ey * ey <= radius * radius
}

func sideOfLine(a: Point, b: Point, p: Point): Float32 {
    (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)
}

// 两次鼠标采样之间扫过的线段也参与判定，快速拖动时不会漏掉交叉笔迹。
func eraserHits(a: Point, b: Point, stroke: Stroke): Bool {
    let radius = ERASER_RADIUS + stroke.penSize / 2.0
    let pts = stroke.points
    if (pts.size == 0) { return false }
    if (nearSegment(pts[0], a, b, radius)) { return true }
    for (i in 1..pts.size) {
        let c = pts[i - 1]
        let d = pts[i]
        if (nearSegment(d, a, b, radius) || nearSegment(a, c, d, radius) ||
            nearSegment(b, c, d, radius)) { return true }
        if (sideOfLine(a,b,c) * sideOfLine(a,b,d) < 0.0 &&
            sideOfLine(c,d,a) * sideOfLine(c,d,b) < 0.0) { return true }
    }
    false
}
