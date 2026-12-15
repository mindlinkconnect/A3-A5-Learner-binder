import { create } from 'zustand';
export interface NotificationItem {
  id:          string;
  title:       string;
  message:     string;
  type:        'info' | 'success' | 'warning' | 'error';
  url:         string | null;
  scope:       string;
  created_at:  string;
  is_read:     boolean;
  is_archived: boolean;
}
interface NotificationState {
  items:       NotificationItem[];
  unreadCount: number;
  setItems:    (items: NotificationItem[]) => void;
  addItem:     (item: NotificationItem) => void;
  markRead:    (id: string) => void;
  markAllRead: () => void;
  archive:     (id: string) => void;
  unarchive:   (id: string) => void;
}
export const useNotificationStore = create<NotificationState>((set, get) => ({
  items: [],
  unreadCount: 0,
  setItems: (items) => set({
    items,
    unreadCount: items.filter(n => !n.is_read && !n.is_archived).length,
  }),
  addItem: (item) => {
    const existing = get().items.find(n => n.id === item.id);
    if (existing) return;
    const items = [item, ...get().items];
    set({ items, unreadCount: items.filter(n => !n.is_read && !n.is_archived).length });
  },
  markRead: (id) => {
    const items = get().items.map(n => n.id === id ? { ...n, is_read: true } : n);
    set({ items, unreadCount: items.filter(n => !n.is_read && !n.is_archived).length });
  },
  markAllRead: () => {
    const items = get().items.map(n => ({ ...n, is_read: true }));
    set({ items, unreadCount: 0 });
  },
  archive: (id) => {
    const items = get().items.map(n => n.id === id ? { ...n, is_archived: true, is_read: true } : n);
    set({ items, unreadCount: items.filter(n => !n.is_read && !n.is_archived).length });
  },
  unarchive: (id) => {
    const items = get().items.map(n => n.id === id ? { ...n, is_archived: false } : n);
    set({ items, unreadCount: items.filter(n => !n.is_read && !n.is_archived).length });
  },
}));