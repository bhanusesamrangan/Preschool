export interface StoreAuditPdfItem {
  itemName: string;
  category: string;
  unitPrice: number;
  systemQty: number;
  physicalQty: number;
  varianceQty: number;
  varianceValue: number;
  remark: string;
}

export interface StoreAuditPdfData {
  auditNo: string;
  scopeType: 'COMMON' | 'BRANCH' | string;
  branchName: string;
  academicYear: string;
  auditDate: string;
  status: string;
  totalItems: number;
  matchedItems: number;
  shortageItems: number;
  excessItems: number;
  totalSystemQty: number;
  totalPhysicalQty: number;
  totalVarianceQty: number;
  totalVarianceValue: number;
  summaryNote: string;
  submittedBy: string;
  submittedByRole: string;
  submittedAt: string;
  updatedBy?: string;
  updatedByRole?: string;
  updatedAt?: string | null;
  reviewedBy: string;
  reviewedByNote: string;
  reviewedAt: string | null;
  items: StoreAuditPdfItem[];
}

// A4 Portrait (points)
const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN_X = 34;
const CONTENT_W = PAGE_W - MARGIN_X * 2; // 527.28 pt
const BOTTOM_LIMIT = 56;

/** Sanitize text for standard Type1 WinAnsiEncoding (Helvetica). */
function pdfSafeText(input: unknown): string {
  const s = String(input ?? '')
    .replace(/\u20B9/g, 'Rs. ')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u00D7/g, 'x')
    .replace(/\u00B7/g, '|')
    .replace(/\u2026/g, '...')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\x20-\x7E]/g, '');
  return s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function pdfRawClean(input: unknown): string {
  return String(input ?? '')
    .replace(/\u20B9/g, 'Rs. ')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u00D7/g, 'x')
    .replace(/\u00B7/g, '|')
    .replace(/\u2026/g, '...')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\x20-\x7E]/g, '')
    .trim();
}

function formatIndianNumber(n: number): string {
  const safe = Math.round(Number.isFinite(n) ? n : 0);
  const sign = safe < 0 ? '-' : '';
  const s = String(Math.abs(safe));
  if (s.length <= 3) return `${sign}${s}`;
  const lastThree = s.slice(-3);
  const rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${sign}${rest},${lastThree}`;
}

function formatRs(n: number): string {
  const safe = Math.round(Number.isFinite(n) ? n : 0);
  if (safe < 0) return `-Rs. ${formatIndianNumber(Math.abs(safe))}`;
  return `Rs. ${formatIndianNumber(safe)}`;
}

function formatSignedRs(n: number): string {
  const safe = Math.round(Number.isFinite(n) ? n : 0);
  if (safe > 0) return `+Rs. ${formatIndianNumber(safe)}`;
  if (safe < 0) return `-Rs. ${formatIndianNumber(Math.abs(safe))}`;
  return 'Rs. 0';
}

function formatSignedQty(n: number): string {
  const safe = Math.round(Number.isFinite(n) ? n : 0);
  return safe > 0 ? `+${safe}` : String(safe);
}

function formatDateReadable(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  if (!m) return pdfRawClean(iso) || '-';
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const monthName = months[Number(m[2]) - 1] || m[2];
  return `${m[3]} ${monthName} ${m[1]}`;
}

function formatDateTime12(iso?: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return formatDateReadable(iso);
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const dd = String(d.getDate()).padStart(2, '0');
  const mon = months[d.getMonth()];
  const yr = d.getFullYear();
  const h24 = d.getHours();
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${dd} ${mon} ${yr}, ${h12}:${mi} ${suffix}`;
}

/** Approximate average character width factor for Helvetica at given size. */
function wrapText(text: string, maxWidthPt: number, fontSize: number): string[] {
  const clean = pdfRawClean(text);
  if (!clean) return ['-'];
  const avgCharW = fontSize * 0.51;
  const maxChars = Math.max(6, Math.floor(maxWidthPt / avgCharW));
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      if (word.length <= maxChars) {
        current = word;
      } else {
        for (let i = 0; i < word.length; i += maxChars) {
          lines.push(word.slice(i, i + maxChars));
        }
      }
    } else if (current.length + 1 + word.length <= maxChars) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      if (word.length <= maxChars) {
        current = word;
      } else {
        current = '';
        for (let i = 0; i < word.length; i += maxChars) {
          const chunk = word.slice(i, i + maxChars);
          if (i + maxChars < word.length) lines.push(chunk);
          else current = chunk;
        }
      }
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : ['-'];
}

function estimateTextWidth(text: string, fontSize: number): number {
  return pdfRawClean(text).length * fontSize * 0.52;
}

class PdfPageCanvas {
  private ops: string[] = [];

  rectFill(x: number, y: number, w: number, h: number, rgb: string) {
    this.ops.push(`q ${rgb} rg ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f Q`);
  }

  rectStroke(x: number, y: number, w: number, h: number, rgb: string, lineWidth = 0.6) {
    this.ops.push(
      `q ${lineWidth.toFixed(2)} w ${rgb} RG ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S Q`,
    );
  }

  rectFillStroke(
    x: number,
    y: number,
    w: number,
    h: number,
    fillRgb: string,
    strokeRgb: string,
    lineWidth = 0.6,
  ) {
    this.ops.push(
      `q ${lineWidth.toFixed(2)} w ${fillRgb} rg ${strokeRgb} RG ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re B Q`,
    );
  }

  line(x1: number, y1: number, x2: number, y2: number, rgb: string, lineWidth = 0.6) {
    this.ops.push(
      `q ${lineWidth.toFixed(2)} w ${rgb} RG ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S Q`,
    );
  }

  text(
    str: string,
    x: number,
    y: number,
    size: number,
    opts?: {bold?: boolean; rgb?: string; align?: 'left' | 'right' | 'center'; boxWidth?: number},
  ) {
    const fontKey = opts?.bold ? '/F2' : '/F1';
    const rgb = opts?.rgb || '0.06 0.09 0.16';
    const clean = pdfRawClean(str);
    let drawX = x;
    if (opts?.align === 'right' && opts.boxWidth !== undefined) {
      drawX = x + opts.boxWidth - estimateTextWidth(clean, size);
    } else if (opts?.align === 'center' && opts.boxWidth !== undefined) {
      drawX = x + Math.max(0, (opts.boxWidth - estimateTextWidth(clean, size)) / 2);
    }
    this.ops.push(
      `BT ${fontKey} ${size.toFixed(2)} Tf ${rgb} rg 1 0 0 1 ${drawX.toFixed(2)} ${y.toFixed(2)} Tm (${pdfSafeText(clean)}) Tj ET`,
    );
  }

  toStream(): string {
    return this.ops.join('\n');
  }
}

interface ColDef {
  label: string;
  width: number;
  align: 'left' | 'right' | 'center';
}

const COLS: ColDef[] = [
  {label: '#', width: 22, align: 'center'},
  {label: 'Item Name', width: 122, align: 'left'},
  {label: 'Category', width: 66, align: 'left'},
  {label: 'System', width: 42, align: 'right'},
  {label: 'Physical', width: 44, align: 'right'},
  {label: 'Diff', width: 38, align: 'right'},
  {label: 'Unit Cost', width: 52, align: 'right'},
  {label: 'Diff Value', width: 57, align: 'right'},
  {label: 'Status / Remark', width: 84.28, align: 'left'},
];

const COL_X: number[] = [];
{
  let cursor = MARGIN_X;
  for (const col of COLS) {
    COL_X.push(cursor);
    cursor += col.width;
  }
}

function drawTableHeader(page: PdfPageCanvas, topY: number): number {
  const h = 21;
  page.rectFillStroke(MARGIN_X, topY - h, CONTENT_W, h, '0.96 0.94 0.98', '0.84 0.80 0.89', 0.6);
  for (let i = 0; i < COLS.length; i++) {
    const col = COLS[i];
    const padX = col.align === 'right' ? col.width - 4 : col.align === 'center' ? 0 : 4;
    page.text(col.label, COL_X[i] + (col.align === 'right' ? 0 : padX), topY - 14, 7.6, {
      bold: true,
      rgb: '0.20 0.25 0.33',
      align: col.align,
      boxWidth: col.align === 'right' ? col.width - 4 : col.width,
    });
  }
  return topY - h;
}

function drawContinuationHeader(page: PdfPageCanvas, audit: StoreAuditPdfData): number {
  page.rectFill(MARGIN_X, PAGE_H - 30, CONTENT_W, 3.5, '0.92 0.35 0.05');
  page.text('Sanskar Pre-school and Daycare - Store Stock Audit Report (Continued)', MARGIN_X, PAGE_H - 46, 10, {
    bold: true,
    rgb: '0.06 0.09 0.16',
  });
  page.text(`Audit No: ${audit.auditNo} | ${audit.branchName}`, MARGIN_X, PAGE_H - 46, 8.2, {
    rgb: '0.39 0.45 0.55',
    align: 'right',
    boxWidth: CONTENT_W,
  });
  page.line(MARGIN_X, PAGE_H - 53, PAGE_W - MARGIN_X, PAGE_H - 53, '0.86 0.84 0.90', 0.6);
  return PAGE_H - 65;
}

function drawPageFooter(page: PdfPageCanvas, audit: StoreAuditPdfData, pageNum: number, totalPages: number) {
  const yLine = 38;
  page.line(MARGIN_X, yLine, PAGE_W - MARGIN_X, yLine, '0.86 0.84 0.90', 0.5);
  page.text('Generated from Sanskar Preschool ERP | School Store Audit Module', MARGIN_X, 26, 7.2, {
    rgb: '0.47 0.53 0.60',
  });
  page.text(`Ref: ${audit.auditNo} | Page ${pageNum} of ${totalPages}`, MARGIN_X, 26, 7.2, {
    bold: true,
    rgb: '0.35 0.40 0.48',
    align: 'right',
    boxWidth: CONTENT_W,
  });
}

export function buildStoreAuditPdfBuffer(audit: StoreAuditPdfData): Buffer {
  const pages: PdfPageCanvas[] = [];
  let page = new PdfPageCanvas();
  pages.push(page);

  // Page 1 Top Banner
  page.rectFill(MARGIN_X, PAGE_H - 32, CONTENT_W, 5, '0.92 0.35 0.05'); // #EA580C Store Orange
  page.text('STORE STOCK AUDIT REPORT', MARGIN_X, PAGE_H - 50, 7.8, {
    bold: true,
    rgb: '0.76 0.25 0.05',
  });
  page.text('Sanskar Pre-school and Daycare', MARGIN_X, PAGE_H - 67, 16, {
    bold: true,
    rgb: '0.06 0.09 0.16',
  });
  page.text('System Count vs Physical Stock Verification Report', MARGIN_X, PAGE_H - 81, 8.8, {
    rgb: '0.35 0.40 0.48',
  });

  // Right status pill + Audit Ref
  const isReviewed = String(audit.status).toLowerCase() === 'reviewed';
  const pillFill = isReviewed ? '0.92 0.99 0.96' : '1.00 0.97 0.91';
  const pillStroke = isReviewed ? '0.43 0.91 0.72' : '0.96 0.62 0.04';
  const pillText = isReviewed ? '0.02 0.47 0.34' : '0.71 0.33 0.04';
  const pillW = 84;
  const pillX = PAGE_W - MARGIN_X - pillW;
  page.rectFillStroke(pillX, PAGE_H - 56, pillW, 17, pillFill, pillStroke, 0.8);
  page.text(isReviewed ? 'REVIEWED' : 'SUBMITTED', pillX, PAGE_H - 50.5, 7.5, {
    bold: true,
    rgb: pillText,
    align: 'center',
    boxWidth: pillW,
  });
  page.text(`Audit No: ${audit.auditNo}`, MARGIN_X, PAGE_H - 70, 8.5, {
    bold: true,
    rgb: '0.06 0.09 0.16',
    align: 'right',
    boxWidth: CONTENT_W,
  });
  page.text(`Audit Date: ${formatDateReadable(audit.auditDate)}`, MARGIN_X, PAGE_H - 82, 8, {
    rgb: '0.35 0.40 0.48',
    align: 'right',
    boxWidth: CONTENT_W,
  });

  let y = PAGE_H - 93;
  page.line(MARGIN_X, y, PAGE_W - MARGIN_X, y, '0.06 0.09 0.16', 1.2);
  y -= 10;

  // Meta Info Box
  const noteLines = audit.summaryNote ? wrapText(audit.summaryNote, CONTENT_W - 95, 7.8) : [];
  const hasEdit = Boolean(audit.updatedBy && audit.updatedAt);
  const metaH =
    44 +
    (hasEdit ? 14 : 0) +
    (noteLines.length > 0 ? noteLines.length * 10 + 4 : 0);
  page.rectFillStroke(MARGIN_X, y - metaH, CONTENT_W, metaH, '0.98 0.98 0.99', '0.88 0.86 0.92', 0.6);

  page.text('Store Location:', MARGIN_X + 10, y - 14, 7.6, {bold: true, rgb: '0.39 0.45 0.55'});
  page.text(
    `${audit.branchName} (${audit.scopeType === 'COMMON' ? 'Main Central Store' : 'Branch Store'})`,
    MARGIN_X + 78,
    y - 14,
    8.2,
    {bold: true, rgb: '0.06 0.09 0.16'},
  );
  page.text('Academic Year:', MARGIN_X + 340, y - 14, 7.6, {bold: true, rgb: '0.39 0.45 0.55'});
  page.text(audit.academicYear || '-', MARGIN_X + 410, y - 14, 8.2, {
    bold: true,
    rgb: '0.06 0.09 0.16',
  });

  page.text('Submitted By:', MARGIN_X + 10, y - 28, 7.6, {bold: true, rgb: '0.39 0.45 0.55'});
  page.text(
    `${audit.submittedBy}${audit.submittedByRole ? ` (${audit.submittedByRole})` : ''}`,
    MARGIN_X + 78,
    y - 28,
    8,
    {rgb: '0.12 0.16 0.23'},
  );
  page.text('Submitted At:', MARGIN_X + 340, y - 28, 7.6, {bold: true, rgb: '0.39 0.45 0.55'});
  page.text(formatDateTime12(audit.submittedAt), MARGIN_X + 410, y - 28, 8, {
    rgb: '0.12 0.16 0.23',
  });

  let metaCursorY = y - 44;
  if (hasEdit) {
    page.text('Last Edited By:', MARGIN_X + 10, metaCursorY, 7.6, {bold: true, rgb: '0.39 0.45 0.55'});
    page.text(
      `${audit.updatedBy}${audit.updatedByRole ? ` (${audit.updatedByRole})` : ''}`,
      MARGIN_X + 78,
      metaCursorY,
      8,
      {rgb: '0.12 0.16 0.23'},
    );
    page.text('Last Edited At:', MARGIN_X + 340, metaCursorY, 7.6, {bold: true, rgb: '0.39 0.45 0.55'});
    page.text(formatDateTime12(audit.updatedAt), MARGIN_X + 410, metaCursorY, 8, {
      rgb: '0.12 0.16 0.23',
    });
    metaCursorY -= 14;
  }

  if (noteLines.length > 0) {
    page.text('Summary Note:', MARGIN_X + 10, metaCursorY, 7.6, {bold: true, rgb: '0.39 0.45 0.55'});
    noteLines.forEach((ln, idx) => {
      page.text(ln, MARGIN_X + 78, metaCursorY - idx * 10, 7.8, {rgb: '0.20 0.25 0.33'});
    });
  }

  y -= metaH + 12;

  // 4 Summary KPI Cards
  const cardGap = 8;
  const cardW = (CONTENT_W - cardGap * 3) / 4;
  const cardH = 44;
  const kpiCards = [
    {
      label: 'ITEMS AUDITED',
      value: String(audit.totalItems),
      sub: `${audit.matchedItems} matched | ${audit.shortageItems} short | ${audit.excessItems} excess`,
      fill: '0.97 0.98 1.00',
      stroke: '0.80 0.87 0.98',
      valRgb: '0.06 0.09 0.16',
    },
    {
      label: 'SYSTEM vs PHYSICAL',
      value: `${audit.totalSystemQty} / ${audit.totalPhysicalQty} pcs`,
      sub: 'Total units compared',
      fill: '1.00 0.97 0.93',
      stroke: '0.99 0.84 0.67',
      valRgb: '0.76 0.25 0.05',
    },
    {
      label: 'NET QTY DIFFERENCE',
      value: `${formatSignedQty(audit.totalVarianceQty)} pcs`,
      sub: audit.totalVarianceQty === 0 ? 'All stock reconciled' : audit.totalVarianceQty < 0 ? 'Net shortage found' : 'Net excess found',
      fill: audit.totalVarianceQty < 0 ? '1.00 0.95 0.95' : audit.totalVarianceQty > 0 ? '0.94 0.98 1.00' : '0.93 0.99 0.96',
      stroke: audit.totalVarianceQty < 0 ? '0.99 0.78 0.78' : audit.totalVarianceQty > 0 ? '0.75 0.86 0.99' : '0.65 0.95 0.82',
      valRgb: audit.totalVarianceQty < 0 ? '0.75 0.07 0.24' : audit.totalVarianceQty > 0 ? '0.11 0.31 0.85' : '0.02 0.47 0.34',
    },
    {
      label: 'DIFFERENCE VALUE',
      value: formatSignedRs(audit.totalVarianceValue),
      sub: 'Valued at item unit cost',
      fill: audit.totalVarianceValue < 0 ? '1.00 0.95 0.95' : '0.97 0.97 0.99',
      stroke: audit.totalVarianceValue < 0 ? '0.99 0.78 0.78' : '0.86 0.84 0.90',
      valRgb: audit.totalVarianceValue < 0 ? '0.75 0.07 0.24' : audit.totalVarianceValue > 0 ? '0.11 0.31 0.85' : '0.06 0.09 0.16',
    },
  ];

  kpiCards.forEach((c, idx) => {
    const cx = MARGIN_X + idx * (cardW + cardGap);
    page.rectFillStroke(cx, y - cardH, cardW, cardH, c.fill, c.stroke, 0.7);
    page.text(c.label, cx + 8, y - 13, 6.4, {bold: true, rgb: '0.39 0.45 0.55'});
    page.text(c.value, cx + 8, y - 27, 10.6, {bold: true, rgb: c.valRgb});
    page.text(c.sub, cx + 8, y - 38, 6.1, {rgb: '0.39 0.45 0.55'});
  });

  y -= cardH + 14;

  // Section Title
  page.text('Item-by-Item Count Comparison', MARGIN_X, y, 9.5, {
    bold: true,
    rgb: '0.06 0.09 0.16',
  });
  y -= 8;

  // Table Header
  y = drawTableHeader(page, y);

  // Table Rows with automatic pagination
  audit.items.forEach((item, idx) => {
    const nameLines = wrapText(item.itemName, COLS[1].width - 8, 7.6);
    const statusText =
      item.varianceQty === 0
        ? item.remark
          ? `Matched | ${item.remark}`
          : 'Matched'
        : item.varianceQty < 0
          ? item.remark
            ? `Short | ${item.remark}`
            : 'Shortage'
          : item.remark
            ? `Excess | ${item.remark}`
            : 'Excess';
    const statusLines = wrapText(statusText, COLS[8].width - 8, 7.0);
    const maxLines = Math.max(nameLines.length, statusLines.length, 1);
    const rowH = Math.max(19, maxLines * 9.5 + 8);

    if (y - rowH < BOTTOM_LIMIT) {
      page = new PdfPageCanvas();
      pages.push(page);
      y = drawContinuationHeader(page, audit);
      y = drawTableHeader(page, y);
    }

    const rowBg = idx % 2 === 1 ? '0.985 0.985 0.995' : '1 1 1';
    page.rectFillStroke(MARGIN_X, y - rowH, CONTENT_W, rowH, rowBg, '0.90 0.89 0.93', 0.4);

    const textY = y - 12;
    page.text(String(idx + 1), COL_X[0], textY, 7.5, {
      rgb: '0.39 0.45 0.55',
      align: 'center',
      boxWidth: COLS[0].width,
    });

    nameLines.forEach((ln, li) => {
      page.text(ln, COL_X[1] + 4, textY - li * 9.2, 7.6, {
        bold: li === 0,
        rgb: '0.06 0.09 0.16',
      });
    });

    page.text(item.category || '-', COL_X[2] + 4, textY, 7.2, {rgb: '0.35 0.40 0.48'});
    page.text(String(item.systemQty), COL_X[3], textY, 7.8, {
      rgb: '0.12 0.16 0.23',
      align: 'right',
      boxWidth: COLS[3].width - 4,
    });
    page.text(String(item.physicalQty), COL_X[4], textY, 7.8, {
      bold: true,
      rgb: '0.06 0.09 0.16',
      align: 'right',
      boxWidth: COLS[4].width - 4,
    });

    const diffRgb =
      item.varianceQty < 0
        ? '0.75 0.07 0.24'
        : item.varianceQty > 0
          ? '0.11 0.31 0.85'
          : '0.02 0.47 0.34';
    page.text(formatSignedQty(item.varianceQty), COL_X[5], textY, 7.8, {
      bold: true,
      rgb: diffRgb,
      align: 'right',
      boxWidth: COLS[5].width - 4,
    });
    page.text(formatRs(item.unitPrice), COL_X[6], textY, 7.4, {
      rgb: '0.28 0.33 0.41',
      align: 'right',
      boxWidth: COLS[6].width - 4,
    });
    page.text(formatSignedRs(item.varianceValue), COL_X[7], textY, 7.4, {
      bold: item.varianceValue !== 0,
      rgb: diffRgb,
      align: 'right',
      boxWidth: COLS[7].width - 4,
    });

    statusLines.forEach((ln, li) => {
      page.text(ln, COL_X[8] + 4, textY - li * 8.8, 7.0, {
        bold: li === 0,
        rgb: li === 0 ? diffRgb : '0.35 0.40 0.48',
      });
    });

    y -= rowH;
  });

  // Totals Row
  const totalsH = 22;
  if (y - totalsH - 120 < BOTTOM_LIMIT) {
    page = new PdfPageCanvas();
    pages.push(page);
    y = drawContinuationHeader(page, audit);
  }
  page.rectFillStroke(MARGIN_X, y - totalsH, CONTENT_W, totalsH, '0.96 0.94 0.98', '0.78 0.74 0.85', 0.7);
  page.text('TOTAL', COL_X[1] + 4, y - 14.5, 8.2, {bold: true, rgb: '0.06 0.09 0.16'});
  page.text(String(audit.totalSystemQty), COL_X[3], y - 14.5, 8.2, {
    bold: true,
    rgb: '0.06 0.09 0.16',
    align: 'right',
    boxWidth: COLS[3].width - 4,
  });
  page.text(String(audit.totalPhysicalQty), COL_X[4], y - 14.5, 8.2, {
    bold: true,
    rgb: '0.06 0.09 0.16',
    align: 'right',
    boxWidth: COLS[4].width - 4,
  });
  const totalDiffRgb =
    audit.totalVarianceQty < 0
      ? '0.75 0.07 0.24'
      : audit.totalVarianceQty > 0
        ? '0.11 0.31 0.85'
        : '0.02 0.47 0.34';
  page.text(formatSignedQty(audit.totalVarianceQty), COL_X[5], y - 14.5, 8.2, {
    bold: true,
    rgb: totalDiffRgb,
    align: 'right',
    boxWidth: COLS[5].width - 4,
  });
  page.text(formatSignedRs(audit.totalVarianceValue), COL_X[7], y - 14.5, 8.0, {
    bold: true,
    rgb: totalDiffRgb,
    align: 'right',
    boxWidth: COLS[7].width - 4,
  });
  y -= totalsH + 16;

  // Owner Review Box (if reviewed)
  if (isReviewed) {
    const revNoteLines = audit.reviewedByNote
      ? wrapText(audit.reviewedByNote, CONTENT_W - 105, 7.8)
      : [];
    const revH = 30 + (revNoteLines.length > 0 ? revNoteLines.length * 10 + 4 : 0);
    page.rectFillStroke(MARGIN_X, y - revH, CONTENT_W, revH, '0.92 0.99 0.96', '0.43 0.91 0.72', 0.7);
    page.text('OWNER REVIEW ACKNOWLEDGMENT', MARGIN_X + 10, y - 12, 7.2, {
      bold: true,
      rgb: '0.02 0.47 0.34',
    });
    page.text(
      `Reviewed by ${audit.reviewedBy || 'Owner'} on ${formatDateTime12(audit.reviewedAt)}`,
      MARGIN_X + 10,
      y - 23,
      8,
      {bold: true, rgb: '0.02 0.37 0.27'},
    );
    revNoteLines.forEach((ln, idx) => {
      page.text(ln, MARGIN_X + 10, y - 35 - idx * 10, 7.8, {rgb: '0.06 0.31 0.24'});
    });
    y -= revH + 18;
  }

  // Disclaimer note
  page.text(
    'Note: This audit report records a snapshot of system count vs physical count. Submitting an audit does not auto-modify store stock.',
    MARGIN_X,
    y,
    7.2,
    {rgb: '0.45 0.50 0.58'},
  );
  y -= 44;

  // Signature Footer
  page.line(MARGIN_X, y, MARGIN_X + 170, y, '0.35 0.40 0.48', 0.6);
  page.text('Submitted By (Store Auditor)', MARGIN_X, y - 11, 7.5, {
    bold: true,
    rgb: '0.20 0.25 0.33',
  });
  page.text(`${audit.submittedBy}`, MARGIN_X, y - 21, 7.2, {rgb: '0.45 0.50 0.58'});

  const rightSigX = PAGE_W - MARGIN_X - 170;
  page.line(rightSigX, y, PAGE_W - MARGIN_X, y, '0.35 0.40 0.48', 0.6);
  page.text('Verified By (School Owner)', rightSigX, y - 11, 7.5, {
    bold: true,
    rgb: '0.20 0.25 0.33',
  });
  page.text(audit.reviewedBy || 'Pending Review', rightSigX, y - 21, 7.2, {
    rgb: '0.45 0.50 0.58',
  });

  // Add footer to all pages
  const totalPages = pages.length;
  pages.forEach((p, idx) => drawPageFooter(p, audit, idx + 1, totalPages));

  // Assemble PDF 1.4 binary using exact latin1 byte lengths
  const objects: string[] = [];
  const addObj = (body: string) => {
    objects.push(body);
    return objects.length; // 1-indexed object number
  };

  const catalogNum = addObj(''); // placeholder #1
  const pagesNum = addObj(''); // placeholder #2
  const fontRegularNum = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const fontBoldNum = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');

  const pageObjNums: number[] = [];
  for (const p of pages) {
    const streamStr = p.toStream();
    const streamLen = Buffer.byteLength(streamStr, 'latin1');
    const contentNum = addObj(`<< /Length ${streamLen} >>\nstream\n${streamStr}\nendstream`);
    const pageNum = addObj(
      `<< /Type /Page /Parent ${pagesNum} 0 R /MediaBox [0 0 ${PAGE_W.toFixed(2)} ${PAGE_H.toFixed(2)}] /Resources << /Font << /F1 ${fontRegularNum} 0 R /F2 ${fontBoldNum} 0 R >> >> /Contents ${contentNum} 0 R >>`,
    );
    pageObjNums.push(pageNum);
  }

  objects[catalogNum - 1] = `<< /Type /Catalog /Pages ${pagesNum} 0 R >>`;
  objects[pagesNum - 1] = `<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageObjNums.length} >>`;

  const header = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
  const chunks: Buffer[] = [Buffer.from(header, 'latin1')];
  let offset = chunks[0].length;
  const xrefOffsets: number[] = [0];

  objects.forEach((body, idx) => {
    xrefOffsets.push(offset);
    const objStr = `${idx + 1} 0 obj\n${body}\nendobj\n`;
    const buf = Buffer.from(objStr, 'latin1');
    chunks.push(buf);
    offset += buf.length;
  });

  const xrefStart = offset;
  let xref = `xref\n0 ${objects.length + 1}\n`;
  xref += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    xref += `${String(xrefOffsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root ${catalogNum} 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  chunks.push(Buffer.from(xref + trailer, 'latin1'));

  return Buffer.concat(chunks);
}
