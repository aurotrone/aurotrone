import XCTest
@testable import OChatUI

final class ChatComposerSlashQueryTests: XCTestCase {
    func testPanelCompletesTheNameBeingTyped() {
        XCTAssertEqual(OChatComposer.slashQuery(forDraft: "/"), "")
        XCTAssertEqual(OChatComposer.slashQuery(forDraft: "/emil"), "emil")
        XCTAssertEqual(OChatComposer.slashQuery(forDraft: "  /emil_design_eng"), "emil_design_eng")
    }

    func testSpaceAfterTheNameClosesThePanel() {
        XCTAssertNil(OChatComposer.slashQuery(forDraft: "/emil_design_eng "))
        XCTAssertNil(OChatComposer.slashQuery(forDraft: "/release check this"))
        XCTAssertNil(OChatComposer.slashQuery(forDraft: "/new\n"))
        XCTAssertNil(OChatComposer.slashQuery(forDraft: "/ "))
    }

    func testSkillKeepsThePanelForItsArgument() {
        XCTAssertEqual(OChatComposer.slashQuery(forDraft: "/skill"), "skill")
        XCTAssertEqual(OChatComposer.slashQuery(forDraft: "/skill "), "skill ")
        XCTAssertEqual(OChatComposer.slashQuery(forDraft: "/skill git"), "skill git")
        XCTAssertNil(OChatComposer.slashQuery(forDraft: "/skill github "))
    }

    func testOtherTextHasNoPanel() {
        XCTAssertNil(OChatComposer.slashQuery(forDraft: "hello /emil"))
        XCTAssertNil(OChatComposer.slashQuery(forDraft: "//not a command"))
    }
}
