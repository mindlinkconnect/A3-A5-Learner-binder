import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useChatAdminStore } from '../../store/useChatAdminStore';
import { useAuthStore } from '../../store/useAuthStore';
import { api } from '../../lib/api';
import type { ChatSession } from '../../store/useChatStore';
import {
  Headset, Send, Inbox, Clock, XCircle, AlertCircle,
  Users, ArrowRightLeft, Bot, Power, PowerOff, TicketCheck,
  MessageCircle, UserCheck, ShieldCheck,
} from 'lucide-react';
type TransferMap = Record<string, string[]>;
function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' }) {
  const initials = name.trim().split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2) || '?';
  const cls = {
    sm: 'w-7 h-7 text-[10px]',
    md: 'w-9 h-9 text-xs',
    lg: 'w-14 h-14 text-lg',
  }[size];
  return (
    <div className={`${cls} rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center font-bold text-primary shrink-0`}>
      {initials}
    </div>
  );
}
function StatusBadge({ session }: { session: ChatSession }) {
  const ticket = session.tickets.find(t => t.status === 'open' || t.status === 'in_progress');
  const agent  = session.assignments.find(a => a.status === 'active');
  if (ticket) return (
    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-lilac bg-lilac/10 border border-lilac/20 px-1.5 py-0.5 rounded-full">
      <TicketCheck className="w-2.5 h-2.5" />
      {ticket.role?.name || 'Team'}
      {ticket.ai_enabled && <Bot className="w-2.5 h-2.5 text-lilac ml-0.5" />}
    </span>
  );
  if (agent) return (
    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-info bg-info/10 border border-info/20 px-1.5 py-0.5 rounded-full">
      <UserCheck className="w-2.5 h-2.5" />
      {agent.admin?.first_name || 'Agent'}
    </span>
  );
  return (
    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-warning bg-warning/10 border border-warning/20 px-1.5 py-0.5 rounded-full">
      <Clock className="w-2.5 h-2.5" />
      Waiting
    </span>
  );
}
function TransferModal({
  teams, onTransfer, onClose,
}: {
  teams: { id: string; name: string }[];
  onTransfer: (roleId: string, title: string, description: string) => void;
  onClose: () => void;
}) {
  const [roleId, setRoleId] = useState('');
  const [title, setTitle]   = useState('');
  const [desc, setDesc]     = useState('');
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-md mx-4 overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="px-6 py-4 border-b border-border bg-success/5 flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-success/10 border border-success/20 flex items-center justify-center">
            <ArrowRightLeft className="w-4 h-4 text-success" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-foreground">Transfer to Team</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Route this chat to a specialist team</p>
          </div>
        </div>
        <div className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-foreground mb-2">
              Select Team <span className="text-destructive">*</span>
            </label>
            <div className="grid gap-2">
              {teams.map(t => (
                <button
                  key={t.id}
                  onClick={() => setRoleId(t.id)}
                  className={[
                    'flex items-center gap-3 px-3 py-2.5 rounded-lg border text-left transition-all',
                    roleId === t.id
                      ? 'bg-success/10 border-success/40 text-foreground'
                      : 'border-border hover:bg-muted/40 text-muted-foreground',
                  ].join(' ')}
                >
                  <div className={`w-2 h-2 rounded-full shrink-0 ${roleId === t.id ? 'bg-success' : 'bg-muted-foreground/30'}`} />
                  <span className="text-sm font-medium">{t.name}</span>
                  {roleId === t.id && <ShieldCheck className="w-3.5 h-3.5 text-success ml-auto" />}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-foreground mb-1.5">Ticket Title</label>
            <input
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder={roleId ? `Issue for ${teams.find(t => t.id === roleId)?.name} team` : 'e.g. Billing issue'}
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-foreground mb-1.5">
              Notes <span className="text-muted-foreground font-normal">(optional)</span>
            </label>
            <textarea
              value={desc}
              onChange={e => setDesc(e.target.value)}
              rows={2}
              placeholder="Any context for the receiving team…"
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 resize-none"
            />
          </div>
        </div>
        <div className="px-6 pb-6 flex gap-3">
          <button onClick={onClose} className="flex-1 py-2 rounded-lg border border-border text-sm text-muted-foreground hover:bg-muted transition-colors">
            Cancel
          </button>
          <button
            disabled={!roleId}
            onClick={() => {
              if (!roleId) return;
              onTransfer(roleId, title || `Chat transferred to ${teams.find(t => t.id === roleId)?.name}`, desc);
              onClose();
            }}
            className="flex-1 py-2 rounded-lg bg-success text-background text-sm font-semibold hover:bg-success/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Transfer Chat
          </button>
        </div>
      </div>
    </div>
  );
}
export default function CustomerSupport() {
  const {
    connect, sessions, users, roles,
    activeSessionId, activeUserId,
    setActiveSession, setActiveUser,
    claimChat, transferChat, toggleTicketAI, closeChat, sendMessage, error,
    typingUsers, readReceipts, emitTyping, emitRead,
  } = useChatAdminStore();
  const { user: currentUser } = useAuthStore();
  const myRoleId = currentUser?.role_id ?? null;
  const [tab, setTab]                        = useState<'queue' | 'users'>('queue');
  const [showTransfer, setShowTransfer]       = useState(false);
  const [transferRoleIds, setTransferRoleIds] = useState<string[]>([]);
  const [input, setInput]                     = useState('');
  const messagesEndRef   = useRef<HTMLDivElement>(null);
  const typingTimerRef   = useRef<ReturnType<typeof setTimeout> | null>(null);
  const readCountsRef    = useRef<Record<string, number>>({});  
  const activeSession = sessions.find(s => s.id === activeSessionId) ?? null;
  const selectedUser  = users.find(u => u.id === activeUserId)       ?? null;
  const activeTicket  = activeSession?.tickets.find(t => t.status === 'open' || t.status === 'in_progress') ?? null;
  const isDirectAssigned = activeSession?.assignments.some(a => a.admin_id === currentUser?.id && a.status === 'active') ?? false;
  const hasRoleTicket    = !!(myRoleId && activeTicket?.role_id === myRoleId);
  const isUnassigned     = !!(activeSession && activeSession.assignments.length === 0 && !activeTicket);
  const canReply         = isDirectAssigned || hasRoleTicket || isUnassigned;
  const canTransfer      = transferRoleIds.length > 0;
  const transferTeams    = roles.filter(r => transferRoleIds.includes(r.id));
  const myName           = currentUser ? `${currentUser.firstName} ${currentUser.lastName}` : 'Agent';
  useEffect(() => { connect(); }, [connect]);
  useEffect(() => {
    api.post('/graphql', {
      query: `query { customerServiceSettings { transfer_role_ids } }`,
    }).then(res => {
      const raw = res.data?.data?.customerServiceSettings?.transfer_role_ids;
      if (!raw || Array.isArray(raw)) return setTransferRoleIds([]);
      setTransferRoleIds(myRoleId ? ((raw as TransferMap)[myRoleId] ?? []) : []);
    }).catch(() => setTransferRoleIds([]));
  }, [myRoleId]);
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    if (activeSessionId && activeSession) {
      readCountsRef.current[activeSessionId] = activeSession.messages.length;
    }
  }, [activeSession?.messages?.length, activeSessionId]);
  useEffect(() => {
    if (activeSessionId) emitRead(activeSessionId);
  }, [activeSessionId]);
  const handleSend = useCallback(() => {
    if (input.trim() && activeSessionId) {
      sendMessage(activeSessionId, input.trim());
      setInput('');
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      emitTyping(activeSessionId, false);
    }
  }, [input, activeSessionId, sendMessage, emitTyping]);
  const handleInputChange = useCallback((value: string) => {
    setInput(value);
    if (!activeSessionId) return;
    emitTyping(activeSessionId, true);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => emitTyping(activeSessionId, false), 2500);
  }, [activeSessionId, emitTyping]);
  return (
    <div className="w-full h-full flex flex-col gap-4 min-h-0">
      {}
      <div className="shrink-0 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Customer Support</h1>
          <p className="text-sm text-muted-foreground mt-1">
            View and respond to customer chats. Transfer to specialist teams based on your assigned transfer roles.
          </p>
        </div>
        {}
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-border bg-card shrink-0">
          <Avatar name={myName} size="sm" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-foreground truncate leading-none">{myName}</p>
            <p className={`text-[10px] mt-0.5 leading-none ${canTransfer ? 'text-success' : 'text-muted-foreground'}`}>
              {canTransfer
                ? `Can transfer to ${transferTeams.length} team${transferTeams.length !== 1 ? 's' : ''}`
                : 'No transfer targets configured'}
            </p>
          </div>
        </div>
      </div>
      {}
      {error && (
        <div className="shrink-0 flex items-center gap-3 px-4 py-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}
      {}
      <div className="flex-1 min-h-0 flex rounded-xl border border-border bg-card overflow-hidden shadow-sm">
        {}
        <aside className="w-72 shrink-0 border-r border-border flex flex-col">
          {}
          <div className="px-4 py-3 border-b border-border shrink-0 flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center">
              <Headset className="w-3.5 h-3.5 text-primary" />
            </div>
            <span className="text-sm font-bold text-foreground">Live Queue</span>
          </div>
          {}
          <div className="px-3 py-2 border-b border-border shrink-0">
            <div className="flex bg-muted/50 p-1 rounded-xl gap-1">
              <button
                onClick={() => setTab('queue')}
                className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded-lg transition-all ${tab === 'queue' ? 'bg-background shadow text-foreground' : 'text-muted-foreground hover:text-foreground/75'}`}
              >
                <Inbox className="w-3.5 h-3.5" />
                Queue
                {sessions.length > 0 && (
                  <span className="min-w-[18px] h-[18px] flex items-center justify-center text-[10px] bg-primary text-primary-foreground rounded-full px-1">
                    {sessions.length}
                  </span>
                )}
              </button>
              <button
                onClick={() => setTab('users')}
                className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded-lg transition-all ${tab === 'users' ? 'bg-background shadow text-foreground' : 'text-muted-foreground hover:text-foreground/75'}`}
              >
                <Users className="w-3.5 h-3.5" />
                Users
              </button>
            </div>
          </div>
          {}
          <div className="flex-1 overflow-y-auto">
            {tab === 'queue' && (
              sessions.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full gap-3 text-muted-foreground p-8 text-center">
                  <Inbox className="w-10 h-10 opacity-15" />
                  <div>
                    <p className="text-sm font-medium">Queue is empty</p>
                    <p className="text-xs mt-1 opacity-60">New chats will appear here</p>
                  </div>
                </div>
              ) : sessions.map(s => {
                const unread = activeSessionId === s.id
                  ? 0
                  : Math.max(0, s.messages.length - (readCountsRef.current[s.id] ?? 0));
                const isTyping = (typingUsers[s.id] ?? []).length > 0;
                return (
                  <button
                    key={s.id}
                    onClick={() => setActiveSession(s.id)}
                    className={[
                      'w-full text-left px-3.5 py-3 border-b border-border/40 transition-colors',
                      activeSessionId === s.id ? 'bg-primary/5 border-l-2 border-l-primary' : 'hover:bg-muted/30',
                    ].join(' ')}
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="relative shrink-0">
                        <Avatar name={`${s.user?.first_name ?? '?'} ${s.user?.last_name ?? ''}`} size="sm" />
                        {unread > 0 && (
                          <span className="absolute -top-1 -right-1 min-w-[16px] h-4 flex items-center justify-center text-[9px] font-bold bg-primary text-primary-foreground rounded-full px-1 leading-none">
                            {unread > 9 ? '9+' : unread}
                          </span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1 mb-0.5">
                          <span className={`text-sm truncate ${unread > 0 ? 'font-bold text-foreground' : 'font-semibold text-foreground'}`}>
                            {s.user?.first_name} {s.user?.last_name}
                          </span>
                          <span className="text-[10px] text-muted-foreground shrink-0">
                            {new Date(s.updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <p className={`text-xs truncate mb-1.5 ${isTyping ? 'text-primary italic' : 'text-muted-foreground'}`}>
                          {isTyping ? 'typing…' : (s.messages[s.messages.length - 1]?.content || 'New conversation')}
                        </p>
                        <StatusBadge session={s} />
                      </div>
                    </div>
                  </button>
                );
              })
            )}
            {tab === 'users' && (
              users.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full gap-3 text-muted-foreground p-8 text-center">
                  <Users className="w-10 h-10 opacity-15" />
                  <p className="text-sm">No users found</p>
                </div>
              ) : users.map(u => {
                const hasChat  = sessions.some(s => s.user_id === u.id);
                const selected = activeUserId === u.id || activeSession?.user_id === u.id;
                return (
                  <button
                    key={u.id}
                    onClick={() => setActiveUser(u.id)}
                    className={[
                      'w-full text-left px-3.5 py-3 border-b border-border/40 flex items-center gap-2.5 transition-colors',
                      selected ? 'bg-primary/5 border-l-2 border-l-primary' : 'hover:bg-muted/30',
                    ].join(' ')}
                  >
                    <Avatar name={`${u.first_name} ${u.last_name}`} size="sm" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{u.first_name} {u.last_name}</p>
                      <p className="text-xs text-muted-foreground truncate">{u.email}</p>
                    </div>
                    {hasChat && <span className="w-2 h-2 rounded-full bg-info shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </aside>
        {}
        <main className="flex-1 flex flex-col min-w-0">
          {activeSession ? (
            <>
              {}
              <header className="h-14 border-b border-border flex items-center justify-between px-5 gap-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar name={`${activeSession.user?.first_name ?? '?'} ${activeSession.user?.last_name ?? ''}`} size="sm" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground truncate leading-none">
                      {activeSession.user?.first_name} {activeSession.user?.last_name}
                    </p>
                    <p className="text-xs text-muted-foreground truncate mt-0.5">{activeSession.user?.email}</p>
                  </div>
                </div>
                {activeTicket && (
                  <div className="hidden sm:flex items-center gap-2 bg-lilac/10 border border-lilac/20 rounded-full px-3 py-1 shrink-0">
                    <TicketCheck className="w-3 h-3 text-lilac" />
                    <span className="text-xs text-lilac font-medium">{activeTicket.role?.name}</span>
                    {hasRoleTicket && (
                      <button
                        onClick={() => toggleTicketAI(activeTicket.id, !activeTicket.ai_enabled)}
                        className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold transition-colors ${activeTicket.ai_enabled ? 'bg-lilac text-background' : 'bg-muted text-muted-foreground hover:bg-muted/80'}`}
                      >
                        {activeTicket.ai_enabled ? <Power className="w-2.5 h-2.5" /> : <PowerOff className="w-2.5 h-2.5" />}
                        AI {activeTicket.ai_enabled ? 'ON' : 'OFF'}
                      </button>
                    )}
                  </div>
                )}
                <div className="flex items-center gap-1.5 shrink-0">
                  {!isDirectAssigned && !activeTicket && (
                    <button
                      onClick={() => claimChat({ chatId: activeSession.id })}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-info/10 text-info border border-info/20 hover:bg-info/20 text-xs font-medium transition-colors"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      Claim
                    </button>
                  )}
                  <button
                    onClick={() => canTransfer && setShowTransfer(true)}
                    disabled={!canTransfer}
                    title={!canTransfer ? 'No transfer targets configured for your role' : undefined}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${canTransfer ? 'bg-success/10 text-success border-success/20 hover:bg-success/20' : 'opacity-40 cursor-not-allowed bg-muted text-muted-foreground border-border'}`}
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                    Transfer
                  </button>
                  <button
                    onClick={() => closeChat(activeSession.id)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive border border-transparent hover:border-destructive/20 text-xs font-medium transition-colors"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Close
                  </button>
                </div>
              </header>
              {}
              {activeTicket?.ai_enabled && (
                <div className="px-5 py-2 bg-lilac/5 border-b border-lilac/20 text-xs text-lilac flex items-center gap-2 shrink-0">
                  <Bot className="w-3.5 h-3.5" />
                  AI Auto-Reply active for <strong>{activeTicket.role?.name}</strong> — toggle off to reply manually.
                </div>
              )}
              {}
              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-2.5 bg-background">
                {activeSession.messages.map((msg, idx) => {
                  const isUser   = msg.user_id === activeSession.user_id;
                  const isLast   = idx === activeSession.messages.length - 1;
                  const receipt  = readReceipts[activeSession.id];
                  const seenByCustomer = !isUser && isLast && receipt?.some(r => r.userId === activeSession.user_id);
                  return (
                    <div key={msg.id} className={`flex flex-col ${isUser ? 'items-start' : 'items-end'}`}>
                      <div className={[
                        'max-w-[70%] px-4 py-2.5 rounded-2xl text-sm shadow-sm',
                        isUser
                          ? 'bg-card border border-border text-foreground rounded-tl-sm'
                          : 'bg-primary text-primary-foreground rounded-tr-sm',
                      ].join(' ')}>
                        {msg.content}
                      </div>
                      {seenByCustomer && (
                        <span className="text-[10px] text-muted-foreground mt-0.5 flex items-center gap-1">
                          <svg className="w-3 h-3 text-primary" viewBox="0 0 16 16" fill="currentColor">
                            <path d="M1 8l4 4L15 3M5 8l4 4" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
                          </svg>
                          Seen
                        </span>
                      )}
                    </div>
                  );
                })}
                {}
                {(typingUsers[activeSession.id] ?? []).some(uid => uid === activeSession.user_id) && (
                  <div className="flex items-end gap-2">
                    <Avatar name={`${activeSession.user?.first_name ?? '?'} ${activeSession.user?.last_name ?? ''}`} size="sm" />
                    <div className="bg-card border border-border rounded-2xl rounded-bl-sm px-4 py-3 flex items-center gap-1.5 shadow-sm">
                      <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/60 animate-bounce [animation-delay:0ms]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/60 animate-bounce [animation-delay:150ms]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/60 animate-bounce [animation-delay:300ms]" />
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
              {}
              <div className="px-4 py-3 border-t border-border shrink-0">
                {canReply ? (
                  <div className="relative">
                    <input
                      type="text"
                      value={input}
                      onChange={e => handleInputChange(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && handleSend()}
                      placeholder="Type your reply and press Enter…"
                      className="w-full bg-background border border-border rounded-xl pl-4 pr-12 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
                      autoComplete="off"
                    />
                    <button
                      onClick={handleSend}
                      disabled={!input.trim()}
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-30 transition-all"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <p className="text-center text-xs text-muted-foreground py-2">
                    {activeTicket
                      ? `This chat belongs to the ${activeTicket.role?.name} team.`
                      : 'This chat is being handled by another agent.'}
                  </p>
                )}
              </div>
            </>
          ) : selectedUser && !sessions.find(s => s.user_id === selectedUser.id) ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-5 p-10 text-center">
              <Avatar name={`${selectedUser.first_name} ${selectedUser.last_name}`} size="lg" />
              <div>
                <h3 className="font-semibold text-base text-foreground">{selectedUser.first_name} {selectedUser.last_name}</h3>
                <p className="text-sm text-muted-foreground mt-0.5">{selectedUser.email}</p>
              </div>
              <p className="text-sm text-muted-foreground">No active support session.</p>
              <button
                onClick={() => claimChat({ userId: selectedUser.id })}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                Start Chat
              </button>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center gap-4 text-muted-foreground">
              <div className="w-16 h-16 rounded-2xl bg-muted/30 flex items-center justify-center">
                <Inbox className="w-8 h-8 opacity-30" />
              </div>
              <div className="text-center">
                <p className="text-sm font-medium text-foreground">Select a chat</p>
                <p className="text-xs mt-1 opacity-60">Choose from the queue or browse users</p>
              </div>
            </div>
          )}
        </main>
      </div>
      {}
      {showTransfer && activeSession && (
        <TransferModal
          teams={transferTeams}
          onTransfer={(roleId, title, desc) => transferChat({ chatId: activeSession.id, roleId, title, description: desc })}
          onClose={() => setShowTransfer(false)}
        />
      )}
    </div>
  );
}