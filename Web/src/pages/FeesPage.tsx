import React from 'react';
import {FeesView} from '../modules/fees/components/FeesView';

interface FeesPageProps {
  selectedStudentId?: string | null;
  onSelectStudent?: (studentId: string) => void;
  onCloseStudent?: () => void;
}

export const FeesPage: React.FC<FeesPageProps> = ({
  selectedStudentId,
  onSelectStudent,
  onCloseStudent,
}) => (
  <FeesView
    selectedDetailStudentId={selectedStudentId}
    onSelectStudent={onSelectStudent}
    onCloseStudent={onCloseStudent}
  />
);
