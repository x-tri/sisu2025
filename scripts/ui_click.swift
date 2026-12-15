// Small macOS GUI automation helper for App Store Connect in the DSH browser.
// Compile: swiftc -O scripts/ui_click.swift -o /tmp/uiclick
// Usage:
//   /tmp/uiclick click 800 300
//   /tmp/uiclick type '1.1'
//   /tmp/uiclick scroll -20 3
//
// Uses CGEvent directly. System Events/osascript is denied (-25211) on this host.
import Foundation
import CoreGraphics

let args = CommandLine.arguments

func click(_ x: Double, _ y: Double) {
    let point = CGPoint(x: x, y: y)
    CGEvent(mouseEventSource: nil, mouseType: .mouseMoved, mouseCursorPosition: point, mouseButton: .left)?.post(tap: .cghidEventTap)
    usleep(120_000)
    CGEvent(mouseEventSource: nil, mouseType: .leftMouseDown, mouseCursorPosition: point, mouseButton: .left)?.post(tap: .cghidEventTap)
    usleep(80_000)
    CGEvent(mouseEventSource: nil, mouseType: .leftMouseUp, mouseCursorPosition: point, mouseButton: .left)?.post(tap: .cghidEventTap)
}

func typeText(_ text: String) {
    for character in text.utf16 {
        var value = character
        let down = CGEvent(keyboardEventSource: nil, virtualKey: 0, keyDown: true)!
        down.keyboardSetUnicodeString(stringLength: 1, unicodeString: &value)
        down.post(tap: .cghidEventTap)
        let up = CGEvent(keyboardEventSource: nil, virtualKey: 0, keyDown: false)!
        up.keyboardSetUnicodeString(stringLength: 1, unicodeString: &value)
        up.post(tap: .cghidEventTap)
        usleep(40_000)
    }
}

func scroll(_ lines: Int32, _ count: Int) {
    let point = CGPoint(x: 1000, y: 500)
    CGEvent(mouseEventSource: nil, mouseType: .mouseMoved, mouseCursorPosition: point, mouseButton: .left)?.post(tap: .cghidEventTap)
    usleep(100_000)
    for _ in 0..<count {
        CGEvent(scrollWheelEvent2Source: nil, units: .line, wheelCount: 1, wheel1: lines, wheel2: 0, wheel3: 0)?.post(tap: .cghidEventTap)
        usleep(60_000)
    }
}

if args.count >= 4, args[1] == "click", let x = Double(args[2]), let y = Double(args[3]) {
    click(x, y)
} else if args.count >= 3, args[1] == "type" {
    typeText(args[2])
} else if args.count >= 4, args[1] == "scroll", let lines = Int32(args[2]), let count = Int(args[3]) {
    scroll(lines, count)
} else {
    fputs("usage: uiclick click X Y | type TEXT | scroll LINES COUNT\n", stderr)
    exit(2)
}
