import Foundation

public actor OIDNodeHTTPStream {
    private let tunnel: OIDNodeTunnel
    private let reader: OIDNodeFrameReader
    private let stream: any OIDNodeStream
    private var head: Task<OIDNodeTunnelCodec.ResponseHead, Error>?
    private var writer: Task<Void, Error>?
    private var finishedBody = false
    private var canceled = false

    private init(tunnel: OIDNodeTunnel, stream: any OIDNodeStream) {
        self.tunnel = tunnel
        self.stream = stream
        self.reader = OIDNodeFrameReader(stream: stream)
    }

    public static func open(
        tunnel: OIDNodeTunnel, method: String, path: String, headers: [[String]] = []) async throws
        -> OIDNodeHTTPStream
    {
        let bytes = try OIDNodeTunnelCodec.requestHead(path: path, headers: headers, method: method)
        let stream = try await tunnel.openStream()
        do {
            try await AurotroneIDNodeDeadline(.seconds(10), clock: .init()) { try await stream.write(bytes) }
            return OIDNodeHTTPStream(tunnel: tunnel, stream: stream)
        } catch {
            await stream.reset(code: 4)
            await stream.stop(code: 4)
            throw error
        }
    }

    public func writeBody(_ bytes: Data) async throws {
        guard !self.canceled, !self.finishedBody else { throw OIDNodeTransportError.closed }
        let frame = try OIDNodeTunnelCodec.frame(bytes, limit: OIDNodeTunnelProtocol.maximumHTTPDataBytes)
        let previous = self.writer
        let stream = self.stream
        let task = Task {
            if let previous { try await previous.value }
            try Task.checkCancellation()
            try await AurotroneIDNodeDeadline(.seconds(120), clock: .init()) { try await stream.write(frame) }
        }
        self.writer = task
        do {
            try await withTaskCancellationHandler { try await task.value } onCancel: { task.cancel() }
        } catch {
            await self.cancel()
            throw error
        }
    }

    public func finishBody() async throws {
        guard !self.canceled, !self.finishedBody else { throw OIDNodeTransportError.closed }
        self.finishedBody = true
        do {
            if let writer = self.writer { try await writer.value }
            try Task.checkCancellation()
            try await self.stream.finish()
        } catch {
            await self.cancel()
            throw error
        }
    }

    public func responseHead() async throws -> OIDNodeTunnelCodec.ResponseHead {
        guard !self.canceled else { throw OIDNodeTransportError.closed }
        if let head = self.head { return try await self.waitForHead(head) }
        let reader = self.reader
        let tunnel = self.tunnel
        let task = Task {
            try await AurotroneIDNodeDeadline(.seconds(120), clock: .init()) {
                guard let bytes = try await reader.next(limit: OIDNodeTunnelProtocol.maximumHeadBytes) else {
                    throw OIDNodeTransportError.truncatedFrame
                }
                let response = try OIDNodeTunnelCodec.responseHead(bytes)
                guard response.status != 101 else { throw OIDNodeTransportError.invalidHead }
                await tunnel.received()
                return response
            }
        }
        self.head = task
        return try await self.waitForHead(task)
    }

    private func waitForHead(
        _ task: Task<OIDNodeTunnelCodec.ResponseHead, Error>) async throws
        -> OIDNodeTunnelCodec.ResponseHead
    {
        do {
            return try await withTaskCancellationHandler {
                try Task.checkCancellation()
                return try await task.value
            } onCancel: {
                task.cancel()
                Task { await self.cancel() }
            }
        } catch {
            await self.cancel()
            throw error
        }
    }

    public func nextBody() async throws -> Data? {
        _ = try await self.responseHead()
        let reader = self.reader
        do {
            let bytes = try await AurotroneIDNodeDeadline(.seconds(120), clock: .init()) {
                try await reader.next(limit: OIDNodeTunnelProtocol.maximumHTTPDataBytes)
            }
            if bytes != nil { await self.tunnel.received() }
            return bytes
        } catch {
            await self.cancel()
            throw error
        }
    }

    public func cancel() async {
        guard !self.canceled else { return }
        self.canceled = true
        self.head?.cancel()
        self.writer?.cancel()
        await self.stream.reset(code: 4)
        await self.stream.stop(code: 4)
    }
}
