package paint
import cui.*

// 通过进程退出码定位失败项目，测试不读取用户画布或备忘录。
func checkEraser(): Int64 {
    let m = PaintModel()
    m.images.add(ImageObject(1, "", Rect(0.0,0.0,100.0,100.0),100.0,100.0))
    m.texts.add(TextObject(2, "", "test", ["test"], Rect(0.0,0.0,100.0,100.0),12.0,false))
    for (y in [30.0, 70.0]) {
        m.beginStroke(0.0, Float32(y))
        m.extendStroke(100.0, Float32(y))
        let _ = m.endStroke()
    }
    m.setTool(ToolMode.Eraser)
    m.beginErase(50.0, 0.0)
    m.extendErase(50.0, 100.0)
    m.endErase()
    if (m.strokes.size != 0 || m.images.size != 1 || m.texts.size != 1) { return 11 }
    m.undo()
    if (m.strokes.size != 2) { return 12 }
    m.beginErase(200.0,200.0)
    m.endErase()
    if (!m.canRedo.value) { return 13 }
    m.redo()
    if (m.strokes.size != 0) { return 14 }
    m.undo()
    m.beginErase(50.0,30.0)
    m.endErase()
    if (m.strokes.size != 1 || m.canRedo.value) { return 15 }
    let dot = Stroke([Point(0.0,0.0)], 6.0, Color.rgb(0,0,0))
    if (!eraserHits(Point(13.0,0.0),Point(13.0,0.0),dot)) { return 16 }
    if (eraserHits(Point(13.1,0.0),Point(13.1,0.0),dot)) { return 17 }
    return 0
}
