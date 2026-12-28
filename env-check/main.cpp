#include <QApplication>
#include <QLabel>
#include <QWebSocket>
#include <iostream>
int main(int argc,char** argv){
 QApplication app(argc,argv);
 QWebSocket socket;
 QLabel label("Qt OK");
 if(label.grab().isNull())return 1;
 std::cout<<qVersion()<<" Widgets + WebSockets OK";
}
