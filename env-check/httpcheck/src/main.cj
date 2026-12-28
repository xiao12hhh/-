package httpcheck
import stdx.net.http.ServerBuilder
main() {
    let server = ServerBuilder().addr("127.0.0.1").port(18746).build()
    server.distributor.register("/check", {ctx => ctx.responseBuilder.body("DS HTTP OK")})
    server.serve()
}
