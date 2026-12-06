import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Bell, Calendar, CheckCheck, CheckCircle2, Clock, Sparkles } from 'lucide-react';
import { useTournament } from '../context/TournamentContext';
import { NotificationCategory } from '../types/tournament';

interface NotificationBellProps {
  onOpenMatchRoom?: (fixtureId: string) => void;
}

const CATEGORY_META: Record<
  NotificationCategory,
  { label: string; colorClass: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  new_fixture: { label: 'Fixture Ready', colorClass: 'text-[#FFD700]', Icon: Calendar },
  deadline: { label: 'Deadline', colorClass: 'text-amber-300', Icon: Clock },
  submitted_result: { label: 'Result Submitted', colorClass: 'text-[#D4AF37]', Icon: Sparkles },
  opponent_confirmation: { label: 'Opponent Confirmed', colorClass: 'text-emerald-400', Icon: CheckCircle2 },
  approved_result: { label: 'Official Result', colorClass: 'text-[#FFD700]', Icon: CheckCircle2 },
  disputed_match: { label: 'Dispute / Flag', colorClass: 'text-rose-400', Icon: AlertTriangle },
};

export function NotificationBell({ onOpenMatchRoom }: NotificationBellProps) {
  const {
    user,
    notifications,
    unreadNotificationsCount,
    markNotificationRead,
    markAllNotificationsRead,
  } = useTournament();

  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    if (open) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative p-2 rounded-lg bg-[#121212] border border-[#D4AF37]/30 hover:border-[#FFD700] text-[#FFD700] transition-colors cursor-pointer"
        aria-label={`Notifications (${unreadNotificationsCount} unread)`}
        aria-expanded={open}
      >
        <Bell className="w-4 h-4" />
        {unreadNotificationsCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FFD700] text-[#060606] font-mono text-[10px] font-extrabold flex items-center justify-center tabular-nums">
            {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-[320px] sm:w-[370px] max-w-[90vw] dls-metallic-panel rounded-xl border border-[#FFD700]/45 shadow-2xl overflow-hidden z-50">
          <div className="dls-silver-strip px-4 py-3 border-b border-[#D4AF37]/25 flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-[#FFD700] uppercase tracking-wider">
                Tournament Notifications
              </h3>
              <p className="text-[11px] text-[#B8B8B8]">
                {unreadNotificationsCount > 0
                  ? `${unreadNotificationsCount} unread update${unreadNotificationsCount === 1 ? '' : 's'}`
                  : 'All caught up'}
              </p>
            </div>
            {user && unreadNotificationsCount > 0 && (
              <button
                type="button"
                onClick={() => void markAllNotificationsRead()}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#FFD700] hover:text-white cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
          </div>

          <div className="divide-y divide-[#D4AF37]/15 max-h-[380px] overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#B8B8B8]">
                No tournament alerts yet. Fixture updates, scoreboard submissions, and approvals will appear here.
              </div>
            ) : (
              notifications.slice(0, 25).map((item) => {
                const meta = CATEGORY_META[item.category] || CATEGORY_META.new_fixture;
                const Icon = meta.Icon;
                const isUnread = Boolean(user && !(item.readByUids || []).includes(user.uid));

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (user && isUnread) {
                        void markNotificationRead(item.id);
                      }
                      if (item.relatedFixtureId && onOpenMatchRoom) {
                        onOpenMatchRoom(item.relatedFixtureId);
                        setOpen(false);
                      }
                    }}
                    className={`w-full px-4 py-3 text-left transition-colors hover:bg-[#19160d] cursor-pointer space-y-1 ${
                      isUnread ? 'bg-[#D4AF37]/[0.07]' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className={`inline-flex items-center gap-1 font-bold uppercase ${meta.colorClass}`}>
                        <Icon className="w-3 h-3" />
                        {meta.label}
                      </span>
                      {isUnread && (
                        <span className="w-2 h-2 rounded-full bg-[#FFD700] shrink-0" aria-label="Unread" />
                      )}
                    </div>
                    <div className="text-xs font-semibold text-white">{item.title}</div>
                    <p className="text-xs text-[#B8B8B8] leading-snug">{item.message}</p>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
