import React from 'react';
import { User } from 'lucide-react';
import { useERP } from '../../../shared/context/ERPContext';
import { StudentProfileTab } from '../../../shared/types/erp';
import { EmptyState } from '../../../shared/components/SharedUI';
import { StudentsView } from './StudentsView';

export const ParentStudentProfileView: React.FC<{
  profileTab?: StudentProfileTab;
  onSelectTab?: (tab: StudentProfileTab) => void;
}> = ({ profileTab = 'profile', onSelectTab }) => {
  const { students, parentStudentId } = useERP();
  const child = students.find((s) => s.id === parentStudentId) || students[0] || null;

  if (!child) {
    return (
      <EmptyState
        icon={User}
        title="Student profile unavailable"
        description="No enrolled preschool student profile is linked to this parent account yet."
      />
    );
  }

  return (
    <StudentsView
      selectedDetailId={child.id}
      selectedProfileTab={
        profileTab === 'id-card' || profileTab === 'parent-profile'
          ? profileTab
          : 'profile'
      }
      onSelectProfileTab={onSelectTab}
    />
  );
};
