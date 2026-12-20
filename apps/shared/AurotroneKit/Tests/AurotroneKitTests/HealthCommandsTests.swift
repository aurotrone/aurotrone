import Foundation
import Testing
@testable import OKit

struct HealthCommandsTests {
    @Test func `health summary periods use the node command wire values`() throws {
        #expect(OHealthCommand.summary.rawValue == "health.summary")
        #expect(OHealthSummaryPeriod.allCases.map(\.rawValue) == ["today"])

        let params = OHealthSummaryParams(period: .today)
        let data = try JSONEncoder().encode(params)
        #expect(String(decoding: data, as: UTF8.self) == #"{"period":"today"}"#)
    }
}
