import { PermissionsAndroid, Platform } from 'react-native';
import { BleManager, type Device, type Subscription } from 'react-native-ble-plx';
import { INTERESTS, type Interest } from './types';

/**
 * ROVIA pusula cihazı (ESP32) ile BLE iletişimi.
 * Protokolün tamamı: docs/ble-protocol.md
 *
 * Bütün hesap telefonda yapılır; pusula yalnızca gösterir, titreşir ve
 * düğme olaylarını geri gönderir.
 */
export const COMPASS_NAME_PREFIX = 'ROVIA';
export const SERVICE_UUID = '7a1e0001-5f3c-4b8e-9d2a-0c0f0a0b0001';
export const NAV_CHAR_UUID = '7a1e0002-5f3c-4b8e-9d2a-0c0f0a0b0001'; // write
export const BUTTON_CHAR_UUID = '7a1e0003-5f3c-4b8e-9d2a-0c0f0a0b0001'; // notify

export enum MsgType {
  Nav = 0x01,
  Haptic = 0x02,
  Idle = 0x03,
  // 0x04: v0.1'deki vektör harita, kaldırıldı.
  ImageBegin = 0x05,
  ImageData = 0x06,
  Guide = 0x07,
  Heading = 0x08,
  RouteBegin = 0x09,
  RouteData = 0x0a,
  Pose = 0x0b,
  Theme = 0x0c,
  View = 0x0d,
  // 0x0E–0x14: kartın SD kartındaki anlatım dosyaları (v0.7).
  Story = 0x15,
  Place = 0x16,
}

/**
 * Kartın harita çerçevesi (0x0D, v0.9). Kartta tek harita vardır; bunlar aynı haritanın üç çerçevesidir.
 * Kullanıcı karttaki BOOT düğmesine çift basarak da değiştirir.
 */
export enum CardView {
  /** Yürüyüş: kişi hep ekranın aynı noktasında, gidiş yönü yukarıda. */
  Walk = 0,
  /** Sıradaki durak yakından, etrafında ağır ağır dönerek. */
  Portrait = 1,
  /** Bütün rota, kuzey yukarıda. */
  Overview = 2,
}

/** Kart haritasının ışığı: saate göre (auto), hep gündüz ya da hep gece (0x0C Theme). */
export type MapLight = 'auto' | 'day' | 'night';

export function encodeView(view: CardView): string {
  return toBase64([MsgType.View, view]);
}

// ---- Olay günlüğü ---------------------------------------------------------------
// Demo sırasında telefon–pusula trafiğini izlemek için: uygulamadaki günlük paneli ve
// Metro terminali ("[pusula] ..." satırları) aynı olayları gösterir.
export interface CompassEvent {
  at: number;
  dir: 'tx' | 'rx' | 'info';
  text: string;
}
const eventListeners = new Set<(e: CompassEvent) => void>();
const eventHistory: CompassEvent[] = [];
export function compassEvents(): CompassEvent[] {
  return eventHistory.slice();
}
export function onCompassEvent(fn: (e: CompassEvent) => void): () => void {
  eventListeners.add(fn);
  return () => void eventListeners.delete(fn);
}
export function logCompass(dir: CompassEvent['dir'], text: string) {
  const e = { at: Date.now(), dir, text };
  eventHistory.push(e);
  if (eventHistory.length > 100) eventHistory.shift();
  console.log(`[pusula] ${dir} ${text}`);
  eventListeners.forEach((fn) => fn(e));
}
const lastLogged: Record<string, number> = {};
/** Sık gelen mesajlar (konum, yön) en çok `everyMs`'de bir yazılır. */
function logThrottled(key: string, everyMs: number, text: string) {
  const now = Date.now();
  if (now - (lastLogged[key] ?? 0) < everyMs) return;
  lastLogged[key] = now;
  logCompass('tx', text);
}

/** Kartın renk teması (Seyir görünümü). */
export enum Theme {
  Dusk = 0,
  Night = 1,
  Day = 2,
}

/** Harita düzleminde nokta, metre: x doğu, z kuzey (bkz. cardMap.ts). */
export interface MapPoint {
  x: number;
  z: number;
}

/** Rota ve konum birimi: 0,25 m (i16 ile ±8 km). */
const MAP_UNIT = 0.25;
const mapI16 = (m: number) => i16(m / MAP_UNIT);
/** Kartın tek seferde aldığı en çok rota noktası. */
export const ROUTE_MAX_POINTS = 320;
/** Harita düzlemi tek ve sabit (Tarihi Yarımada); mesajlardaki başlangıç kimliği. */
const MAP_ORIGIN_ID = 1;

export enum Haptic {
  TurnLeft = 0x01,
  TurnRight = 0x02,
  Arrived = 0x03,
}

export type ButtonEvent = 'confirm' | 'skip' | 'pause';
const BUTTONS: Record<number, ButtonEvent> = { 1: 'confirm', 2: 'skip', 3: 'pause' };

function toBase64(bytes: number[]): string {
  return btoa(String.fromCharCode(...bytes));
}

/** [type][bearing u16 LE][distance m u16 LE] */
export function encodeNav(bearingDeg: number, distanceM: number): string {
  const b = Math.round(((bearingDeg % 360) + 360) % 360);
  const d = Math.min(0xffff, Math.max(0, Math.round(distanceM)));
  return toBase64([MsgType.Nav, b & 0xff, b >> 8, d & 0xff, d >> 8]);
}

/** Kart görüntüsündeki piksel konumu (0–239; dışarıda da olabilir). */
export interface ImagePoint {
  x: number;
  y: number;
}

export const IMAGE_MAX_POINTS = 16;

function i16(v: number): [number, number] {
  const u = Math.min(32767, Math.max(-32768, Math.round(v))) & 0xffff;
  return [u & 0xff, u >> 8];
}

/**
 * [type][frame u8][size u16 LE][userX i16][userY i16][heading u16][n u8] then n × [x i16 LE][y i16 LE];
 * point 0 is the next stop.
 */
export function encodeImageBegin(
  frame: number,
  size: number,
  user: ImagePoint,
  headingDeg: number,
  points: ImagePoint[],
  maxPoints = IMAGE_MAX_POINTS,
): string {
  const pts = points.slice(0, maxPoints);
  const h = Math.round(((headingDeg % 360) + 360) % 360) % 360;
  const bytes = [
    MsgType.ImageBegin,
    frame & 0xff,
    size & 0xff,
    (size >> 8) & 0xff,
    ...i16(user.x),
    ...i16(user.y),
    h & 0xff,
    h >> 8,
    pts.length,
  ];
  for (const p of pts) bytes.push(...i16(p.x), ...i16(p.y));
  return toBase64(bytes);
}

/** [type][frame u8][offset u16 LE] then JPEG bytes. */
export function encodeImageData(frame: number, offset: number, chunk: Uint8Array): string {
  return toBase64([MsgType.ImageData, frame & 0xff, offset & 0xff, (offset >> 8) & 0xff, ...chunk]);
}

function base64ToBytes(b64: string): Uint8Array {
  // iOS snapshot base64'ü satır sonlu gelir.
  const bin = atob(b64.replace(/[\r\n]/g, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Manevra türü (Guide mesajı). */
export enum Turn {
  None = 0,
  Straight = 1,
  SlightLeft = 2,
  Left = 3,
  SharpLeft = 4,
  SlightRight = 5,
  Right = 6,
  SharpRight = 7,
  UTurn = 8,
  Arrive = 9,
}

/** [type][turn u8][distance m u16 LE] */
export function encodeGuide(turn: Turn, distanceM: number): string {
  const d = Math.min(0xffff, Math.max(0, Math.round(distanceM)));
  return toBase64([MsgType.Guide, turn, d & 0xff, d >> 8]);
}

/** [type][heading u16 LE] */
export function encodeHeading(headingDeg: number): string {
  const h = Math.round(((headingDeg % 360) + 360) % 360) % 360;
  return toBase64([MsgType.Heading, h & 0xff, h >> 8]);
}

/** [type][origin u8][count u16][stopX i16][stopZ i16] */
export function encodeRouteBegin(count: number, stop: MapPoint): string {
  return toBase64([MsgType.RouteBegin, MAP_ORIGIN_ID, count & 0xff, count >> 8, ...mapI16(stop.x), ...mapI16(stop.z)]);
}

/** [type][origin u8][start u16] then n × [x i16][z i16] */
export function encodeRouteData(start: number, points: MapPoint[]): string {
  const bytes = [MsgType.RouteData, MAP_ORIGIN_ID, start & 0xff, start >> 8];
  for (const p of points) bytes.push(...mapI16(p.x), ...mapI16(p.z));
  return toBase64(bytes);
}

/** [type][origin u8][x i16][z i16] */
export function encodePose(p: MapPoint): string {
  return toBase64([MsgType.Pose, MAP_ORIGIN_ID, ...mapI16(p.x), ...mapI16(p.z)]);
}

export function encodeTheme(theme: Theme): string {
  return toBase64([MsgType.Theme, theme]);
}

export function encodeHaptic(kind: Haptic): string {
  return toBase64([MsgType.Haptic, kind]);
}

/** Anlatım telefonda başladı/bitti (0x15, v0.8): kart bu sürede durağı yakından gösterir. */
export function encodeStory(on: boolean): string {
  return toBase64([MsgType.Story, on ? 1 : 0]);
}

/** Karta bildirilen yer (0x16, v0.9): günün durağı ya da aralardaki öneri. */
export interface CardPlace {
  at: MapPoint;
  kind: Interest;
  name: string;
  /** Bugünün durağı mı (kartta daha büyük iğne). */
  stop: boolean;
}
export const PLACES_MAX = 40;
const PLACE_NAME_BYTES = 40;

/** [type][index u8][count u8][kind u8][flags u8][x i16][z i16][ad UTF-8]; ad harf ortasından kesilmez. */
export function encodePlace(index: number, count: number, p: CardPlace): string {
  const name: number[] = [];
  for (const ch of p.name) {
    const bytes = utf8(ch);
    if (name.length + bytes.length > PLACE_NAME_BYTES) break;
    name.push(...bytes);
  }
  return toBase64([
    MsgType.Place,
    index,
    count,
    Math.max(0, INTERESTS.indexOf(p.kind)),
    p.stop ? 1 : 0,
    ...mapI16(p.at.x),
    ...mapI16(p.at.z),
    ...name,
  ]);
}

function utf8(ch: string): number[] {
  const c = ch.codePointAt(0) ?? 63;
  if (c < 0x80) return [c];
  if (c < 0x800) return [0xc0 | (c >> 6), 0x80 | (c & 63)];
  if (c < 0x10000) return [0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63)];
  return [0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63)];
}

async function requestAndroidPermissions(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  const res = await PermissionsAndroid.requestMultiple([
    PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
    PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
    PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
  ]);
  return Object.values(res).every((v) => v === PermissionsAndroid.RESULTS.GRANTED);
}

/** Bluetooth'un durumu belli olana kadar en çok bu kadar beklenir (ms); izin sorusunu okumaya yetsin. */
const POWER_WAIT_MS = 30000;

class CompassClient {
  private manager: BleManager | null = null;
  private device: Device | null = null;
  private buttonSub: Subscription | null = null;
  private frame = 0;
  /** Süren aramayı durdurur; arama yokken null. */
  private stopSearch: (() => void) | null = null;

  private get ble(): BleManager {
    // Lazily created: BLE native module exists only in a development build.
    if (!this.manager) this.manager = new BleManager();
    return this.manager;
  }

  get connected(): boolean {
    return this.device !== null;
  }

  /**
   * Yeni oluşturulan BleManager iOS'ta bir an "Unknown" durumunda kalır; o sırada başlatılan
   * tarama hata verir ve ilk "bağlan" basışı boşa gider. Bluetooth açılana kadar bekler.
   * Kapalı ya da izinsiz olduğu kesinleşince beklemeden hata verir; süre yalnızca belirsizken
   * (izin sorusu ekrandayken de öyledir) işler.
   */
  private waitPoweredOn(): Promise<void> {
    return new Promise((resolve, reject) => {
      let sub: Subscription | null = null;
      const settle = (error?: string) => {
        clearTimeout(timer);
        sub?.remove();
        if (error) reject(new Error(error));
        else resolve();
      };
      const timer = setTimeout(() => settle('bluetooth-off'), POWER_WAIT_MS);
      sub = this.ble.onStateChange((state) => {
        if (state === 'PoweredOn') settle();
        else if (state === 'Unauthorized') settle('bluetooth-permission-denied');
        else if (state === 'PoweredOff' || state === 'Unsupported') settle('bluetooth-off');
      }, true);
    });
  }

  async connect(
    onButton: (e: ButtonEvent) => void,
    onDisconnect?: () => void,
    timeoutMs = 10000,
  ): Promise<string> {
    if (!(await requestAndroidPermissions())) throw new Error('bluetooth-permission-denied');
    await this.waitPoweredOn();

    const found = await new Promise<Device>((resolve, reject) => {
      const settle = (done: () => void) => {
        clearTimeout(timer);
        this.stopSearch = null;
        this.ble.stopDeviceScan();
        done();
      };
      const timer = setTimeout(() => settle(() => reject(new Error('compass-not-found'))), timeoutMs);
      this.stopSearch = () => settle(() => reject(new Error('cancelled')));
      this.ble.startDeviceScan([SERVICE_UUID], null, (err, dev) => {
        if (err) settle(() => reject(err));
        // iOS'ta ilk keşifte `name` boş gelebilir; reklamdaki ad `localName`'dedir.
        else if (dev && (dev.localName ?? dev.name)?.startsWith(COMPASS_NAME_PREFIX)) settle(() => resolve(dev));
      });
    });

    // Android varsayılan MTU'su 23'tür; harita mesajı için büyütülür (iOS kendisi anlaşır).
    const dev = await found.connect({ requestMTU: 185 });
    await dev.discoverAllServicesAndCharacteristics();
    this.device = dev;

    this.buttonSub = dev.monitorCharacteristicForService(SERVICE_UUID, BUTTON_CHAR_UUID, (err, ch) => {
      if (err || !ch?.value) return;
      const code = atob(ch.value).charCodeAt(0);
      const ev = BUTTONS[code];
      logCompass('rx', `düğme ${code} (${ev ?? '?'})`);
      if (ev) onButton(ev);
    });
    logCompass('info', `bağlandı: ${dev.localName ?? dev.name ?? dev.id} (MTU ${dev.mtu})`);
    dev.onDisconnected(() => {
      logCompass('info', 'bağlantı koptu');
      this.buttonSub?.remove();
      this.device = null;
      onDisconnect?.();
    });
    return dev.localName ?? dev.name ?? dev.id;
  }

  private async write(payload: string) {
    if (!this.device) return;
    await this.device.writeCharacteristicWithoutResponseForService(SERVICE_UUID, NAV_CHAR_UUID, payload);
  }

  sendNav(bearingDeg: number, distanceM: number) {
    logThrottled('nav', 5000, `Nav ${Math.round(bearingDeg)}° ${Math.round(distanceM)} m`);
    return this.write(encodeNav(bearingDeg, distanceM));
  }

  /**
   * Harita karesi: 240×240 JPEG (base64), kullanıcının ve durakların görüntüdeki piksel
   * konumları ve karenin çekildiği yön. Parçalar MTU'ya göre bölünür ve birbirini beklemeden
   * (en çok 6'sı yolda) gönderilir; bağlantı koparsa yarıda bırakılır.
   */
  async sendImage(jpegBase64: string, user: ImagePoint, headingDeg: number, points: ImagePoint[]) {
    if (!this.device) return;
    const jpeg = base64ToBytes(jpegBase64);
    if (jpeg.length > 0xffff) throw new Error('image-too-large');
    const payload = Math.max(20, this.device.mtu - 3);
    const frame = (this.frame = (this.frame + 1) & 0xff);
    const maxPoints = Math.min(IMAGE_MAX_POINTS, Math.floor((payload - 11) / 4));
    await this.write(encodeImageBegin(frame, jpeg.length, user, headingDeg, points, maxPoints));
    const chunk = payload - 4;
    const inFlight: Promise<void>[] = [];
    for (let off = 0; off < jpeg.length; off += chunk) {
      if (!this.device) break;
      inFlight.push(this.write(encodeImageData(frame, off, jpeg.subarray(off, off + chunk))));
      if (inFlight.length >= 6) await inFlight.shift();
    }
    await Promise.all(inFlight);
  }

  sendGuide(turn: Turn, distanceM: number) {
    logCompass('tx', `Guide ${Turn[turn]} ${Math.round(distanceM)} m`);
    return this.write(encodeGuide(turn, distanceM));
  }

  sendHeading(headingDeg: number) {
    return this.write(encodeHeading(headingDeg));
  }

  /** Sıradaki durağa giden rota ve durak (harita düzleminde). Parçalar MTU'ya göre bölünür. */
  async sendRoute(points: MapPoint[], stop: MapPoint) {
    if (!this.device) return;
    const pts = points.slice(0, ROUTE_MAX_POINTS);
    const per = Math.floor((Math.max(20, this.device.mtu - 3) - 4) / 4);
    logCompass('tx', `Route ${pts.length} nokta → durak (${Math.round(stop.x)}, ${Math.round(stop.z)})`);
    await this.write(encodeRouteBegin(pts.length, stop));
    for (let i = 0; i < pts.length; i += per) {
      if (!this.device) return;
      await this.write(encodeRouteData(i, pts.slice(i, i + per)));
    }
  }

  /** Günün durakları ve aralardaki öneriler; kart adlarını ve simgelerini haritada gösterir. */
  async sendPlaces(places: CardPlace[]) {
    if (!this.device) return;
    const list = places.slice(0, PLACES_MAX);
    logCompass('tx', `Places ${list.length} yer`);
    for (let i = 0; i < list.length; i++) {
      if (!this.device) return;
      await this.write(encodePlace(i, list.length, list[i]));
    }
  }

  sendPose(p: MapPoint) {
    logThrottled('pose', 3000, `Pose (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
    return this.write(encodePose(p));
  }

  sendTheme(theme: Theme) {
    logCompass('tx', `Theme ${Theme[theme]}`);
    return this.write(encodeTheme(theme));
  }

  vibrate(kind: Haptic) {
    logCompass('tx', `Haptic ${Haptic[kind]}`);
    return this.write(encodeHaptic(kind));
  }

  sendStory(on: boolean) {
    logCompass('tx', `Story ${on ? 'başladı' : 'bitti'}`);
    return this.write(encodeStory(on));
  }

  sendView(view: CardView) {
    logCompass('tx', `View ${CardView[view]}`);
    return this.write(encodeView(view));
  }

  /** Bağlantıyı keser; aranıyorsa aramayı bırakır. */
  async disconnect() {
    this.stopSearch?.();
    this.buttonSub?.remove();
    await this.device?.cancelConnection().catch(() => undefined);
    this.device = null;
  }
}

export const compass = new CompassClient();
