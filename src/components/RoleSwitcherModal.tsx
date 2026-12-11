import React, { useState } from 'react';
import {
  Briefcase,
  Check,
  CheckCircle2,
  Lock,
  MinusCircle,
  Scale,
  ShieldCheck,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import type { UserRole } from '../types/domain';
import { t } from '../utils/i18n';
import {
  ASSIGNABLE_ROLES,
  getRoleLabel,
  requiresAdminPinToSwitch,
  ROLE_DEFINITIONS,
  type CanonicalUserRole,
} from '../utils/roles';

const ROLE_ICONS: Record<CanonicalUserRole, typeof ShieldCheck> = {
  admin: ShieldCheck,
  manager: Briefcase,
  cashier: Wallet,
  weigher: Scale,
};

export function RoleSwitcherModal() {
  const open = useAppStore((s) => s.roleModalOpen);
  const setOpen = useAppStore((s) => s.setRoleModalOpen);
  const profile = useAppStore((s) => s.profile);
  const teamMembers = useAppStore((s) => s.shop.teamMembers);
  const setRolePreview = useAppStore((s) => s.setRolePreview);
  const switchActiveMember = useAppStore((s) => s.switchActiveMember);
  const verifyAdminPin = useAppStore((s) => s.verifyAdminPin);

  const [customName, setCustomName] = useState('');
  const [pendingTarget, setPendingTarget] = useState<
    | { kind: 'role'; role: CanonicalUserRole }
    | { kind: 'member'; uid: string; name: string }
    | null
  >(null);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  if (!open) return null;

  const lang = profile.preferredLang;
  const activeMembers = teamMembers.filter((m) => m.active);

  const resetAndClose = () => {
    setPendingTarget(null);
    setPinInput('');
    setPinError(null);
    setCustomName('');
    setOpen(false);
  };

  const handleSelectRole = (targetRole: CanonicalUserRole) => {
    if (requiresAdminPinToSwitch(profile.role, targetRole, profile.adminPinEnabled)) {
      setPendingTarget({ kind: 'role', role: targetRole });
      setPinInput('');
      setPinError(null);
      return;
    }
    setRolePreview(targetRole, customName.trim() || undefined);
    resetAndClose();
  };

  const handleSelectMember = (uid: string, name: string, memberRole: UserRole) => {
    if (requiresAdminPinToSwitch(profile.role, memberRole, profile.adminPinEnabled)) {
      setPendingTarget({ kind: 'member', uid, name });
      setPinInput('');
      setPinError(null);
      return;
    }
    switchActiveMember(uid);
    resetAndClose();
  };

  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingTarget) return;
    if (!verifyAdminPin(pinInput)) {
      setPinError('Code PIN Patron incorrect.');
      return;
    }
    if (pendingTarget.kind === 'role') {
      setRolePreview(pendingTarget.role, customName.trim() || undefined);
    } else {
      switchActiveMember(pendingTarget.uid);
    }
    resetAndClose();
  };

  return (
    <div
      className="animate-backdrop-fade fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-3"
      role="dialog"
      aria-modal="true"
      aria-label={t(lang, 'switchRoleTitle')}
    >
      <div className="animate-sheet-up sm:animate-modal-panel w-full sm:max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-2xl p-4 sm:p-5 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-5 space-y-3.5 max-h-[92dvh] overflow-y-auto">
        <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />

        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3 pb-2.5 border-b border-slate-200 dark:border-slate-800">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-950 dark:text-white leading-tight">
              {t(lang, 'switchRoleTitle')}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
              Choisissez votre poste pour ouvrir l&apos;application avec les bons accès.
            </p>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label={t(lang, 'close')}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Active Session + Optional Operator Name */}
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 leading-tight">
              {t(lang, 'currentSessionLabel')}
            </p>
            <p className="text-sm font-bold text-slate-950 dark:text-white truncate leading-tight mt-0.5">
              {profile.displayName} ·{' '}
              <span className="text-amber-700 dark:text-amber-400">
                {getRoleLabel(profile.role, lang)}
              </span>
            </p>
          </div>
          {!pendingTarget && (
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder={t(lang, 'roleCustomNamePlaceholder')}
              aria-label={t(lang, 'roleCustomNamePlaceholder')}
              className="sm:w-60 min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-950 dark:text-white"
            />
          )}
        </div>

        {pendingTarget ? (
          <form
            onSubmit={handlePinSubmit}
            className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-3 max-w-sm mx-auto"
          >
            <div className="flex items-center gap-2 text-amber-800 dark:text-amber-400">
              <Lock className="w-4 h-4 shrink-0" />
              <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                {t(lang, 'adminPinTitle')}
              </h3>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              {pendingTarget.kind === 'member'
                ? `${t(lang, 'adminPinPrompt')} (${pendingTarget.name})`
                : t(lang, 'adminPinPrompt')}
            </p>
            {pinError && (
              <p className="text-xs font-bold text-red-700 dark:text-red-400">{pinError}</p>
            )}
            <input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={8}
              autoFocus
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 8))}
              placeholder="•••••"
              className="w-full min-h-[44px] px-3 rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-center font-mono text-lg font-bold tracking-[0.4em]"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setPendingTarget(null);
                  setPinInput('');
                  setPinError(null);
                }}
                className="flex-1 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[40px] rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-colors"
              >
                {t(lang, 'validate')}
              </button>
            </div>
          </form>
        ) : (
          <>
            {/* 4 Role Definition Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {ASSIGNABLE_ROLES.map((roleId, idx) => {
                const def = ROLE_DEFINITIONS[roleId];
                const Icon = ROLE_ICONS[roleId];
                const isCurrent = profile.role === roleId;
                const needsPin = requiresAdminPinToSwitch(
                  profile.role,
                  roleId,
                  profile.adminPinEnabled
                );

                return (
                  <div
                    key={roleId}
                    style={{ '--sg-stagger': idx } as React.CSSProperties}
                    className={`animate-stagger-item card-hover-lift p-3.5 rounded-xl border flex flex-col justify-between gap-2.5 ${
                      isCurrent
                        ? 'bg-indigo-50/70 dark:bg-amber-400/10 border-indigo-300 dark:border-amber-400/50'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-slate-800 border border-indigo-100 dark:border-slate-700 flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4 text-indigo-600 dark:text-amber-400" />
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-sm font-bold text-slate-950 dark:text-white leading-tight truncate">
                              {def.titles[lang] ?? def.titles.fr}
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                              {def.subtitles[lang] ?? def.subtitles.fr}
                            </p>
                          </div>
                        </div>

                        {isCurrent && !customName.trim() ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
                            <CheckCircle2 className="w-4 h-4" />
                            {t(lang, 'connectedBadge')}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleSelectRole(roleId)}
                            className="min-h-[36px] px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                          >
                            {needsPin ? <Lock className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                            <span>{t(lang, 'connectAsRole')}</span>
                          </button>
                        )}
                      </div>

                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs">
                        <div className="space-y-1">
                          <p className="font-bold text-emerald-800 dark:text-emerald-400">
                            {t(lang, 'roleAllowedLabel')} :
                          </p>
                          {(def.allowed[lang] ?? def.allowed.fr).map((item, idx) => (
                            <p
                              key={idx}
                              className="flex items-start gap-1.5 text-slate-700 dark:text-slate-300 leading-snug"
                            >
                              <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                              <span>{item}</span>
                            </p>
                          ))}
                        </div>
                        <div className="space-y-1">
                          <p className="font-bold text-slate-600 dark:text-slate-400">
                            {t(lang, 'roleRestrictedLabel')} :
                          </p>
                          {(def.restricted[lang] ?? def.restricted.fr).map((item, idx) => (
                            <p
                              key={idx}
                              className="flex items-start gap-1.5 text-slate-500 dark:text-slate-400 leading-snug"
                            >
                              <MinusCircle className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                              <span>{item}</span>
                            </p>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Saved Team Members Quick Switch */}
            {activeMembers.length > 0 && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
                  {t(lang, 'roleTeamSection')}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {activeMembers.map((member) => {
                    const isActiveMember = member.uid === profile.uid;
                    const needsPin = requiresAdminPinToSwitch(
                      profile.role,
                      member.role,
                      profile.adminPinEnabled
                    );
                    return (
                      <div
                        key={member.uid}
                        className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between gap-2 text-xs sm:text-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 dark:text-white truncate leading-tight">
                            {member.name}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                            {getRoleLabel(member.role, lang)}
                          </p>
                        </div>
                        {isActiveMember ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            En poste
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              handleSelectMember(member.uid, member.name, member.role)
                            }
                            className="min-h-[36px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                          >
                            {needsPin ? (
                              <Lock className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                            ) : (
                              <UserCheck className="w-3.5 h-3.5" />
                            )}
                            <span>Prendre poste</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
