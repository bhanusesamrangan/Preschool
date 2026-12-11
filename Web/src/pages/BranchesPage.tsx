import React from 'react';
import { BranchesView } from '../modules/branches/components/BranchesView';
import { NavSection } from '../shared/types/erp';

export const BranchesPage: React.FC<{
  onNavigate?: (section: NavSection) => void;
  selectedBranchId?: string | null;
  onSelectBranch?: (branchId: string) => void;
  onCloseBranch?: () => void;
}> = ({ onNavigate, selectedBranchId, onSelectBranch, onCloseBranch }) => (
  <BranchesView
    onNavigate={onNavigate}
    selectedBranchId={selectedBranchId}
    onSelectBranch={onSelectBranch}
    onCloseBranch={onCloseBranch}
  />
);
