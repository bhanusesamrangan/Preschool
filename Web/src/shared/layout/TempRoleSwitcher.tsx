import React from 'react';
import {useERP} from '../context/ERPContext';
import {PastelSelect} from '../components/SharedUI';
import {isSuperOrAdminRole, ROLE_LABELS, UserRole} from '../types/erp';

const TEMP_SWITCHER_ENABLED = import.meta.env.VITE_ENABLE_TEMP_ROLE_SWITCHER !== 'false';

export const SessionScopeControl: React.FC<{compact?: boolean}> = ({compact = false}) => {
  const {
    academicSessions,
    viewingSession,
    globalActiveSession,
    accessibleSessionNames,
    setSelectedSessionName,
  } = useERP();

  if (accessibleSessionNames.length === 0) {
    return null;
  }

  if (accessibleSessionNames.length === 1) {
    return (
      <span className="inline-flex items-center px-2.5 py-1 rounded-xl border border-[#DDD6FE] bg-[#FAF8FF] text-[11px] font-semibold text-[#5B21B6] whitespace-nowrap">
        AY {accessibleSessionNames[0]}
      </span>
    );
  }

  const sessionMap = new Map(academicSessions.map((s) => [s.name, s]));
  const activeObj = sessionMap.get(globalActiveSession);

  const getSessionKind = (name: string): 'active' | 'upcoming' | 'history' => {
    if (name === globalActiveSession) return 'active';
    const targetObj = sessionMap.get(name);
    if (targetObj && activeObj && targetObj.startDate > activeObj.startDate) {
      return 'upcoming';
    }
    if (targetObj && activeObj && targetObj.startDate < activeObj.startDate) {
      return 'history';
    }
    return name.localeCompare(globalActiveSession) > 0 ? 'upcoming' : 'history';
  };

  const orderedNames = [...accessibleSessionNames].sort((a, b) => {
    const sa = sessionMap.get(a)?.startDate || a;
    const sb = sessionMap.get(b)?.startDate || b;
    return sa.localeCompare(sb) || a.localeCompare(b);
  });

  const currentKind = getSessionKind(viewingSession || globalActiveSession);

  return (
    <div className={compact ? 'w-full' : 'shrink-0'}>
      {compact && (
        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
          Academic Session
        </label>
      )}
      <PastelSelect
        ariaLabel="Switch Academic Session"
        value={viewingSession || globalActiveSession}
        onChange={(next) =>
          setSelectedSessionName(next === globalActiveSession ? '' : next)
        }
        tone={
          currentKind === 'upcoming'
            ? 'sky'
            : currentKind === 'history'
              ? 'peach'
              : 'lavender'
        }
        size={compact ? 'md' : 'xs'}
        align={compact ? 'left' : 'right'}
        className={compact ? '' : 'w-auto min-w-[130px] max-w-[195px]'}
        options={orderedNames.map((name) => {
          const kind = getSessionKind(name);
          const suffix =
            kind === 'active'
              ? 'Active'
              : kind === 'upcoming'
                ? 'Upcoming'
                : 'History';
          return {
            value: name,
            label: `AY ${name} (${suffix})`,
          };
        })}
      />
    </div>
  );
};

export const BranchScopeControl: React.FC<{compact?: boolean}> = ({compact = false}) => {
  const {
    role,
    selectedBranchId,
    setSelectedBranchId,
    branchHeadBranchId,
    setBranchHeadBranchId,
    parentStudentId,
    setParentStudentId,
    branches,
    students,
    daycareChildren,
  } = useERP();

  if (!TEMP_SWITCHER_ENABLED) {
    return null;
  }

  return (
    <div
      className={
        compact
          ? 'space-y-2'
          : 'flex items-center gap-1.5 shrink-0 flex-wrap justify-end'
      }
    >
      {(isSuperOrAdminRole(role) || role === 'owner') && (
        <div className={compact ? 'w-full' : 'hidden sm:block'}>
          {compact && (
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Branch Filter
            </label>
          )}
          <PastelSelect
            ariaLabel="Select Branch"
            value={selectedBranchId}
            onChange={setSelectedBranchId}
            tone="dark"
            size={compact ? 'md' : 'xs'}
            align={compact ? 'left' : 'right'}
            className={compact ? '' : 'w-auto min-w-[130px] max-w-[175px]'}
            options={[
              {value: 'ALL', label: 'All Branches'},
              ...branches.map((b) => ({value: b.id, label: b.name})),
            ]}
          />
        </div>
      )}

      {role === 'branch_head' && (
        <div className={compact ? 'w-full' : 'hidden sm:block'}>
          {compact && (
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Branch
            </label>
          )}
          <PastelSelect
            ariaLabel="Your Branch"
            value={branchHeadBranchId}
            onChange={setBranchHeadBranchId}
            tone="dark"
            size={compact ? 'md' : 'xs'}
            align={compact ? 'left' : 'right'}
            className={compact ? '' : 'w-auto min-w-[130px] max-w-[175px]'}
            options={branches.map((b) => ({value: b.id, label: b.name}))}
          />
        </div>
      )}

      {role === 'parent' && (
        <div className={compact ? 'w-full' : 'hidden sm:block'}>
          {compact && (
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Child</label>
          )}
          <PastelSelect
            ariaLabel="Select Child"
            value={parentStudentId}
            onChange={setParentStudentId}
            tone="sky"
            size={compact ? 'md' : 'xs'}
            align={compact ? 'left' : 'right'}
            className={compact ? '' : 'w-auto min-w-[130px] max-w-[185px]'}
            options={[
              ...students.slice(0, 6).map((s) => ({
                value: s.id,
                label: `Child: ${s.name}`,
              })),
              ...daycareChildren
                .filter(
                  (d) =>
                    !d.studentId &&
                    !students.some(
                      (s) =>
                        s.name.trim().toLowerCase() === d.childName.trim().toLowerCase() &&
                        s.parentPhone.replace(/\D/g, '') === d.parentPhone.replace(/\D/g, ''),
                    ),
                )
                .slice(0, 6)
                .map((d) => ({
                  value: d.id,
                  label: `Daycare: ${d.childName}`,
                })),
            ]}
          />
        </div>
      )}
    </div>
  );
};

export const ViewAsRoleToggle: React.FC = () => {
  const {role, setRole} = useERP();

  if (!TEMP_SWITCHER_ENABLED) {
    return null;
  }

  return (
    <PastelSelect
      ariaLabel="View as role"
      value={role}
      onChange={(v) => setRole(v as UserRole)}
      tone="rose"
      size="sm"
      align="left"
      className="w-full"
      options={(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => ({
        value: r,
        label: `View as: ${ROLE_LABELS[r]}`,
      }))}
    />
  );
};
