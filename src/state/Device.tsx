import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { compass, type ButtonEvent } from '../lib/compass';

/**
 * Damla'nın (BLE pusula) bağlantı durumu: bütün ekranlar aynı bağlantıyı görür. Bağlantı ekranı
 * kurar, Bugün ve Cihazım durumu gösterir, yürüyüş ekranı veriyi yollar ve düğmeyi dinler.
 */
export type DeviceStatus = 'off' | 'searching' | 'on' | 'lost';
export type DeviceProblem = 'missing' | 'bluetooth-off' | 'denied';

interface DeviceCtx {
  status: DeviceStatus;
  /** Son denemenin neden olmadığı; yeni denemede silinir. */
  problem: DeviceProblem | null;
  name: string | null;
  connect: () => Promise<boolean>;
  disconnect: () => Promise<void>;
  /** Karttaki düğmeyi dinler; dönen işlev dinlemeyi bırakır. En son dinleyen alır. */
  onButton: (handler: (e: ButtonEvent) => void) => () => void;
  /** Yalnız geliştirme derlemesinde: Bluetooth olmadan bağlantı ekranlarını gezmek için. */
  simulate: (() => Promise<boolean>) | null;
}

const DeviceContext = createContext<DeviceCtx | null>(null);

function problemOf(e: unknown): DeviceProblem {
  const code = e instanceof Error ? e.message : '';
  if (code === 'bluetooth-permission-denied') return 'denied';
  if (code === 'bluetooth-off') return 'bluetooth-off';
  return 'missing';
}

export function DeviceProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<DeviceStatus>('off');
  const [problem, setProblem] = useState<DeviceProblem | null>(null);
  const [name, setName] = useState<string | null>(null);
  const handler = useRef<((e: ButtonEvent) => void) | null>(null);
  /** Her deneme ve kesmede artar: vazgeçilen aramanın geç gelen sonucu durumu değiştirmesin. */
  const attempt = useRef(0);

  const value = useMemo<DeviceCtx>(() => {
    const run = async (open: () => Promise<string>) => {
      const mine = ++attempt.current;
      setProblem(null);
      setStatus('searching');
      try {
        const found = await open();
        if (attempt.current !== mine) {
          // Aranırken vazgeçildi: bulunan karta bağlı kalma.
          if (compass.connected) await compass.disconnect();
          return false;
        }
        setName(found);
        setStatus('on');
        return true;
      } catch (e) {
        if (attempt.current !== mine) return false;
        console.warn('Damla bağlanamadı:', e);
        setProblem(problemOf(e));
        setStatus('off');
        return false;
      }
    };
    return {
      status,
      problem,
      name,
      connect: () =>
        run(() =>
          compass.connect(
            (e) => handler.current?.(e),
            // Kendimiz kesince durum zaten 'off'; kart kapanınca ya da uzaklaşınca 'lost'.
            () => setStatus((s) => (s === 'on' ? 'lost' : s)),
          ),
        ),
      disconnect: async () => {
        attempt.current++;
        setStatus('off');
        setProblem(null);
        await compass.disconnect();
      },
      onButton: (h) => {
        handler.current = h;
        return () => {
          if (handler.current === h) handler.current = null;
        };
      },
      simulate: __DEV__
        ? () => run(() => new Promise((resolve) => setTimeout(() => resolve('ROVIA (deneme)'), 2500)))
        : null,
    };
  }, [status, problem, name]);

  useEffect(
    () => () => {
      compass.disconnect().catch(() => undefined);
    },
    [],
  );

  return <DeviceContext.Provider value={value}>{children}</DeviceContext.Provider>;
}

export function useDevice(): DeviceCtx {
  const ctx = useContext(DeviceContext);
  if (!ctx) throw new Error('useDevice must be used inside DeviceProvider');
  return ctx;
}
