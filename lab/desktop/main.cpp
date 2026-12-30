#include <QtWidgets>
#include <QtNetwork>
#include <cmath>

const QColor ink("#ecf3f9"), green("#c0f65b"), blue("#69ceff"), hot("#ffb46e"), muted("#9daebe");
enum Tone { Normal, Active, Done, Pivot, Empty };
struct Canvas {
    QPainter &p;
    void text(double x, double y, QString s, QColor c = ink, int size = 16) {
        QFont f("Microsoft YaHei");
        f.setPixelSize(size);
        f.setWeight(QFont::DemiBold);
        p.setFont(f);
        p.setPen(c);
        p.drawText(QRectF(x - 530, y - 18, 1060, 36), Qt::AlignCenter, s);
    }
    void line(QPointF a, QPointF b, QColor c = muted, double width = 2) {
        p.setPen(QPen(c, width));
        p.drawLine(a, b);
    }
    void arrow(QPointF a, QPointF b, QColor c) {
        line(a, b, c);
        if (QLineF(a, b).length() < 1)
            return;
        auto v = QLineF(a, b).unitVector().p2() - a;
        auto t = QPointF(-v.y(), v.x());
        line(b, b - v * 7 + t * 4, c);
        line(b, b - v * 7 - t * 4, c);
    }
    void box(double x, double y, double w, double h, QString label, Tone type = Normal, int size = 20) {
        static const QColor bg[] = {"#202d39", "#492e1d", "#283e22", "#35284e", "#192129"};
        static const QColor stroke[] = {"#668098", "#ffa656", "#a6dd50", "#c39aff", "#374553"};
        static const QColor fg[] = {ink, hot, green, "#c39aff", muted};
        p.setBrush(bg[type]);
        p.setPen(QPen(stroke[type], 1.6));
        p.drawRoundedRect(QRectF(x - w / 2, y - h / 2, w, h), qMin(9., h / 2), qMin(9., h / 2));
        if (!label.isEmpty())
            text(x, y, label, fg[type], size);
    }
    void diagram(const QJsonObject &d) {
        auto points = d["points"].toArray(), edges = d["edges"].toArray(), table = d["table"].toArray();
        bool graph = !table.isEmpty(), multi = d["kind"] == "btree";
        int levels = d["levels"].toInt(), cols = d["cols"].toInt();
        double radius = levels > 5 ? 16 : 24;
        QMap<int, QPointF> coords;
        for (auto v : points) {
            auto pt = v.toArray();
            int id = pt[0].toInt();
            double t = (id - 1) * 6.283185307 / points.size() - 1.570796327;
            if (graph)
                coords[id] = {273 + 202 * cos(t), 179 + 140 * sin(t)};
            else
                coords[id] = {(pt[2].toInt() + (multi ? 1. : 0.5)) * 1080 / cols,
                              levels == 1 ? 179. : 35. + pt[3].toInt() * 268. / (levels - 1)};
        }
        for (auto v : edges) {
            auto e = v.toArray();
            int u = e[0].toInt(), w = e[1].toInt();
            QPointF a = coords[u], b = coords[w];
            auto dir = (b - a) / QLineF(a, b).length();
            if (d["directed"].toBool()) {
                for (auto other : edges) {
                    auto pair = other.toArray();
                    if (pair[0].toInt() == w && pair[1].toInt() == u) {
                        auto shift = QPointF(-dir.y(), dir.x()) * 13;
                        a += shift;
                        b += shift;
                        break;
                    }
                }
            }
            auto color = e[3] == "active" ? hot : e[3] == "done" ? green : QColor("#668198");
            line(a, b, color, e[3] == "" ? 2 : 5);
            if (d["directed"].toBool())
                arrow(b - dir * 42, b - dir * 26, color);
            if (graph) {
                auto q = a + (b - a) * 0.4;
                p.setPen(Qt::NoPen);
                p.setBrush(QColor("#10161c"));
                p.drawEllipse(q, 14., 14.);
                text(q.x(), q.y(), QString::number(e[2].toInt()), e[3] == "" ? ink : color, 18);
            }
        }
        const QStringList shades = {"#236aa1", "#008571", "#8354ad", "#ba681d",
                                    "#b63365", "#3e766c", "#5665aa", "#865929"};
        for (auto v : points) {
            auto pt = v.toArray();
            int id = pt[0].toInt();
            auto label = pt[1].toString(), tone = pt[4].toString();
            auto pos = coords[id];
            bool active = d["focus"].toInt() == id;
            if (multi) {
                auto keys = label.split(',');
                for (int j = 0; j < keys.size(); j++)
                    box(pos.x() + (j - (keys.size() - 1) / 2.) * 60, pos.y(), 60, 44, keys[j],
                        active ? Active : Normal, 19);
            } else {
                QColor fill("#202d39");
                if (tone.startsWith("level"))
                    fill = QColor(shades[tone.mid(5).toInt()]);
                if (tone == "red")
                    fill = QColor("#be304c");
                if (tone == "black")
                    fill = QColor("#05070a");
                if (tone == "open")
                    fill = QColor("#754ea4");
                if (tone == "done")
                    fill = QColor("#39622e");
                p.setPen(QPen(active ? QColor("#ffac5c") : QColor("#668098"), active ? 6 : 2));
                p.setBrush(fill);
                p.drawEllipse(pos, radius, radius);
                text(pos.x(), pos.y(), label, tone.isEmpty() ? ink : QColor(Qt::white),
                     qMin(21, int(radius * 3 / label.size())));
            }
            text(pos.x(), pos.y() + radius + 13, pt[5].toString(), active ? hot : muted, 16);
        }
        if (points.isEmpty())
            text(540, 179, "空树", muted, 24);
        if (graph) {
            p.fillRect(QRectF(533, 8, 540, 342), QColor("#1c262f"));
            QFont font("Consolas");
            font.setPixelSize(d["kind"] == "floyd" ? 18 : 21);
            p.setFont(font);
            for (int i = 0; i < table.size(); i++) {
                p.setPen(i == 0 ? green : ink);
                p.drawText(QPointF(551, 49 + 33 * i), table[i].toString());
            }
        }
    }
    void links(QJsonObject d, QVector<int> ids) {
        bool both = d["kind"] == "double";
        int stray = d["detached"].toInt(), focus = d["focus"].toInt();
        double gap = qMin(157., 1030. / (ids.size() + 2)), left = 540 - (ids.size() + 1) * gap / 2,
               w = qMin(88., gap * .66);
        QHash<int, QPointF> pos;
        for (int k = 0; k < ids.size(); ++k)
            pos[ids[k]] = {left + (k + 1) * gap, 141};
        pos[0] = {1080 - left, 141};
        auto nodes = d["nodes"].toArray();
        for (auto v : nodes)
            if (stray && v.toObject()["id"].toInt() == stray)
                pos[stray] = {pos[v.toObject()["next"].toInt()].x() - gap / 2, 272};
        text(left, 141, both ? "NULL" : "head", muted);
        text(1080 - left, 141, "NULL", muted);
        if (both)
            text(540, 28,
                 QString("head → #%1        tail → #%2").arg(d["head"].toInt()).arg(d["tail"].toInt()),
                 ink, 18);
        else
            arrow({left + 26, 141}, {pos[d["head"].toInt()].x() - w / 2, 141}, green);
        auto pointer = [&](int id, int to, bool back) {
            auto a = pos[id], b = back && !to ? QPointF(left, 141) : pos[to];
            auto c = back ? blue : green;
            double dir = back ? -1 : 1, dy = both ? -dir * 9 : 0;
            if (a.y() != b.y()) {
                double s = b.y() > a.y() ? 23 : -23;
                arrow(a + QPointF(0, s), b - QPointF(0, s), c);
            } else if (qAbs(b.x() - a.x()) > gap * 1.2) {
                QPointF bend(0, dir * 66);
                a += QPointF(dir * 18, 0);
                b -= QPointF(dir * 18, 0);
                line(a, a + bend, c);
                line(a + bend, b + bend, c);
                arrow(b + bend, b + QPointF(0, dir * 24), c);
            } else
                arrow(a + QPointF(dir * w / 2, dy), b + QPointF(-dir * (to ? w / 2 : 25), dy), c);
        };
        for (auto v : nodes) {
            auto o = v.toObject();
            int id = o["id"].toInt();
            pointer(id, o["next"].toInt(), false);
            if (both)
                pointer(id, o["prev"].toInt(), true);
        }
        for (auto v : nodes) {
            auto o = v.toObject();
            int id = o["id"].toInt();
            auto pt = pos[id];
            bool active = id == stray || id == focus;
            box(pt.x(), pt.y(), w, 46, QString::number(o["value"].toInt()), active ? Active : Normal,
                18);
            text(pt.x(), pt.y() - 39, "#" + QString::number(id), active ? hot : muted, 14);
            if (both)
                text(pt.x(), pt.y() + 39,
                     QString("%1 ‹ › %2").arg(o["prev"].toInt()).arg(o["next"].toInt()), blue, 13);
        }
    }
    void buckets(QJsonObject d, QJsonArray a) {
        int cap = d["cap"].toInt(), current = d["bucket"].toInt();
        double gap = qMin(166., 1020. / cap);
        auto x = [&](int k) { return 540 + (k - (cap - 1) / 2.) * gap; };
        text(540, 24,
             QString("h(k) = k mod %1     装填因子 α = %2 / %1 = %3     当前键 %4")
                 .arg(cap)
                 .arg(a.size())
                 .arg(double(a.size()) / cap, 0, 'f', 2)
                 .arg(current < 0 ? "—" : QString::number(d["key"].toInt())));
        QVector<int> counts(cap);
        for (int k = 0; k < cap; k++)
            box(x(k), 62, 77, 32, QString("桶 %1").arg(k), k == current ? Active : Empty, 15);
        for (int k = 0; k < a.size(); k++) {
            int v = a[k].toInt(), b = (v % cap + cap) % cap;
            double y = 99 + counts[b]++ * 24;
            line({x(b), y - 21}, {x(b), y - 10}, green);
            box(x(b), y, 67, 20, QString::number(v), k == d["i"].toInt() ? Active : Normal, 14);
        }
    }
    void arrays(QJsonObject d, QJsonArray a, bool complete) {
        int n = a.size(), i = d["i"].toInt(), j = d["j"].toInt(), pivot = d["pivot"].toInt(),
            h = d["heapSize"].toInt();
        bool heap = d["kind"] == "heap", quick = d["kind"] == "quick", stack = d["kind"] == "stack";
        int count = heap || quick ? n : d["cap"].toInt();
        double gap = qMin(119., 980. / count), y = heap ? 58 : quick ? 100 : 173;
        auto x = [&](int k) { return 540 + (k - (count - 1) / 2.) * gap; };
        auto tone = [&](int k) {
            if (k == pivot)
                return Pivot;
            if (k == i || k == j)
                return Active;
            if ((heap && k >= h) || (quick && complete))
                return Done;
            return k >= n ? Empty : Normal;
        };
        QString stats =
            QString("比较 %1     交换 %2").arg(d["compares"].toInt()).arg(d["swaps"].toInt());
        for (int k = 0; k < count; k++) {
            box(x(k), y, gap - 12, 46, k < n ? QString::number(a[k].toInt()) : QString(), tone(k), 23);
            text(x(k), y - 36, QString::number(k), muted, 16);
        }
        if (heap) {
            auto pos = [](int k) {
                double l = std::floor(std::log2(k + 1)), cols = std::exp2(l);
                return QPointF(540 + ((k + 1.5 - cols) / cols - .5) * 936, 131 + l * 57);
            };
            for (int k = 1; k < h; k++) {
                int parent = (k - 1) / 2;
                bool active = (i == k && j == parent) || (j == k && i == parent);
                line(pos(parent), pos(k), active ? hot : QColor("#647f95"), active ? 3 : 2);
            }
            for (int k = 0; k < h; k++)
                box(pos(k).x(), pos(k).y(), 60, 35, QString::number(a[k].toInt()), tone(k), 19);
            text(540, 338, QString("堆大小 %1     有序区 %2     ").arg(h).arg(n - h) + stats, ink, 20);
            if (!h)
                text(540, 201, "全部元素已归位", green, 24);
        } else if (quick) {
            auto ranges = d["ranges"].toArray();
            text(540, 23,
                 stats + QString("     递归深度 %1     基准 %2")
                             .arg(ranges.size())
                             .arg(pivot < 0 ? "—" : QString::number(a[pivot].toInt())), ink, 20);
            if (i >= 0) {
                text(x(i), 144, i == j ? "i = j" : "i", hot);
                if (i != j)
                    text(x(j), 144, "j", hot);
                box((x(i) + x(j)) / 2, 163, (j - i + 1) * gap - 14, 5, "", Active);
            }
            const double stride = 172. / qMax<qsizetype>(5, ranges.size());
            for (int level = 0; level < ranges.size(); level++) {
                auto r = ranges[level].toArray();
                int lo = r[0].toInt(), hi = r[1].toInt();
                box((x(lo) + x(hi)) / 2, 174 + (level + .5) * stride, (hi - lo + 1) * gap - 12, stride - 4,
                    QString("L%1   [%2, %3]").arg(level + 1).arg(lo).arg(hi),
                    level + 1 == ranges.size() ? Pivot : Empty, qMin(17, int(stride - 6)));
            }
            if (ranges.isEmpty())
                text(540, 224, complete ? "所有分区已完成" : "准备进行第一次分区", green, 21);
        } else {
            text(540, 62,
                 QString("%1      长度 %2 / %3")
                     .arg(stack ? "栈底 → 栈顶" : "队首 ⇄ 队尾")
                     .arg(n)
                     .arg(count),
                 ink, 20);
            if (n) {
                text(x(0), 222, stack ? "栈底" : "队首", green);
                text(x(n - 1), 110, stack ? "栈顶" : "队尾", hot);
                if (stack)
                    arrow({x(n - 1), 121}, {x(n - 1), 145}, hot);
            } else
                text(540, 229, stack ? "空栈" : "空队列", hot);
            text(540, 297, stack ? "后进先出  /  LIFO" : "左右两端均可插入或移除", muted);
        }
    }
};

struct Diagram : QWidget {
    QJsonObject data;
    bool complete = false;
    QVector<int> order() const {
        QVector<int> ids;
        int id = data["head"].toInt();
        while (id && !ids.contains(id)) {
            ids << id;
            for (auto n : data["nodes"].toArray())
                if (n.toObject()["id"].toInt() == id) {
                    id = n.toObject()["next"].toInt();
                    break;
                }
        }
        return ids;
    }
    QString result() const {
        if (data.contains("points"))
            return data["result"].toString();
        QStringList values;
        if (data.contains("nodes")) {
            for (int id : order())
                for (auto v : data["nodes"].toArray())
                    if (v.toObject()["id"].toInt() == id)
                        values << QString::number(v.toObject()["value"].toInt());
            values << "NULL";
            return values.join(" → ");
        }
        for (auto v : data["a"].toArray())
            values << QString::number(v.toInt());
        return values.isEmpty() ? "空" : values.join("  ·  ");
    }
    void paintEvent(QPaintEvent *) override {
        QPainter p(this);
        p.setRenderHint(QPainter::Antialiasing);
        p.fillRect(rect(), QColor("#10161c"));
        p.setPen(QPen(QColor("#283540"), 1.8, Qt::SolidLine, Qt::RoundCap));
        for (int x = width() / 2 % 18; x < width(); x += 18)
            for (int y = height() / 2 % 18; y < height(); y += 18)
                p.drawPoint(x, y);
        if (data.isEmpty())
            return;
        const double extent = data.contains("nodes")
            ? qBound(620., (data["nodes"].toArray().size() + 1) * 157. + 120, 1080.) : 1080.;
        auto scale = qMin(width() / extent, height() / 358.);
        p.translate((width() - 1080 * scale) / 2, (height() - 358 * scale) / 2);
        p.scale(scale, scale);
        Canvas c{p};
        auto a = data["a"].toArray();
        if (data.contains("points"))
            c.diagram(data);
        else if (data.contains("nodes"))
            c.links(data, order());
        else if (data["kind"] == "hash")
            c.buckets(data, a);
        else
            c.arrays(data, a, complete);
    }
};
struct Example {
    QString name, kind, input;
    int value;
    QStringList actions;
};
const QVector<Example> examples = {
    {"单链表", "single", "12,24", 18, {"insert 插入", "delete 删除"}},
    {"双向链表", "double", "12,24", 18, {"dinsert 插入", "ddelete 删除"}},
    {"栈", "stack", "12,24,36", 48, {"push 入栈", "pop 出栈", "drain 全部弹出"}},
    {"双端队列",
     "deque",
     "8,16,32",
     42,
     {"alternate 交替进出", "frontIn 队首入队", "backIn 队尾入队", "frontOut 队首出队",
      "backOut 队尾出队"}},
    {"哈希表", "hash", "12,7,17,8,4", 23, {"put 插入", "find 查找", "erase 删除"}},
    {"快速排序", "quick", "42,18,76,5,31,64,90,27", 0, {"quick 升序排列"}},
    {"堆排序", "heap", "18,42,9,67,34,51,26,12", 0, {"heap 升序排列"}},
    {"二叉树",
     "binary",
     "12,7,24,4,9",
     18,
     {"binary_add 插入", "binary_del 删除", "binary_walk 中序遍历"}},
    {"二叉排序树",
     "bst",
     "30,15,48,7,21,39,56",
     30,
     {"bst_del 删除", "bst_add 插入", "bst_walk 中序遍历"}},
    {"AVL 树", "avl", "30,10", 20, {"avl_add 插入", "avl_del 删除", "avl_walk 中序遍历"}},
    {"B 树", "btree", "10,20,30,40,50,60,70,80", 10, {"btree_del 删除", "btree_add 插入"}},
    {"红黑树", "rb", "7,3,18,10,22,8,11,26", 3, {"rb_del 删除", "rb_add 插入", "rb_walk 中序遍历"}},
    {"深度优先",
     "dfs",
     "6,1-2-3,1-6-2,2-3-4,2-5-2,6-5-3,3-4-2,5-4-3,1-5-8",
     1,
     {"dfs_run 深度优先遍历"}},
    {"广度优先",
     "bfs",
     "6,1-2-3,1-6-2,2-3-4,2-5-2,6-5-3,3-4-2,5-4-3,1-5-8",
     1,
     {"bfs_run 广度优先遍历"}},
    {"拓扑排序", "topo", "6,1-2-3,1-6-2,2-3-4,2-5-2,6-5-3,3-4-2,5-4-3,1-5-8", 1, {"topo_run 拓扑排序"}},
    {"Prim", "prim", "6,1-2-3,1-6-2,2-3-4,2-5-2,6-5-3,3-4-2,5-4-3,1-5-8", 1, {"prim_run 最小生成树"}},
    {"Kruskal",
     "kruskal",
     "6,1-2-3,1-6-2,2-3-4,2-5-2,6-5-3,3-4-2,5-4-3,1-5-8",
     1,
     {"kruskal_run 最小生成树"}},
    {"关键路径",
     "critical",
     "6,1-2-3,1-6-2,2-3-4,2-5-2,6-5-3,3-4-2,5-4-3,1-5-8",
     1,
     {"critical_run 关键路径"}},
    {"Dijkstra",
     "dijkstra",
     "6,1-2-3,1-6-2,2-3-4,2-5-2,6-5-3,3-4-2,5-4-3,1-5-8",
     1,
     {"dijkstra_run 单源最短路"}},
    {"Floyd", "floyd", "6,1-2-3,1-6-2,2-3-4,2-5-2,6-5-3,3-4-2,5-4-3,1-5-8", 1, {"floyd_run 全源最短路"}},
};
class CangjieHighlight : public QSyntaxHighlighter {
  public:
    using QSyntaxHighlighter::QSyntaxHighlighter;
    void highlightBlock(const QString &line) override {
        static const QRegularExpression tokens(
            R"(^(\s*\d+)|\b(let|var|func|if|else|for|in|return|while|match|case|break|continue|true|false)\b|\b\w+(?=\()|\b\d+\b)");
        auto matches = tokens.globalMatch(line);
        while (matches.hasNext()) {
            const auto match = matches.next();
            const QColor color(match.hasCaptured(1) ? "#718597" : match.hasCaptured(2) ? "#bf9eff" : "#77ceff");
            setFormat(match.capturedStart(), match.capturedLength(), color);
        }
    }
};

class SourcePanel : public QFrame {
    QLabel title, location;
    QTextEdit code;

  public:
    SourcePanel() {
        setObjectName("panel");
        auto layout = new QVBoxLayout(this);
        layout->setContentsMargins(1, 1, 1, 1);
        layout->setSpacing(0);
        auto bar = new QHBoxLayout;
        bar->addWidget(&title);
        bar->addStretch();
        bar->addWidget(&location);
        location.setStyleSheet("font:13px Consolas;color:#c0f65b;padding-right:15px");
        layout->addLayout(bar);
        layout->addWidget(&code);
        title.setFixedHeight(44);
        title.setStyleSheet("padding:0 15px;font-weight:bold");
        code.setStyleSheet("QTextEdit{background:#10161c;color:#d4deea;border:0;"
                           "border-bottom-left-radius:14px;border-bottom-right-radius:14px;"
                           "padding:10px 6px;font:14px Consolas}");
        new CangjieHighlight(code.document());
        code.setReadOnly(true);
        code.setUndoRedoEnabled(false);
        code.setFocusPolicy(Qt::NoFocus);
    }
    void display(const QJsonObject &source) {
        title.setText("<font color='#c0f65b'>&lt;/&gt;</font>  仓颉源码");
        location.clear();
        code.clear();
        code.setExtraSelections({});
        const auto rows = source["rows"].toArray();
        const int active = source["active"].toInt(-1);
        if (active < 0 || active >= rows.size())
            return;
        location.setText(QString("%1 · L%2")
                             .arg(source["file"].toString())
                             .arg(rows[active].toArray()[0].toInt()));
        int indent = 100;
        for (const auto &row : rows) {
            const auto text = row.toArray()[1].toString();
            int k = 0;
            while (k < text.size() && text[k].isSpace())
                ++k;
            indent = qMin(indent, k);
        }
        QStringList lines;
        for (const auto &row : rows) {
            const auto pair = row.toArray();
            lines << QString("%1   ").arg(pair[0].toInt(), 3) + pair[1].toString().mid(indent);
        }
        code.setPlainText(lines.join('\n'));
        QTextCursor cursor(code.document());
        cursor.select(QTextCursor::Document);
        QTextBlockFormat spacing;
        spacing.setLineHeight(145, QTextBlockFormat::ProportionalHeight);
        const int gutter = code.fontMetrics().horizontalAdvance("000   ");
        spacing.setLeftMargin(gutter);
        spacing.setTextIndent(-gutter);
        cursor.mergeBlockFormat(spacing);
        QTextEdit::ExtraSelection focus;
        focus.cursor = QTextCursor(code.document()->findBlockByNumber(active));
        QTextBlockFormat highlight;
        highlight.setBackground(QColor("#263823"));
        focus.cursor.mergeBlockFormat(highlight);
        focus.cursor.movePosition(QTextCursor::EndOfBlock, QTextCursor::KeepAnchor);
        focus.format.setProperty(QTextFormat::FullWidthSelection, true);
        focus.format.setBackground(QColor("#263823"));
        focus.format.setForeground(QColor("#f2ffda"));
        focus.format.setFontWeight(QFont::Bold);
        code.setExtraSelections({focus});
        code.setTextCursor(QTextCursor(focus.cursor.block()));
        auto scroll = code.verticalScrollBar();
        scroll->setValue(scroll->value() + code.cursorRect().center().y() - code.viewport()->height() / 2);
    }
    bool matches(const QJsonObject &source) const {
        const int index = source["active"].toInt(-1);
        return index >= 0 && code.extraSelections().size() == 1 &&
               code.extraSelections().first().cursor.blockNumber() == index &&
               code.textCursor().block().text().trimmed().startsWith(
                   QString::number(source["rows"].toArray()[index].toArray()[0].toInt()) + " ");
    }
};

int main(int argc, char **argv) {
    QApplication app(argc, argv);
    QWidget window;
    window.setWindowTitle("数据结构实验室  /  Qt 6");
    const auto area = app.primaryScreen()->availableGeometry();
    window.resize(qMin(1370, area.width() - 18), qMin(815, area.height() - 52));
    window.setMinimumSize(980, 610);
    app.setStyle("Fusion");
    QPalette theme;
    theme.setColor(QPalette::Window, QColor("#0c1014"));
    theme.setColor(QPalette::Base, QColor("#10161c"));
    theme.setColor(QPalette::Button, QColor("#192128"));
    theme.setColor(QPalette::Highlight, green);
    theme.setColor(QPalette::HighlightedText, QColor("#15200c"));
    for (auto role : {QPalette::WindowText, QPalette::Text, QPalette::ButtonText})
        theme.setColor(role, ink);
    app.setPalette(theme);
    window.setStyleSheet(R"(
        QWidget{font:14px 'Microsoft YaHei';color:#f1f5f8}
        QLabel{background:transparent}
        QPushButton,QLineEdit,QComboBox,QSpinBox{background:#10161c;border:1px solid #313d47;
            border-radius:8px;padding:0 12px;min-height:35px}
        QLineEdit,QSpinBox{font:16px Consolas}
        QSpinBox{min-width:68px}
        QComboBox QAbstractItemView{background:#151b21;selection-background-color:#253223;selection-color:#c0f65b}
        QPushButton{background:#192128;font-weight:bold}
        QPushButton:hover{background:#24303a;border-color:#8aa1b1}
        QPushButton:disabled{color:#74828d}
        QPushButton:focus,QLineEdit:focus,QComboBox:focus,QSpinBox:focus{border-color:#c0f65b}
        QPushButton#primary{background:#c0f65b;color:#15200c;border:0;padding:0 19px;min-height:37px}
        QPushButton#primary:hover{background:#d1ff84}
        QPushButton#primary:disabled{background:#687654}
        QPushButton#entry{border:0;background:transparent;color:#c4cfdb;text-align:left;
            padding-left:10px;min-height:30px;font-weight:normal}
        QPushButton#entry:hover{background:#24303a}
        QPushButton#entry:checked{background:#253223;color:#c0f65b;font-weight:bold}
        QLabel#hint{font-size:13px;color:#9babb9}
        QLabel#section{font-size:12px;color:#90a2b0;padding:11px 0 4px 10px}
        QFrame#panel{border:1px solid #2b343c;border-radius:14px;background:#151b21}
        QSlider::groove:horizontal{height:5px;background:#34424e;border-radius:2px}
        QSlider::sub-page:horizontal{background:#c0f65b;border-radius:2px}
        QSlider::handle:horizontal{background:#c0f65b;width:15px;border-radius:7px;margin:-5px 0}
        QScrollBar:vertical{width:7px;background:transparent}
        QScrollBar::handle:vertical{background:#3c4954;min-height:26px;border-radius:3px}
        QScrollBar::add-line:vertical,QScrollBar::sub-line:vertical{height:0}
        QScrollBar::add-page:vertical,QScrollBar::sub-page:vertical{background:transparent}
    )");
    QHBoxLayout shell(&window);
    shell.setContentsMargins(0, 0, 0, 0);
    shell.setSpacing(0);
    QScrollArea directory;
    directory.setWidgetResizable(true);
    directory.setFixedWidth(176);
    directory.setStyleSheet("QScrollArea{border:0;border-right:1px solid #2b343c}");
    directory.setHorizontalScrollBarPolicy(Qt::ScrollBarAlwaysOff);
    auto entries = new QWidget;
    directory.setWidget(entries);
    shell.addWidget(&directory);
    auto tabs = new QVBoxLayout(entries);
    tabs->setContentsMargins(10, 16, 10, 12);
    tabs->setSpacing(1);
    auto heading = new QLabel("算法目录　 <font color='#9babb9'>20</font>");
    heading->setStyleSheet("font-size:16px;font-weight:bold;padding:0 0 9px 10px");
    tabs->addWidget(heading);
    const QMap<int, QString> categories = {{0,"线性结构与哈希"}, {5,"排序算法"}, {7,"树结构"}, {12,"图算法"}};
    QButtonGroup group;
    for (int k = 0; k < examples.size(); k++) {
        if (categories.contains(k)) {
            auto section = new QLabel(categories[k]);
            section->setObjectName("section");
            tabs->addWidget(section);
        }
        auto b = new QPushButton(QString("%1   ").arg(k + 1, 2, 10, QChar(48)) + examples[k].name);
        b->setObjectName("entry");
        b->setCheckable(true);
        tabs->addWidget(b);
        group.addButton(b, k);
    }
    tabs->addStretch();
    QVBoxLayout root;
    shell.addLayout(&root, 1);
    root.setContentsMargins(18, 16, 18, 16);
    root.setSpacing(15);
    QHBoxLayout headingRow;
    root.addLayout(&headingRow);
    headingRow.setSpacing(16);
    QLabel title, hint;
    title.setStyleSheet("font-size:24px;font-weight:bold");
    hint.setObjectName("hint");
    hint.setSizePolicy(QSizePolicy::Ignored, QSizePolicy::Preferred);
    hint.setStyleSheet("border-left:1px solid #38434c;padding-left:16px");
    QCheckBox follow("同步源码");
    follow.setChecked(true);
    headingRow.addWidget(&title);
    headingRow.addWidget(&hint, 1);
    headingRow.addWidget(&follow);
    QHBoxLayout form;
    form.setSpacing(12);
    root.addLayout(&form);
    QLineEdit input;
    input.setPlaceholderText("逗号分隔，最多 10 个整数");
    input.setMaxLength(400);
    QComboBox op;
    op.setSizeAdjustPolicy(QComboBox::AdjustToContents);
    op.setMinimumWidth(128);
    QSpinBox index, value;
    index.setRange(1, 21);
    value.setRange(-999, 999);
    QLabel position, number, mode("操作"), description;
    QPushButton run("生成步骤");
    run.setObjectName("primary");
    auto field = [&](QLabel &label, QWidget &control, int stretch = 0) {
        auto column = new QVBoxLayout;
        column->setSpacing(5);
        label.setObjectName("hint");
        column->addWidget(&label);
        column->addWidget(&control);
        form.addLayout(column, stretch);
    };
    field(description, input, 1);
    field(mode, op);
    field(position, index);
    field(number, value);
    form.addWidget(&run, 0, Qt::AlignBottom);
    QHBoxLayout stage;
    root.addLayout(&stage, 1);
    stage.setSpacing(14);
    QFrame plot;
    plot.setObjectName("panel");
    QVBoxLayout chart(&plot);
    chart.setContentsMargins(1, 1, 1, 1);
    chart.setSpacing(0);
    QHBoxLayout bar;
    bar.setContentsMargins(15, 0, 15, 0);
    QLabel chartTitle("▣  算法演示"), legend("<font color='#ffac5c'>●</font>  当前操作");
    chartTitle.setStyleSheet("font-weight:bold");
    chartTitle.setFixedHeight(44);
    legend.setObjectName("hint");
    bar.addWidget(&chartTitle);
    bar.addStretch();
    bar.addWidget(&legend);
    chart.addLayout(&bar);
    Diagram scene;
    chart.addWidget(&scene, 1);
    QLabel result;
    result.setMinimumHeight(44);
    result.setWordWrap(true);
    result.setStyleSheet("padding:7px 14px;font:15px Consolas,'Microsoft YaHei';color:#c0f65b");
    result.setSizePolicy(QSizePolicy::Ignored, QSizePolicy::Preferred);
    chart.addWidget(&result);
    SourcePanel source;
    stage.addWidget(&plot, 64);
    stage.addWidget(&source, 36);
    source.setMinimumWidth(310);
    QObject::connect(&follow, &QCheckBox::toggled, &source, &QWidget::setVisible);
    QFrame dock;
    dock.setObjectName("panel");
    root.addWidget(&dock);
    QVBoxLayout controls(&dock);
    controls.setContentsMargins(18, 13, 18, 14);
    controls.setSpacing(9);
    QHBoxLayout status;
    controls.addLayout(&status);
    QLabel caption, eventLabel, stepNumber;
    caption.setTextFormat(Qt::PlainText);
    caption.setWordWrap(true);
    caption.setStyleSheet("font-size:15px");
    eventLabel.setStyleSheet("font:bold 14px Consolas;color:#c0f65b;background:#253223;padding:5px 10px;border-radius:6px");
    stepNumber.setMinimumWidth(87);
    stepNumber.setAlignment(Qt::AlignRight | Qt::AlignVCenter);
    stepNumber.setStyleSheet("font:16px Consolas;color:#dce6ee");
    status.setSpacing(10);
    status.addWidget(&eventLabel);
    status.addWidget(&caption, 1);
    status.addWidget(&stepNumber);
    QSlider seek(Qt::Horizontal);
    controls.addWidget(&seek);
    QHBoxLayout row;
    row.setSpacing(10);
    controls.addLayout(&row);
    QPushButton reset("↶  重置"), prev("‹  上一步"), play("▶  播放"), next("下一步  ›"), save("↓  导出事件 JSON");
    play.setMinimumWidth(106);
    play.setObjectName("primary");
    for (auto b : {&reset, &prev, &play, &next})
        row.addWidget(b);
    QComboBox speed;
    speed.addItems({"0.5×", "1×", "2×", "4×"});
    speed.setCurrentIndex(1);
    row.addWidget(&speed);
    row.addStretch();
    row.addWidget(&save);
    QTimer timer;
    timer.setInterval(1200);
    QJsonArray frames;
    auto stop = [&] {
        timer.stop();
        play.setText("▶  播放");
    };
    auto show = [&](int i) {
        if (frames.isEmpty())
            return;
        auto f = frames[i].toObject();
        source.display(f["source"].toObject());
        scene.data = f["data"].toObject();
        scene.complete = f["op"] == "complete";
        scene.update();
        stepNumber.setText(QString("%1 / %2").arg(i + 1).arg(frames.size()));
        eventLabel.setText(f["op"].toString());
        eventLabel.show();
        caption.setText(f["caption"].toString());
        result.setText("<font color='#9babb9'>当前结构</font>　" + scene.result().toHtmlEscaped());
        prev.setEnabled(i > 0);
        next.setEnabled(i + 1 < frames.size());
        if (!next.isEnabled())
            stop();
    };
    QObject::connect(&seek, &QSlider::valueChanged, show);
    QObject::connect(&seek, &QSlider::sliderPressed, stop);
    QObject::connect(&timer, &QTimer::timeout, [&] { seek.setValue(seek.value() + 1); });
    QObject::connect(&play, &QPushButton::clicked, [&] {
        if (timer.isActive()) {
            stop();
            return;
        }
        if (!next.isEnabled())
            seek.setValue(0);
        timer.start();
        play.setText("Ⅱ  暂停");
    });
    QObject::connect(&next, &QPushButton::clicked, [&] {
        stop();
        seek.setValue(seek.value() + 1);
    });
    QObject::connect(&prev, &QPushButton::clicked, [&] {
        stop();
        seek.setValue(seek.value() - 1);
    });
    QObject::connect(&reset, &QPushButton::clicked, [&] {
        stop();
        seek.setValue(0);
    });
    QObject::connect(&speed, &QComboBox::currentIndexChanged,
                     [&](int i) { timer.setInterval(2400 >> i); });
    QObject::connect(&save, &QPushButton::clicked, [&] {
        stop();
        auto path = QFileDialog::getSaveFileName(
            &window, "导出事件", examples[group.checkedId()].kind + "-events.json", "JSON (*.json)");
        if (path.isEmpty())
            return;
        QSaveFile file(path);
        auto bytes = QJsonDocument(frames).toJson();
        if (!file.open(QIODevice::WriteOnly) || file.write(bytes) != bytes.size() || !file.commit())
            QMessageBox::warning(&window, "导出失败", file.errorString());
    });
    auto needsValue = [&] {
        auto mode = op.currentData().toString();
        return mode.endsWith("_add") || mode.endsWith("_del") ||
               QStringList{"dfs_run", "bfs_run", "prim_run",  "dijkstra_run", "insert",
                           "dinsert", "push",    "alternate", "frontIn",      "backIn",
                           "put",     "find",    "erase"}
                   .contains(op.currentData().toString());
    };
    QObject::connect(&op, &QComboBox::currentIndexChanged, [&] {
        auto mode = op.currentData().toString();
        auto values = input.text().split(',');
        if (mode.endsWith("_del") && !values.contains(value.text()))
            value.setValue(values.first().toInt());
        if (mode.endsWith("_add") && values.contains(value.text())) {
            int v = 0;
            while (values.contains(QString::number(v)))
                v++;
            value.setValue(v);
        }
        position.setVisible(group.checkedId() < 2 || mode == "binary_add");
        index.setVisible(group.checkedId() < 2 || mode == "binary_add");
        value.setVisible(needsValue());
        number.setVisible(needsValue());
    });
    QNetworkAccessManager net;
    net.setProxy(QNetworkProxy::NoProxy);
    const bool test = app.arguments().contains("--verify");
    int serial = 0;
    QObject::connect(&run, &QPushButton::clicked, [&] {
        int requestId = ++serial;
        stop();
        frames = QJsonArray();
        source.display({});
        scene.data = {};
        scene.update();
        caption.setText("正在读取仓颉事件…");
        eventLabel.hide();
        stepNumber.clear();
        result.clear();
        for (auto b : {&reset, &prev, &play, &next, &save})
            b->setEnabled(false);
        seek.setEnabled(false);
        QNetworkRequest req(QUrl("http://127.0.0.1:18750/list"));
        req.setTransferTimeout(5000);
        auto values =
            input.text().trimmed().replace("，", ",").replace(QRegularExpression("\\s*,\\s*"), ",");
        if (group.checkedId() >= 12 &&
            !QRegularExpression("^[0-9]+(,[0-9]+-[0-9]+-[0-9]+)*$").match(values).hasMatch()) {
            caption.setText("图格式示例：3,1-2-4,2-3-5");
            return;
        }
        if (group.checkedId() < 12 && !values.isEmpty() &&
            !QRegularExpression("^-?[0-9]+(?:,-?[0-9]+)*$").match(values).hasMatch()) {
            caption.setText("请用逗号分隔整数");
            return;
        }
        auto raw = QString("%1;%2;%3;%4")
                       .arg(op.currentData().toString())
                       .arg(index.value())
                       .arg(needsValue() ? value.value() : 0)
                       .arg(values);
        req.setRawHeader("X-List", raw.toLatin1());
        auto reply = net.get(req);
        QObject::connect(reply, &QNetworkReply::finished, &window, [&, reply, requestId] {
            auto bytes = reply->readAll();
            reply->deleteLater();
            if (requestId != serial)
                return;
            frames = QJsonDocument::fromJson(bytes).array();
            if (frames.isEmpty()) {
                caption.setText(bytes.isEmpty() ? "请先启动仓颉服务" : QString::fromUtf8(bytes));
                if (test) {
                    qWarning() << caption.text() << op.currentData();
                    app.exit(2);
                }
                return;
            }
            reset.setEnabled(true);
            play.setEnabled(true);
            save.setEnabled(true);
            seek.setEnabled(true);
            seek.setRange(0, frames.size() - 1);
            seek.setValue(0);
            show(0);
            if (test) {
                int k = group.checkedId();
                bool ok = scene.data["kind"].toString() == examples[k].kind;
                for (int t = 0; t < frames.size(); t++) {
                    seek.setValue(t);
                    ok = ok && source.matches(frames[t].toObject()["source"].toObject()) &&
                         scene.data == frames[t].toObject()["data"].toObject() && !scene.grab().isNull();
                }
                ok = ok && scene.complete;
                if (k <= 1) {
                    const QVector<int> expected =
                        op.currentIndex() == 0 ? QVector<int>{1, 3, 2} : QVector<int>{1};
                    ok = ok && scene.order() == expected;
                }
                if (k == 2) {
                    const QStringList expected = {"12  ·  24  ·  36  ·  48", "12  ·  24", "空"};
                    ok = ok && scene.result() == expected[op.currentIndex()];
                }
                if (k == 3) {
                    const QStringList expected = {"8  ·  16  ·  42", "42  ·  8  ·  16  ·  32",
                                                  "8  ·  16  ·  32  ·  42", "16  ·  32", "8  ·  16"};
                    ok = ok && scene.result() == expected[op.currentIndex()];
                }
                if (k == 4)
                    ok = ok && scene.data["cap"].toInt() == (op.currentIndex() == 0 ? 11 : 5);
                if (k == 5 || k == 6)
                    for (int t = 1; t < scene.data["a"].toArray().size(); t++) {
                        auto a = scene.data["a"].toArray();
                        ok = ok && a[t - 1].toInt() <= a[t].toInt();
                    }
                follow.click();
                ok = ok && source.isHidden() && !plot.grab().isNull();
                follow.click();
                ok = ok && !source.isHidden() && source.matches(frames.last().toObject()["source"].toObject());
                prev.click();
                ok = ok && !scene.complete;
                reset.click();
                ok = ok && seek.value() == 0;
                if (!ok) {
                    qWarning() << "Verification failed" << k << op.currentData();
                    app.exit(3);
                    return;
                }
                if (qEnvironmentVariableIsSet("LAB_SHOTS") && op.currentIndex() == 0) {
                    seek.setValue(frames.size() / 2);
                    window.layout()->activate();
                    window.grab().save(qEnvironmentVariable("LAB_SHOTS") + "/qt-" + examples[k].kind +
                                       ".png");
                }
                if (op.currentIndex() + 1 < op.count()) {
                    op.setCurrentIndex(op.currentIndex() + 1);
                    run.click();
                } else if (k + 1 < examples.size())
                    group.button(k + 1)->click();
                else
                    app.exit(0);
            }
        });
    });
    QObject::connect(&group, &QButtonGroup::idClicked, [&](int k) {
        const auto &e = examples[k];
        static const QStringList hints = {
            "沿 head 读取 · 橙色为当前操作",
            "绿色 next 向右 · 蓝色 prev 向左 · 0 表示空指针",
            "后进先出 · 容量 10",
            "从左至右为逻辑顺序 · 容量 10",
            "链地址法 · 不重复插入 · 装填因子超过 1 前扩容",
            "首元素作基准 · 紫色为基准 · 橙色为指针",
            "大顶堆 · 数组与树同步 · 绿色为有序区",
            "初始序列按层排列 · 位置 2p 为左子，2p+1 为右子",
            "比较路径 · 双分支删除使用中序后继",
            "BF = 左高 − 右高 · 支持 LL、LR、RL、RR",
            "四阶 B 树 · 每页 1 至 3 键 · 分裂、借位、合并",
            "红黑着色 · 黑色空叶省略 · 删除时修复双黑",
            "有向图 · 紫色在栈，绿色已完成",
            "有向图 · 同层同色 · 右侧为队列",
            "有向图 · 依次输出零入度顶点，检查环",
            "无向图 · 绿色为入树边 · 0 表示无前驱",
            "无向图 · 按权取边，同色同集合",
            "有向无环图 · 正推最早时间，逆推最迟时间",
            "有向图 · 非负权 · 绿色为已确定，0 表示无前驱",
            "有向图 · 每格为距离 / 下一跳，∞ 表示不可达",
        };
        title.setText(e.name);
        hint.setText(hints[k]);
        hint.setToolTip(hints[k]);
        directory.ensureWidgetVisible(group.button(k), 0, 5);
        legend.setVisible(k != 2 && k != 3 && k != 5 && k != 6);
        input.setText(e.input);
        value.setValue(e.value);
        index.setValue(k == 7 ? 6 : 2);
        position.setText(k == 7 ? "层序位置" : "位置（从 1 起）");
        description.setText(k >= 12 ? "顶点数，起点-终点-权重，…（权重 0–99）" : "初始数据 · 最多 10 个整数，逗号分隔");
        number.setText(k >= 12 ? "起点" : "数值");
        input.setToolTip(k >= 12
                             ? "1 至 7 个顶点，权重 0 至 99。Prim 与 Kruskal 使用无向图，其余使用有向图"
                             : "逗号分隔，最多 10 个整数");
        position.setVisible(k < 2);
        index.setVisible(k < 2);
        op.clear();
        for (auto item : e.actions)
            op.addItem(item.section(' ', 1), item.section(' ', 0, 0));
        run.click();
    });
    QObject::connect(&input, &QLineEdit::returnPressed, &run, &QPushButton::click);
    if (test)
        window.setAttribute(Qt::WA_DontShowOnScreen);
    window.show();
    group.button(0)->click();
    return app.exec();
}
