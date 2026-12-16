import React from 'react';
import {StudentsView} from '../modules/students/components/StudentsView';
import {StudentProfileTab} from '../shared/types/erp';

export const StudentsPage: React.FC<{
  selectedDetailId?: string | null;
  selectedProfileTab?: StudentProfileTab;
  onSelectStudent?: (studentId: string, tab?: StudentProfileTab) => void;
  onSelectProfileTab?: (tab: StudentProfileTab) => void;
  onOpenBulkDryRun?: () => void;
  onAddStudent?: () => void;
  onCloseSubView?: () => void;
}> = ({
  selectedDetailId,
  selectedProfileTab,
  onSelectStudent,
  onSelectProfileTab,
  onOpenBulkDryRun,
  onAddStudent,
  onCloseSubView,
}) => (
  <StudentsView
    selectedDetailId={selectedDetailId}
    selectedProfileTab={selectedProfileTab}
    onSelectStudent={onSelectStudent}
    onSelectProfileTab={onSelectProfileTab}
    onOpenBulkDryRun={onOpenBulkDryRun}
    onAddStudent={onAddStudent}
    onCloseSubView={onCloseSubView}
  />
);
