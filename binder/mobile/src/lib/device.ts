// This install as a device the school can see and wipe (#60), and its push token (#95). The device id and secret live
// in the OS keystore; the secret lets the app ask "must I wipe?" even when nobody is signed in on it.
import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { gql, session } from './api';
import { secret } from './storage';

export const DEVICE = 'binder.device';
type Dev = { id: string; secret: string };
export const thisDevice = async (): Promise<Dev | null> => { try { return JSON.parse((await secret.get(DEVICE)) ?? 'null'); } catch { return null; } };

/** A push token when this is a real device, notifications are allowed and the build has an Expo project id. */
async function pushToken(): Promise<string | null> {
    if (Platform.OS === 'web' || !Device.isDevice) return null;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) return null;
    try {
        if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('default', { name: 'Binder updates', importance: Notifications.AndroidImportance.HIGH });
        let { status } = await Notifications.getPermissionsAsync();
        if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
        return status === 'granted' ? (await Notifications.getExpoPushTokenAsync({ projectId })).data : null;
    } catch { return null; }
}

/** After each sign-in. Resolves true when the school asked for this device to be wiped. */
export async function registerDevice(): Promise<boolean> {
    const dev = await thisDevice();
    const { registerBinderDevice: r } = await gql('mutation($i:JSON!){ registerBinderDevice(input:$i) }', { i: {
        ...(dev ?? {}), name: Device.deviceName ?? Device.modelName ?? (Platform.OS === 'web' ? 'Browser' : 'Tablet'), platform: Platform.OS, push_token: await pushToken(),
    } });
    if (r.secret) await secret.set(DEVICE, JSON.stringify({ id: r.id, secret: r.secret }));
    return !!r.wipe;
}

/** Signed in or not: has a wipe been asked for? Offline or unknown device: no. */
export async function mustWipe(): Promise<boolean> {
    const dev = await thisDevice();
    if (!dev || !session.server) return false;
    try {
        const r = await fetch(`${session.server}/binder-device/check`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(dev) });
        return r.ok && !!(await r.json()).wipe;
    } catch { return false; }
}

/** Tell the server the data is gone (best effort: the device may be about to lose its connection). */
export async function confirmWiped(dev: Dev | null) {
    if (dev) await fetch(`${session.server}/binder-device/wiped`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(dev) }).catch(() => {});
}
