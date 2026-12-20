import Foundation
import Synchronization

public final class OIDNodeWebSocketSession: WebSocketSessioning, Sendable {
    public enum Role: String, Sendable { case node, `operator` }

    private let tunnel: OIDNodeTunnel
    private let origin: URL
    private let role: Role
    public var requiredGatewayRole: String? {
        self.role.rawValue
    }

    public init(tunnel: OIDNodeTunnel, logicalOrigin: URL, role: Role = .node) {
        self.tunnel = tunnel
        self.origin = logicalOrigin
        self.role = role
    }

    public func makeWebSocketTask(url: URL) -> WebSocketTaskBox {
        self.makeWebSocketTask(request: URLRequest(url: url))
    }

    public func makeWebSocketTask(request: URLRequest) -> WebSocketTaskBox {
        WebSocketTaskBox(task: OIDNodeWebSocketTask(
            tunnel: self.tunnel, origin: self.origin, request: request, role: self.role.rawValue))
    }

    public func prepareWorkerWebSocket() async throws -> WebSocketTaskBox {
        guard self.role == .node else { throw OIDNodeTransportError.wrongRoute }
        guard var components = URLComponents(url: self.origin, resolvingAgainstBaseURL: false) else {
            throw OIDNodeTransportError.wrongRoute
        }
        components.path = "/__o__/worker"
        components.query = nil
        components.fragment = nil
        guard let url = components.url else { throw OIDNodeTransportError.wrongRoute }
        let task = OIDNodeWebSocketTask(
            tunnel: self.tunnel, origin: self.origin, request: URLRequest(url: url), role: "worker")
        try await task.prepare()
        return WebSocketTaskBox(task: task)
    }

    public func prepareWebSocket(request: URLRequest) async throws -> WebSocketTaskBox {
        guard self.role == .operator else { throw OIDNodeTransportError.wrongRoute }
        let task = OIDNodeWebSocketTask(
            tunnel: self.tunnel, origin: self.origin, request: request, role: self.role.rawValue)
        try await task.prepare()
        return WebSocketTaskBox(task: task)
    }

    public func shutdown() async {
        await self.tunnel.shutdown()
    }
}

actor OIDNodeWebSocketIO {
    private let tunnel: OIDNodeTunnel
    private let origin: URL
    private let request: URLRequest
    private let role: String
    private var opening: Task<OIDNodeFrameReader, Error>?
    private var reader: OIDNodeFrameReader?
    private var writer: Task<Void, Error>?
    private var stopped = false
    private var receiving = false
    private var connectSent = false

    init(tunnel: OIDNodeTunnel, origin: URL, request: URLRequest, role: String) {
        self.tunnel = tunnel
        self.origin = origin
        self.request = request
        self.role = role
    }

    func open() async throws -> OIDNodeFrameReader {
        if self.stopped { throw OIDNodeTransportError.closed }
        if let reader = self.reader { return reader }
        if let opening = self.opening { return try await self.waitForOpen(opening) }
        guard let url = self.request.url,
              url.scheme == "wss" || url.scheme == "ws",
              url.host == self.origin.host, url.port == self.origin.port,
              url.user == nil, url.password == nil, url.fragment == nil,
              self.role == "worker" ? url.path == "/__o__/worker" : (url.path.isEmpty || url.path == "/"),
              let components = URLComponents(url: url, resolvingAgainstBaseURL: false)
        else { throw OIDNodeTransportError.wrongRoute }
        let path = (components.percentEncodedPath.isEmpty ? "/" : components.percentEncodedPath) +
            (components.percentEncodedQuery.map { "?" + $0 } ?? "")
        let headers = (self.request.allHTTPHeaderFields ?? [:]).sorted { $0.key < $1.key }.map { [$0.key, $0.value] }
        let head = try OIDNodeTunnelCodec.requestHead(path: path, headers: headers)
        let tunnel = self.tunnel
        let task = Task {
            let stream = try await tunnel.openStream()
            let reader = OIDNodeFrameReader(stream: stream)
            do {
                try await AurotroneIDNodeDeadline(.seconds(10), clock: .init()) {
                    try await stream.write(head)
                    guard let bytes = try await reader.next(limit: OIDNodeTunnelProtocol.maximumHeadBytes) else {
                        throw OIDNodeTransportError.truncatedFrame
                    }
                    let response = try OIDNodeTunnelCodec.responseHead(bytes)
                    guard response.status == 101 else {
                        throw OIDNodeTransportError.upgradeRejected(response.status)
                    }
                    guard response.selectedProtocol == nil else {
                        throw OIDNodeTransportError.invalidHead
                    }
                    await tunnel.received()
                }
                return reader
            } catch {
                await stream.reset(code: 4)
                await stream.stop(code: 4)
                throw error
            }
        }
        self.opening = task
        do {
            let reader = try await self.waitForOpen(task)
            if self.stopped {
                await reader.stream.reset(code: 4)
                await reader.stream.stop(code: 4)
                throw OIDNodeTransportError.closed
            }
            self.opening = nil
            self.reader = reader
            return reader
        } catch {
            self.opening = nil
            throw error
        }
    }

    private func waitForOpen(_ task: Task<OIDNodeFrameReader, Error>) async throws -> OIDNodeFrameReader {
        try await withTaskCancellationHandler {
            try Task.checkCancellation()
            return try await task.value
        } onCancel: {
            task.cancel()
            Task { await self.abort() }
        }
    }

    func send(_ message: URLSessionWebSocketTask.Message, lifetime: WebSocketRequestLifetime? = nil) async throws {
        let task = try self.enqueue(message, lifetime: lifetime)
        try await withTaskCancellationHandler {
            try await task.value
        } onCancel: {
            task.cancel()
        }
    }

    func enqueue(
        _ message: URLSessionWebSocketTask.Message,
        lifetime: WebSocketRequestLifetime? = nil) throws -> Task<Void, Error>
    {
        if self.stopped { throw OIDNodeTransportError.closed }
        let payload: OIDNodeTunnelCodec.Message
        let data: Data
        switch message {
        case let .string(text): data = Data(text.utf8)
            payload = .text(text)
        case let .data(bytes): data = bytes
            payload = .binary(bytes)
        @unknown default: throw OIDNodeTransportError.unsupportedOpcode
        }
        if !self.connectSent {
            guard let object = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
                  object["type"] as? String == "req", object["method"] as? String == "connect",
                  let params = object["params"] as? [String: Any], params["role"] as? String == self.role,
                  self.role != "worker" || params["admission"] is [String: Any],
                  self.role == "operator" || params["scopes"] == nil || (params["scopes"] as? [String]) == []
            else { throw OIDNodeTransportError.nodeRoleRequired }
            self.connectSent = true
        }
        let frame = try OIDNodeTunnelCodec.message(payload)
        let previous = self.writer
        let task = Task {
            if let previous { _ = try? await previous.value }
            try Task.checkCancellation()
            let reader = try await self.open()
            if let lifetime, !lifetime.performIfActive({}, onFinish: {}) { throw CancellationError() }
            try Task.checkCancellation()
            do { try await reader.stream.write(frame) } catch {
                await self.abort()
                throw error
            }
        }
        self.writer = task
        return task
    }

    private func abort() async {
        self.stopped = true
        self.opening?.cancel()
        if let reader = self.reader {
            await reader.stream.reset(code: 4)
            await reader.stream.stop(code: 4)
        }
        self.reader = nil
    }

    func receive() async throws -> URLSessionWebSocketTask.Message {
        guard !self.receiving else { throw OIDNodeTransportError.malformedFrame }
        self.receiving = true
        defer { self.receiving = false }
        let reader = try await self.open()
        guard let frame = try await reader.next(limit: OIDNodeTunnelProtocol.maximumFrameBytes) else {
            throw OIDNodeTransportError.closed
        }
        await self.tunnel.received()
        do {
            switch try OIDNodeTunnelCodec.decodeMessage(frame) {
            case let .text(text): return .string(text)
            case let .binary(bytes): return .data(bytes)
            case let .close(code, reason):
                await self.close(code: code, reason: reason)
                throw OIDNodeTransportError.webSocketClosed(code, reason)
            }
        } catch {
            await self.close(code: nil, reason: "")
            throw error
        }
    }

    func ping() async throws {
        _ = try await self.open()
        try await self.tunnel.checkLiveness()
    }

    func close(code: UInt16?, reason: String) async {
        guard !self.stopped else { return }
        self.stopped = true
        self.opening?.cancel()
        self.writer?.cancel()
        let previous = self.writer
        self.writer = nil
        if let reader = self.reader {
            let stream = reader.stream
            do {
                try await AurotroneIDNodeDeadline(.seconds(1), clock: .init()) {
                    try await withTaskCancellationHandler {
                        if let previous { _ = try? await previous.value }
                        try Task.checkCancellation()
                        try await stream.write(OIDNodeTunnelCodec.message(.close(code, reason)))
                        try await stream.finish()
                    } onCancel: {
                        Task { await stream.reset(code: 4) }
                    }
                }
            } catch {
                await stream.reset(code: 4)
            }
            await stream.stop(code: 4)
        }
        self.reader = nil
    }
}

private final class OIDNodeWebSocketTask: WebSocketRequestSending, Sendable {
    private let io: OIDNodeWebSocketIO
    private let taskState = Mutex<URLSessionTask.State>(.suspended)

    init(tunnel: OIDNodeTunnel, origin: URL, request: URLRequest, role: String) {
        self.io = OIDNodeWebSocketIO(tunnel: tunnel, origin: origin, request: request, role: role)
    }

    var state: URLSessionTask.State {
        self.taskState.withLock { $0 }
    }

    func prepare() async throws {
        do {
            _ = try await self.io.open()
            try Task.checkCancellation()
            self.taskState.withLock { $0 = .running }
        } catch {
            await self.io.close(code: nil, reason: "")
            self.taskState.withLock { $0 = .completed }
            throw error
        }
    }

    func resume() {
        let start = self.taskState.withLock { state in
            guard state == .suspended else { return false }
            state = .running
            return true
        }
        if start {
            Task {
                do { _ = try await self.io.open() } catch {
                    await self.io.close(code: nil, reason: "")
                    self.taskState.withLock { $0 = .completed }
                }
            }
        }
    }

    func cancel(with closeCode: URLSessionWebSocketTask.CloseCode, reason: Data?) {
        self.taskState.withLock { $0 = .canceling }
        Task {
            await self.io.close(
                code: UInt16(exactly: closeCode.rawValue),
                // swiftlint:disable:next optional_data_string_conversion
                reason: reason.map { String(decoding: $0, as: UTF8.self) } ?? "")
            self.taskState.withLock { $0 = .completed }
        }
    }

    func send(_ message: URLSessionWebSocketTask.Message) async throws {
        try await self.io.send(message)
    }

    func sendRequest(_ message: URLSessionWebSocketTask.Message, lifetime: WebSocketRequestLifetime) async throws {
        try await self.io.send(message, lifetime: lifetime)
    }

    func sendPing(pongReceiveHandler: @escaping @Sendable (Error?) -> Void) {
        Task {
            do { try await self.io.ping()
                pongReceiveHandler(nil)
            } catch { pongReceiveHandler(error) }
        }
    }

    func receive() async throws -> URLSessionWebSocketTask.Message {
        try await self.io.receive()
    }

    func receive(completionHandler: @escaping @Sendable (Result<URLSessionWebSocketTask.Message, Error>) -> Void) {
        Task {
            do { try await completionHandler(.success(self.receive())) } catch { completionHandler(.failure(error)) }
        }
    }
}
