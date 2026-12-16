import React from 'react';
import {MyAttendanceView} from '../modules/attendance/components/MyAttendanceView';

export const MyAttendancePage: React.FC<{
  selectedDetailId?: string | null;
  onSelectLog?: (logId: string) => void;
  onCloseSubView?: () => void;
}> = ({selectedDetailId, onSelectLog, onCloseSubView}) => (
  <MyAttendanceView
    selectedDetailId={selectedDetailId}
    onSelectLog={onSelectLog}
    onCloseSubView={onCloseSubView}
  />
);
