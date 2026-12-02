// Smart Hook BLE service — web version.
//
// Same public API and behaviour as the mobile app's react-native-ble-plx service
// (findAndConnect, startStreaming, writeCountToDevice, pause/unpause, disconnect),
// implemented with the browser's Web Bluetooth API (Chrome, Edge, Opera; needs
// HTTPS or localhost). The device picker opens from a user click, so call
// findAndConnect() directly from a button press.

export const SERVICE_UUID = '3fef7f66-b8a3-4c26-ba26-4aa6442d980b';
export const COUNTER_CHARACTERISTIC_UUID = '2807becc-e2e0-464b-aaf4-e6752ec49e79';
export const DEVICE_NAME = 'Smart_Hook';

function getBluetooth() {
    if (typeof navigator === 'undefined') return null;
    return navigator.bluetooth || null;
}

function toBytes(value) {
    if (!value) return new Uint8Array(0);
    if (value instanceof Uint8Array) return value;
    if (value.buffer) return new Uint8Array(value.buffer, value.byteOffset || 0, value.byteLength);
    return new Uint8Array(value);
}

class SmartHookService {
    constructor() {
        this.stitch_count = 0;
        this.isPaused = false;
        this.handlerUpdate = null;
        this.onCountUpdate = null;
        this.connected = false;
        /** Last connected device id (used when disconnect() is called with no argument). */
        this.connectedDeviceId = null;

        this.device = null;
        this.characteristic = null;
        this._onGattDisconnected = this._onGattDisconnected.bind(this);
    }

    /** True when this browser exposes Web Bluetooth. */
    isSupported() {
        return !!getBluetooth();
    }

    _onGattDisconnected() {
        console.log('Smart Hook disconnected');
        this.connected = false;
        this.characteristic = null;
    }

    async getCharacteristic() {
        if (this.characteristic) return this.characteristic;
        if (!this.device?.gatt) throw new Error('Smart Hook is not connected');
        const server = this.device.gatt.connected ? this.device.gatt : await this.device.gatt.connect();
        const service = await server.getPrimaryService(SERVICE_UUID);
        this.characteristic = await service.getCharacteristic(COUNTER_CHARACTERISTIC_UUID);
        return this.characteristic;
    }

    async writeBytes(bytes) {
        const characteristic = await this.getCharacteristic();
        if (typeof characteristic.writeValueWithResponse === 'function') {
            await characteristic.writeValueWithResponse(bytes);
        } else {
            await characteristic.writeValue(bytes);
        }
    }

    pause() {
        this.isPaused = true;
        this.sendPauseState();
        console.log('Smart Hook Serive: crochet count tracking paused');
    }

    async unpause(peripheralId) {
        this.isPaused = false;
        this.sendPauseState();
    }

    async sendPauseState() {
        try {
            if (!this.connectedDeviceId) return;
            await this.writeBytes(new Uint8Array([this.isPaused ? 1 : 0]));
            console.log(`Hook state updated: ${this.isPaused ? 'Paused' : 'Running'}`);
        } catch (error) {
            console.error('Failed to send pause flag, ', error);
        }
    }

    parseLittleEndian(bytes) {
        const count = (bytes[0] | (bytes[1] << 8) | (bytes[2] << 16) | (bytes[3] << 24));
        return count >>> 0;
    }

    setupListeners(onCountUpdate) {
        this.onCountUpdate = onCountUpdate;
    }

    async startStreaming(peripheralId) {
        try {
            const characteristic = await this.getCharacteristic();

            if (this.handlerUpdate) {
                this.handlerUpdate.remove();
            }

            const onValue = (event) => {
                const value = event?.target?.value;
                if (!value || this.isPaused) return;
                const bytes = toBytes(value);
                if (bytes.length < 4) return;
                const newCount = this.parseLittleEndian(bytes);
                if (newCount !== this.stitch_count) {
                    this.stitch_count = newCount;
                    this.onCountUpdate?.(this.stitch_count);
                }
            };

            characteristic.addEventListener('characteristicvaluechanged', onValue);
            await characteristic.startNotifications();

            this.handlerUpdate = {
                remove: () => {
                    characteristic.removeEventListener('characteristicvaluechanged', onValue);
                    if (this.device?.gatt?.connected) {
                        characteristic.stopNotifications().catch(() => {});
                    }
                    if (this.handlerUpdate?.characteristic === characteristic) this.handlerUpdate = null;
                },
                characteristic,
            };

            console.log('Notifications started for counter updates');
        } catch (error) {
            console.log('Error enabling notifications: ', error);
        }
    }

    async writeCountToDevice(peripheralId, newCount) {
        try {
            const data = [(newCount & 0xFF), (newCount >> 8 & 0xFF), (newCount >> 16 & 0xFF), (newCount >> 24 & 0xFF)];
            await this.writeBytes(new Uint8Array(data));
            console.log('Count updated on smart hook device: ', newCount);
        } catch (error) {
            console.error('Failed to sync count to smart hook device', error);
        }
    }

    /**
     * Opens the browser's Bluetooth picker filtered to the Smart Hook, connects,
     * and resolves with the device id. Must run from a user gesture (click).
     */
    async findAndConnect() {
        console.log('1. findAndConnect called');
        const bluetooth = getBluetooth();
        if (!bluetooth) {
            const err = new Error('Web Bluetooth is not supported in this browser');
            err.code = 'BLE_UNSUPPORTED';
            throw err;
        }

        const device = await bluetooth.requestDevice({
            filters: [{ name: DEVICE_NAME }, { services: [SERVICE_UUID] }],
            optionalServices: [SERVICE_UUID],
        });

        if (this.device && this.device !== device) {
            this.device.removeEventListener?.('gattserverdisconnected', this._onGattDisconnected);
        }
        this.device = device;
        this.characteristic = null;
        device.addEventListener?.('gattserverdisconnected', this._onGattDisconnected);

        console.log('8. Connecting...');
        await device.gatt.connect();
        console.log('9. Connected!');
        this.connected = true;
        this.connectedDeviceId = device.id;
        return device.id;
    }

    async disconnect(deviceId) {
        const id = deviceId ?? this.connectedDeviceId;
        if (!id) return;
        if (this.handlerUpdate) {
            this.handlerUpdate.remove();
            this.handlerUpdate = null;
        }
        try {
            if (this.device?.gatt?.connected) this.device.gatt.disconnect();
        } catch (e) { /* already gone */ }
        this.characteristic = null;
        this.connected = false;
        this.connectedDeviceId = null;
    }
}

const smartHookService = new SmartHookService();
export default smartHookService;
