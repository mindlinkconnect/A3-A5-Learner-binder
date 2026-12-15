import { useEffect, useState, useRef } from 'react'
import { api } from '../../lib/api'
import { useAuthStore } from '../../store/useAuthStore'
import { Megaphone, X } from 'lucide-react'
interface Announcement {
  id: string
  title: string
  content: string
  type: string
  starts_at: string | null
  ends_at: string | null
}
const ACTIVE_ANNOUNCEMENTS_QUERY = `
  query ActiveAnnouncements {
    activeAnnouncements {
      id
      title
      content
      type
      starts_at
      ends_at
    }
  }
`
const TYPE_STYLES: Record<string, { bg: string; border: string; text: string; icon: string }> = {
  info:    { bg: 'bg-info/10',   border: 'border-info/30',   text: 'text-info',   icon: 'text-info' },
  warning: { bg: 'bg-warning/10',  border: 'border-warning/30',  text: 'text-warning',  icon: 'text-warning' },
  success: { bg: 'bg-success/10',border: 'border-success/30',text: 'text-success',icon: 'text-success' },
  error:   { bg: 'bg-destructive/10',    border: 'border-destructive/30',    text: 'text-destructive',    icon: 'text-destructive' },
  urgent:  { bg: 'bg-destructive/15',   border: 'border-destructive/40',   text: 'text-destructive',   icon: 'text-destructive' },
}
function getStyle(type: string) {
  return TYPE_STYLES[type] ?? TYPE_STYLES['info']
}
export function AnnouncementBanner() {
  const { token } = useAuthStore()
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const [dismissed, setDismissed] = useState<Set<string>>(new Set())
  const [currentIdx, setCurrentIdx] = useState(0)
  const trackRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!token) return
    api.post(
      '/graphql',
      { query: ACTIVE_ANNOUNCEMENTS_QUERY },
      { headers: { Authorization: `Bearer ${token}` } }
    ).then(res => {
      const now = new Date()
      const all: Announcement[] = res.data?.data?.activeAnnouncements ?? []
      const filtered = all.filter(a => {
        if (a.starts_at && new Date(a.starts_at) > now) return false
        if (a.ends_at && new Date(a.ends_at) < now) return false
        return true
      })
      setAnnouncements(filtered)
    }).catch(() => {})
  }, [token])
  const visible = announcements.filter(a => !dismissed.has(a.id))
  if (visible.length === 0) return null
  const current = visible[currentIdx % visible.length]
  const style = getStyle(current.type)
  const tickerText = `${current.title}  —  ${current.content}`
  return (
    <div
      className={`relative flex items-center h-9 shrink-0 border-b overflow-hidden ${style.bg} ${style.border}`}
      style={{ borderBottomWidth: '1px' }}
    >
      {}
      <div className={`flex items-center gap-1.5 px-3 shrink-0 border-r ${style.border} h-full`}>
        <Megaphone className={`w-3.5 h-3.5 ${style.icon} shrink-0`} />
        <span className={`text-[10px] font-bold ${style.icon}`}>
          {current.type === 'urgent' ? 'Urgent' : current.type.charAt(0).toUpperCase() + current.type.slice(1)}
        </span>
      </div>
      {}
      <div className="flex-1 overflow-hidden relative h-full flex items-center">
        <div
          key={current.id}
          className={`whitespace-nowrap text-xs font-medium ${style.text} animate-marquee`}
          style={{
            display: 'inline-block',
            paddingLeft: '100%',
            animation: 'marquee 22s linear infinite',
          }}
        >
          {tickerText}&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;{tickerText}
        </div>
      </div>
      {}
      <div className="flex items-center gap-1 px-2 shrink-0">
        {visible.length > 1 && (
          <div className="flex items-center gap-1 mr-1">
            {visible.map((_, i) => (
              <button
                key={i}
                onClick={() => setCurrentIdx(i)}
                className={`w-1.5 h-1.5 rounded-full transition-all ${
                  i === currentIdx % visible.length
                    ? `${style.icon} scale-125 bg-current`
                    : 'bg-current opacity-30 hover:opacity-60'
                }`}
              />
            ))}
          </div>
        )}
        <button
          onClick={() => {
            setDismissed(prev => new Set([...prev, current.id]))
            setCurrentIdx(0)
          }}
          className={`w-6 h-6 flex items-center justify-center rounded-md ${style.text} hover:bg-current/10 transition-colors`}
        >
          <X className="w-3 h-3" />
        </button>
      </div>
      <style>{`
        @keyframes marquee {
          0%   { transform: translateX(0%); }
          100% { transform: translateX(-50%); }
        }
      `}</style>
    </div>
  )
}