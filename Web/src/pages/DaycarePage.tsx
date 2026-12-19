import React from 'react';
import {DaycareView} from '../modules/daycare/components/DaycareView';
import {DaycareDetailTab} from '../shared/types/erp';

export const DaycarePage: React.FC<{
  selectedChildId?: string | null;
  selectedDetailTab?: DaycareDetailTab;
  onEditChild?: (childId: string, tab?: DaycareDetailTab, replace?: boolean) => void;
  onSelectDetailTab?: (tab: DaycareDetailTab) => void;
  onOpenAttendance?: () => void;
  onCloseEdit?: () => void;
  onReturnToList?: () => void;
  onBackToStudent?: (studentId: string) => void;
}> = ({
  selectedChildId,
  selectedDetailTab,
  onEditChild,
  onSelectDetailTab,
  onOpenAttendance,
  onCloseEdit,
  onReturnToList,
  onBackToStudent,
}) => (
  <DaycareView
    selectedChildId={selectedChildId}
    selectedDetailTab={selectedDetailTab}
    onEditChild={onEditChild}
    onSelectDetailTab={onSelectDetailTab}
    onOpenAttendance={onOpenAttendance}
    onCloseEdit={onCloseEdit}
    onReturnToList={onReturnToList}
    onBackToStudent={onBackToStudent}
  />
);
