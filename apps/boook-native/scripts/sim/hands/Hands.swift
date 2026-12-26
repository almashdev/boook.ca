import XCTest

// What a picture alone cannot show: a finger in the real app. Started by ../look.mjs --hands on the screen that is already open.
// From its environment: OUT (folder), NAME (the picture's name), LABEL (the field to type in), WANT and NEVER (words that must
// and must not be on the screen, with | between them). The log says which of those words it met, never what else is there.
@MainActor final class Hands: XCTestCase {
  private let app = XCUIApplication(bundleIdentifier: "ca.boook.app")
  private let env = ProcessInfo.processInfo.environment

  private func wait(_ s: Double) { Thread.sleep(forTimeInterval: s) }
  private func start() { continueAfterFailure = false; app.activate(); wait(1.5) }
  /// the iPhone Duo has two screens: each gives a picture, the one that is off a black one
  private func shot(_ step: String = "") {
    for (n, s) in XCUIScreen.screens.enumerated() {
      let file = "\(env["OUT"] ?? "/tmp")/\(env["NAME"] ?? "hands")\(step)\(n > 0 ? "-screen\(n + 1)" : "").png"
      try? s.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: file))
    }
  }
  private func words(_ key: String) -> [String] { (env[key] ?? "").split(separator: "|").map(String.init) }
  private func has(_ word: String) -> Bool { app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS[c] %@", word)).firstMatch.exists }
  /// a slow drag at the edge, so nothing under the finger is pressed
  private func up() {
    let from = app.coordinate(withNormalizedOffset: CGVector(dx: 0.02, dy: 0.7)), to = app.coordinate(withNormalizedOffset: CGVector(dx: 0.02, dy: 0.3))
    from.press(forDuration: 0.05, thenDragTo: to, withVelocity: .default, thenHoldForDuration: 0.1)
  }
  private func reach(_ e: XCUIElement) -> Bool {
    for _ in 0..<60 { if e.exists && e.isHittable && e.frame.maxY < app.frame.maxY - 90 { return true }; up() }
    return false
  }

  func testWords() {
    start()
    let want = words("WANT"), end = Date().addingTimeInterval(20)
    while !want.allSatisfy(has) && Date() < end { wait(1) }
    shot()
    for w in want { XCTAssertTrue(has(w), "the screen does not say \"\(w)\"") }
    for w in words("NEVER") { XCTAssertFalse(has(w), "the screen says \"\(w)\"") }
  }

  func testType() {
    start()
    let label = env["LABEL"] ?? "", mine = NSPredicate(format: "label == %@", label)
    let field = app.descendants(matching: .any).matching(NSCompoundPredicate(andPredicateWithSubpredicates: [mine, NSPredicate(format: "elementType == 49 OR elementType == 52")])).firstMatch
    XCTAssertTrue(reach(field), "the field \"\(label)\" could not be reached")
    field.tap(); wait(2)
    for l in ["Continue", "Not Now"] where app.buttons[l].exists && app.keyboards.count > 0 { app.buttons[l].tap(); wait(1) } // the keyboard's own first-time tips
    let keys = app.keyboards.firstMatch
    XCTAssertTrue(keys.waitForExistence(timeout: 8), "no keyboard came up")
    app.typeText("A quiet place near the lake"); wait(1.5)
    shot()
    print("SEEN field \(Int(field.frame.minY)) to \(Int(field.frame.maxY)), keyboard from \(Int(keys.frame.minY))")
    XCTAssertTrue(((field.value as? String) ?? "").contains("near the lake"), "the words did not arrive in the field")
    XCTAssertLessThanOrEqual(field.frame.maxY, keys.frame.minY + 1, "the keyboard covers the field")
  }

  func testPhoto() {
    start()
    let choose = app.buttons["Choose photos"].firstMatch
    XCTAssertTrue(reach(choose), "no button Choose photos")
    choose.tap(); wait(5); shot("-library")
    let one = app.images.matching(NSPredicate(format: "label BEGINSWITH 'Photo'")).firstMatch
    XCTAssertTrue(one.waitForExistence(timeout: 30), "the photo library shows no photo")
    one.tap(); wait(1.5)
    for l in ["Add", "Done"] where app.buttons[l].firstMatch.isHittable { app.buttons[l].firstMatch.tap(); break }
    wait(8); shot()
  }
}
