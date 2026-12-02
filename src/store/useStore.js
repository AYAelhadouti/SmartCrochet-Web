import { create } from 'zustand';

const useStore = create((set) => ({
  isConnected: false,
  deviceName: null,
  batteryLevel: null,
  activeSession: null,
  setConnected: (isConnected, deviceName = null) => set({ isConnected, deviceName }),
  setBatteryLevel: (batteryLevel) => set({ batteryLevel }),
  setActiveSession: (activeSession) => set({ activeSession }),
  clearActiveSession: () => set({ activeSession: null }),
}));

export default useStore;