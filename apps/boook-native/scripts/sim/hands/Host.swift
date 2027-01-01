import SwiftUI
import UIKit

struct Plain: UIViewRepresentable {
  func makeUIView(context: Context) -> UITextField { let f = UITextField(); f.accessibilityLabel = "Plain"; f.borderStyle = .roundedRect; return f }
  func updateUIView(_ v: UITextField, context: Context) {}
}
@main struct Host: App { var body: some Scene { WindowGroup { Plain().frame(height: 44).padding(40) } } }
