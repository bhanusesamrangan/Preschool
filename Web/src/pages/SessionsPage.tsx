import React from 'react';
import { AcademicSessionsView } from '../modules/sessions/components/AcademicSessionsView';
import { NavSection } from '../shared/types/erp';

export const SessionsPage: React.FC<{
  onNavigate?: (section: NavSection) => void;
}> = ({ onNavigate }) => <AcademicSessionsView onNavigate={onNavigate} />;
