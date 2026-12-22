import ExpoModulesCore
import MapKit
import UIKit

struct Coordinate: Record {
  @Field var latitude: Double = 0
  @Field var longitude: Double = 0
}

/// Pusula ekranı için eğik (3D) navigasyon karesi.
struct NavSnapshotOptions: Record {
  @Field var latitude: Double = 0
  @Field var longitude: Double = 0
  @Field var heading: Double = 0
  @Field var pitch: Double = 72
  /// Kameradan bakılan noktaya eğik uzaklık (metre).
  @Field var distance: Double = 100
  /// Bakılan nokta kullanıcının bu kadar önünde: kullanıcı görüntünün alt kısmında kalır.
  @Field var ahead: Double = 25
  /// Görüntü noktada; scale ile çarpılınca piksel. 160 × 1,5 = 240 (yazılar 1,5 kat büyük).
  @Field var sizePt: Double = 160
  @Field var scale: Double = 1.5
  @Field var quality: Double = 0.5
  @Field var route: [Coordinate] = []
  @Field var stops: [Coordinate] = []
}

private func toRad(_ d: Double) -> Double { d * .pi / 180 }

private func move(_ c: CLLocationCoordinate2D, bearing: Double, meters: Double) -> CLLocationCoordinate2D {
  let d = meters / 6_371_000, b = toRad(bearing)
  let la = toRad(c.latitude), lo = toRad(c.longitude)
  let la2 = asin(sin(la) * cos(d) + cos(la) * sin(d) * cos(b))
  let lo2 = lo + atan2(sin(b) * sin(d) * cos(la), cos(d) - sin(la) * sin(la2))
  return CLLocationCoordinate2D(latitude: la2 * 180 / .pi, longitude: lo2 * 180 / .pi)
}

private func bearing(_ a: CLLocationCoordinate2D, _ b: CLLocationCoordinate2D) -> Double {
  let la1 = toRad(a.latitude), la2 = toRad(b.latitude), dLo = toRad(b.longitude - a.longitude)
  let y = sin(dLo) * cos(la2)
  let x = cos(la1) * sin(la2) - sin(la1) * cos(la2) * cos(dLo)
  return atan2(y, x) * 180 / .pi
}

private func relative(_ deg: Double) -> Double {
  var r = deg.truncatingRemainder(dividingBy: 360)
  if r > 180 { r -= 360 }
  if r < -180 { r += 360 }
  return r
}

/// MKLocalSearchCompleter sarmalayıcısı: her yeni sorguda bekleyen eski cevabı boş listeyle kapatır.
/// Tüm çağrılar ve delegate geri dönüşleri ana iş parçacığındadır.
final class PlaceCompleter: NSObject, MKLocalSearchCompleterDelegate {
  private let completer = MKLocalSearchCompleter()
  private var pending: ((Result<[MKLocalSearchCompletion], Error>) -> Void)?
  private var results: [MKLocalSearchCompletion] = []
  /// JS'e gönderilen öneriler, kimlikleriyle. Completer aynı sorgu için listeyi birkaç kez
  /// güncelleyebilir; ekranda duran öneri yine de çözülebilsin diye ayrıca saklanır.
  private var issued: [String: MKLocalSearchCompletion] = [:]
  private var issuedOrder: [String] = []
  private var nextId = 0

  override init() {
    super.init()
    completer.delegate = self
    completer.resultTypes = [.address, .pointOfInterest]
  }

  func suggest(_ query: String, region: MKCoordinateRegion, done: @escaping (Result<[MKLocalSearchCompletion], Error>) -> Void) {
    pending?(.success([]))
    pending = nil
    // Aynı sorgu için delegate yeniden çağrılmaz: eldeki sonucu döndür.
    if query == completer.queryFragment && !completer.isSearching {
      done(.success(results))
      return
    }
    pending = done
    completer.region = region
    completer.queryFragment = query
  }

  /// Önerilere kimlik verir ve saklar; en eski kayıtlar 300'ü aşınca atılır.
  func issue(_ list: [MKLocalSearchCompletion]) -> [String] {
    let ids = list.map { c -> String in
      nextId += 1
      let id = String(nextId)
      issued[id] = c
      issuedOrder.append(id)
      return id
    }
    if issuedOrder.count > 300 {
      for old in issuedOrder.prefix(issuedOrder.count - 300) { issued[old] = nil }
      issuedOrder.removeFirst(issuedOrder.count - 300)
    }
    return ids
  }

  func completion(for id: String) -> MKLocalSearchCompletion? { issued[id] }

  func completerDidUpdateResults(_ c: MKLocalSearchCompleter) {
    results = c.results
    pending?(.success(results))
    pending = nil
  }

  func completer(_ c: MKLocalSearchCompleter, didFailWithError error: Error) {
    results = []
    pending?(.success([]))
    pending = nil
  }
}

/// Duraklar arasında Apple'ın yürüme rotasını hesaplar (internet gerekir).
public class RoviaDirectionsModule: Module {
  /// Yalnızca ana iş parçacığında kullanılır (MKLocalSearchCompleter gereği).
  private lazy var completer = PlaceCompleter()

  public func definition() -> ModuleDefinition {
    Name("RoviaDirections")

    /// Telefondaki navigasyon kamerasıyla aynı eğik görünümü JPEG olarak çeker, rotayı perspektife
    /// uygun çizer. Kullanıcının ve durakların görüntüdeki piksel konumlarını da döndürür.
    /// Kameranın arkasında kalan durak için konum, ekran kenarına iğnelenecek yönde uzak bir noktadır.
    AsyncFunction("navSnapshot") { (o: NavSnapshotOptions) async throws -> [String: Any] in
      let user = CLLocationCoordinate2D(latitude: o.latitude, longitude: o.longitude)
      let size = CGSize(width: o.sizePt, height: o.sizePt)

      let options = MKMapSnapshotter.Options()
      options.camera = MKMapCamera(
        lookingAtCenter: move(user, bearing: o.heading, meters: o.ahead),
        fromDistance: o.distance, pitch: CGFloat(o.pitch), heading: o.heading)
      options.size = size
      options.traitCollection = UITraitCollection(traitsFrom: [
        UITraitCollection(displayScale: o.scale),
        UITraitCollection(userInterfaceStyle: .light),
      ])
      if #available(iOS 17.0, *) {
        options.preferredConfiguration = MKStandardMapConfiguration()
      } else {
        options.mapType = .standard
      }

      let snap = try await MKMapSnapshotter(options: options).start()

      // Görüntüde (ya da makul yakınında) olan, kameranın önündeki nokta.
      let limit = o.sizePt * 4
      func project(_ c: CLLocationCoordinate2D) -> CGPoint? {
        if abs(relative(bearing(user, c) - o.heading)) > 100,
          CLLocation(latitude: c.latitude, longitude: c.longitude)
            .distance(from: CLLocation(latitude: user.latitude, longitude: user.longitude)) > 25
        {
          return nil  // arkada kalan nokta: izdüşümü güvenilmez
        }
        let p = snap.point(for: c)
        guard p.x.isFinite, p.y.isFinite, abs(p.x) < limit, abs(p.y) < limit else { return nil }
        return p
      }

      let format = UIGraphicsImageRendererFormat()
      format.scale = o.scale
      format.opaque = true
      let image = UIGraphicsImageRenderer(size: size, format: format).image { ctx in
        snap.image.draw(at: .zero)
        let cg = ctx.cgContext
        let path = CGMutablePath()
        var open = false
        for c in o.route {
          if let p = project(CLLocationCoordinate2D(latitude: c.latitude, longitude: c.longitude)) {
            open ? path.addLine(to: p) : path.move(to: p)
            open = true
          } else {
            open = false
          }
        }
        cg.setLineCap(.round)
        cg.setLineJoin(.round)
        cg.addPath(path)
        cg.setStrokeColor(UIColor.white.cgColor)
        cg.setLineWidth(5.5)
        cg.strokePath()
        cg.addPath(path)
        cg.setStrokeColor(UIColor(red: 0.10, green: 0.45, blue: 0.91, alpha: 1).cgColor)
        cg.setLineWidth(3.5)
        cg.strokePath()
      }

      guard let jpeg = image.jpegData(compressionQuality: o.quality) else {
        throw Exception(name: "EncodeFailed", description: "JPEG üretilemedi")
      }

      let s = o.scale
      let u = snap.point(for: user)
      let stops: [[String: Double]] = o.stops.map { c in
        let coord = CLLocationCoordinate2D(latitude: c.latitude, longitude: c.longitude)
        if let p = project(coord) { return ["x": p.x * s, "y": p.y * s] }
        // Görünmüyor: kullanıcıdan durağın göreli yönüne doğru uzak bir nokta (kart kenara iğneler).
        let rel = toRad(relative(bearing(user, coord) - o.heading))
        return ["x": u.x * s + sin(rel) * 1000, "y": u.y * s - cos(rel) * 1000]
      }

      return [
        "jpeg": jpeg.base64EncodedString(),
        "user": ["x": u.x * s, "y": u.y * s],
        "stops": stops,
      ]
    }

    /// Ardışık noktalar arasındaki yürüme rotalarını tek bir çizgide birleştirir; manevraları
    /// (Apple'ın cihaz dilindeki talimatı ve manevra noktası) da döndürür.
    /// Bir bacak bulunamazsa o bacak düz çizgi olarak eklenir; hiçbiri bulunamazsa hata verir.
    /// Yazarken yer önerileri (Apple Haritalar'daki otomatik tamamlama): otel, sokak, semt.
    /// Sonuçlarda koordinat yoktur; seçilen öneri `resolvePlace` ile konuma çevrilir.
    AsyncFunction("suggestPlaces") { (query: String, center: Coordinate, radius: Double, promise: Promise) in
      self.completer.suggest(
        query,
        region: MKCoordinateRegion(
          center: CLLocationCoordinate2D(latitude: center.latitude, longitude: center.longitude),
          latitudinalMeters: radius * 2,
          longitudinalMeters: radius * 2
        )
      ) { result in
        switch result {
        case .success(let list):
          let top = Array(list.prefix(15))
          let ids = self.completer.issue(top)
          promise.resolve(zip(ids, top).map { id, c in
            ["id": id, "name": c.title, "detail": c.subtitle]
          })
        case .failure(let error):
          promise.reject("SuggestFailed", error.localizedDescription)
        }
      }
    }.runOnQueue(.main)

    /// `suggestPlaces` önerisini konuma çevirir; bulunamazsa null.
    AsyncFunction("resolvePlace") { (id: String) async throws -> [String: Any]? in
      guard let completion = await MainActor.run(body: { self.completer.completion(for: id) }) else { return nil }
      let response = try await MKLocalSearch(request: MKLocalSearch.Request(completion: completion)).start()
      guard let item = response.mapItems.first else { return nil }
      let p = item.placemark
      return [
        "name": item.name ?? completion.title,
        "detail": completion.subtitle,
        "latitude": p.coordinate.latitude,
        "longitude": p.coordinate.longitude,
      ]
    }

    /// Bir yeri adıyla, merkez çevresinde arar (Apple Haritalar); en iyi beş sonucu koordinatlarıyla
    /// döndürür. Yapay zekânın önerdiği mekânların gerçek konumunu doğrulamak için.
    AsyncFunction("searchPlaces") { (query: String, center: Coordinate, radius: Double) async throws -> [[String: Any]] in
      let request = MKLocalSearch.Request()
      request.naturalLanguageQuery = query
      request.resultTypes = [.pointOfInterest, .address]
      request.region = MKCoordinateRegion(
        center: CLLocationCoordinate2D(latitude: center.latitude, longitude: center.longitude),
        latitudinalMeters: radius * 2,
        longitudinalMeters: radius * 2
      )
      guard let response = try? await MKLocalSearch(request: request).start() else { return [] }
      return response.mapItems.prefix(5).map { item in
        let p = item.placemark
        return [
          "name": item.name ?? query,
          "detail": p.title ?? "",
          "latitude": p.coordinate.latitude,
          "longitude": p.coordinate.longitude,
        ]
      }
    }

    AsyncFunction("walkingRoute") { (points: [Coordinate]) async throws -> [String: Any] in
      guard points.count >= 2 else { return ["line": [], "steps": []] }

      var line: [CLLocationCoordinate2D] = []
      var steps: [[String: Any]] = []
      var found = 0
      for i in 0..<(points.count - 1) {
        let from = CLLocationCoordinate2D(latitude: points[i].latitude, longitude: points[i].longitude)
        let to = CLLocationCoordinate2D(latitude: points[i + 1].latitude, longitude: points[i + 1].longitude)

        let request = MKDirections.Request()
        request.source = MKMapItem(placemark: MKPlacemark(coordinate: from))
        request.destination = MKMapItem(placemark: MKPlacemark(coordinate: to))
        request.transportType = .walking

        var leg: [CLLocationCoordinate2D] = [from, to]
        if let route = try? await MKDirections(request: request).calculate().routes.first {
          let polyline = route.polyline
          var coords = [CLLocationCoordinate2D](repeating: kCLLocationCoordinate2DInvalid, count: polyline.pointCount)
          polyline.getCoordinates(&coords, range: NSRange(location: 0, length: polyline.pointCount))
          if !coords.isEmpty {
            leg = coords
            found += 1
          }
          // İlk adım "başla"dır (talimatsız); sonrakilerin ilk noktası manevra noktasıdır.
          for step in route.steps where !step.instructions.isEmpty && step.polyline.pointCount > 0 {
            let at = step.polyline.points()[0].coordinate
            steps.append([
              "latitude": at.latitude,
              "longitude": at.longitude,
              "instruction": step.instructions,
            ])
          }
        }
        // Bacaklar uç uca eklenir; ortak noktayı iki kez yazma.
        line.append(contentsOf: line.isEmpty ? leg : Array(leg.dropFirst()))
      }

      if found == 0 {
        throw Exception(name: "NoRoute", description: "Yürüme rotası bulunamadı")
      }
      return [
        "line": line.map { ["latitude": $0.latitude, "longitude": $0.longitude] },
        "steps": steps,
      ]
    }
  }
}
