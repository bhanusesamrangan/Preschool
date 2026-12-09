import React from 'react';
import {StaffView} from '../modules/operations/components/StaffView';

export const StaffPage: React.FC<{
  selectedStaffId?: string | null;
  onSelectStaff?: (staffId: string) => void;
  onCloseStaff?: () => void;
}> = ({selectedStaffId, onSelectStaff, onCloseStaff}) => (
  <StaffView
    selectedStaffId={selectedStaffId}
    onSelectStaff={onSelectStaff}
    onCloseStaff={onCloseStaff}
  />
);
