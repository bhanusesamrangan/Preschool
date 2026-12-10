import React from 'react';
import {FeeSetupView} from '../modules/fees/components/FeeSetupView';
import {NavSection} from '../shared/types/erp';

export const FeeSetupPage: React.FC<{onNavigate?: (section: NavSection) => void}> = ({
  onNavigate,
}) => <FeeSetupView onNavigate={onNavigate} />;
