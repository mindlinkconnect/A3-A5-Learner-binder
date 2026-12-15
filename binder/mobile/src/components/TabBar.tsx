// The mockup's bottom tab bar (binder-combined.html .tab): icon over a small label, the open tab in brand green.
// Staff (#1: Today · Learners · Pacing · Alerts · More) and families (#53) each pass their own tabs. A tab shows only
// when the role can read its route (Security → Roles And Permission, the same routes as the web); Today, Home, Alerts
// and More always show.
import { useAccess } from '../lib/access';
import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, useFocusEffect, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { gql } from '../lib/api';
import { C, fs } from '../lib/theme';

export type Tab = { key: string; icon: string; label: string; href: Href; badge?: number; hidden?: boolean };

export function TabBar({ tabs, at }: { tabs: Tab[]; at: string }) {
    const { bottom } = useSafeAreaInsets();
    return (
        <View style={{ flexDirection: 'row', backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 6, paddingBottom: Math.max(bottom, 8) }} accessibilityRole="tablist">
            {tabs.filter((t) => !t.hidden).map((t) => {
                const on = at === t.key;
                return (
                    <Pressable key={t.key} accessibilityRole="tab" accessibilityLabel={t.label === 'More' ? 'More' : `${t.icon} ${t.label}${t.badge ? `, ${t.badge} new` : ''}`} accessibilityState={{ selected: on }}
                        onPress={() => !on && router.replace(t.href)}
                        style={({ pressed }) => ({ flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 2, opacity: pressed ? 0.6 : 1 })}>
                        <View>
                            <Text style={{ fontSize: fs(18), color: on ? C.brand : C.mute, textAlign: 'center' }}>{t.icon}</Text>
                            {!!t.badge && <View style={{ position: 'absolute', top: -3, right: -10, minWidth: 16, height: 16, paddingHorizontal: 3, borderRadius: 8, backgroundColor: C.beg, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: C.card, fontSize: 9, fontWeight: '700' }}>{t.badge > 9 ? '9+' : t.badge}</Text></View>}
                        </View>
                        <Text numberOfLines={1} style={{ fontSize: fs(11), fontWeight: on ? '700' : '600', color: on ? C.brand : C.mute }}>{t.label}</Text>
                    </Pressable>
                );
            })}
        </View>
    );
}

/** The teacher's tabs (#1). Alerts is the notifications inbox (#37), with its unread count. */
export function StaffTabs({ at }: { at: 'today' | 'learners' | 'pacing' | 'alerts' | 'more' }) {
    const [unread, setUnread] = useState(0);
    useFocusEffect(useCallback(() => { gql('{ myNotificationsCount }').then((d) => setUnread(d.myNotificationsCount)).catch(() => {}); }, []));
    const can = useAccess('binder');
    return <TabBar at={at} tabs={[
        { key: 'today', icon: '🏠', label: 'Today', href: '/' },
        { key: 'learners', icon: '👥', label: 'Learners', href: '/learners', hidden: !can('/binder/learners') },
        { key: 'pacing', icon: '🗓', label: 'Pacing', href: '/pacing', hidden: !can('/binder/pacing') },
        { key: 'alerts', icon: '🔔', label: 'Alerts', href: '/notifications', badge: unread },
        { key: 'more', icon: '☰', label: 'More', href: '/more' },
    ]} />;
}

/** The family app's tabs (#53). */
export function FamilyTabs({ at }: { at: 'home' | 'calendar' | 'forms' | 'privacy' | 'more' }) {
    const can = useAccess('family');
    return <TabBar at={at} tabs={[
        { key: 'home', icon: '🏠', label: 'Home', href: '/family' },
        { key: 'calendar', icon: '🗓', label: 'Calendar', href: '/family/calendar', hidden: !can('/family/calendar') },
        { key: 'forms', icon: '✍️', label: 'Forms', href: '/family/forms', hidden: !can('/family/forms') },
        { key: 'privacy', icon: '🛡', label: 'Privacy', href: '/family/privacy', hidden: !can('/family/privacy') },
        { key: 'more', icon: '☰', label: 'More', href: '/more' },
    ]} />;
}
