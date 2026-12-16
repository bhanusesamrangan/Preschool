import React from 'react';
import { NotificationsView } from '../modules/notifications/components/NotificationsView';
import { NavSection } from '../shared/types/erp';

export const NotificationsPage: React.FC<{
  onNavigate: (section: NavSection) => void;
}> = ({ onNavigate }) => <NotificationsView onNavigate={onNavigate} />;
