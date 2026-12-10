import React from 'react';
import {Check, Plus} from 'lucide-react';
import {useERP} from '../context/ERPContext';
import {PastelSelect} from '../components/SharedUI';
import {getDistinctClasses} from '../utils/formatters';
import {
  CLASS_NAMES,
  ClassName,
  DIVISION_NAMES,
  DivisionName,
  ROLE_LABELS,
  UserRole,
} from '../types/erp';

const TEMP_SWITCHER_ENABLED = import.meta.env.VITE_ENABLE_TEMP_ROLE_SWITCHER !== 'false';

export const TempRoleSwitcher: React.FC<{compact?: boolean}> = ({compact = false}) => {
  const {
    role,
    setRole,
    branchHeadAlsoTeacher,
    setBranchHeadAlsoTeacher,
    branchHeadClassName,
    setBranchHeadClassName,
    branchHeadDivisionName,
    setBranchHeadDivisionName,
    selectedBranchId,
    setSelectedBranchId,
    branchHeadBranchId,
    setBranchHeadBranchId,
    parentStudentId,
    setParentStudentId,
    branches,
    divisions,
    students,
  } = useERP();

  if (!TEMP_SWITCHER_ENABLED) {
    return null;
  }

  return (
    <div className={compact ? 'space-y-2.5' : 'flex items-center gap-2 shrink-0 flex-wrap justify-end'}>
      {(role === 'super_admin' || role === 'admin') && (
        <div className={compact ? 'w-full' : 'hidden sm:block'}>
          {compact && (
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Select Branch
            </label>
          )}
          <PastelSelect
            ariaLabel="Select Branch"
            value={selectedBranchId}
            onChange={setSelectedBranchId}
            tone="lavender"
            size={compact ? 'md' : 'sm'}
            align={compact ? 'left' : 'right'}
            className={compact ? '' : 'w-auto min-w-[140px] max-w-[190px]'}
            options={[
              {value: 'ALL', label: 'All Branches'},
              ...branches.map((b) => ({value: b.id, label: b.name})),
            ]}
          />
        </div>
      )}

      {role === 'branch_head' && (
        <>
          <div className={compact ? 'w-full' : 'hidden sm:block'}>
            {compact && (
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Your Branch (Temp)
              </label>
            )}
            <PastelSelect
              ariaLabel="Your Branch"
              value={branchHeadBranchId}
              onChange={setBranchHeadBranchId}
              tone="peach"
              size={compact ? 'md' : 'sm'}
              align={compact ? 'left' : 'right'}
              className={compact ? '' : 'w-auto min-w-[150px] max-w-[200px]'}
              options={branches.map((b) => ({value: b.id, label: `Branch: ${b.name}`}))}
            />
          </div>

          <button
            type="button"
            onClick={() => setBranchHeadAlsoTeacher(!branchHeadAlsoTeacher)}
            aria-pressed={branchHeadAlsoTeacher}
            className={`${
              compact ? 'w-full min-h-[40px]' : 'min-h-[36px]'
            } inline-flex items-center justify-center gap-1.5 rounded-2xl border px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              branchHeadAlsoTeacher
                ? 'border-[#86EFAC] bg-[#ECFDF5] text-[#047857]'
                : 'border-[#E5E0EE] bg-white text-slate-600 hover:bg-[#FAF8FF]'
            }`}
          >
            {branchHeadAlsoTeacher ? (
              <>
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>Also Class Teacher</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>Also Class Teacher</span>
              </>
            )}
          </button>

          {branchHeadAlsoTeacher && (
            <div className={compact ? 'grid grid-cols-2 gap-2' : 'hidden xl:flex items-center gap-1.5'}>
              <PastelSelect
                ariaLabel="Assigned Teacher Class"
                value={branchHeadClassName}
                onChange={(v) => setBranchHeadClassName(v as ClassName)}
                tone="emerald"
                size={compact ? 'md' : 'sm'}
                align={compact ? 'left' : 'right'}
                className={compact ? '' : 'w-auto min-w-[110px]'}
                options={getDistinctClasses(divisions, branchHeadBranchId, CLASS_NAMES).map(
                  (cls) => ({value: cls, label: cls}),
                )}
              />
              <PastelSelect
                ariaLabel="Assigned Teacher Division"
                value={branchHeadDivisionName}
                onChange={(v) => setBranchHeadDivisionName(v as DivisionName)}
                tone="emerald"
                size={compact ? 'md' : 'sm'}
                align={compact ? 'left' : 'right'}
                className={compact ? '' : 'w-auto min-w-[115px]'}
                options={DIVISION_NAMES.map((div) => ({value: div, label: div}))}
              />
            </div>
          )}
        </>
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
            size={compact ? 'md' : 'sm'}
            align={compact ? 'left' : 'right'}
            className={compact ? '' : 'w-auto min-w-[155px] max-w-[205px]'}
            options={students.slice(0, 6).map((s) => ({value: s.id, label: `Child: ${s.name}`}))}
          />
        </div>
      )}

      <div>
        {compact && (
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            Switch Role (Temp)
          </label>
        )}
        <div className="flex items-center gap-1.5">
          {!compact && (
            <span className="hidden md:inline-flex items-center rounded-full bg-[#FEF9E7] border border-[#FDE68A] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#B45309]">
              Temp
            </span>
          )}
          <PastelSelect
            ariaLabel="Temporary Role Switcher"
            value={role}
            onChange={(v) => setRole(v as UserRole)}
            tone="rose"
            size={compact ? 'md' : 'sm'}
            align={compact ? 'left' : 'right'}
            className={compact ? '' : 'w-auto min-w-[175px]'}
            options={(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => ({
              value: r,
              label: `View as: ${ROLE_LABELS[r]}`,
            }))}
          />
        </div>
      </div>
    </div>
  );
};
