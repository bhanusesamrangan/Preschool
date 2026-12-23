import React from 'react';
import {OperationsView} from '../modules/operations/components/OperationsView';

export const OperationsPage: React.FC<{
  selectedItemId?: string | null;
  onSelectItem?: (itemId: string) => void;
  onCloseItem?: () => void;
}> = ({selectedItemId, onSelectItem, onCloseItem}) => (
  <OperationsView
    selectedItemId={selectedItemId}
    onSelectItem={onSelectItem}
    onCloseItem={onCloseItem}
  />
);
