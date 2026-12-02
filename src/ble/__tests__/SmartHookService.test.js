/**
 * Smart Hook BLE flow (web): mocked navigator.bluetooth (no radio).
 * Each test reloads the service module so the singleton starts fresh.
 */

function makeCharacteristic() {
  const listeners = {};
  return {
    listeners,
    addEventListener: jest.fn((type, fn) => { listeners[type] = fn; }),
    removeEventListener: jest.fn((type) => { delete listeners[type]; }),
    startNotifications: jest.fn().mockResolvedValue(undefined),
    stopNotifications: jest.fn().mockResolvedValue(undefined),
    writeValueWithResponse: jest.fn().mockResolvedValue(undefined),
    emit(bytes) {
      listeners.characteristicvaluechanged?.({ target: { value: new DataView(new Uint8Array(bytes).buffer) } });
    },
  };
}

function makeDevice(characteristic) {
  const gatt = {
    connected: false,
    connect: jest.fn(async () => { gatt.connected = true; return gatt; }),
    disconnect: jest.fn(() => { gatt.connected = false; }),
    getPrimaryService: jest.fn().mockResolvedValue({
      getCharacteristic: jest.fn().mockResolvedValue(characteristic),
    }),
  };
  return {
    id: 'hook-web-1',
    name: 'Smart_Hook',
    gatt,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
  };
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

function loadService({ bluetooth } = {}) {
  jest.resetModules();
  if (bluetooth === null) {
    delete global.navigator.bluetooth;
  } else {
    global.navigator.bluetooth = bluetooth;
  }
  return require('../SmartHookService').default;
}

describe('SmartHookService (Web Bluetooth)', () => {
  let characteristic;
  let device;
  let bluetooth;

  beforeEach(() => {
    characteristic = makeCharacteristic();
    device = makeDevice(characteristic);
    bluetooth = { requestDevice: jest.fn().mockResolvedValue(device) };
  });

  afterAll(() => {
    delete global.navigator.bluetooth;
  });

  test('parseLittleEndian reads uint32 little-endian', () => {
    const service = loadService({ bluetooth });
    expect(service.parseLittleEndian(new Uint8Array([0x78, 0x56, 0x34, 0x12]))).toBe(0x12345678);
    expect(service.parseLittleEndian(new Uint8Array([4, 0, 0, 0]))).toBe(4);
  });

  test('findAndConnect requests Smart_Hook and resolves with its id', async () => {
    const service = loadService({ bluetooth });
    await expect(service.findAndConnect()).resolves.toBe('hook-web-1');
    expect(bluetooth.requestDevice).toHaveBeenCalledWith(
      expect.objectContaining({
        filters: expect.arrayContaining([{ name: 'Smart_Hook' }]),
        optionalServices: ['3fef7f66-b8a3-4c26-ba26-4aa6442d980b'],
      })
    );
    expect(device.gatt.connect).toHaveBeenCalled();
    expect(service.connected).toBe(true);
    expect(service.connectedDeviceId).toBe('hook-web-1');
  });

  test('findAndConnect rejects with BLE_UNSUPPORTED when the browser has no Web Bluetooth', async () => {
    const service = loadService({ bluetooth: null });
    expect(service.isSupported()).toBe(false);
    await expect(service.findAndConnect()).rejects.toMatchObject({ code: 'BLE_UNSUPPORTED' });
  });

  test('findAndConnect rejects when the user cancels the picker', async () => {
    const err = Object.assign(new Error('User cancelled'), { name: 'NotFoundError' });
    bluetooth.requestDevice.mockRejectedValue(err);
    const service = loadService({ bluetooth });
    await expect(service.findAndConnect()).rejects.toBe(err);
    expect(service.connected).toBe(false);
  });

  test('startStreaming forwards new counts and ignores repeats', async () => {
    const service = loadService({ bluetooth });
    const onCount = jest.fn();
    service.setupListeners(onCount);
    const id = await service.findAndConnect();
    await service.startStreaming(id);

    expect(characteristic.startNotifications).toHaveBeenCalled();
    characteristic.emit([5, 0, 0, 0]);
    characteristic.emit([5, 0, 0, 0]);
    characteristic.emit([6, 0, 0, 0]);
    expect(onCount.mock.calls).toEqual([[5], [6]]);
    expect(service.stitch_count).toBe(6);
  });

  test('paused service ignores notifications and sends the pause flag', async () => {
    const service = loadService({ bluetooth });
    const onCount = jest.fn();
    service.setupListeners(onCount);
    const id = await service.findAndConnect();
    await service.startStreaming(id);

    service.pause();
    await flush();
    expect(characteristic.writeValueWithResponse).toHaveBeenLastCalledWith(new Uint8Array([1]));

    characteristic.emit([9, 0, 0, 0]);
    expect(onCount).not.toHaveBeenCalled();

    await service.unpause(id);
    await flush();
    expect(characteristic.writeValueWithResponse).toHaveBeenLastCalledWith(new Uint8Array([0]));
  });

  test('writeCountToDevice sends uint32 little-endian', async () => {
    const service = loadService({ bluetooth });
    const id = await service.findAndConnect();
    await service.writeCountToDevice(id, 0x01020304);
    expect(characteristic.writeValueWithResponse).toHaveBeenCalledWith(new Uint8Array([4, 3, 2, 1]));
  });

  test('disconnect removes the listener and closes GATT', async () => {
    const service = loadService({ bluetooth });
    const id = await service.findAndConnect();
    await service.startStreaming(id);
    await service.disconnect();

    expect(characteristic.removeEventListener).toHaveBeenCalledWith('characteristicvaluechanged', expect.any(Function));
    expect(device.gatt.disconnect).toHaveBeenCalled();
    expect(service.connected).toBe(false);
    expect(service.connectedDeviceId).toBeNull();
    expect(service.handlerUpdate).toBeNull();
  });
});
