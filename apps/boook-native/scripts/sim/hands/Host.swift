import SwiftUI

// An Xcode UI test needs an app of its own to start from; the test works in the BOOOK app that is already open.
@main
struct Host: App {
  var body: some Scene { WindowGroup { Text("Hands") } }
}
