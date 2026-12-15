import { create } from 'zustand';
import { io, Socket } from 'socket.io-client';
import { useAuthStore } from './useAuthStore';
import { apiUrl } from '../lib/shop-network';
import type { ChatSession, ChatTicket } from './useChatStore';
export interface UserListUser {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  profile_image_path: string | null;
}
export interface ChatRole {
  id: string;
  name: string;
}
export type ReadReceipt = { userId: string; readAt: string };
interface ChatAdminState {
  socket: Socket | null;
  connected: boolean;
  sessions: ChatSession[];
  users: UserListUser[];
  roles: ChatRole[];
  activeSessionId: string | null;
  activeUserId: string | null;
  error: string | null;
  typingUsers: Record<string, string[]>;        
  readReceipts: Record<string, ReadReceipt[]>;  
  connect: () => void;
  disconnect: () => void;
  setActiveSession: (id: string | null) => void;
  setActiveUser: (userId: string | null) => void;
  claimChat: (payload: { chatId?: string; userId?: string }) => void;
  transferChat: (payload: { chatId: string; roleId: string; title?: string; description?: string }) => void;
  toggleTicketAI: (ticketId: string, enabled: boolean) => void;
  closeChat: (chatId: string) => void;
  sendMessage: (chatId: string, content: string) => void;
  emitTyping: (chatId: string, typing: boolean) => void;
  emitRead: (chatId: string) => void;
}
export const useChatAdminStore = create<ChatAdminState>((set, get) => ({
  socket: null,
  connected: false,
  sessions: [],
  users: [],
  roles: [],
  activeSessionId: null,
  activeUserId: null,
  error: null,
  typingUsers: {},
  readReceipts: {},
  connect: () => {
    if (get().socket) return;
    const token = useAuthStore.getState().token;
    if (!token) return;
    const baseURL = apiUrl();
    const socket = io(baseURL, {
      path: '/chat',
      auth: { token },
      transports: ['websocket', 'polling'],
    });
    socket.on('connect', () => set({ connected: true, error: null }));
    socket.on('disconnect', () => set({ connected: false }));
    socket.on('chat:queue', (data: { sessions: ChatSession[] }) => {
      set({ sessions: data.sessions });
      const { activeUserId } = get();
      if (activeUserId) {
        const their = data.sessions.find(s => s.user_id === activeUserId);
        if (their) set({ activeSessionId: their.id, activeUserId: null });
      }
    });
    socket.on('chat:users', (data: { users: UserListUser[] }) => {
      set({ users: data.users });
    });
    socket.on('chat:roles', (data: { roles: ChatRole[] }) => {
      set({ roles: data.roles });
    });
    socket.on('chat:session', (data: { session: ChatSession }) => {
      set((state) => ({
        sessions: state.sessions.some(s => s.id === data.session.id)
          ? state.sessions.map(s => s.id === data.session.id ? data.session : s)
          : state.sessions, 
      }));
    });
    socket.on('chat:typing', (data: { chatId: string; userId: string; typing: boolean }) => {
      set((state) => {
        const current = state.typingUsers[data.chatId] ?? [];
        const updated = data.typing
          ? [...new Set([...current, data.userId])]
          : current.filter(id => id !== data.userId);
        return { typingUsers: { ...state.typingUsers, [data.chatId]: updated } };
      });
    });
    socket.on('chat:read', (data: { chatId: string; userId: string; readAt: string }) => {
      set((state) => {
        const existing = (state.readReceipts[data.chatId] ?? []).filter(r => r.userId !== data.userId);
        return { readReceipts: { ...state.readReceipts, [data.chatId]: [...existing, { userId: data.userId, readAt: data.readAt }] } };
      });
    });
    socket.on('chat:message', (data: { chatId: string; message: any }) => {
      set((state) => ({
        sessions: state.sessions.map(s => {
          if (s.id !== data.chatId) return s;
          if (s.messages.find(m => m.id === data.message.id)) return s;
          return { ...s, messages: [...s.messages, data.message] };
        })
      }));
    });
    socket.on('chat:error', (data: { message: string }) => {
      set({ error: data.message });
      setTimeout(() => set({ error: null }), 4000);
    });
    set({ socket });
  },
  disconnect: () => {
    const { socket } = get();
    if (socket) {
      socket.disconnect();
      set({ socket: null, connected: false, sessions: [], users: [], activeSessionId: null, activeUserId: null });
    }
  },
  setActiveSession: (id) => {
    set({ activeSessionId: id, activeUserId: null });
    if (id) {
      const { socket } = get();
      if (socket) {
        socket.emit('chat:watch', { chatId: id });
        socket.emit('chat:read', { chatId: id });
      }
    }
  },
  setActiveUser: (userId) => {
    if (!userId) return set({ activeUserId: null, activeSessionId: null });
    const existing = get().sessions.find(s => s.user_id === userId);
    if (existing) return set({ activeSessionId: existing.id, activeUserId: null });
    set({ activeUserId: userId, activeSessionId: null });
  },
  claimChat: (payload) => {
    const { socket } = get();
    if (socket) socket.emit('chat:join', payload);
  },
  transferChat: (payload) => {
    const { socket } = get();
    if (socket) socket.emit('chat:transfer', payload);
    set((state) => ({
      sessions: state.sessions.filter(s => s.id !== payload.chatId),
      activeSessionId: state.activeSessionId === payload.chatId ? null : state.activeSessionId
    }));
  },
  toggleTicketAI: (ticketId, enabled) => {
    const { socket } = get();
    if (socket) socket.emit('chat:ticket_ai_toggle', { ticketId, enabled });
  },
  closeChat: (chatId) => {
    const { socket } = get();
    if (socket) socket.emit('chat:close', { chatId });
    set({ activeSessionId: null });
  },
  sendMessage: (chatId, content) => {
    const { socket } = get();
    if (socket) socket.emit('chat:message', { chatId, content });
  },
  emitTyping: (chatId, typing) => {
    const { socket } = get();
    if (socket) socket.emit('chat:typing', { chatId, typing });
  },
  emitRead: (chatId) => {
    const { socket } = get();
    if (socket) socket.emit('chat:read', { chatId });
  },
}));