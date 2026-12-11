export interface ScaleConnectionHandle {
  mode: 'usb' | 'bluetooth';
  deviceName: string;
  disconnect: () => Promise<void>;
}

interface SerialPortLike {
  open: (options: { baudRate: number; dataBits?: number; stopBits?: number; parity?: string }) => Promise<void>;
  close: () => Promise<void>;
  readable?: ReadableStream<Uint8Array> | null;
  getInfo?: () => { usbVendorId?: number; usbProductId?: number };
}

interface SerialNavigator extends Navigator {
  serial?: {
    requestPort: () => Promise<SerialPortLike>;
  };
}

interface BluetoothCharacteristicLike {
  startNotifications: () => Promise<BluetoothCharacteristicLike>;
  addEventListener: (event: string, cb: (ev: Event) => void) => void;
  value?: DataView;
  properties?: { notify?: boolean; indicate?: boolean };
}

interface BluetoothServiceLike {
  getCharacteristics: () => Promise<BluetoothCharacteristicLike[]>;
}

interface BluetoothGattLike {
  connected: boolean;
  connect: () => Promise<BluetoothGattLike>;
  disconnect: () => void;
  getPrimaryServices: () => Promise<BluetoothServiceLike[]>;
}

interface BluetoothDeviceLike {
  name?: string;
  gatt?: BluetoothGattLike;
  addEventListener: (event: string, cb: () => void) => void;
}

interface BluetoothNavigator extends Navigator {
  bluetooth?: {
    requestDevice: (options: {
      acceptAllDevices?: boolean;
      filters?: Array<{ services?: Array<string | number> }>;
      optionalServices?: Array<string | number>;
    }) => Promise<BluetoothDeviceLike>;
  };
}

export function isWebSerialSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serial' in navigator;
}

export function isWebBluetoothSupported(): boolean {
  return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
}

/**
 * Extracts a gold weight reading in grams from common RS-232 / UART balance frames
 * (e.g. "ST,GS, +  14.25 g", "W: 28,40g", "+ 42.100", "0.025 kg", "1.500 ozt").
 */
export function parseScaleWeightGrams(rawChunk: string): number | null {
  const cleaned = rawChunk.replace(/[\r\n\0]+/g, ' ').trim();
  if (!cleaned) return null;

  const match = cleaned.match(/([+-]?\s*\d+(?:[.,]\d+)?)\s*(kg|g|gr|ozt|oz|ct|mg)?/i);
  if (!match) return null;

  const numericStr = match[1].replace(/\s+/g, '').replace(',', '.');
  const rawVal = Number(numericStr);
  if (!Number.isFinite(rawVal) || rawVal <= 0 || rawVal > 1_000_000) {
    return null;
  }

  const unit = (match[2] || 'g').toLowerCase();
  let grams = rawVal;
  if (unit === 'kg') grams = rawVal * 1000;
  else if (unit === 'mg') grams = rawVal / 1000;
  else if (unit === 'ozt') grams = rawVal * 31.1034768;
  else if (unit === 'oz') grams = rawVal * 28.349523125;
  else if (unit === 'ct') grams = rawVal * 0.2;

  return Math.round(grams * 1000) / 1000;
}

export function parseBleWeightMeasurement(view: DataView): number | null {
  if (view.byteLength === 0) return null;

  // Attempt UTF-8 ASCII text parse first (Nordic UART & generic BLE serial bridges)
  try {
    const bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
    const decoded = new TextDecoder('utf-8').decode(bytes);
    if (/[0-9]/.test(decoded) && !/[\x00-\x08\x0e-\x1f]/.test(decoded)) {
      const parsedText = parseScaleWeightGrams(decoded);
      if (parsedText !== null) return parsedText;
    }
  } catch {
    // Fallback to binary GATT Weight Measurement (0x2A9D)
  }

  // Bluetooth SIG Weight Measurement (0x2A9D): byte 0 flags, bytes 1..2 uint16
  if (view.byteLength >= 3) {
    const flags = view.getUint8(0);
    const rawUnits = view.getUint16(1, true);
    const isImperial = (flags & 0x01) === 1;
    if (rawUnits > 0 && rawUnits < 0xfffe) {
      const grams = isImperial ? rawUnits * 0.01 * 453.59237 : rawUnits * 0.005 * 1000;
      if (Number.isFinite(grams) && grams > 0 && grams <= 1_000_000) {
        return Math.round(grams * 100) / 100;
      }
    }
  }

  return null;
}

export async function connectUsbScale(options: {
  onWeightGrams: (grams: number) => void;
  onDisconnect?: () => void;
  onError?: (message: string) => void;
}): Promise<ScaleConnectionHandle> {
  if (!isWebSerialSupported()) {
    throw new Error('Port série USB non pris en charge sur ce navigateur (utilisez Chrome ou Edge).');
  }

  const nav = navigator as SerialNavigator;
  const port = await nav.serial!.requestPort();
  await port.open({ baudRate: 9600, dataBits: 8, stopBits: 1, parity: 'none' });

  let cancelled = false;
  let activeReader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  const readLoop = async () => {
    while (!cancelled && port.readable) {
      const reader = port.readable.getReader();
      activeReader = reader;
      try {
        while (!cancelled) {
          const { value, done } = await reader.read();
          if (done) break;
          if (value) {
            buffer += decoder.decode(value, { stream: true });
            const parts = buffer.split(/[\r\n]+/);
            buffer = parts.pop() ?? '';
            for (const line of parts) {
              const grams = parseScaleWeightGrams(line);
              if (grams !== null) {
                options.onWeightGrams(grams);
              }
            }
          }
        }
      } catch (err) {
        if (!cancelled) {
          options.onError?.(err instanceof Error ? err.message : 'Erreur de lecture balance USB.');
        }
        break;
      } finally {
        try {
          reader.releaseLock();
        } catch {
          // ignore release error
        }
        activeReader = null;
      }
    }
    if (!cancelled) {
      options.onDisconnect?.();
    }
  };

  void readLoop();

  const info = port.getInfo?.();
  const deviceName = info?.usbVendorId
    ? `USB (${info.usbVendorId.toString(16).toUpperCase()})`
    : 'Balance USB';

  return {
    mode: 'usb',
    deviceName,
    disconnect: async () => {
      cancelled = true;
      try {
        await activeReader?.cancel();
      } catch {
        // ignore cancel error
      }
      try {
        await port.close();
      } catch {
        // ignore close error
      }
      options.onDisconnect?.();
    },
  };
}

export async function connectBleScale(options: {
  onWeightGrams: (grams: number) => void;
  onDisconnect?: () => void;
  onError?: (message: string) => void;
}): Promise<ScaleConnectionHandle> {
  if (!isWebBluetoothSupported()) {
    throw new Error('Bluetooth Web non pris en charge sur ce navigateur (utilisez Chrome ou Edge).');
  }

  const nav = navigator as BluetoothNavigator;
  const weightServiceUuid = 0x181d;
  const nordicUartUuid = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
  const hm10UartUuid = '0000ffe0-0000-1000-8000-00805f9b34fb';

  const device = await nav.bluetooth!.requestDevice({
    acceptAllDevices: true,
    optionalServices: [weightServiceUuid, nordicUartUuid, hm10UartUuid],
  });

  if (!device.gatt) {
    throw new Error('Périphérique Bluetooth incompatible (GATT indisponible).');
  }

  const server = await device.gatt.connect();
  const services = await server.getPrimaryServices();
  let subscribedCount = 0;

  for (const svc of services) {
    try {
      const chars = await svc.getCharacteristics();
      for (const ch of chars) {
        if (ch.properties?.notify || ch.properties?.indicate) {
          await ch.startNotifications();
          ch.addEventListener('characteristicvaluechanged', (ev: Event) => {
            const target = ev.target as unknown as BluetoothCharacteristicLike;
            if (!target?.value) return;
            const grams = parseBleWeightMeasurement(target.value);
            if (grams !== null) {
              options.onWeightGrams(grams);
            }
          });
          subscribedCount += 1;
        }
      }
    } catch {
      // skip non-accessible service
    }
  }

  if (subscribedCount === 0) {
    device.gatt.disconnect();
    throw new Error('Aucun canal de poids détecté sur cette balance Bluetooth.');
  }

  device.addEventListener('gattserverdisconnected', () => {
    options.onDisconnect?.();
  });

  return {
    mode: 'bluetooth',
    deviceName: device.name || 'Balance Bluetooth',
    disconnect: async () => {
      try {
        if (device.gatt?.connected) {
          device.gatt.disconnect();
        }
      } catch {
        // ignore disconnect error
      }
      options.onDisconnect?.();
    },
  };
}
