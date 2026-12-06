import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock, PauseCircle, Trophy } from 'lucide-react';
import { useTournament } from '../context/TournamentContext';

const STATUS_LABELS: Record<string, string> = {
  upcoming: 'Tournament Kick-Off Approaching',
  registration_open: 'Open Registration Active',
  live: 'Group Stage Live',
  knockout: 'Knockout Cup Live',
  completed: 'Championship Completed',
};

function formatKickoffDateHuman(dateStr: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return '18 DECEMBER 2026';
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const months = [
    'JANUARY',
    'FEBRUARY',
    'MARCH',
    'APRIL',
    'MAY',
    'JUNE',
    'JULY',
    'AUGUST',
    'SEPTEMBER',
    'OCTOBER',
    'NOVEMBER',
    'DECEMBER',
  ];
  const monthName = months[monthIdx] || 'DECEMBER';
  return `${day} ${monthName} ${year}`;
}

export function computeEatKickoffTimestampMs(kickoffDate?: string, kickoffTime?: string): number {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test((kickoffDate || '').trim())
    ? (kickoffDate || '').trim()
    : '2026-12-18';
  const safeTime = /^\d{2}:\d{2}$/.test((kickoffTime || '').trim())
    ? (kickoffTime || '').trim()
    : '00:00';
  const parsed = Date.parse(`${safeDate}T${safeTime}:00+03:00`);
  if (Number.isNaN(parsed)) {
    return Date.parse('2026-12-18T00:00:00+03:00');
  }
  return parsed;
}

export function TournamentCountdown() {
  const { settings } = useTournament();

  const kickoffDate = settings.kickoffDate || '2026-12-18';
  const kickoffTime = settings.kickoffTime || '00:00';
  const enabled = settings.countdownEnabled !== false;
  const paused = Boolean(settings.countdownPaused);
  const statusKey = settings.tournamentStatusLabel || 'upcoming';

  const targetMs = useMemo(
    () => computeEatKickoffTimestampMs(kickoffDate, kickoffTime),
    [kickoffDate, kickoffTime]
  );

  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!enabled || paused) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [enabled, paused, targetMs]);

  if (!enabled) return null;

  const remainingMs = Math.max(0, targetMs - nowMs);
  const started = remainingMs <= 0;
  const totalSeconds = Math.floor(remainingMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const boxes = [
    { label: 'DAYS', value: String(days).padStart(2, '0') },
    { label: 'HOURS', value: String(hours).padStart(2, '0') },
    { label: 'MINUTES', value: String(minutes).padStart(2, '0') },
    { label: 'SECONDS', value: String(seconds).padStart(2, '0') },
  ];

  const formattedDate = formatKickoffDateHuman(kickoffDate);
  const statusDisplay = STATUS_LABELS[statusKey] || STATUS_LABELS.upcoming;

  return (
    <section
      aria-label="Tournament Kick-Off Countdown"
      className="relative overflow-hidden rounded-xl border border-[#FFD700]/45 bg-[#090909]/88 backdrop-blur-md shadow-[0_0_40px_rgba(212,175,55,0.14)]"
    >
      {/* Subtle Championship Gold Halo Behind Countdown */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 70% 90% at 50% 45%, rgba(255, 215, 0, 0.14) 0%, rgba(212, 175, 55, 0.04) 48%, transparent 78%)',
        }}
      />

      <div className="relative z-10 px-4 py-5 sm:px-7 sm:py-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        {/* Left Titles & Date */}
        <div className="flex items-center gap-4 min-w-0">
          <div className="hidden sm:flex w-16 h-16 rounded-xl overflow-hidden border border-[#FFD700]/50 bg-black/80 shrink-0 shadow-[0_0_24px_rgba(255,215,0,0.2)]">
            <img
              src="/src/assets/images/dls_trophy_emblem_1796422986682.jpg"
              alt="DLS TOURNAMENT 2027 Trophy"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-bold tracking-[0.2em] text-[#D4AF37] uppercase">
              <span>{settings.name || 'DLS TOURNAMENT 2027'}</span>
              <span aria-hidden="true" className="text-[#9C7925]">·</span>
              <span className="text-[#FFD700]">{statusDisplay}</span>
            </div>

            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-wide dls-gold-text uppercase leading-tight">
              THE BATTLE FOR GLORY BEGINS
            </h2>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#E5E5E5] pt-0.5">
              <span className="inline-flex items-center gap-1.5 font-semibold tracking-wider text-[#FFD700] uppercase">
                <CalendarClock className="w-3.5 h-3.5 text-[#FFD700] shrink-0" />
                TOURNAMENT KICK-OFF
              </span>
              <span className="font-mono font-bold tracking-wider text-white">
                {formattedDate}
              </span>
              <span className="text-[#B8B8B8] font-mono text-[11px]">
                {kickoffTime} EAT (UTC+3)
              </span>
              {paused && !started && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300">
                  <PauseCircle className="w-3.5 h-3.5" />
                  Timer Paused by Admin
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right Live Timer Boxes OR Tournament Started Banner */}
        <div className="w-full lg:w-auto shrink-0">
          {started ? (
            <div className="px-5 py-4 rounded-xl bg-gradient-to-r from-[#1f1808] via-[#2c2109] to-[#1f1808] border border-[#FFD700]/70 flex items-center justify-center gap-3 shadow-[0_0_28px_rgba(255,215,0,0.22)]">
              <Trophy className="w-6 h-6 text-[#FFD700] shrink-0" />
              <div className="font-display text-xl sm:text-2xl font-extrabold tracking-widest text-[#FFD700] uppercase text-center">
                TOURNAMENT HAS STARTED!
              </div>
            </div>
          ) : (
            <div
              className="grid grid-cols-4 gap-2 sm:gap-3"
              aria-live="off"
              aria-label={`Countdown: ${days} days, ${hours} hours, ${minutes} minutes, ${seconds} seconds`}
            >
              {boxes.map((box) => (
                <div
                  key={box.label}
                  className="min-w-0 sm:min-w-[82px] px-2 py-2.5 sm:px-3.5 sm:py-3 rounded-lg bg-[#050505]/95 border border-[#D4AF37]/45 shadow-[inset_0_1px_0_rgba(255,215,0,0.16)] flex flex-col items-center justify-center text-center"
                >
                  <span className="font-mono text-2xl sm:text-3xl font-extrabold text-[#FFD700] tabular-nums leading-none tracking-tight">
                    {box.value}
                  </span>
                  <span className="mt-1.5 text-[9px] sm:text-[10px] font-bold tracking-[0.14em] text-[#B8B8B8] uppercase">
                    {box.label}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
