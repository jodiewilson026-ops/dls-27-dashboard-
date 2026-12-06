import React, { useState } from 'react';
import {
  Award,
  BarChart3,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  DoorOpen,
  GitBranch,
  Home,
  ListOrdered,
  LogIn,
  LogOut,
  Menu,
  RefreshCw,
  Settings,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Trophy,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { AdminControlSection, SettingsSection } from './components/AdminAndSettingsSection';
import { AdminLoginPage } from './components/AdminLoginPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FixturesSection, MatchResultsSection } from './components/FixturesAndResultsSection';
import { KnockoutBracketSection } from './components/KnockoutBracketSection';
import { MatchRoomSection } from './components/MatchRoomSection';
import { MatchScoreModal, SlotAllocationModal } from './components/Modals';
import { NotificationBell } from './components/NotificationBell';
import { OverviewSection } from './components/OverviewSection';
import { GroupManagementSection, ParticipantsSection } from './components/ParticipantsAndGroupsSection';
import { PlayerProfileModal } from './components/PlayerProfileModal';
import { RegistrationSection } from './components/RegistrationSection';
import { SaveStatusBanner } from './components/SaveStatusBanner';
import { StatisticsSection, TopScorersSection } from './components/ScorersAndStatsSection';
import { StandingsSection } from './components/StandingsSection';
import { TeamVerificationSection } from './components/TeamVerificationSection';
import { TournamentProvider, useTournament } from './context/TournamentContext';
import { DashboardSection, GroupFixture, KnockoutMatch, ParticipantSlot } from './types/tournament';
import { maskPhoneForDisplay } from './utils/phone';

interface NavItem {
  id: DashboardSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Home', icon: Home },
  { id: 'team_registration', label: 'My Team & Verify', icon: ShieldCheck },
  { id: 'participants', label: 'Participants', icon: Users },
  { id: 'groups', label: 'My Group', icon: SlidersHorizontal },
  { id: 'standings', label: 'Group Tables', icon: ListOrdered },
  { id: 'fixtures', label: 'Match Fixtures', icon: Calendar },
  { id: 'results', label: 'Match Results', icon: Trophy },
  { id: 'match_room', label: 'Match Rooms', icon: DoorOpen },
  { id: 'bracket', label: 'Knockout Stage', icon: GitBranch },
  { id: 'scorers', label: 'Top Players', icon: Award },
  { id: 'statistics', label: 'Tournament News', icon: BarChart3 },
  { id: 'registrations', label: 'Registrations', icon: ClipboardCheck },
  { id: 'admin', label: 'Admin Control', icon: Shield },
  { id: 'settings', label: 'Settings', icon: Settings },
];

function isAdminPath(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  return path === '/admin' || path === '/admin-login' || hash === '#admin' || hash === '#admin-login';
}

function DashboardShell() {
  const {
    user,
    userAccount,
    isAdmin,
    adminSessionActive,
    mfaResolver,
    myTeam,
    settings,
    toasts,
    dismissToast,
    signOut,
    connectionStatus,
    lastSyncedAt,
    reconnectNow,
  } = useTournament();

  const [activeSection, setActiveSection] = useState<DashboardSection>(() =>
    isAdminPath() ? 'admin' : 'overview'
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [selectedMatchRoomFixtureId, setSelectedMatchRoomFixtureId] = useState<string | null>(null);
  const [selectedProfileSlotNumber, setSelectedProfileSlotNumber] = useState<number | null>(null);

  const [editingSlot, setEditingSlot] = useState<ParticipantSlot | null>(null);
  const [editingFixture, setEditingFixture] = useState<GroupFixture | null>(null);
  const [editingKnockout, setEditingKnockout] = useState<KnockoutMatch | null>(null);

  const activeNav = NAV_ITEMS.find((n) => n.id === activeSection) || NAV_ITEMS[0];
  const hasActiveAdminSession = Boolean(user && isAdmin && adminSessionActive && !mfaResolver);

  React.useEffect(() => {
    const syncFromUrl = () => {
      if (isAdminPath()) {
        setActiveSection('admin');
      } else {
        setActiveSection((prev) => (prev === 'admin' ? 'overview' : prev));
      }
    };
    window.addEventListener('popstate', syncFromUrl);
    window.addEventListener('hashchange', syncFromUrl);
    return () => {
      window.removeEventListener('popstate', syncFromUrl);
      window.removeEventListener('hashchange', syncFromUrl);
    };
  }, []);

  const handleSelectSection = (id: DashboardSection) => {
    setActiveSection(id);
    setMobileDrawerOpen(false);
    if (typeof window !== 'undefined') {
      if (id === 'admin') {
        if (!isAdminPath()) {
          window.history.replaceState(null, '', '/admin');
        }
      } else if (isAdminPath()) {
        window.history.replaceState(null, '', '/');
      }
    }
  };

  const handleOpenMatchRoom = (fixtureId: string) => {
    setSelectedMatchRoomFixtureId(fixtureId);
    handleSelectSection('match_room');
  };

  const renderSidebarContent = (isMobile: boolean) => (
    <div className="flex flex-col h-full bg-[#080808]/95 backdrop-blur-md border-r border-[#D4AF37]/25">
      {/* Brand Lockup */}
      <div className="h-16 px-4 border-b border-[#D4AF37]/25 flex items-center justify-between gap-2 shrink-0">
        {(!sidebarCollapsed || isMobile) && (
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg overflow-hidden border border-[#FFD700]/55 shrink-0 bg-[#141414]">
              <img
                src="/src/assets/images/dls_trophy_emblem_1796422986682.jpg"
                alt="DLS 2027 Gold Emblem"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <span className="font-display text-lg font-extrabold tracking-wider dls-gold-text uppercase truncate">
              DLS 2027
            </span>
          </div>
        )}

        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(false)}
            className="p-2 rounded-lg text-[#B8B8B8] hover:text-white hover:bg-[#181818] cursor-pointer"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="p-2 rounded-lg text-[#D4AF37] hover:text-white hover:bg-[#181818] transition-colors cursor-pointer ml-auto"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-1" aria-label="Tournament Navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectSection(item.id)}
              title={sidebarCollapsed && !isMobile ? item.label : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[#D4AF37]/15 text-[#FFD700] border border-[#FFD700]/45'
                  : 'text-white/85 hover:text-[#FFD700] hover:bg-[#141414] border border-transparent'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#FFD700]' : 'text-[#D4AF37]'}`} />
              {(!sidebarCollapsed || isMobile) && (
                <span className="truncate whitespace-nowrap">{item.label}</span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Account Footer */}
      <div className="p-3 border-t border-[#D4AF37]/25 shrink-0">
        {user ? (
          <div className="flex items-center justify-between gap-2">
            {(!sidebarCollapsed || isMobile) && (
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">
                  {userAccount?.fullName ||
                    user.displayName ||
                    user.email ||
                    maskPhoneForDisplay(user.phoneNumber)}
                </div>
                <div className="text-[11px] text-[#D4AF37] truncate">
                  {hasActiveAdminSession
                    ? 'Tournament Admin'
                    : myTeam
                    ? myTeam.clubName
                    : 'Verified Account'}
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={signOut}
              title="Sign Out"
              className="p-2 rounded-lg text-[#B8B8B8] hover:text-white hover:bg-[#181818] transition-colors cursor-pointer shrink-0"
              aria-label="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => handleSelectSection('team_registration')}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg dls-gold-button text-xs font-bold transition-colors cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5 shrink-0" />
            {(!sidebarCollapsed || isMobile) && <span className="whitespace-nowrap">Sign In / Verify</span>}
          </button>
        )}
      </div>
    </div>
  );

  const toastStack =
    toasts.length > 0 ? (
      <div className="fixed bottom-4 right-4 z-50 space-y-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-lg border text-xs font-medium shadow-lg ${
              toast.type === 'error'
                ? 'bg-[#1a0a0e] border-rose-500/50 text-rose-200'
                : toast.type === 'success'
                ? 'bg-[#141108] border-[#FFD700]/60 text-[#FFD700]'
                : 'bg-[#121212] border-[#D4AF37]/40 text-white'
            }`}
          >
            <span>{toast.text}</span>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="text-[#B8B8B8] hover:text-white cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    ) : null;

  // Dedicated standalone Administrator Login portal when navigating to Admin Control (/admin or #admin)
  if (activeSection === 'admin' && !hasActiveAdminSession) {
    return (
      <>
        <AdminLoginPage onBackToPublic={() => handleSelectSection('overview')} />
        {toastStack}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#060606] text-white flex relative">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 sticky top-0 h-screen z-20 transition-all duration-200 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-[252px]'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile / Android Slide-over Sidebar Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/80 backdrop-blur-xs"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-full">
            {renderSidebarContent(true)}
          </div>
        </div>
      )}

      {/* Main Viewport Column */}
      <div className="flex-1 min-w-0 flex flex-col relative">
        {/* Central Uploaded Golden Trophy Championship Backdrop */}
        <div
          aria-hidden="true"
          className={`fixed inset-y-0 right-0 left-0 ${
            sidebarCollapsed ? 'lg:left-[72px]' : 'lg:left-[252px]'
          } z-0 pointer-events-none select-none overflow-hidden flex items-center justify-center bg-[#060606] transition-all duration-200`}
        >
          {/* Golden Championship Ambient Lighting & Reflection */}
          <div className="absolute inset-0 dls-trophy-halo" />
          <div
            className="absolute inset-x-0 top-0 h-64 opacity-40"
            style={{
              background:
                'radial-gradient(ellipse 55% 80% at 50% 0%, rgba(255, 215, 0, 0.14) 0%, transparent 75%)',
            }}
          />

          {/* Centered Original Trophy Image — Preserved Proportions, Never Distorted or Cut Off */}
          <div className="relative flex items-center justify-center w-full h-full p-4 sm:p-8">
            <img
              src="/src/assets/images/dls_trophy_emblem_1796422986682.jpg"
              alt=""
              referrerPolicy="no-referrer"
              className="w-[min(86vw,520px)] sm:w-[min(70vw,600px)] lg:w-[min(52vw,660px)] max-h-[82vh] h-auto object-contain opacity-45 dls-trophy-edge-fade drop-shadow-[0_0_55px_rgba(212,175,55,0.28)]"
            />
          </div>

          {/* Subtle Matte Black Scrim & Vignette for High Text Readability */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 48%, rgba(6, 6, 6, 0.22) 0%, rgba(6, 6, 6, 0.56) 62%, rgba(6, 6, 6, 0.88) 100%)',
            }}
          />
        </div>

        {/* Top Navigation Bar */}
        <header className="h-16 px-4 sm:px-6 border-b border-[#D4AF37]/25 bg-[#080808]/80 backdrop-blur-md sticky top-0 z-30 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#FFD700] hover:bg-[#181818] cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
              <span className="font-display font-bold tracking-wider text-[#D4AF37] uppercase whitespace-nowrap shrink-0 hidden sm:inline">
                {settings.name}
              </span>
              <span className="text-[#9C7925] hidden sm:inline" aria-hidden="true">/</span>
              <span className="font-semibold text-white truncate">{activeNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void reconnectNow()}
              title={
                lastSyncedAt
                  ? `Firestore ${connectionStatus.toUpperCase()} · Last synced ${new Date(lastSyncedAt).toLocaleTimeString()}`
                  : `Firestore ${connectionStatus.toUpperCase()}`
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold tracking-wider uppercase cursor-pointer transition-colors ${
                connectionStatus === 'live'
                  ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300 hover:border-emerald-400'
                  : connectionStatus === 'offline'
                  ? 'bg-rose-950/60 border-rose-500/50 text-rose-200 hover:bg-rose-900/60'
                  : 'bg-[#1a1508] border-[#D4AF37]/45 text-[#FFD700]'
              }`}
              aria-label={`Live synchronization status: ${connectionStatus}`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  connectionStatus === 'live'
                    ? 'bg-emerald-400 animate-pulse'
                    : connectionStatus === 'offline'
                    ? 'bg-rose-400'
                    : 'bg-[#FFD700] animate-pulse'
                }`}
              />
              <span>
                {connectionStatus === 'live'
                  ? 'LIVE'
                  : connectionStatus === 'offline'
                  ? 'OFFLINE'
                  : connectionStatus === 'syncing'
                  ? 'SYNCING'
                  : 'CONNECTING'}
              </span>
            </button>
            <NotificationBell onOpenMatchRoom={handleOpenMatchRoom} />
            {hasActiveAdminSession ? (
              <button
                type="button"
                onClick={() => handleSelectSection('admin')}
                className="px-4 py-2 rounded-lg dls-gold-button text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Admin Panel
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleSelectSection(user ? 'match_room' : 'team_registration')}
                className="px-4 py-2 rounded-lg dls-gold-button text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {user ? 'Match Rooms' : 'Player Sign In'}
              </button>
            )}
          </div>
        </header>

        {/* Active Panel Content Floating Above Trophy Backdrop */}
        <main className="relative z-10 flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {connectionStatus === 'offline' && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-rose-500/55 bg-[#1d090f]/95 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-rose-100 shadow-lg"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <WifiOff className="w-4 h-4 text-rose-400 shrink-0" />
                <span>
                  <strong className="uppercase tracking-wider text-rose-200">Offline Mode:</strong>{' '}
                  Live sync paused. Displayed tournament data may be outdated until connection is restored.
                </span>
              </div>
              <button
                type="button"
                onClick={() => void reconnectNow()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry Sync
              </button>
            </div>
          )}
          <SaveStatusBanner />
          <AnimatePresence mode="wait">
            <motion.div
              key={activeSection}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {activeSection === 'overview' && (
                <OverviewSection
                  onNavigate={handleSelectSection}
                  onSelectFixture={(fix) => setEditingFixture(fix)}
                  onOpenPlayerProfile={(slotNum) => setSelectedProfileSlotNumber(slotNum)}
                />
              )}
              {activeSection === 'team_registration' && <TeamVerificationSection />}
              {activeSection === 'participants' && (
                <ParticipantsSection
                  onEditSlot={(slot) => setEditingSlot(slot)}
                  onOpenPlayerProfile={(slotNum) => setSelectedProfileSlotNumber(slotNum)}
                />
              )}
              {activeSection === 'groups' && (
                <GroupManagementSection
                  onEditSlot={(slot) => setEditingSlot(slot)}
                  onOpenPlayerProfile={(slotNum) => setSelectedProfileSlotNumber(slotNum)}
                />
              )}
              {activeSection === 'standings' && (
                <StandingsSection
                  onOpenPlayerProfile={(slotNum) => setSelectedProfileSlotNumber(slotNum)}
                />
              )}
              {activeSection === 'fixtures' && (
                <FixturesSection
                  onSelectFixture={(fix) => setEditingFixture(fix)}
                  onOpenMatchRoom={handleOpenMatchRoom}
                  onOpenPlayerProfile={(slotNum) => setSelectedProfileSlotNumber(slotNum)}
                />
              )}
              {activeSection === 'results' && (
                <MatchResultsSection
                  onSelectFixture={(fix) => setEditingFixture(fix)}
                  onSelectKnockout={(ko) => setEditingKnockout(ko)}
                  onOpenPlayerProfile={(slotNum) => setSelectedProfileSlotNumber(slotNum)}
                />
              )}
              {activeSection === 'match_room' && (
                <MatchRoomSection initialFixtureId={selectedMatchRoomFixtureId} />
              )}
              {activeSection === 'bracket' && (
                <KnockoutBracketSection onSelectKnockout={(ko) => setEditingKnockout(ko)} />
              )}
              {activeSection === 'scorers' && (
                <TopScorersSection
                  onOpenPlayerProfile={(slotNum) => setSelectedProfileSlotNumber(slotNum)}
                />
              )}
              {activeSection === 'statistics' && (
                <StatisticsSection
                  onOpenPlayerProfile={(slotNum) => setSelectedProfileSlotNumber(slotNum)}
                />
              )}
              {activeSection === 'registrations' && <RegistrationSection />}
              {activeSection === 'admin' && hasActiveAdminSession && (
                <AdminControlSection
                  onEditSlot={(slot) => setEditingSlot(slot)}
                  onSelectKnockout={(ko) => setEditingKnockout(ko)}
                />
              )}
              {activeSection === 'settings' && (
                <SettingsSection onOpenAdminLogin={() => handleSelectSection('admin')} />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Modals */}
      <PlayerProfileModal
        slotNumber={selectedProfileSlotNumber}
        onClose={() => setSelectedProfileSlotNumber(null)}
        onOpenMatchRoom={handleOpenMatchRoom}
      />
      <SlotAllocationModal
        slot={editingSlot}
        onClose={() => setEditingSlot(null)}
        onOpenAdminLogin={() => handleSelectSection('admin')}
      />
      <MatchScoreModal
        mode="fixture"
        fixture={editingFixture}
        onClose={() => setEditingFixture(null)}
        onOpenAdminLogin={() => handleSelectSection('admin')}
      />
      <MatchScoreModal
        mode="knockout"
        knockoutMatch={editingKnockout}
        onClose={() => setEditingKnockout(null)}
        onOpenAdminLogin={() => handleSelectSection('admin')}
      />

      {/* Black & Gold Toast Notifications */}
      {toastStack}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <TournamentProvider>
        <DashboardShell />
      </TournamentProvider>
    </ErrorBoundary>
  );
}
