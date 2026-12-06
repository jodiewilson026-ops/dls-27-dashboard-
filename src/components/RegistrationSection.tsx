import React, { useMemo, useState } from 'react';
import { Check, ClipboardList, UserPlus, XCircle } from 'lucide-react';
import { GROUP_IDS } from '../data/initialSeed';
import { useTournament } from '../context/TournamentContext';
import { GroupId } from '../types/tournament';
import { PlayerAuthPanel } from './PlayerAuthPanel';

export function RegistrationSection() {
  const {
    user,
    isAdmin: hasAdminRole,
    adminSessionActive,
    isMutating,
    settings,
    slots,
    registrations,
    submitRegistration,
    approveRegistrationAndAllocate,
    rejectRegistration,
  } = useTournament();
  const isAdmin = Boolean(hasAdminRole && adminSessionActive);

  const [entrantName, setEntrantName] = useState('');
  const [clubName, setClubName] = useState('');
  const [contactHandle, setContactHandle] = useState('');
  const [preferredGroup, setPreferredGroup] = useState<'ANY' | GroupId>('ANY');
  const [selectedSlotByReg, setSelectedSlotByReg] = useState<Record<string, number>>({});
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'pending' | 'approved' | 'rejected'>('ALL');

  const vacantSlots = useMemo(
    () => slots.filter((s) => s.status === 'vacant').sort((a, b) => a.slotNumber - b.slotNumber),
    [slots]
  );

  const filteredRegistrations = useMemo(() => {
    return registrations.filter((r) => filterStatus === 'ALL' || r.status === filterStatus);
  }, [registrations, filterStatus]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitRegistration(entrantName, clubName, contactHandle, preferredGroup);
    setEntrantName('');
    setClubName('');
    setContactHandle('');
    setPreferredGroup('ANY');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-[#FFD700] uppercase">
            Player Registrations
          </h1>
          <p className="text-xs text-[#B8B8B8] mt-0.5">
            {vacantSlots.length} OPEN {vacantSlots.length === 1 ? 'SPACE' : 'SPACES'} left · {settings.registrationOpen ? 'Registrations are Open' : 'Registrations are Paused'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[400px_1fr] gap-6 items-start">
        {/* Registration Entry Form / Auth Gate */}
        {!user ? (
          <PlayerAuthPanel
            compact
            heading="Sign In or Create Account"
            subheading="Use your Ugandan phone number (+256) with SMS OTP — no email address needed."
          />
        ) : (
        <div className="dls-metallic-panel rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-[#FFD700]" />
            <h2 className="font-display text-lg font-bold tracking-wide text-white uppercase">
              Apply for an OPEN SPACE
            </h2>
          </div>
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label htmlFor="reg-entrant" className="block text-xs font-medium text-[#B8B8B8] mb-1">
                  Player Name
                </label>
                <input
                  id="reg-entrant"
                  type="text"
                  required
                  minLength={2}
                  maxLength={60}
                  value={entrantName}
                  onChange={(e) => setEntrantName(e.target.value)}
                  placeholder="Enter your name"
                  className="w-full px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#FFD700]"
                />
              </div>

              <div>
                <label htmlFor="reg-club" className="block text-xs font-medium text-[#B8B8B8] mb-1">
                  DLS 27 Club Name
                </label>
                <input
                  id="reg-club"
                  type="text"
                  maxLength={80}
                  value={clubName}
                  onChange={(e) => setClubName(e.target.value)}
                  placeholder="e.g. Royal Gold FC"
                  className="w-full px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#FFD700]"
                />
              </div>

              <div>
                <label htmlFor="reg-contact" className="block text-xs font-medium text-[#B8B8B8] mb-1">
                  Contact Tag (Only Admin Sees This)
                </label>
                <input
                  id="reg-contact"
                  type="text"
                  maxLength={80}
                  value={contactHandle}
                  onChange={(e) => setContactHandle(e.target.value)}
                  placeholder="WhatsApp, Discord, or Player Tag"
                  className="w-full px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#FFD700]"
                />
              </div>

              <div>
                <label htmlFor="reg-group" className="block text-xs font-medium text-[#B8B8B8] mb-1">
                  Preferred Group
                </label>
                <select
                  id="reg-group"
                  value={preferredGroup}
                  onChange={(e) => setPreferredGroup(e.target.value as 'ANY' | GroupId)}
                  className="w-full px-3 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-xs text-white focus:outline-none focus:border-[#FFD700]"
                >
                  <option value="ANY">Any OPEN SPACE</option>
                  {GROUP_IDS.map((g) => (
                    <option key={g} value={g}>
                      Group {g}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={isMutating || (!settings.registrationOpen && !isAdmin)}
                className="w-full py-2.5 px-4 rounded-lg dls-gold-button font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                Submit Application
              </button>
            </form>
        </div>
        )}

        {/* Approval & Allocation Queue */}
        <div className="dls-metallic-panel rounded-xl overflow-hidden">
          <div className="dls-silver-strip px-5 py-3.5 border-b border-[#D4AF37]/25 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-[#FFD700]" />
              <h2 className="font-display text-lg font-bold tracking-wide text-white uppercase">
                {isAdmin ? 'Approval & Slot Queue' : 'Your Applications'}
              </h2>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#080808] border border-[#D4AF37]/25">
              {(['ALL', 'pending', 'approved', 'rejected'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setFilterStatus(status)}
                  className={`px-2.5 py-1 rounded text-xs font-semibold capitalize transition-colors cursor-pointer ${
                    filterStatus === status
                      ? 'dls-gold-button'
                      : 'text-[#B8B8B8] hover:text-white'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          {!user ? (
            <div className="p-10 text-center text-xs text-[#B8B8B8]">
              Sign in to see your registration applications.
            </div>
          ) : filteredRegistrations.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm text-white">No registrations found here.</p>
              <p className="text-xs text-[#B8B8B8]">
                Submit the form to apply for any available OPEN SPACE.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#D4AF37]/15">
              {filteredRegistrations.map((reg) => {
                const preferredMatch = vacantSlots.find((s) => s.groupId === reg.preferredGroup);
                const defaultSlotNum = preferredMatch?.slotNumber ?? vacantSlots[0]?.slotNumber ?? 0;
                const chosenSlotNum = selectedSlotByReg[reg.id] ?? defaultSlotNum;

                return (
                  <div
                    key={reg.id}
                    className="p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span className="text-sm font-bold text-white">{reg.entrantName}</span>
                        <span className="text-[#9C7925]">·</span>
                        <span className="text-xs text-[#B8B8B8]">{reg.clubName}</span>
                        <span className="text-[#9C7925]">·</span>
                        <span
                          className={`text-xs font-semibold capitalize ${
                            reg.status === 'approved'
                              ? 'text-[#FFD700]'
                              : reg.status === 'rejected'
                              ? 'text-rose-400'
                              : 'text-[#D4AF37]'
                          }`}
                        >
                          {reg.status}
                        </span>
                      </div>
                      <div className="text-xs text-[#8f8f8f] flex flex-wrap items-center gap-2">
                        <span>Preferred: {reg.preferredGroup === 'ANY' ? 'Any OPEN SPACE' : `Group ${reg.preferredGroup}`}</span>
                        {reg.contactHandle && (
                          <>
                            <span>·</span>
                            <span>Contact: {reg.contactHandle}</span>
                          </>
                        )}
                        {reg.allocatedSlotNumber > 0 && (
                          <>
                            <span>·</span>
                            <span className="text-[#FFD700] font-mono">
                              Assigned Slot #{reg.allocatedSlotNumber}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    {isAdmin && reg.status === 'pending' && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <select
                          value={chosenSlotNum}
                          onChange={(e) =>
                            setSelectedSlotByReg((prev) => ({
                              ...prev,
                              [reg.id]: Number(e.target.value),
                            }))
                          }
                          aria-label={`Select open slot for ${reg.entrantName}`}
                          className="px-2.5 py-1.5 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-xs text-white focus:outline-none focus:border-[#FFD700]"
                        >
                          {vacantSlots.length === 0 ? (
                            <option value={0}>No OPEN SPACES Left</option>
                          ) : (
                            vacantSlots.map((slot) => (
                              <option key={slot.slotNumber} value={slot.slotNumber}>
                                Group {slot.groupId} · Slot #{slot.slotNumber} (OPEN SPACE)
                              </option>
                            ))
                          )}
                        </select>

                        <button
                          type="button"
                          disabled={isMutating || chosenSlotNum <= 0}
                          onClick={() => approveRegistrationAndAllocate(reg.id, chosenSlotNum)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg dls-gold-button text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Approve & Assign
                        </button>

                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() => rejectRegistration(reg.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-500/40 text-rose-300 text-xs font-medium hover:bg-rose-500/10 cursor-pointer disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Decline
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
