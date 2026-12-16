import React from 'react';
import {useERP} from '../context/ERPContext';
import {PastelSelect} from '../components/SharedUI';
import {isSuperOrAdminRole, ROLE_LABELS, UserRole} from '../types/erp';

const TEMP_SWITCHER_ENABLED = import.meta.env.VITE_ENABLE_TEMP_ROLE_SWITCHER !== 'false';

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
      {isSuperOrAdminRole(role) && (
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
            className={compact ? '' : 'w-auto min-w-[130px] max-w-[175px]'}
            options={students.slice(0, 6).map((s) => ({value: s.id, label: `Child: ${s.name}`}))}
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
