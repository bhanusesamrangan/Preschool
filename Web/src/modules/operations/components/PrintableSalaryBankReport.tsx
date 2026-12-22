import React from 'react';
import {AlertTriangle, Landmark} from 'lucide-react';
import {SalaryReportResponse, SalaryReportRow} from '../../../shared/types/erp';
import {formatINR} from '../../../shared/utils/formatters';

function numberToIndianWords(num: number): string {
  const n = Math.max(0, Math.round(num));
  if (n === 0) return 'Zero Rupees Only';

  const ones = [
    '',
    'One',
    'Two',
    'Three',
    'Four',
    'Five',
    'Six',
    'Seven',
    'Eight',
    'Nine',
    'Ten',
    'Eleven',
    'Twelve',
    'Thirteen',
    'Fourteen',
    'Fifteen',
    'Sixteen',
    'Seventeen',
    'Eighteen',
    'Nineteen',
  ];
  const tens = [
    '',
    '',
    'Twenty',
    'Thirty',
    'Forty',
    'Fifty',
    'Sixty',
    'Seventy',
    'Eighty',
    'Ninety',
  ];

  const twoDigits = (x: number) =>
    x < 20 ? ones[x] : `${tens[Math.floor(x / 10)]}${x % 10 ? ` ${ones[x % 10]}` : ''}`;

  const threeDigits = (x: number) => {
    const h = Math.floor(x / 100);
    const rest = x % 100;
    const parts: string[] = [];
    if (h) parts.push(`${ones[h]} Hundred`);
    if (rest) parts.push(twoDigits(rest));
    return parts.join(' ');
  };

  let remaining = n;
  const crore = Math.floor(remaining / 10_000_000);
  remaining %= 10_000_000;
  const lakh = Math.floor(remaining / 100_000);
  remaining %= 100_000;
  const thousand = Math.floor(remaining / 1000);
  remaining %= 1000;

  const chunks: string[] = [];
  if (crore) chunks.push(`${threeDigits(crore)} Crore`);
  if (lakh) chunks.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) chunks.push(`${twoDigits(thousand)} Thousand`);
  if (remaining) chunks.push(threeDigits(remaining));

  return `Rupees ${chunks.join(' ')} Only`;
}

export function formatSalaryMonthLabel(monthKey: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!m) return monthKey;
  const date = new Date(Number(m[1]), Number(m[2]) - 1, 1);
  return date.toLocaleDateString('en-IN', {month: 'long', year: 'numeric'});
}

export const PrintableSalaryBankReport: React.FC<{
  report: SalaryReportResponse;
  rows: SalaryReportRow[];
  branchLabel: string;
  staffTypeLabel: string;
}> = ({report, rows, branchLabel, staffTypeLabel}) => {
  const monthLabel = formatSalaryMonthLabel(report.month);
  const totalAmount = rows.reduce((sum, r) => sum + r.monthlySalary, 0);
  const readyRows = rows.filter((r) => r.monthlySalary > 0 && r.hasCompleteBankDetails);
  const missingBankRows = rows.filter((r) => r.monthlySalary > 0 && !r.hasCompleteBankDetails);
  const generatedDate = new Date(report.generatedAt).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  return (
    <div className="printable-document salary-bank-landscape-sheet bg-white text-slate-900 rounded-2xl border border-[#EAE6F0] p-5 sm:p-6 space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 border-b-2 border-[#0F172A] pb-3.5">
        <div className="flex items-center gap-3.5">
          <img
            src="/logo.jpg"
            alt="Sanskar Pre-school and Daycare"
            className="h-14 w-auto object-contain shrink-0"
          />
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6D28D9]">
              Bulk Salary Transfer Instruction Statement
            </p>
            <h1 className="text-xl font-bold text-slate-900 leading-tight">
              Sanskar Pre-school and Daycare
            </h1>
            <p className="text-xs text-slate-600">
              Bank Payroll Advice for <strong>{monthLabel}</strong> · Scope: {branchLabel} · Staff: {staffTypeLabel}
            </p>
          </div>
        </div>
        <div className="text-right text-[11px] text-slate-600 shrink-0 space-y-0.5">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F3FF] border border-[#DDD6FE] px-3 py-1 text-xs font-semibold text-[#5B21B6]">
            <Landmark className="w-3.5 h-3.5" />
            <span>{report.month}</span>
          </div>
          <p className="pt-1">Generated: {generatedDate}</p>
          <p>Ref: SAL-{report.month.replace('-', '')}-ALL</p>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-4 gap-3 text-xs">
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
          <span className="text-[10px] font-medium uppercase tracking-wide text-slate-500 block">
            Total Staff Listed
          </span>
          <span className="text-base font-bold text-slate-900 tabular-nums">{rows.length}</span>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2">
          <span className="text-[10px] font-medium uppercase tracking-wide text-emerald-700 block">
            Bank Ready (NEFT/IMPS)
          </span>
          <span className="text-base font-bold text-emerald-900 tabular-nums">{readyRows.length}</span>
        </div>
        <div
          className={`rounded-xl border px-3 py-2 ${
            missingBankRows.length > 0
              ? 'border-rose-200 bg-rose-50'
              : 'border-slate-200 bg-slate-50'
          }`}
        >
          <span
            className={`text-[10px] font-medium uppercase tracking-wide block ${
              missingBankRows.length > 0 ? 'text-rose-700' : 'text-slate-500'
            }`}
          >
            Missing Bank Details
          </span>
          <span
            className={`text-base font-bold tabular-nums ${
              missingBankRows.length > 0 ? 'text-rose-900' : 'text-slate-900'
            }`}
          >
            {missingBankRows.length}
          </span>
        </div>
        <div className="rounded-xl border border-violet-200 bg-violet-50 px-3 py-2">
          <span className="text-[10px] font-medium uppercase tracking-wide text-violet-700 block">
            Total Payroll Amount
          </span>
          <span className="text-base font-bold text-violet-900 tabular-nums">
            {formatINR(totalAmount)}
          </span>
        </div>
      </div>

      {missingBankRows.length > 0 && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-[11px] text-rose-900 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>
            <strong>Note for Owner:</strong> {missingBankRows.length} staff member(s) have salary set but incomplete bank details (highlighted below). Please verify before submitting to the bank.
          </span>
        </div>
      )}

      {/* Bank Bulk Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[11px]">
          <thead>
            <tr className="bg-slate-900 text-white text-left">
              <th className="py-2 px-2 border border-slate-700 w-9 text-center">Sr.</th>
              <th className="py-2 px-2 border border-slate-700">Emp Code</th>
              <th className="py-2 px-2 border border-slate-700">Staff Name</th>
              <th className="py-2 px-2 border border-slate-700">Type / Role</th>
              <th className="py-2 px-2 border border-slate-700">Branch</th>
              <th className="py-2 px-2 border border-slate-700">Bank Name</th>
              <th className="py-2 px-2 border border-slate-700">Account Holder</th>
              <th className="py-2 px-2 border border-slate-700">Account No.</th>
              <th className="py-2 px-2 border border-slate-700">IFSC Code</th>
              <th className="py-2 px-2 border border-slate-700 text-right">Amount (₹)</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={10}
                  className="py-6 text-center text-slate-500 border border-slate-200"
                >
                  No staff records match the selected filters.
                </td>
              </tr>
            ) : (
              rows.map((r, idx) => {
                const missing = r.monthlySalary > 0 && !r.hasCompleteBankDetails;
                return (
                  <tr
                    key={r.id}
                    className={
                      missing
                        ? 'bg-rose-50/70'
                        : idx % 2 === 0
                          ? 'bg-white'
                          : 'bg-slate-50/60'
                    }
                  >
                    <td className="py-1.5 px-2 border border-slate-200 text-center tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-1.5 px-2 border border-slate-200 font-semibold whitespace-nowrap">
                      {r.employeeCode}
                    </td>
                    <td className="py-1.5 px-2 border border-slate-200 font-semibold">
                      {r.name}
                    </td>
                    <td className="py-1.5 px-2 border border-slate-200">
                      <span className="font-medium">
                        {r.staffType === 'non_teaching' ? 'Non-Teaching' : 'Teaching'}
                      </span>
                      <span className="block text-[10px] text-slate-500">{r.designation}</span>
                    </td>
                    <td className="py-1.5 px-2 border border-slate-200">{r.branchName}</td>
                    <td className="py-1.5 px-2 border border-slate-200">
                      {r.bankDetails.bankName || (
                        <span className="text-rose-600 font-semibold">Missing</span>
                      )}
                      {r.bankDetails.bankBranchName && (
                        <span className="block text-[10px] text-slate-500">
                          {r.bankDetails.bankBranchName}
                        </span>
                      )}
                    </td>
                    <td className="py-1.5 px-2 border border-slate-200">
                      {r.bankDetails.accountHolderName || (
                        <span className="text-rose-600 font-semibold">Missing</span>
                      )}
                    </td>
                    <td className="py-1.5 px-2 border border-slate-200 tabular-nums whitespace-nowrap font-medium">
                      {r.bankDetails.accountNumber || (
                        <span className="text-rose-600 font-semibold">Missing</span>
                      )}
                    </td>
                    <td className="py-1.5 px-2 border border-slate-200 whitespace-nowrap font-medium">
                      {r.bankDetails.ifscCode || (
                        <span className="text-rose-600 font-semibold">Missing</span>
                      )}
                    </td>
                    <td className="py-1.5 px-2 border border-slate-200 text-right tabular-nums font-bold whitespace-nowrap">
                      {formatINR(r.monthlySalary)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
          <tfoot>
            <tr className="bg-slate-100 font-bold text-slate-900">
              <td colSpan={9} className="py-2.5 px-2 border border-slate-300 text-right uppercase tracking-wide text-[11px]">
                Grand Total Monthly Salary Payable ({monthLabel})
              </td>
              <td className="py-2.5 px-2 border border-slate-300 text-right tabular-nums text-xs">
                {formatINR(totalAmount)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Words & Authorization */}
      <div className="pt-2 space-y-6">
        <p className="text-xs text-slate-700 border border-dashed border-slate-300 rounded-xl px-3.5 py-2 bg-slate-50/70">
          <strong>Amount in Words:</strong> {numberToIndianWords(totalAmount)}
        </p>

        <div className="flex items-end justify-between gap-6 pt-4 text-xs text-slate-700">
          <div>
            <p className="font-semibold text-slate-900">To: The Branch Manager</p>
            <p className="text-[11px] text-slate-600 mt-0.5">
              Please process the above bulk salary transfer (NEFT / IMPS / Internal Transfer) for{' '}
              <strong>{monthLabel}</strong> from our school current account.
            </p>
          </div>
          <div className="flex items-end gap-12 shrink-0 text-center">
            <div className="w-44 border-t border-slate-500 pt-1.5">
              <p className="font-semibold text-slate-900">Prepared / Verified By</p>
              <p className="text-[10px] text-slate-500">Accounts / School Office</p>
            </div>
            <div className="w-48 border-t border-slate-900 pt-1.5">
              <p className="font-semibold text-slate-900">Owner / Authorized Signatory</p>
              <p className="text-[10px] text-slate-500">Sanskar Pre-school &amp; Daycare</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
