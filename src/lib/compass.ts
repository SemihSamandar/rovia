import { PermissionsAndroid, Platform } from 'react-native';
import { BleManager, type Device, type Subscription } from 'react-native-ble-plx';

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
}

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

export function encodeHaptic(kind: Haptic): string {
  return toBase64([MsgType.Haptic, kind]);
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

class CompassClient {
  private manager: BleManager | null = null;
  private device: Device | null = null;
  private buttonSub: Subscription | null = null;

  private get ble(): BleManager {
    // Lazily created: BLE native module exists only in a development build.
    if (!this.manager) this.manager = new BleManager();
    return this.manager;
  }

  get connected(): boolean {
    return this.device !== null;
  }

  async connect(onButton: (e: ButtonEvent) => void, timeoutMs = 10000): Promise<string> {
    if (!(await requestAndroidPermissions())) throw new Error('bluetooth-permission-denied');

    const found = await new Promise<Device>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.ble.stopDeviceScan();
        reject(new Error('compass-not-found'));
      }, timeoutMs);
      this.ble.startDeviceScan([SERVICE_UUID], null, (err, dev) => {
        if (err) {
          clearTimeout(timer);
          this.ble.stopDeviceScan();
          reject(err);
          return;
        }
        if (dev?.name?.startsWith(COMPASS_NAME_PREFIX)) {
          clearTimeout(timer);
          this.ble.stopDeviceScan();
          resolve(dev);
        }
      });
    });

    const dev = await found.connect();
    await dev.discoverAllServicesAndCharacteristics();
    this.device = dev;

    this.buttonSub = dev.monitorCharacteristicForService(SERVICE_UUID, BUTTON_CHAR_UUID, (err, ch) => {
      if (err || !ch?.value) return;
      const code = atob(ch.value).charCodeAt(0);
      const ev = BUTTONS[code];
      if (ev) onButton(ev);
    });
    dev.onDisconnected(() => {
      this.buttonSub?.remove();
      this.device = null;
    });
    return dev.name ?? dev.id;
  }

  private async write(payload: string) {
    if (!this.device) return;
    await this.device.writeCharacteristicWithoutResponseForService(SERVICE_UUID, NAV_CHAR_UUID, payload);
  }

  sendNav(bearingDeg: number, distanceM: number) {
    return this.write(encodeNav(bearingDeg, distanceM));
  }

  vibrate(kind: Haptic) {
    return this.write(encodeHaptic(kind));
  }

  async disconnect() {
    this.buttonSub?.remove();
    await this.device?.cancelConnection().catch(() => undefined);
    this.device = null;
  }
}

export const compass = new CompassClient();
