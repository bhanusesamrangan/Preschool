import React from 'react';
import { ClassesView } from '../modules/branches/components/ClassesView';
import { NavSection } from '../shared/types/erp';

export const ClassesPage: React.FC<{
  onNavigate?: (section: NavSection) => void;
}> = ({ onNavigate }) => <ClassesView onNavigate={onNavigate} />;
