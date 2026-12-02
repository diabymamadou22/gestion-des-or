export interface ScaleCapabilities {
  serial: boolean;
  bluetooth: boolean;
}

export interface ScaleConnectionHandle {
  disconnect: () => Promise<void>;
}

export function getScaleHardwareCapabilities(): ScaleCapabilities {
  if (typeof navigator === 'undefined') {
    return { serial: false, bluetooth: false };
  }
  const nav = navigator as Navigator & { serial?: unknown; bluetooth?: unknown };
  return {
    serial: Boolean(nav.serial),
    bluetooth: Boolean(nav.bluetooth),
  };
}

/**
 * Extracts a positive gram reading from typical digital scale serial/BLE ASCII frames
 * (e.g. "ST,GS,+  12.45 g", "WT: 8,32g", "0015.20", "- 0.00 g" -> ignored).
 */
export function parseScaleWeightGrams(rawText: string): number | null {
  if (!rawText) return null;
  const cleaned = rawText.replace(/[\r\n\0]+/g, ' ').trim();
  if (!cleaned) return null;

  // Reject explicit negative readings (tare offset)
  if (/[-]\s*\d/.test(cleaned)) {
    return null;
  }

  // Prefer numbers directly followed by 'g' or 'gr'
  const unitMatch = cleaned.match(/(\d+(?:[.,]\d+)?)\s*(?:g|gr|grammes?)\b/i);
  const numCandidate = unitMatch
    ? unitMatch[1]
    : (cleaned.match(/(\d+(?:[.,]\d+)?)/) || [])[1];

  if (!numCandidate) return null;
  const val = Number(numCandidate.replace(',', '.'));
  if (!Number.isFinite(val) || val <= 0 || val > 1000000) return null;

  // Convert kg frames if explicitly marked in kg
  if (/\bkg\b/i.test(cleaned)) {
    return Number((val * 1000).toFixed(2));
  }
  return Number(val.toFixed(2));
}

interface SerialPortLike {
  open: (opts: { baudRate: number }) => Promise<void>;
  close: () => Promise<void>;
  readable?: {
    getReader: () => {
      read: () => Promise<{ value?: Uint8Array; done: boolean }>;
      cancel: () => Promise<void>;
      releaseLock: () => void;
    };
  } | null;
}

export async function connectSerialScale(
  onWeight: (grams: number) => void,
  onStatus: (message: string) => void
): Promise<ScaleConnectionHandle> {
  const nav = navigator as Navigator & {
    serial?: { requestPort: () => Promise<SerialPortLike> };
  };
  if (!nav.serial) {
    throw new Error(
      'Port série (USB/RS232) non pris en charge sur ce navigateur. Utilisez Chrome/Edge sur PC ou Android.'
    );
  }

  onStatus('Sélection de la balance USB/Série...');
  const port = await nav.serial.requestPort();
  await port.open({ baudRate: 9600 });
  onStatus('Balance connectée (9600 bauds)');

  let closed = false;
  let activeReader: ReturnType<NonNullable<SerialPortLike['readable']>['getReader']> | null = null;
  const decoder = new TextDecoder();
  let buffer = '';

  const readLoop = async () => {
    try {
      while (!closed && port.readable) {
        const reader = port.readable.getReader();
        activeReader = reader;
        try {
          while (!closed) {
            const { value, done } = await reader.read();
            if (done) break;
            if (value) {
              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split(/[\r\n]+/);
              buffer = lines.pop() ?? '';
              for (const line of lines) {
                const grams = parseScaleWeightGrams(line);
                if (grams !== null) {
                  onWeight(grams);
                }
              }
            }
          }
        } finally {
          reader.releaseLock();
          activeReader = null;
        }
      }
    } catch {
      if (!closed) {
        onStatus('Connexion balance interrompue.');
      }
    }
  };

  void readLoop();

  return {
    disconnect: async () => {
      closed = true;
      try {
        if (activeReader) await activeReader.cancel();
      } catch {
        // ignore cancel errors
      }
      try {
        await port.close();
      } catch {
        // ignore close errors
      }
      onStatus('Balance déconnectée.');
    },
  };
}

interface BleCharacteristicLike {
  startNotifications: () => Promise<BleCharacteristicLike>;
  addEventListener: (event: string, listener: (ev: Event) => void) => void;
  value?: DataView;
}

interface BleServiceLike {
  getCharacteristic: (uuid: number | string) => Promise<BleCharacteristicLike>;
  getCharacteristics?: () => Promise<BleCharacteristicLike[]>;
}

interface BleGattServerLike {
  connected: boolean;
  connect: () => Promise<BleGattServerLike>;
  disconnect: () => void;
  getPrimaryService: (uuid: number | string) => Promise<BleServiceLike>;
  getPrimaryServices?: () => Promise<BleServiceLike[]>;
}

interface BleDeviceLike {
  name?: string;
  gatt?: BleGattServerLike;
}

const WEIGHT_SCALE_SERVICE = 0x181d;
const WEIGHT_MEASUREMENT_CHAR = 0x2a9d;
const BLE_SERIAL_SERVICES = [
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
];

export async function connectBluetoothScale(
  onWeight: (grams: number) => void,
  onStatus: (message: string) => void
): Promise<ScaleConnectionHandle> {
  const nav = navigator as Navigator & {
    bluetooth?: {
      requestDevice: (opts: {
        acceptAllDevices?: boolean;
        optionalServices?: (number | string)[];
      }) => Promise<BleDeviceLike>;
    };
  };
  if (!nav.bluetooth) {
    throw new Error(
      'Web Bluetooth indisponible sur cet appareil (utilisez Chrome sur Android ou PC).'
    );
  }

  onStatus('Recherche balance Bluetooth...');
  const device = await nav.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: [WEIGHT_SCALE_SERVICE, ...BLE_SERIAL_SERVICES],
  });

  if (!device.gatt) {
    throw new Error('Appareil Bluetooth sans service GATT.');
  }

  const server = await device.gatt.connect();
  onStatus(`Connecté à ${device.name || 'Balance Bluetooth'}`);

  let attached = false;

  // 1. Standard Weight Scale Service (0x181D)
  try {
    const scaleService = await server.getPrimaryService(WEIGHT_SCALE_SERVICE);
    const char = await scaleService.getCharacteristic(WEIGHT_MEASUREMENT_CHAR);
    await char.startNotifications();
    char.addEventListener('characteristicvaluechanged', (ev: Event) => {
      const target = ev.target as unknown as BleCharacteristicLike | null;
      const view = target?.value;
      if (!view || view.byteLength < 3) return;
      const flags = view.getUint8(0);
      const isImperial = (flags & 0x01) !== 0;
      const raw = view.getUint16(1, true);
      const kg = isImperial ? raw * 0.01 * 0.453592 : raw * 0.005;
      const grams = Number((kg * 1000).toFixed(2));
      if (grams > 0) onWeight(grams);
    });
    attached = true;
  } catch {
    // Fallback to BLE UART / HM-10 serial services
  }

  // 2. Custom UART / Serial-over-BLE services
  if (!attached) {
    const decoder = new TextDecoder();
    for (const serviceUuid of BLE_SERIAL_SERVICES) {
      try {
        const svc = await server.getPrimaryService(serviceUuid);
        const chars = svc.getCharacteristics ? await svc.getCharacteristics() : [];
        for (const ch of chars) {
          try {
            await ch.startNotifications();
            ch.addEventListener('characteristicvaluechanged', (ev: Event) => {
              const target = ev.target as unknown as BleCharacteristicLike | null;
              const view = target?.value;
              if (!view) return;
              const text = decoder.decode(view.buffer);
              const grams = parseScaleWeightGrams(text);
              if (grams !== null) onWeight(grams);
            });
            attached = true;
            break;
          } catch {
            // try next characteristic
          }
        }
        if (attached) break;
      } catch {
        // try next UUID
      }
    }
  }

  if (!attached) {
    server.disconnect();
    throw new Error(
      'Balance détectée mais aucun flux de poids compatible (GATT 0x181D ou UART) trouvé.'
    );
  }

  return {
    disconnect: async () => {
      try {
        if (device.gatt?.connected) device.gatt.disconnect();
      } catch {
        // ignore
      }
      onStatus('Balance Bluetooth déconnectée.');
    },
  };
}
