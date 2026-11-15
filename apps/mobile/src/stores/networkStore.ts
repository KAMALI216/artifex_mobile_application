import { create } from 'zustand';
import NetInfo, { NetInfoState } from '@react-native-community/netinfo';
import { outboxService } from '../services/outbox';

interface NetworkState {
  isConnected: boolean;
  isInternetReachable: boolean | null;
  connectionType: string;
  setNetworkState: (state: Partial<NetworkState>) => void;
  initializeNetworkListener: () => () => void;
}

export const useNetworkStore = create<NetworkState>((set, get) => ({
  isConnected: true,
  isInternetReachable: true,
  connectionType: 'unknown',

  setNetworkState: (partial) => set(partial),

  initializeNetworkListener: () => {
    // Initial fetch
    NetInfo.fetch().then((state: NetInfoState) => {
      set({
        isConnected: !!state.isConnected,
        isInternetReachable: state.isInternetReachable,
        connectionType: state.type,
      });
    });

    // Subscribe to network changes
    const unsubscribe = NetInfo.addEventListener((state: NetInfoState) => {
      const prevConnected = get().isConnected;
      const isConnected = !!state.isConnected;

      set({
        isConnected,
        isInternetReachable: state.isInternetReachable,
        connectionType: state.type,
      });

      // If reconnected from offline, trigger outbox sync automatically
      if (!prevConnected && isConnected) {
        outboxService.syncAll();
      }
    });

    return unsubscribe;
  },
}));
