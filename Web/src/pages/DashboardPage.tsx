import React from 'react';
import {DashboardView} from '../modules/dashboard/components/DashboardView';
import {NavSection} from '../shared/types/erp';

export const DashboardPage: React.FC<{onNavigate: (section: NavSection) => void}> = ({
  onNavigate,
}) => <DashboardView onNavigate={onNavigate} />;
