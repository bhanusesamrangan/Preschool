import React from 'react';
import { SubjectsView } from '../modules/branches/components/SubjectsView';
import { NavSection } from '../shared/types/erp';

export const SubjectsPage: React.FC<{
  onNavigate?: (section: NavSection) => void;
}> = ({ onNavigate }) => {
  return <SubjectsView onNavigate={onNavigate} />;
};
