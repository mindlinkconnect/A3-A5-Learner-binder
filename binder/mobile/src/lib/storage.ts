// The sign-in token goes to the OS keystore; drafts and the offline queue go to plain app storage (they hold no
// restricted record). In the browser (expo web, used for checks) there is no keystore, so the token uses localStorage.
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const secret = {
    get: (k: string) => (Platform.OS === 'web' ? Promise.resolve(globalThis.localStorage?.getItem(k) ?? null) : SecureStore.getItemAsync(k)),
    set: (k: string, v: string) => (Platform.OS === 'web' ? Promise.resolve(globalThis.localStorage?.setItem(k, v)) : SecureStore.setItemAsync(k, v)),
    del: (k: string) => (Platform.OS === 'web' ? Promise.resolve(globalThis.localStorage?.removeItem(k)) : SecureStore.deleteItemAsync(k)),
};

export const kv = {
    async get<T>(k: string): Promise<T | null> { try { return JSON.parse((await AsyncStorage.getItem(k)) ?? 'null'); } catch { return null; } },
    set: (k: string, v: unknown) => (v == null ? AsyncStorage.removeItem(k) : AsyncStorage.setItem(k, JSON.stringify(v))),
    async clearPrefix(prefix: string) { await AsyncStorage.multiRemove((await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(prefix))); },
};
