import React from 'react';
import {AdmissionsView} from '../modules/admissions/components/AdmissionsView';

export const AdmissionsPage: React.FC<{
  selectedEnquiryId?: string | null;
  onSelectEnquiry?: (enquiryId: string) => void;
  onCloseEnquiry?: () => void;
  onReturnToList?: () => void;
}> = ({selectedEnquiryId, onSelectEnquiry, onCloseEnquiry, onReturnToList}) => (
  <AdmissionsView
    selectedEnquiryId={selectedEnquiryId}
    onSelectEnquiry={onSelectEnquiry}
    onCloseEnquiry={onCloseEnquiry}
    onReturnToList={onReturnToList}
  />
);
