import React from 'react';
import {AdmissionsView} from '../modules/admissions/components/AdmissionsView';

export const AdmissionsPage: React.FC<{
  selectedEnquiryId?: string | null;
  onSelectEnquiry?: (enquiryId: string) => void;
  onCloseEnquiry?: () => void;
}> = ({selectedEnquiryId, onSelectEnquiry, onCloseEnquiry}) => (
  <AdmissionsView
    selectedEnquiryId={selectedEnquiryId}
    onSelectEnquiry={onSelectEnquiry}
    onCloseEnquiry={onCloseEnquiry}
  />
);
