import Cocoa
let rows = ["..########..", "..#.####.#..", "############", "############", "..########..", "..#.#..#.#.."] // the little creature, in blue pixels
let dir = CommandLine.arguments[1]
for (n, px) in [("16x16",16),("16x16@2x",32),("32x32",32),("32x32@2x",64),("128x128",128),("128x128@2x",256),("256x256",256),("256x256@2x",512),("512x512",512),("512x512@2x",1024)] {
  let b = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: px, pixelsHigh: px, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
  NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: b); let s = CGFloat(px) / 1024
  NSColor(red: 0.055, green: 0.06, blue: 0.075, alpha: 1).setFill(); NSBezierPath(roundedRect: NSRect(x: 100*s, y: 100*s, width: 824*s, height: 824*s), xRadius: 186*s, yRadius: 186*s).fill()
  NSGraphicsContext.current!.shouldAntialias = px > 64; NSColor(red: 0.23, green: 0.53, blue: 1, alpha: 1).setFill()
  let w = 50*s, h = 68*s, x0 = 512*s - 6*w, y0 = 512*s + 3*h
  for (r, t) in rows.enumerated() { for (c, k) in t.enumerated() where k == "#" { let x = (x0 + CGFloat(c)*w).rounded(), y = (y0 - CGFloat(r+1)*h).rounded(); NSRect(x: x, y: y, width: (x0 + CGFloat(c+1)*w).rounded() - x, height: (y0 - CGFloat(r)*h).rounded() - y).fill() } }
  try! b.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: "\(dir)/icon_\(n).png")) }
