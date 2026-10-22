import { create } from 'zustand';

const useStore = create((set) => ({
  isConnected: false,
  deviceName: null,
  batteryLevel: null,
  setConnected: (isConnected, deviceName = null) => set({ isConnected, deviceName }),
  setBatteryLevel: (batteryLevel) => set({ batteryLevel }),
}));

export default useStore;