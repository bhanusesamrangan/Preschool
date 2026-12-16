import React from 'react';
import { AttendanceSetupView } from '../modules/attendance/components/AttendanceSetupView';

export const AttendanceSetupPage: React.FC<{
  selectedBranchId?: string | null;
  onSelectBranch?: (branchId: string) => void;
  onCloseBranch?: () => void;
}> = ({ selectedBranchId, onSelectBranch, onCloseBranch }) => (
  <AttendanceSetupView
    selectedDetailBranchId={selectedBranchId}
    onSelectBranch={onSelectBranch}
    onCloseBranch={onCloseBranch}
  />
);
