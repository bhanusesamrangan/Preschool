import React from 'react';
import {ParentStudentProfileView} from '../modules/students/components/ParentStudentProfileView';
import {StudentProfileTab} from '../shared/types/erp';

export const ParentStudentProfilePage: React.FC<{
  profileTab?: StudentProfileTab;
  onSelectTab?: (tab: StudentProfileTab) => void;
}> = ({profileTab, onSelectTab}) => (
  <ParentStudentProfileView profileTab={profileTab} onSelectTab={onSelectTab} />
);
