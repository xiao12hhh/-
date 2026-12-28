#include <QtWidgets>
#include <QtNetwork>

struct Diagram : QWidget {
    QJsonObject data;
    QVector<int> order() const {
        QVector<int> ids;
        int id=data["head"].toInt();
        while(id && !ids.contains(id)){
            ids << id;
            for(auto n:data["nodes"].toArray()) if(n.toObject()["id"].toInt()==id){
                id=n.toObject()["next"].toInt();break;
            }
        }
        return ids;
    }
    void paintEvent(QPaintEvent*) override {
        QPainter p(this);p.setRenderHint(QPainter::Antialiasing);
        p.fillRect(rect(),QColor("#f2f7f6"));
        if(data.isEmpty()) return;
        auto ids=order();
        int stray=data["detached"].toInt(), focus=data["focus"].toInt();
        int count=ids.size();
        qreal gap=qMin(150.,(width()-50.)/(count+2));
        qreal left=(width()-(count+1)*gap)/2;
        QHash<int,QPointF> pos;
        for(int i=0;i<count;i++)pos[ids[i]]={left+(i+1)*gap,100};
        pos[0]={left+(count+1)*gap,100};
        for(auto n:data["nodes"].toArray())if(stray && n.toObject()["id"].toInt()==stray)
            pos[stray]={pos[n.toObject()["next"].toInt()].x()-gap*.55,230};
        qreal w=qMin(46.,gap*.36);
        auto arrow=[&](QPointF a,int target){
            QLineF l(a,pos[target]);if(l.length()<1)return;
            auto v=l.unitVector().p2()-a;
            auto tip=l.p2()-v*(w+3);
            auto t=QPointF(-v.y(),v.x());
            p.setPen(QPen(QColor("#416775"),2));p.drawLine(a,tip);
            p.drawLine(tip,tip-v*8+t*4);p.drawLine(tip,tip-v*8-t*4);
        };
        arrow({left+w*.75,100},data["head"].toInt());
        for(auto value:data["nodes"].toArray()){
            auto n=value.toObject();arrow(pos[n["id"].toInt()],n["next"].toInt());
        }
        auto label=[&](QPointF pt,QString s){p.drawText(QRectF(pt.x()-48,pt.y()-14,96,28),Qt::AlignCenter,s);};
        p.setPen(QColor("#264953"));label({left,100},"head");label(pos[0],"NULL");
        for(auto value:data["nodes"].toArray()){
            auto n=value.toObject();int id=n["id"].toInt();auto pt=pos[id];
            bool hot=id==focus||id==stray;
            p.setPen(QPen(QColor(hot?"#b95c16":"#08796c"),2));
            p.setBrush(QColor(hot?"#ffecd8":"#ffffff"));
            p.drawRoundedRect(QRectF(pt.x()-w,pt.y()-25,w*2,50),8,8);
            label(pt,QString::number(n["value"].toInt()));label(pt-QPointF(0,44),"#"+QString::number(id));
        }
    }
};

int main(int argc,char**argv){
    QApplication app(argc,argv);
    QWidget window;window.setWindowTitle("单链表实验 · Qt / C++");
    window.resize(1130,590);window.setMinimumSize(1000,560);
    window.setStyleSheet("QWidget{font: 15px 'Microsoft YaHei'; color:#193942;background:white} QPushButton,QLineEdit,QComboBox,QSpinBox{border:1px solid #aac6c4;border-radius:6px;padding:8px} QPushButton:hover{background:#ddf5ef} QPushButton:disabled{color:#9ab2b2}");
    QVBoxLayout root(&window);root.setContentsMargins(25,20,25,24);root.setSpacing(15);
    QLabel title("单链表   /   指针与结点");title.setStyleSheet("font-size:24px;font-weight:bold");root.addWidget(&title);
    QHBoxLayout form;root.addLayout(&form);
    QLineEdit input("12,24");input.setPlaceholderText("留空表示空表");
    QComboBox op;op.addItems({"插入","删除"});
    QSpinBox index,value;index.setRange(1,11);index.setValue(2);value.setRange(-999,999);value.setValue(18);
    QPushButton run("生成步骤");form.addWidget(new QLabel("初始值"));form.addWidget(&input,1);form.addWidget(&op);
    form.addWidget(new QLabel("位置"));form.addWidget(&index);form.addWidget(new QLabel("数值"));form.addWidget(&value);form.addWidget(&run);
    Diagram scene;root.addWidget(&scene,1);
    QLabel caption;root.addWidget(&caption);
    QSlider seek(Qt::Horizontal);root.addWidget(&seek);
    QHBoxLayout row;root.addLayout(&row);
    QPushButton reset("重置"),prev("上一步"),play("播放"),next("下一步");
    for(auto b:{&reset,&prev,&play,&next})row.addWidget(b);
    QComboBox speed;speed.addItems({"0.5×","1×","2×"});speed.setCurrentIndex(1);row.addWidget(&speed);
    QTimer timer;timer.setInterval(1200);QJsonArray frames;
    auto stop=[&]{timer.stop();play.setText("播放");};
    auto show=[&](int i){
        if(frames.isEmpty())return;
        auto f=frames[i].toObject();scene.data=f["data"].toObject();scene.update();
        caption.setText(QString("%1 / %2    %3    ·    %4").arg(i+1).arg(frames.size()).arg(f["op"].toString(),f["caption"].toString()));
        prev.setEnabled(i>0);next.setEnabled(i+1<frames.size());if(!next.isEnabled())stop();
    };
    QObject::connect(&seek,&QSlider::valueChanged,show);
    QObject::connect(&timer,&QTimer::timeout,[&]{seek.setValue(seek.value()+1);});
    QObject::connect(&play,&QPushButton::clicked,[&]{if(timer.isActive()){stop();return;}if(!next.isEnabled())seek.setValue(0);timer.start();play.setText("暂停");});
    QObject::connect(&next,&QPushButton::clicked,[&]{stop();seek.setValue(seek.value()+1);});
    QObject::connect(&prev,&QPushButton::clicked,[&]{stop();seek.setValue(seek.value()-1);});
    QObject::connect(&reset,&QPushButton::clicked,[&]{stop();seek.setValue(0);});
    QObject::connect(&speed,&QComboBox::currentIndexChanged,[&](int i){timer.setInterval(2400>>i);});
    QObject::connect(&op,&QComboBox::currentIndexChanged,[&](int i){value.setEnabled(!i);});
    QNetworkAccessManager net;net.setProxy(QNetworkProxy::NoProxy);
    const bool test=app.arguments().contains("--verify");
    QObject::connect(&run,&QPushButton::clicked,[&]{
        stop();run.setEnabled(false);frames=QJsonArray();scene.data={};scene.update();caption.setText("正在读取仓颉事件…");
        for(auto b:{&reset,&prev,&play,&next})b->setEnabled(false);
        QNetworkRequest req(QUrl("http://127.0.0.1:18749/list"));req.setTransferTimeout(5000);
        QString raw=QString("%1;%2;%3;%4").arg(op.currentIndex()?"delete":"insert").arg(index.value()).arg(value.value()).arg(input.text().trimmed().replace("，",",").replace(QRegularExpression("\\s*,\\s*"),","));
        req.setRawHeader("X-List",raw.toLatin1());
        auto reply=net.get(req);
        QObject::connect(reply,&QNetworkReply::finished,&window,[&,reply]{
            auto bytes=reply->readAll();reply->deleteLater();run.setEnabled(true);
            frames=QJsonDocument::fromJson(bytes).array();
            if(frames.isEmpty()){caption.setText(bytes.isEmpty()?"请先启动仓颉服务":QString::fromUtf8(bytes));if(test)app.exit(2);return;}
            reset.setEnabled(true);play.setEnabled(true);seek.setRange(0,frames.size()-1);seek.setValue(0);show(0);
            if(test){
                seek.setValue(5);bool ok=scene.order()==QVector<int>{1,3,2};
                prev.click();prev.click();
                ok=ok&&scene.order()==QVector<int>{1,2}&&scene.data["detached"].toInt()==3&&scene.data["nodes"].toArray().at(2).toObject()["next"].toInt()==2;
                app.exit(ok&&!window.grab().isNull()?0:3);
            }
        });
    });
    window.show();run.click();return app.exec();
}
