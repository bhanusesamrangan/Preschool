import React from 'react';
import { PhoneLink } from '../../../shared/components/SharedUI';
import {
  Clock,
  Edit3,
  Flower2,
  Heart,
  HeartHandshake,
  Lightbulb,
  MapPin,
  Palette,
  Phone,
  Plus,
  Star,
  Trash2,
} from 'lucide-react';
import {
  Branch,
  TIMETABLE_DAYS,
  TimetableDay,
  TimeTableEntry,
  TimetableEntryType,
} from '../../../shared/types/erp';
import {ParsedClassShift} from '../../../shared/utils/formatters';

const DAY_LABELS: Record<TimetableDay, string> = {
  Mon: 'MONDAY',
  Tue: 'TUESDAY',
  Wed: 'WEDNESDAY',
  Thu: 'THURSDAY',
  Fri: 'FRIDAY',
  Sat: 'SATURDAY',
};

// Exact bright rainbow header colors matching Sanskar Pre-School wall-chart poster
const DAY_HEADER_BG: Record<TimetableDay, string> = {
  Mon: 'bg-[#F98B14]', // Bright Orange
  Tue: 'bg-[#74B816]', // Bright Leaf Green
  Wed: 'bg-[#169CE7]', // Bright Sky Blue
  Thu: 'bg-[#8E44AD]', // Bright Purple
  Fri: 'bg-[#F06292]', // Bright Pink
  Sat: 'bg-[#0D9488]', // Bright Teal
};

function formatCompactTime(time24: string): string {
  const [hhStr, mmStr] = (time24 || '09:00').split(':');
  const hh = Number(hhStr);
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${mmStr}`;
}

function formatCompactRange(start24: string, end24: string): string {
  return `${formatCompactTime(start24)} - ${formatCompactTime(end24)}`;
}

// Clean custom vector icons for subjects where crisp lettering/symbols shine best
const AbcBlocksIcon: React.FC<{className?: string}> = ({className = 'w-11 h-11'}) => (
  <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
    <rect x="20" y="7" width="24" height="24" rx="5" fill="#F43F5E" />
    <text x="32" y="25" textAnchor="middle" fill="#FFFFFF" fontSize="15" fontWeight="700">
      A
    </text>
    <rect x="7" y="31" width="24" height="24" rx="5" fill="#F59E0B" />
    <text x="19" y="49" textAnchor="middle" fill="#FFFFFF" fontSize="15" fontWeight="700">
      B
    </text>
    <rect x="33" y="31" width="24" height="24" rx="5" fill="#16A34A" />
    <text x="45" y="49" textAnchor="middle" fill="#FFFFFF" fontSize="15" fontWeight="700">
      C
    </text>
  </svg>
);

const HelloBubbleIcon: React.FC<{className?: string}> = ({className = 'w-11 h-11'}) => (
  <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
    <path
      d="M12 16h40a8 8 0 0 1 8 8v16a8 8 0 0 1-8 8H28l-11 9v-9h-5a8 8 0 0 1-8-8V24a8 8 0 0 1 8-8z"
      fill="#FFFFFF"
      stroke="#169CE7"
      strokeWidth="3.5"
    />
    <text x="32" y="37" textAnchor="middle" fill="#1E293B" fontSize="13.5" fontWeight="700">
      Hello!
    </text>
  </svg>
);

const Numbers123Icon: React.FC<{className?: string}> = ({className = 'w-11 h-11'}) => (
  <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
    <text x="14" y="45" textAnchor="middle" fill="#E51B23" fontSize="27" fontWeight="800">
      1
    </text>
    <text x="32" y="43" textAnchor="middle" fill="#169CE7" fontSize="27" fontWeight="800">
      2
    </text>
    <text x="50" y="45" textAnchor="middle" fill="#F98B14" fontSize="27" fontWeight="800">
      3
    </text>
    <circle cx="18" cy="17" r="3" fill="#FACC15" />
    <circle cx="46" cy="17" r="3" fill="#74B816" />
  </svg>
);

const HindiLetterIcon: React.FC<{className?: string; variant?: 'box' | 'bubble'}> = ({
  className = 'w-11 h-11',
  variant = 'box',
}) =>
  variant === 'bubble' ? (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <path
        d="M32 9c15 0 26 9.5 26 21s-11 21-26 21c-4.5 0-8.8-.8-12.5-2.3L10 55l2.8-9.5C8.5 41.4 6 36 6 30 6 18.5 17 9 32 9z"
        fill="#FFF7ED"
        stroke="#F98B14"
        strokeWidth="3.2"
      />
      <text x="32" y="40" textAnchor="middle" fill="#1E293B" fontSize="25" fontWeight="700">
        अ
      </text>
    </svg>
  ) : (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect
        x="10"
        y="10"
        width="44"
        height="44"
        rx="10"
        fill="#FFFFFF"
        stroke="#C2410C"
        strokeWidth="4"
      />
      <text x="32" y="42" textAnchor="middle" fill="#9A3412" fontSize="27" fontWeight="700">
        अ
      </text>
    </svg>
  );

const ComputerIcon: React.FC<{className?: string}> = ({className = 'w-11 h-11'}) => (
  <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
    <rect x="8" y="10" width="48" height="33" rx="6" fill="#0F172A" />
    <rect x="12" y="14" width="40" height="25" rx="3" fill="#38BDF8" />
    <circle cx="25" cy="25" r="2.8" fill="#0F172A" />
    <circle cx="39" cy="25" r="2.8" fill="#0F172A" />
    <path
      d="M25 31.5c2 3 12 3 14 0"
      fill="none"
      stroke="#0F172A"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    <rect x="27" y="43" width="10" height="6" fill="#64748B" />
    <rect x="19" y="49" width="26" height="5" rx="2.5" fill="#475569" />
  </svg>
);

const SmilingSunDoodle: React.FC<{className?: string}> = ({className = 'w-14 h-14'}) => (
  <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
    <g stroke="#F59E0B" strokeWidth="4" strokeLinecap="round">
      <line x1="32" y1="4" x2="32" y2="11" />
      <line x1="32" y1="53" x2="32" y2="60" />
      <line x1="4" y1="32" x2="11" y2="32" />
      <line x1="53" y1="32" x2="60" y2="32" />
      <line x1="12" y1="12" x2="17" y2="17" />
      <line x1="47" y1="47" x2="52" y2="52" />
      <line x1="52" y1="12" x2="47" y2="17" />
      <line x1="17" y1="47" x2="12" y2="52" />
    </g>
    <circle cx="32" cy="32" r="16" fill="#FDE047" stroke="#F59E0B" strokeWidth="2.4" />
    <circle cx="24" cy="34" r="2.6" fill="#FB7185" opacity="0.65" />
    <circle cx="40" cy="34" r="2.6" fill="#FB7185" opacity="0.65" />
    <circle cx="26.5" cy="29" r="2.2" fill="#78350F" />
    <circle cx="37.5" cy="29" r="2.2" fill="#78350F" />
    <path
      d="M26.5 35.5c2 3 9 3 11 0"
      fill="none"
      stroke="#78350F"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
  </svg>
);

const HeaderBuntingGarland: React.FC<{className?: string; flip?: boolean}> = ({
  className = 'w-48 h-9',
  flip = false,
}) => (
  <svg
    viewBox="0 0 220 44"
    className={className}
    style={flip ? {transform: 'scaleX(-1)'} : undefined}
    aria-hidden="true"
  >
    <path d="M0 4 Q110 26 220 2" fill="none" stroke="#64748B" strokeWidth="2" strokeDasharray="0" />
    <polygon points="8,7 28,12 14,30" fill="#FF5C8A" />
    <polygon points="34,13 55,16 42,35" fill="#F98B14" />
    <polygon points="62,17 83,18 72,38" fill="#FACC15" />
    <polygon points="90,18 111,18 101,38" fill="#74B816" />
    <polygon points="118,17 139,15 130,36" fill="#169CE7" />
    <polygon points="146,14 167,11 159,32" fill="#8E44AD" />
    <polygon points="174,10 195,6 187,27" fill="#F06292" />
  </svg>
);

const HeaderRainbowClouds: React.FC<{className?: string}> = ({className = 'w-28 h-16'}) => (
  <svg viewBox="0 0 120 70" className={className} aria-hidden="true">
    <path d="M14 58 A46 46 0 0 1 106 58" fill="none" stroke="#EF4444" strokeWidth="7" strokeLinecap="round" />
    <path d="M21 58 A39 39 0 0 1 99 58" fill="none" stroke="#F98B14" strokeWidth="7" strokeLinecap="round" />
    <path d="M28 58 A32 32 0 0 1 92 58" fill="none" stroke="#FACC15" strokeWidth="7" strokeLinecap="round" />
    <path d="M35 58 A25 25 0 0 1 85 58" fill="none" stroke="#74B816" strokeWidth="7" strokeLinecap="round" />
    <path d="M42 58 A18 18 0 0 1 78 58" fill="none" stroke="#169CE7" strokeWidth="7" strokeLinecap="round" />
    <path d="M49 58 A11 11 0 0 1 71 58" fill="none" stroke="#8E44AD" strokeWidth="6" strokeLinecap="round" />
    {/* Left Cloud */}
    <g fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="2">
      <circle cx="14" cy="56" r="10" />
      <circle cx="26" cy="52" r="12" />
      <circle cx="38" cy="58" r="9" />
    </g>
    {/* Right Cloud */}
    <g fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="2">
      <circle cx="82" cy="58" r="9" />
      <circle cx="94" cy="52" r="12" />
      <circle cx="106" cy="56" r="10" />
    </g>
  </svg>
);

const HeaderBalloonCluster: React.FC<{className?: string; variant?: 'left' | 'right'}> = ({
  className = 'w-14 h-20',
  variant = 'left',
}) =>
  variant === 'left' ? (
    <svg viewBox="0 0 64 88" className={className} aria-hidden="true">
      <path d="M22 44 C18 58, 28 66, 26 84" fill="none" stroke="#94A3B8" strokeWidth="1.8" />
      <path d="M42 36 C46 52, 34 62, 36 84" fill="none" stroke="#94A3B8" strokeWidth="1.8" />
      <ellipse cx="22" cy="28" rx="14" ry="17" fill="#FF5C8A" />
      <ellipse cx="17" cy="22" rx="4" ry="7" fill="#FFFFFF" opacity="0.45" transform="rotate(-20 17 22)" />
      <polygon points="19,44 25,44 22,49" fill="#E11D48" />
      <ellipse cx="42" cy="20" rx="13" ry="16" fill="#FACC15" />
      <ellipse cx="37" cy="14" rx="3.5" ry="6" fill="#FFFFFF" opacity="0.5" transform="rotate(-20 37 14)" />
      <polygon points="39,35 45,35 42,40" fill="#D97706" />
    </svg>
  ) : (
    <svg viewBox="0 0 64 88" className={className} aria-hidden="true">
      <path d="M22 36 C18 52, 28 62, 26 84" fill="none" stroke="#94A3B8" strokeWidth="1.8" />
      <path d="M42 44 C46 58, 36 68, 38 84" fill="none" stroke="#94A3B8" strokeWidth="1.8" />
      <ellipse cx="22" cy="20" rx="13" ry="16" fill="#38BDF8" />
      <ellipse cx="17" cy="14" rx="3.5" ry="6" fill="#FFFFFF" opacity="0.48" transform="rotate(-20 17 14)" />
      <polygon points="19,35 25,35 22,40" fill="#0284C7" />
      <ellipse cx="42" cy="28" rx="14" ry="17" fill="#A855F7" />
      <ellipse cx="37" cy="22" rx="4" ry="7" fill="#FFFFFF" opacity="0.42" transform="rotate(-20 37 22)" />
      <polygon points="39,44 45,44 42,49" fill="#7E22CE" />
    </svg>
  );

const HeaderFlower: React.FC<{className?: string; petalColor?: string}> = ({
  className = 'w-7 h-7',
  petalColor = '#F06292',
}) => (
  <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
    <circle cx="20" cy="9" r="7" fill={petalColor} />
    <circle cx="31" cy="17" r="7" fill={petalColor} />
    <circle cx="27" cy="30" r="7" fill={petalColor} />
    <circle cx="13" cy="30" r="7" fill={petalColor} />
    <circle cx="9" cy="17" r="7" fill={petalColor} />
    <circle cx="20" cy="20" r="6.5" fill="#FDE047" stroke="#F59E0B" strokeWidth="1.4" />
  </svg>
);

const HeaderPaperPlane: React.FC<{className?: string}> = ({className = 'w-16 h-10'}) => (
  <svg viewBox="0 0 90 50" className={className} aria-hidden="true">
    <path
      d="M4 42 C22 44, 34 32, 46 24"
      fill="none"
      stroke="#0284C7"
      strokeWidth="2.2"
      strokeDasharray="4 4"
      strokeLinecap="round"
    />
    <polygon points="46,21 86,8 62,36 56,26" fill="#38BDF8" stroke="#0284C7" strokeWidth="1.6" strokeLinejoin="round" />
    <polygon points="56,26 86,8 62,36 55,39" fill="#0EA5E9" />
    <polygon points="46,21 86,8 56,26" fill="#E0F2FE" />
  </svg>
);

function renderSlotVisual(
  entryType: TimetableEntryType,
  title: string,
  dayIndex: number,
  sizeClass: string,
): React.ReactNode {
  const lower = (title || '').toLowerCase();

  if (entryType === 'Break') {
    if (/nap|rest|sleep|quiet/.test(lower)) {
      return (
        <img
          src="/images/timetable/slot-nap.jpg"
          alt=""
          className={`${sizeClass} object-contain mix-blend-multiply shrink-0`}
        />
      );
    }
    if (/lunch|tiffin|meal|snack|fruit/.test(lower)) {
      const img = /snack|fruit/.test(lower)
        ? '/images/timetable/slot-snack.jpg'
        : '/images/timetable/slot-lunch.jpg';
      return (
        <img
          src={img}
          alt=""
          className={`${sizeClass} object-contain mix-blend-multiply shrink-0`}
        />
      );
    }
    return (
      <img
        src="/images/timetable/slot-snack.jpg"
        alt=""
        className={`${sizeClass} object-contain mix-blend-multiply shrink-0`}
      />
    );
  }

  if (entryType === 'Assembly') {
    return (
      <img
        src="/images/timetable/slot-assembly.jpg"
        alt=""
        className={`${sizeClass} object-contain mix-blend-multiply shrink-0`}
      />
    );
  }

  if (/hindi|marathi|devanagari/.test(lower)) {
    return <HindiLetterIcon className={sizeClass} variant={dayIndex % 2 === 0 ? 'box' : 'bubble'} />;
  }
  if (/cyber|computer|coding|tech|it\b/.test(lower)) {
    return <ComputerIcon className={sizeClass} />;
  }
  if (/circle\s*time|welcome|group/.test(lower)) {
    return (
      <img
        src={dayIndex % 2 === 0 ? '/images/timetable/kids-left.jpg' : '/images/timetable/kids-right.jpg'}
        alt=""
        className={`${sizeClass} object-contain mix-blend-multiply shrink-0`}
      />
    );
  }
  if (/dance|music|rhyme|sing|song/.test(lower)) {
    return (
      <img
        src="/images/timetable/slot-music.jpg"
        alt=""
        className={`${sizeClass} object-contain mix-blend-multiply shrink-0`}
      />
    );
  }
  if (/art|craft|draw|paint|color|colour/.test(lower)) {
    return (
      <img
        src="/images/timetable/slot-art.jpg"
        alt=""
        className={`${sizeClass} object-contain mix-blend-multiply shrink-0`}
      />
    );
  }
  if (/math|number|count|shape/.test(lower)) {
    return dayIndex % 2 === 0 ? (
      <img
        src="/images/timetable/slot-numbers.jpg"
        alt=""
        className={`${sizeClass} object-contain mix-blend-multiply shrink-0`}
      />
    ) : (
      <Numbers123Icon className={sizeClass} />
    );
  }
  if (/evs|general|awareness|nature|science|world|gk/.test(lower)) {
    return (
      <img
        src="/images/timetable/slot-nature.jpg"
        alt=""
        className={`${sizeClass} object-contain mix-blend-multiply shrink-0`}
      />
    );
  }
  if (/yoga|meditat/.test(lower)) {
    return (
      <img
        src="/images/timetable/slot-yoga.jpg"
        alt=""
        className={`${sizeClass} object-contain mix-blend-multiply shrink-0`}
      />
    );
  }
  if (/play|outdoor|game|sport|mpt|pe\b|pt\b|activity/.test(lower)) {
    return (
      <img
        src="/images/timetable/slot-play.jpg"
        alt=""
        className={`${sizeClass} object-contain mix-blend-multiply shrink-0`}
      />
    );
  }
  if (/english|phonic|language/.test(lower)) {
    if (dayIndex % 3 === 0) return <AbcBlocksIcon className={sizeClass} />;
    if (dayIndex % 3 === 2) return <HelloBubbleIcon className={sizeClass} />;
    return (
      <img
        src="/images/timetable/slot-reading.jpg"
        alt=""
        className={`${sizeClass} object-contain mix-blend-multiply shrink-0`}
      />
    );
  }
  if (/story|read|writing/.test(lower)) {
    return (
      <img
        src="/images/timetable/slot-reading.jpg"
        alt=""
        className={`${sizeClass} object-contain mix-blend-multiply shrink-0`}
      />
    );
  }

  return entryType === 'Activity' ? (
    <img
      src="/images/timetable/slot-play.jpg"
      alt=""
      className={`${sizeClass} object-contain mix-blend-multiply shrink-0`}
    />
  ) : (
    <img
      src="/images/timetable/slot-reading.jpg"
      alt=""
      className={`${sizeClass} object-contain mix-blend-multiply shrink-0`}
    />
  );
}

export interface PrintableTimetablePosterProps {
  branch: Branch | null;
  branchName: string;
  sessionName: string;
  viewBy: 'class' | 'teacher';
  classNameLabel: string;
  divisionLabel: string;
  teacherNameLabel: string;
  classTeacherName?: string;
  classShift: ParsedClassShift | null;
  entries: TimeTableEntry[];
  timeSlotRows: Array<{startTime: string; endTime: string}>;
  canEdit: boolean;
  readOnly?: boolean;
  quickBrushLabel?: string | null;
  quickSavingCell?: string | null;
  onEditSlot?: (entry: TimeTableEntry) => void;
  onDeleteSlot?: (entry: TimeTableEntry) => void;
  onAddSlotForDay?: (day: TimetableDay) => void;
  onClickEmptyCell?: (day: TimetableDay, startTime: string, endTime: string) => void;
  footerSlot?: React.ReactNode;
}

export const PrintableTimetablePoster: React.FC<PrintableTimetablePosterProps> = ({
  branch,
  branchName,
  sessionName,
  viewBy,
  classNameLabel,
  divisionLabel,
  teacherNameLabel,
  classTeacherName,
  classShift,
  entries,
  timeSlotRows,
  canEdit,
  readOnly = false,
  quickBrushLabel = null,
  quickSavingCell = null,
  onEditSlot,
  onDeleteSlot,
  onAddSlotForDay,
  onClickEmptyCell,
  footerSlot,
}) => {
  const hasSaturday = entries.some((e) => e.dayOfWeek === 'Sat');
  const displayDays: TimetableDay[] = hasSaturday
    ? [...TIMETABLE_DAYS]
    : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

  const isDense = timeSlotRows.length >= 8;
  const interactive = canEdit && !readOnly;
  const iconSizeClass = isDense
    ? 'w-9 h-9 print:w-[9.5mm] print:h-[9.5mm]'
    : 'w-11 h-11 sm:w-12 sm:h-12 print:w-[12.5mm] print:h-[12.5mm]';

  const titlePrefix =
    viewBy === 'teacher'
      ? teacherNameLabel
      : `${classNameLabel}${divisionLabel ? ` ${divisionLabel}` : ''}`;

  return (
    <div className="printable-document timetable-landscape-sheet relative w-full rounded-[26px] border-2 border-[#FDA4AF] bg-white shadow-[0_20px_50px_-18px_rgba(225,29,72,0.22)] overflow-hidden flex flex-col justify-between print:border-2 print:border-[#F9A8D4] print:rounded-[18px]">
      {/* Top Vivid Rainbow Stripe */}
      <div
        className="h-[7px] print:h-[5px] w-full shrink-0"
        style={{
          background:
            'linear-gradient(90deg, #E51B23 0%, #F98B14 18%, #FACC15 36%, #74B816 54%, #169CE7 74%, #8E44AD 88%, #F06292 100%)',
        }}
      />

      {/* VIBRANT, PLAYFUL, COLOURFUL SKY & RAINBOW HEADER */}
      <div
        className="relative z-10 overflow-hidden px-3 sm:px-5 pt-2.5 pb-1 print:px-4 print:pt-2 print:pb-0.5 shrink-0"
        style={{
          background:
            'linear-gradient(125deg, #BAE6FD 0%, #E0F2FE 22%, #FEF9C3 48%, #FFE4E6 76%, #DCFCE7 100%)',
        }}
      >
        {/* Top Bunting Garland Left & Right */}
        <div className="pointer-events-none hidden sm:block print:block absolute top-0 left-0 z-0 opacity-95">
          <HeaderBuntingGarland className="w-48 h-10 print:w-[44mm] print:h-[9mm]" />
        </div>
        <div className="pointer-events-none hidden sm:block print:block absolute top-0 right-0 z-0 opacity-95">
          <HeaderBuntingGarland flip className="w-48 h-10 print:w-[44mm] print:h-[9mm]" />
        </div>

        {/* Smiling Sun Top-Right */}
        <div className="pointer-events-none hidden sm:block print:block absolute top-1.5 right-3 z-10">
          <SmilingSunDoodle className="w-14 h-14 print:w-[14.5mm] print:h-[14.5mm]" />
        </div>

        {/* Rainbow & Clouds behind left title flank */}
        <div className="pointer-events-none hidden md:block print:block absolute top-1.5 left-[21%] z-0 opacity-90">
          <HeaderRainbowClouds className="w-24 h-14 print:w-[23mm] print:h-[13.5mm]" />
        </div>

        {/* Balloons & Paper Plane flanking center */}
        <div className="pointer-events-none hidden lg:block print:block absolute top-3 left-[15%] z-0">
          <HeaderBalloonCluster variant="left" className="w-11 h-16 print:w-[10.5mm] print:h-[15mm]" />
        </div>
        <div className="pointer-events-none hidden lg:block print:block absolute top-2 right-[15%] z-0">
          <HeaderBalloonCluster variant="right" className="w-11 h-16 print:w-[10.5mm] print:h-[15mm]" />
        </div>
        <div className="pointer-events-none hidden md:block print:block absolute bottom-3 right-[20%] z-0">
          <HeaderPaperPlane className="w-16 h-9 print:w-[15mm] print:h-[8.5mm]" />
        </div>

        {/* Tiny Floating Flowers & Sparkle Stars */}
        <div className="pointer-events-none hidden sm:block print:block absolute bottom-6 left-2 z-0">
          <HeaderFlower className="w-6 h-6 print:w-[5.5mm] print:h-[5.5mm]" petalColor="#F06292" />
        </div>
        <div className="pointer-events-none hidden sm:block print:block absolute bottom-9 right-2 z-0">
          <HeaderFlower className="w-6 h-6 print:w-[5.5mm] print:h-[5.5mm]" petalColor="#F98B14" />
        </div>
        <Star className="pointer-events-none hidden sm:block print:block absolute top-10 left-[32%] w-4 h-4 text-[#F59E0B] fill-[#FACC15]" />
        <Star className="pointer-events-none hidden sm:block print:block absolute top-8 right-[27%] w-4 h-4 text-[#E11D48] fill-[#FF5C8A]" />
        <Star className="pointer-events-none hidden md:block print:block absolute bottom-6 left-[27%] w-3.5 h-3.5 text-[#16A34A] fill-[#4ADE80]" />

        {/* Soft White Cloud Wave along Bottom Edge */}
        <svg
          viewBox="0 0 1200 40"
          preserveAspectRatio="none"
          className="pointer-events-none absolute bottom-0 left-0 right-0 w-full h-5 print:h-3.5 z-0"
          aria-hidden="true"
        >
          <path
            d="M0 24 Q100 0 200 22 T400 20 T600 22 T800 18 T1000 22 T1200 20 L1200 40 L0 40 Z"
            fill="#FFFFFF"
          />
        </svg>

        {/* Main Header Content Grid */}
        <div className="relative z-10 flex flex-wrap sm:flex-nowrap print:flex-nowrap items-center justify-between gap-3">
          {/* Left: Official Sanskar Logo Badge + Big Smiling Kids */}
          <div className="flex items-end gap-2 shrink-0">
            <div className="flex flex-col items-start gap-1">
              <div className="rounded-2xl bg-white border-2 border-[#FDA4AF] px-2.5 py-1.5 shadow-sm">
                <img
                  src="/logo-transparent.png"
                  alt="Sanskar Pre-school and Daycare"
                  className="h-10 sm:h-11 print:h-[11mm] w-auto object-contain"
                />
              </div>
              <span className="inline-flex items-center rounded-full bg-[#E11D48] px-2.5 py-0.5 text-[9.5px] print:text-[8.5px] font-bold text-white shadow-2xs whitespace-nowrap">
                {branchName}
              </span>
            </div>
            <img
              src="/images/timetable/kids-left.jpg"
              alt="Smiling kids waving"
              className="hidden sm:block print:block w-24 h-24 print:w-[23mm] print:h-[23mm] object-contain mix-blend-multiply -mb-2 shrink-0"
            />
          </div>

          {/* Center: Big Multi-Color Storybook Title + Yellow Ribbon + Colourful Pills */}
          <div className="flex-1 text-center min-w-[210px] py-1">
            <h2
              className="text-2xl sm:text-[34px] print:text-[29px] font-extrabold tracking-tight leading-none flex flex-wrap items-center justify-center gap-x-2"
              style={{
                textShadow:
                  '2px 2px 0 #FFFFFF, -2px -2px 0 #FFFFFF, 2px -2px 0 #FFFFFF, -2px 2px 0 #FFFFFF, 0 3px 8px rgba(30,27,75,0.12)',
              }}
            >
              <span className="text-[#EA580C]">{titlePrefix}</span>
              <span className="text-[#0284C7]">Time</span>
              <span className="text-[#E51B23]">Table</span>
            </h2>

            {/* Vibrant Golden Swallowtail Ribbon */}
            <div className="mt-2 print:mt-1.5 flex items-center justify-center gap-2">
              <div
                className="relative inline-flex items-center gap-1.5 bg-gradient-to-r from-[#FDE047] via-[#FEF08A] to-[#FDE047] px-7 py-1 print:px-6 print:py-0.5 shadow-sm border-y-2 border-[#F59E0B]"
                style={{
                  clipPath:
                    'polygon(0 0, 100% 0, 95% 50%, 100% 100%, 0 100%, 5% 50%)',
                }}
              >
                <Star className="w-3.5 h-3.5 text-[#E51B23] fill-[#FF5C8A] shrink-0" />
                <span className="text-xs sm:text-[13px] print:text-[11.5px] font-extrabold tracking-wide text-[#78350F] whitespace-nowrap">
                  Learn • Play • Grow Together
                </span>
                <Star className="w-3.5 h-3.5 text-[#16A34A] fill-[#4ADE80] shrink-0" />
              </div>
            </div>

            {/* Bright Colourful Meta Pills */}
            <div className="mt-2 print:mt-1.5 flex flex-wrap items-center justify-center gap-1.5 text-[10.5px] print:text-[9.5px] font-bold">
              <span className="inline-flex items-center rounded-full bg-[#7C3AED] px-3 py-0.5 text-white shadow-2xs">
                Session {sessionName}
              </span>
              {classShift && viewBy === 'class' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#0284C7] px-3 py-0.5 text-white tabular-nums shadow-2xs">
                  <Clock className="w-3 h-3" />
                  <span>{formatCompactRange(classShift.startTime, classShift.endTime)}</span>
                </span>
              )}
              {classTeacherName && viewBy === 'class' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#16A34A] px-3 py-0.5 text-white shadow-2xs">
                  <span>Teacher: {classTeacherName}</span>
                </span>
              )}
            </div>
          </div>

          {/* Right: Big Smiling Kids + Optional Little Star's Name Sticker */}
          <div className="hidden sm:flex print:flex items-end gap-2 shrink-0">
            <img
              src="/images/timetable/kids-right.jpg"
              alt="Smiling kids learning"
              className="w-24 h-24 print:w-[23mm] print:h-[23mm] object-contain mix-blend-multiply -mb-2 shrink-0"
            />
            {viewBy === 'class' && (
              <div className="hidden xl:flex print:flex flex-col justify-center rounded-2xl border-2 border-dashed border-[#A855F7] bg-white/95 px-3 py-2 min-w-[126px] mb-1.5 shadow-sm">
                <span className="text-[9px] font-bold uppercase tracking-wider text-[#7C3AED] flex items-center gap-1 whitespace-nowrap">
                  <Heart className="w-3 h-3 text-[#E11D48] fill-[#FF5C8A]" />
                  <span>My Name</span>
                </span>
                <span className="mt-3 block border-b-2 border-dashed border-[#C4B5FD] w-full" />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* BRIGHT SOLID RAINBOW HEADER + CLEAN WHITE GRID */}
      <div className="relative z-10 px-3 sm:px-5 print:px-4 flex-1 flex flex-col justify-center overflow-x-auto print:overflow-visible">
        <div className="w-full min-w-[780px] print:min-w-0 rounded-2xl border border-[#F2C6CE] overflow-hidden bg-white shadow-2xs">
          <table className="w-full table-fixed border-collapse">
            <thead>
              <tr>
                <th className="w-[114px] print:w-[98px] bg-[#E51B23] text-white py-2.5 print:py-2 px-2 text-center text-xs sm:text-[13px] print:text-[12px] font-bold tracking-wider uppercase border-r border-white/25">
                  TIME
                </th>
                {displayDays.map((day, idx) => (
                  <th
                    key={day}
                    className={`${DAY_HEADER_BG[day]} text-white py-2.5 print:py-2 px-2 text-center text-xs sm:text-[13px] print:text-[12px] font-bold tracking-wider uppercase ${
                      idx < displayDays.length - 1 ? 'border-r border-white/25' : ''
                    }`}
                  >
                    <div className="flex items-center justify-center gap-1.5">
                      <span>{DAY_LABELS[day]}</span>
                      {interactive && viewBy === 'class' && onAddSlotForDay && (
                        <button
                          type="button"
                          onClick={() => onAddSlotForDay(day)}
                          title={`Add slot to ${DAY_LABELS[day]}`}
                          className="print:hidden w-5 h-5 rounded-full bg-white/95 text-[#6D28D9] hover:bg-white inline-flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {timeSlotRows.map((row) => {
                const rowEntries = entries.filter(
                  (e) => e.startTime === row.startTime && e.endTime === row.endTime,
                );
                const isBreakRow =
                  rowEntries.length > 0 && rowEntries.every((e) => e.entryType === 'Break');

                return (
                  <tr
                    key={`${row.startTime}-${row.endTime}`}
                    className={`print-avoid-break border-t border-[#ECEFF4] ${
                      isBreakRow ? 'bg-[#FFF8CC]' : 'bg-white'
                    }`}
                  >
                    {/* Time Cell with Outline Clock Icon */}
                    <td
                      className={`px-2 ${
                        isDense ? 'py-1.5 print:py-1' : 'py-2.5 print:py-1.5'
                      } border-r border-[#ECEFF4] align-middle`}
                    >
                      <div className="flex items-center justify-center gap-1.5 text-slate-800 whitespace-nowrap">
                        <Clock className="w-4 h-4 print:w-3.5 print:h-3.5 text-slate-500 shrink-0" />
                        <span className="text-[11.5px] print:text-[10.5px] font-semibold tabular-nums">
                          {formatCompactRange(row.startTime, row.endTime)}
                        </span>
                      </div>
                    </td>

                    {/* Day Cells */}
                    {displayDays.map((day, dayIdx) => {
                      const cellSlots = rowEntries.filter((e) => e.dayOfWeek === day);
                      const cellKey = `${day}|${row.startTime}|${row.endTime}`;
                      const isSavingThisCell = quickSavingCell === cellKey;
                      const rightBorder =
                        dayIdx < displayDays.length - 1 ? 'border-r border-[#ECEFF4]' : '';

                      if (cellSlots.length === 0) {
                        return (
                          <td
                            key={day}
                            className={`px-2 py-1.5 align-middle text-center ${rightBorder}`}
                          >
                            {interactive && viewBy === 'class' && onClickEmptyCell ? (
                              <button
                                type="button"
                                disabled={isSavingThisCell}
                                onClick={() => onClickEmptyCell(day, row.startTime, row.endTime)}
                                className={`print:hidden w-full ${
                                  isDense ? 'min-h-[38px]' : 'min-h-[50px]'
                                } rounded-xl border border-dashed px-1.5 text-[10.5px] font-semibold flex items-center justify-center text-center transition-all cursor-pointer ${
                                  quickBrushLabel
                                    ? 'border-[#F98B14] bg-[#FFF8E6] text-[#C2410C] hover:bg-[#FFEDD5]'
                                    : 'border-transparent hover:border-[#CBD5E1] hover:bg-slate-50 text-slate-300 hover:text-[#169CE7]'
                                }`}
                              >
                                {isSavingThisCell ? (
                                  <span>Adding...</span>
                                ) : quickBrushLabel ? (
                                  <span className="line-clamp-2">+ {quickBrushLabel}</span>
                                ) : (
                                  <Plus className="w-3.5 h-3.5" />
                                )}
                              </button>
                            ) : (
                              <span className="hidden print:inline text-[10px] text-slate-300">
                                —
                              </span>
                            )}
                          </td>
                        );
                      }

                      return (
                        <td
                          key={day}
                          className={`px-2.5 ${
                            isDense ? 'py-1 print:py-0.5' : 'py-1.5 print:py-1'
                          } align-middle ${rightBorder}`}
                        >
                          <div className="space-y-1">
                            {cellSlots.map((slot) => {
                              const isBreakSlot = slot.entryType === 'Break';
                              return (
                                <div
                                  key={slot.id}
                                  className="group relative flex items-center justify-start gap-2.5 print:gap-2"
                                >
                                  {renderSlotVisual(
                                    slot.entryType,
                                    slot.subjectName,
                                    dayIdx,
                                    iconSizeClass,
                                  )}

                                  <div className="min-w-0 flex-1">
                                    <p
                                      className={`leading-tight line-clamp-2 break-words ${
                                        isBreakSlot
                                          ? 'text-[11px] sm:text-xs print:text-[10.5px] font-extrabold uppercase tracking-wide text-[#D97706]'
                                          : isDense
                                            ? 'text-[11.5px] print:text-[10.5px] font-bold text-slate-800'
                                            : 'text-[12.5px] sm:text-[13px] print:text-[11.5px] font-bold text-slate-800'
                                      }`}
                                    >
                                      {slot.subjectName}
                                    </p>
                                    {viewBy === 'teacher' && (
                                      <p className="text-[9.5px] print:text-[8.5px] font-semibold text-[#169CE7] truncate">
                                        {slot.className}
                                        {slot.divisionName ? ` · ${slot.divisionName}` : ''}
                                      </p>
                                    )}
                                  </div>

                                  {interactive && onEditSlot && onDeleteSlot && (
                                    <div className="print:hidden absolute -top-0.5 -right-0.5 inline-flex items-center gap-0.5 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                                      <button
                                        type="button"
                                        onClick={() => onEditSlot(slot)}
                                        aria-label={`Edit ${slot.subjectName}`}
                                        className="w-5 h-5 inline-flex items-center justify-center rounded-md border border-[#C4B5FD] bg-white text-[#6D28D9] hover:bg-[#EDE9FE] cursor-pointer shadow-2xs"
                                      >
                                        <Edit3 className="w-2.5 h-2.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => onDeleteSlot(slot)}
                                        aria-label={`Delete ${slot.subjectName}`}
                                        className="w-5 h-5 inline-flex items-center justify-center rounded-md border border-[#FECDD6] bg-white text-[#E11D48] hover:bg-[#FFE4E6] cursor-pointer shadow-2xs"
                                      >
                                        <Trash2 className="w-2.5 h-2.5" />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Screen-only footer controls slot (e.g. + Add Next Time Row) */}
      {footerSlot}

      {/* BOTTOM CARDS: "WE FOCUS ON" (Red Tab) + "OUR PROMISE" (Blue Tab) + Contact Info */}
      <div className="relative z-10 px-3 sm:px-5 print:px-4 pt-3.5 pb-3 print:pt-2.5 print:pb-2 grid grid-cols-1 lg:grid-cols-12 print:grid-cols-12 gap-3 print:gap-2.5 items-stretch shrink-0">
        {/* Left: WE FOCUS ON */}
        <div className="lg:col-span-7 print:col-span-7 relative rounded-2xl border border-[#F5C6CB] bg-white px-4 pt-5 pb-2.5 print:pt-4 print:pb-2 shadow-2xs">
          <span className="absolute -top-2.5 left-3.5 rounded-t-xl rounded-b-sm bg-[#E51B23] px-3.5 py-0.5 text-[10px] print:text-[9px] font-bold uppercase tracking-wider text-white shadow-2xs">
            We Focus On
          </span>
          <div className="grid grid-cols-3 sm:grid-cols-5 print:grid-cols-5 gap-2 items-center text-[10px] print:text-[9px] font-semibold text-slate-800 leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="w-6 h-6 rounded-full bg-[#F3E8FF] text-[#8E44AD] flex items-center justify-center shrink-0">
                <Flower2 className="w-3.5 h-3.5" />
              </span>
              <span>Holistic Development</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-6 h-6 rounded-full bg-[#FEF9C3] text-[#CA8A04] flex items-center justify-center shrink-0">
                <Lightbulb className="w-3.5 h-3.5" />
              </span>
              <span>Fun Learning</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-6 h-6 rounded-full bg-[#FFE4E6] text-[#E51B23] flex items-center justify-center shrink-0">
                <Heart className="w-3.5 h-3.5 fill-[#E51B23]" />
              </span>
              <span>Values &amp; Discipline</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-6 h-6 rounded-full bg-[#FFEDD5] text-[#F98B14] flex items-center justify-center shrink-0">
                <Palette className="w-3.5 h-3.5" />
              </span>
              <span>Creativity</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-6 h-6 rounded-full bg-[#FEF3C7] text-[#D97706] flex items-center justify-center shrink-0">
                <Star className="w-3.5 h-3.5 fill-[#FACC15]" />
              </span>
              <span>Confidence Building</span>
            </div>
          </div>
        </div>

        {/* Right: OUR PROMISE */}
        <div className="lg:col-span-5 print:col-span-5 relative rounded-2xl border border-[#BFDBFE] bg-white px-4 pt-5 pb-2.5 print:pt-4 print:pb-2 shadow-2xs flex flex-col justify-between gap-1">
          <span className="absolute -top-2.5 left-3.5 rounded-t-xl rounded-b-sm bg-[#1677C8] px-3.5 py-0.5 text-[10px] print:text-[9px] font-bold uppercase tracking-wider text-white shadow-2xs">
            Our Promise
          </span>
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-full bg-[#FFF1F3] text-[#E51B23] flex items-center justify-center shrink-0">
              <HeartHandshake className="w-5 h-5" />
            </span>
            <p className="text-[11px] print:text-[10px] font-bold text-[#1E3A8A] leading-snug">
              A Safe, Happy &amp; Nurturing Environment for Every Child
            </p>
          </div>
          {(branch?.address || branch?.phone) && (
            <div className="pt-1 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[9.5px] print:text-[8.5px] text-slate-600">
              {branch?.address && (
                <span className="inline-flex items-center gap-1 max-w-[230px] truncate">
                  <MapPin className="w-2.5 h-2.5 text-[#E51B23] shrink-0" />
                  <span className="truncate">{branch.address}</span>
                </span>
              )}
              {branch?.phone && (
                <span className="inline-flex items-center gap-1 font-bold text-slate-800 tabular-nums shrink-0">
                  <Phone className="w-2.5 h-2.5 text-[#1677C8] shrink-0" />
                  <PhoneLink phone={branch.phone} />
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
