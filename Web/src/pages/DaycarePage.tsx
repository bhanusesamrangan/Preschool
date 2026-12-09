import React from 'react';
import {DaycareView} from '../modules/daycare/components/DaycareView';

export const DaycarePage: React.FC<{
  selectedChildId?: string | null;
  onEditChild?: (childId: string) => void;
  onCloseEdit?: () => void;
}> = ({selectedChildId, onEditChild, onCloseEdit}) => (
  <DaycareView
    selectedChildId={selectedChildId}
    onEditChild={onEditChild}
    onCloseEdit={onCloseEdit}
  />
);
