import React from 'react';
import { BranchesView } from '../modules/branches/components/BranchesView';
import { NavSection } from '../shared/types/erp';

export const BranchesPage: React.FC<{
  onNavigate?: (section: NavSection) => void;
}> = ({ onNavigate }) => <BranchesView onNavigate={onNavigate} />;
