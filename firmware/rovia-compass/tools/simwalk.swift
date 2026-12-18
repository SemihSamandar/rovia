// ROVIA pusula — Mac'ten yürüyüş simülasyonu (telefon gerekmez).
//
// Sanal bir yaya Apple yürüme rotasını izleyerek duraklar arasında yürür; Mac, telefonun
// yaptığını yapar: eğik (3D) harita karesini çekip rotayı çizer ve BLE ile karta yollar,
// yön, manevra ve mesafe mesajlarını gönderir. Protokol: docs/ble-protocol.md
//
// Kart aynı anda tek cihaza bağlanır: telefon bağlıysa önce onu ayır.
//
// Bluetooth izni için uygulama paketi olarak çalışır (komut satırından doğrudan çalışınca macOS
// izin açıklaması olmadığı için kapatır). Derleyip başlatmak: firmware/rovia-compass/tools/simwalk.sh
import AppKit
import CoreBluetooth
import MapKit

// Çıktı günlüğe satır satır düşsün.
setvbuf(stdout, nil, _IOLBF, 0)

// MARK: - Ayarlar

let speed = CommandLine.arguments.count > 1 ? Double(CommandLine.arguments[1]) ?? 2.5 : 2.5
let start = CLLocationCoordinate2D(latitude: 41.01110, longitude: 28.97700)  // Gülhane tramvay durağı yakını
let stops = [
  CLLocationCoordinate2D(latitude: 41.0086, longitude: 28.9802),  // Ayasofya
  CLLocationCoordinate2D(latitude: 41.0054, longitude: 28.9768),  // Sultanahmet Camii
]
// Uygulamadaki NAV_CAMERA ile aynı.
let pitch = 72.0, camDistance = 100.0, ahead = 25.0
let sizePt = 160.0, px = 240.0

let serviceUUID = CBUUID(string: "7a1e0001-5f3c-4b8e-9d2a-0c0f0a0b0001")
let navUUID = CBUUID(string: "7a1e0002-5f3c-4b8e-9d2a-0c0f0a0b0001")

// MARK: - Coğrafya

func rad(_ d: Double) -> Double { d * .pi / 180 }
func deg(_ r: Double) -> Double { r * 180 / .pi }

func dist(_ a: CLLocationCoordinate2D, _ b: CLLocationCoordinate2D) -> Double {
  CLLocation(latitude: a.latitude, longitude: a.longitude)
    .distance(from: CLLocation(latitude: b.latitude, longitude: b.longitude))
}

func bearing(_ a: CLLocationCoordinate2D, _ b: CLLocationCoordinate2D) -> Double {
  let la1 = rad(a.latitude), la2 = rad(b.latitude), dl = rad(b.longitude - a.longitude)
  let y = sin(dl) * cos(la2), x = cos(la1) * sin(la2) - sin(la1) * cos(la2) * cos(dl)
  return (deg(atan2(y, x)) + 360).truncatingRemainder(dividingBy: 360)
}

func move(_ c: CLLocationCoordinate2D, _ brg: Double, _ m: Double) -> CLLocationCoordinate2D {
  let d = m / 6_371_000, b = rad(brg), la = rad(c.latitude), lo = rad(c.longitude)
  let la2 = asin(sin(la) * cos(d) + cos(la) * sin(d) * cos(b))
  let lo2 = lo + atan2(sin(b) * sin(d) * cos(la), cos(d) - sin(la) * sin(la2))
  return CLLocationCoordinate2D(latitude: deg(la2), longitude: deg(lo2))
}

func rel(_ d: Double) -> Double {
  var r = d.truncatingRemainder(dividingBy: 360)
  if r > 180 { r -= 360 }
  if r < -180 { r += 360 }
  return r
}

// MARK: - Rota

struct Leg {
  var line: [CLLocationCoordinate2D]
  var cum: [Double]
  var maneuvers: [Int]  // manevra köşe indeksleri
  var total: Double { cum.last ?? 0 }
}

func coords(_ pl: MKPolyline) -> [CLLocationCoordinate2D] {
  var out = [CLLocationCoordinate2D](repeating: .init(), count: pl.pointCount)
  pl.getCoordinates(&out, range: NSRange(location: 0, length: pl.pointCount))
  return out
}

func makeLeg(_ line: [CLLocationCoordinate2D], _ stepStarts: [CLLocationCoordinate2D]) -> Leg {
  var cum: [Double] = [0]
  for i in 1..<line.count { cum.append(cum[i - 1] + dist(line[i - 1], line[i])) }
  var idx: [Int] = []
  var from = 0
  for s in stepStarts {
    var best = from, bd = Double.infinity
    for i in from..<line.count where dist(line[i], s) < bd { bd = dist(line[i], s); best = i }
    if best > 0 { idx.append(best) }
    from = best
  }
  return Leg(line: line, cum: cum, maneuvers: idx)
}

func walkingLeg(_ a: CLLocationCoordinate2D, _ b: CLLocationCoordinate2D) async -> Leg {
  let req = MKDirections.Request()
  req.source = MKMapItem(placemark: MKPlacemark(coordinate: a))
  req.destination = MKMapItem(placemark: MKPlacemark(coordinate: b))
  req.transportType = .walking
  if let r = try? await MKDirections(request: req).calculate().routes.first {
    let starts = r.steps.filter { !$0.instructions.isEmpty && $0.polyline.pointCount > 0 }
      .map { coords($0.polyline)[0] }
    for s in r.steps where !s.instructions.isEmpty { print("  ↳", s.instructions) }
    return makeLeg(coords(r.polyline), starts)
  }
  print("  (rota alınamadı, düz çizgi)")
  return makeLeg([a, b], [b])
}

// Turn: 0 yok, 1 düz, 2 hafif sol, 3 sol, 4 keskin sol, 5 hafif sağ, 6 sağ, 7 keskin sağ, 8 geri, 9 varış
func classify(_ inB: Double, _ outB: Double) -> UInt8 {
  let d = rel(outB - inB), a = abs(d)
  if a < 25 { return 1 }
  if a > 165 { return 8 }
  if d < 0 { return a < 60 ? 2 : a < 135 ? 3 : 4 }
  return a < 60 ? 5 : a < 135 ? 6 : 7
}

// MARK: - Mesajlar

func u16(_ v: Int) -> [UInt8] { let x = UInt16(clamping: max(0, v)); return [UInt8(x & 0xff), UInt8(x >> 8)] }
func i16(_ v: Double) -> [UInt8] {
  let x = UInt16(bitPattern: Int16(clamping: Int(v.rounded()))); return [UInt8(x & 0xff), UInt8(x >> 8)]
}

// MARK: - 3D kare

struct Frame { var jpeg: Data; var user: (Double, Double); var stops: [(Double, Double)] }

func snapshot(pos: CLLocationCoordinate2D, heading: Double, route: [CLLocationCoordinate2D],
              stops: [CLLocationCoordinate2D]) async -> Frame? {
  let o = MKMapSnapshotter.Options()
  o.camera = MKMapCamera(lookingAtCenter: move(pos, heading, ahead), fromDistance: camDistance,
                         pitch: CGFloat(pitch), heading: heading)
  o.size = CGSize(width: sizePt, height: sizePt)
  o.preferredConfiguration = MKStandardMapConfiguration()
  o.appearance = NSAppearance(named: .aqua)
  guard let snap = try? await MKMapSnapshotter(options: o).start() else { return nil }

  let k = px / sizePt
  // snapshot.point: AppKit koordinatı (sol-alt köken). Kart sol-üst köken ister.
  func toPx(_ p: CGPoint) -> (Double, Double) { (p.x * k, (sizePt - p.y) * k) }
  func visible(_ c: CLLocationCoordinate2D) -> CGPoint? {
    if abs(rel(bearing(pos, c) - heading)) > 100, dist(pos, c) > 25 { return nil }
    let p = snap.point(for: c)
    guard p.x.isFinite, p.y.isFinite, abs(p.x) < sizePt * 4, abs(p.y) < sizePt * 4 else { return nil }
    return p
  }

  let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(px), pixelsHigh: Int(px),
                             bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
                             colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
  rep.size = NSSize(width: sizePt, height: sizePt)
  NSGraphicsContext.saveGraphicsState()
  NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
  snap.image.draw(in: NSRect(x: 0, y: 0, width: sizePt, height: sizePt))
  let path = NSBezierPath()
  var open = false
  for c in route {
    if let p = visible(c) { open ? path.line(to: p) : path.move(to: p); open = true } else { open = false }
  }
  path.lineCapStyle = .round; path.lineJoinStyle = .round
  NSColor.white.setStroke(); path.lineWidth = 5.5; path.stroke()
  NSColor(red: 0.10, green: 0.45, blue: 0.91, alpha: 1).setStroke(); path.lineWidth = 3.5; path.stroke()
  NSGraphicsContext.restoreGraphicsState()
  guard let jpeg = rep.representation(using: .jpeg, properties: [.compressionFactor: 0.45]) else { return nil }

  let u = toPx(snap.point(for: pos))
  let sp = stops.map { c -> (Double, Double) in
    if let p = visible(c) { return toPx(p) }
    let r = rad(rel(bearing(pos, c) - heading))
    return (u.0 + sin(r) * 1000, u.1 - cos(r) * 1000)
  }
  return Frame(jpeg: jpeg, user: u, stops: sp)
}

// MARK: - BLE

final class Link: NSObject, CBCentralManagerDelegate, CBPeripheralDelegate {
  var central: CBCentralManager!
  var peripheral: CBPeripheral?
  var nav: CBCharacteristic?
  var ready: CheckedContinuation<Void, Never>?

  func connect() async {
    await withCheckedContinuation { c in
      ready = c
      central = CBCentralManager(delegate: self, queue: .main)
    }
  }

  func centralManagerDidUpdateState(_ c: CBCentralManager) {
    switch c.state {
    case .poweredOn:
      print("Kart aranıyor…")
      c.scanForPeripherals(withServices: [serviceUUID])
    case .unauthorized: print("Bluetooth izni yok (Sistem Ayarları › Gizlilik › Bluetooth)."); exit(1)
    case .poweredOff: print("Bluetooth kapalı."); exit(1)
    default: break
    }
  }

  func centralManager(_ c: CBCentralManager, didDiscover p: CBPeripheral, advertisementData: [String: Any], rssi: NSNumber) {
    print("Bulundu:", p.name ?? "?", "RSSI", rssi)
    c.stopScan()
    peripheral = p
    p.delegate = self
    c.connect(p)
  }

  func centralManager(_ c: CBCentralManager, didConnect p: CBPeripheral) { p.discoverServices([serviceUUID]) }

  func centralManager(_ c: CBCentralManager, didDisconnectPeripheral p: CBPeripheral, error: Error?) {
    print("Bağlantı koptu."); exit(1)
  }

  func peripheral(_ p: CBPeripheral, didDiscoverServices error: Error?) {
    guard let s = p.services?.first(where: { $0.uuid == serviceUUID }) else { return }
    p.discoverCharacteristics([navUUID], for: s)
  }

  func peripheral(_ p: CBPeripheral, didDiscoverCharacteristicsFor s: CBService, error: Error?) {
    nav = s.characteristics?.first(where: { $0.uuid == navUUID })
    print("Bağlandı. Yazma boyu:", p.maximumWriteValueLength(for: .withoutResponse))
    ready?.resume(); ready = nil
  }

  var maxLen: Int { peripheral?.maximumWriteValueLength(for: .withoutResponse) ?? 20 }

  @MainActor func write(_ bytes: [UInt8]) async {
    guard let p = peripheral, let n = nav else { return }
    while !p.canSendWriteWithoutResponse { try? await Task.sleep(nanoseconds: 3_000_000) }
    p.writeValue(Data(bytes), for: n, type: .withoutResponse)
  }

  var frame: UInt8 = 0
  @MainActor func sendImage(_ f: Frame, heading: Double) async {
    frame &+= 1
    let maxPts = min(16, (maxLen - 11) / 4)
    let pts = f.stops.prefix(maxPts)
    var begin: [UInt8] = [0x05, frame] + u16(f.jpeg.count) + i16(f.user.0) + i16(f.user.1)
      + u16(Int(heading.rounded()) % 360) + [UInt8(pts.count)]
    for p in pts { begin += i16(p.0) + i16(p.1) }
    await write(begin)
    let chunk = maxLen - 4
    let bytes = [UInt8](f.jpeg)
    var off = 0
    while off < bytes.count {
      await write([0x06, frame] + u16(off) + bytes[off..<min(off + chunk, bytes.count)])
      off += chunk
    }
  }
}

// MARK: - Yürüyüş

@MainActor func run() async {
  let link = Link()
  await link.connect()

  print("Rotalar alınıyor…")
  var legs: [Leg] = []
  var from = start
  for s in stops { legs.append(await walkingLeg(from, s)); from = s }

  var heading = 0.0
  var lastFrame = Date.distantPast
  var sending = false
  var warned = Set<String>()

  for (li, leg) in legs.enumerated() {
    print(String(format: "Durak %d: %.0f m", li + 1, leg.total))
    var along = 0.0
    while true {
      along = min(leg.total, along + speed)
      var i = 1
      while i < leg.line.count - 1 && leg.cum[i] < along { i += 1 }
      let seg = leg.cum[i] - leg.cum[i - 1]
      let f = seg > 0 ? (along - leg.cum[i - 1]) / seg : 1
      let a = leg.line[i - 1], b = leg.line[i]
      let pos = CLLocationCoordinate2D(latitude: a.latitude + (b.latitude - a.latitude) * f,
                                       longitude: a.longitude + (b.longitude - a.longitude) * f)
      if seg > 0.5 { heading = bearing(a, b) }
      let stop = stops[li]
      let toStop = dist(pos, stop)

      // Sıradaki manevra
      var turn: UInt8 = 9, mDist = leg.total - along
      if let k = leg.maneuvers.firstIndex(where: { leg.cum[$0] > along + 0.5 }) {
        let at = leg.maneuvers[k]
        mDist = leg.cum[at] - along
        if at < leg.line.count - 1, k < leg.maneuvers.count - 1 || at < leg.line.count - 2 {
          turn = classify(bearing(leg.line[at - 1], leg.line[at]), bearing(leg.line[at], leg.line[at + 1]))
        }
        if mDist <= 20, [2, 3, 4, 8, 5, 6, 7].contains(turn), !warned.contains("\(li)-\(at)") {
          warned.insert("\(li)-\(at)")
          await link.write([0x02, [2, 3, 4, 8].contains(turn) ? 0x01 : 0x02])
        }
      }

      await link.write([0x08] + u16(Int(heading.rounded()) % 360))
      await link.write([0x01] + u16(Int(bearing(pos, stop).rounded()) % 360) + u16(Int(toStop.rounded())))
      await link.write([0x07, turn] + u16(Int((mDist / 5).rounded() * 5)))
      print(String(format: "  %4.0f/%4.0f m  yön %3.0f°  manevra %d @ %3.0f m  durağa %4.0f m",
                   along, leg.total, heading, turn, mDist, toStop))

      // 3D kare: öncekinin gönderimi bitmişse
      if !sending && Date().timeIntervalSince(lastFrame) > 0.9 {
        sending = true
        lastFrame = Date()
        let route = Array(leg.line[(i - 1)...]) + legs.dropFirst(li + 1).flatMap { $0.line }
        let remainingStops = Array(stops[li...])
        let h = heading
        Task { @MainActor in
          if let fr = await snapshot(pos: pos, heading: h, route: [pos] + route.dropFirst(), stops: remainingStops) {
            await link.sendImage(fr, heading: h)
          }
          sending = false
        }
      }

      if along >= leg.total { break }
      try? await Task.sleep(nanoseconds: 1_000_000_000)
    }
    print("Varıldı.")
    await link.write([0x02, 0x03])
    try? await Task.sleep(nanoseconds: 4_000_000_000)
  }
  await link.write([0x03])
  print("Simülasyon bitti.")
  exit(0)
}

Task { @MainActor in await run() }
RunLoop.main.run()
