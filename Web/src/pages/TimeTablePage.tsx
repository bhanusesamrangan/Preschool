import React from 'react';
import { TimeTableView } from '../modules/timetable/components/TimeTableView';
import { NavSection } from '../shared/types/erp';

export const TimeTablePage: React.FC<{
  onNavigate?: (section: NavSection) => void;
}> = ({ onNavigate }) => {
  return <TimeTableView onNavigate={onNavigate} />;
};
