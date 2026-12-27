import React from 'react';
import {ShieldOff} from 'lucide-react';
import {useERP} from '../shared/context/ERPContext';
import {EmptyState, PageHeader} from '../shared/components/SharedUI';
import {StoreCouponScannerPanel} from '../modules/operations/components/StoreCouponScannerModal';

export const StoreScannerPage: React.FC = () => {
  const {canScanStoreQr} = useERP();

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="School Store"
        title="Store Coupon QR Scanner"
        subtitle="Scan a parent's unique store item coupon to verify payment and deliver items"
      />

      {!canScanStoreQr ? (
        <EmptyState
          icon={ShieldOff}
          title="Store QR Scanner access not enabled"
          description="Ask an Admin or Super Admin to grant Store QR Scanner access in Staff & Roles → Edit App Access."
        />
      ) : (
        <div className="max-w-xl luxury-card rounded-3xl p-5 sm:p-6">
          <StoreCouponScannerPanel embedded open />
        </div>
      )}
    </div>
  );
};
