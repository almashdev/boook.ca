import XCTest

// What a picture alone cannot show: a finger in the real app. Started by ../look.mjs --hands on the screen that is already open.
// From its environment: OUT (folder), NAME (the picture's name), LABEL (the field to type in), PRESS (the start of
// the name of a button that opens the sheet with that field), WANT and NEVER (words that must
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
  /// A drag near the left edge, so nothing under the finger is pressed. In points from the app's own corner, and at 3% of the width:
  /// on the open iPhone Duo a part of the window's size, or a drag further in, does not move the page.
  private func drag(_ a: Double = 0.7, _ b: Double = 0.35) {
    let size = app.frame.size, corner = app.coordinate(withNormalizedOffset: .zero)
    let at = { (y: Double) in corner.withOffset(CGVector(dx: size.width * 0.03, dy: size.height * y)) }
    at(a).press(forDuration: 0.05, thenDragTo: at(b)); wait(0.8)
  }
  private func reach(_ e: XCUIElement) -> Bool {
    var still = 0, last = CGRect.zero
    for _ in 0..<60 {
      if e.exists && e.isHittable && e.frame.maxY < app.frame.maxY - 90 { return true }
      if e.exists && e.frame.midY < app.frame.minY + 90 { drag(0.35, 0.7) } else { drag() }
      let now = e.exists ? e.frame : .zero
      still = now == last ? still + 1 : 0; last = now
      if still == 4 { break } // the page does not move under the finger
    }
    print("SEEN screen \(Int(app.frame.width)) by \(Int(app.frame.height)), there \(e.exists), at \(Int(last.minY)) to \(Int(last.maxY))")
    shot("-stopped")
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
    let label = env["LABEL"] ?? "", mine = NSPredicate(format: "label == %@ OR label == %@", label, "\(label) \(label)") // a box whose hint is its name says it twice while it is empty
    let field = app.descendants(matching: .any).matching(NSCompoundPredicate(andPredicateWithSubpredicates: [mine, NSPredicate(format: "elementType == 49 OR elementType == 52")])).firstMatch
    if let press = env["PRESS"] {
      let button = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", press)).firstMatch
      XCTAssertTrue(button.waitForExistence(timeout: 20) && reach(button), "the button \"\(press)\" could not be reached")
      button.tap(); wait(1.5)
    }
    XCTAssertTrue(reach(field), "the field \"\(label)\" could not be reached")
    field.tap(); wait(2)
    for l in ["Continue", "Not Now"] where app.buttons[l].exists && app.keyboards.count > 0 { app.buttons[l].tap(); wait(1) } // the keyboard's own first-time tips
    let keys = app.keyboards.firstMatch
    XCTAssertTrue(keys.waitForExistence(timeout: 8), "no keyboard came up")
    app.typeText("A quiet place near the lake"); wait(1.5)
    shot()
    print("SEEN field \(Int(field.frame.minY)) to \(Int(field.frame.maxY)), keyboard from \(Int(keys.frame.minY))")
    let words = (field.value as? String) ?? ""
    XCTAssertTrue(words.hasSuffix("A quiet place near the lake"), "the field says \"\(words)\", not what was typed")
    XCTAssertLessThanOrEqual(field.frame.maxY, keys.frame.minY + 1, "the keyboard covers the field")
  }

  /// a stroke down, one up and one sideways in the signature box: the page must neither scroll nor close under the finger
  func testSign() {
    start()
    let pad = app.descendants(matching: .any).matching(NSPredicate(format: "label == 'Draw your signature'")).matching(NSPredicate(format: "elementType != 48")).firstMatch
    let far = pad.waitForExistence(timeout: 20) && !pad.isHittable
    XCTAssertTrue(reach(pad), "the signature box could not be reached")
    wait(1)
    let before = pad.frame
    for (a, b) in [((0.2, 0.15), (0.25, 0.85)), ((0.4, 0.85), (0.45, 0.15)), ((0.1, 0.5), (0.9, 0.55))] {
      let from = pad.coordinate(withNormalizedOffset: CGVector(dx: a.0, dy: a.1)), to = pad.coordinate(withNormalizedOffset: CGVector(dx: b.0, dy: b.1))
      from.press(forDuration: 0.05, thenDragTo: to, withVelocity: .default, thenHoldForDuration: 0.1); wait(1)
      XCTAssertTrue(pad.exists, "a stroke closed the page")
      XCTAssertEqual(pad.frame.minY, before.minY, accuracy: 1, "a stroke moved the page")
    }
    shot()
    XCTAssertTrue(has("Signature drawn"), "the strokes were not kept")
    if far { drag(0.3, 0.7); wait(1); XCTAssertNotEqual(pad.frame.minY, before.minY, "the page is stuck after signing") }
  }

  func testPhoto() {
    start()
    let choose = app.buttons["Choose photos"].firstMatch
    XCTAssertTrue(reach(choose), "no button Choose photos")
    choose.tap(); wait(5); shot("-library")
    let one = app.images.matching(NSPredicate(format: "label BEGINSWITH 'Photo'")).firstMatch
    XCTAssertTrue(one.waitForExistence(timeout: 30), "the photo library shows no photo")
    wait(3); one.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap(); wait(1.5) // the library belongs to another app: its pictures may say they cannot be tapped
    for l in ["Add", "Done"] where app.buttons[l].firstMatch.isHittable { app.buttons[l].firstMatch.tap(); break }
    wait(8); shot()
  }

  /// how a field takes letters at a pace: 0 is all at once
  func testLab() {
    continueAfterFailure = false
    let app = XCUIApplication(bundleIdentifier: env["APP"] ?? "ca.boook.app")
    if env["APP"] != nil { app.launch() } else { app.activate() }
    wait(1.5)
    let label = env["LABEL"] ?? "", pace = Double(env["PACE"] ?? "0") ?? 0
    let field = app.descendants(matching: .any).matching(NSPredicate(format: "label == %@ AND (elementType == 49 OR elementType == 52)", label)).firstMatch
    if env["APP"] == nil {
      if let press = env["PRESS"] { let b = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", press)).firstMatch; XCTAssertTrue(b.waitForExistence(timeout: 20) && reach(b), "no button"); b.tap(); wait(1.5) }
      XCTAssertTrue(reach(field), "no field")
    } else { XCTAssertTrue(field.waitForExistence(timeout: 20), "no field") }
    field.tap(); wait(2)
    for l in ["Continue", "Not Now"] where app.buttons[l].exists && app.keyboards.count > 0 { app.buttons[l].tap(); wait(1) }
    let words = "A quiet place near the lake", from = Date()
    if env["KEYS"] != nil {
      for ch in words { let k = ch == " " ? "space" : String(ch); let key = app.keyboards.keys[k].exists ? app.keyboards.keys[k] : app.keyboards.buttons[k]; key.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap() }
    } else if pace == 0 { app.typeText(words) } else { for ch in words { app.typeText(String(ch)); wait(pace) } }
    let took = Date().timeIntervalSince(from); wait(1.5)
    print("SEEN \((field.value as? String) ?? "") | \(Int(took * 1000 / 27)) ms a letter")
  }
}
