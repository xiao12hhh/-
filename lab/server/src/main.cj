package dsdemo
import std.fs.{File, Path}
import stdx.net.http.ServerBuilder

main() {
    let html = String.fromUtf8(File.readFrom(Path("web/index.html")))
    let js = String.fromUtf8(File.readFrom(Path("web/d3.min.js")))
    let server = ServerBuilder().addr("127.0.0.1").port(18749).build()
    server.distributor.register("/", {ctx => ctx.responseBuilder.header("Content-Type","text/html; charset=utf-8").body(html)})
    server.distributor.register("/d3.min.js", {ctx => ctx.responseBuilder.header("Content-Type","text/javascript").body(js)})
    server.distributor.register("/list", {ctx =>
        let raw = ctx.request.headers.getFirst("X-List") ?? ""
        let result = Trace().run(raw)
        ctx.responseBuilder.header("Cache-Control","no-store").header("Content-Type","text/plain; charset=utf-8").body(result)
    })
    server.serve()
}
