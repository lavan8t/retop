import React, { useState, useEffect } from 'react';
import { VTOPNetwork } from '../utils/network';
import { refreshEventFor } from '../utils/routes';
import { useDataStore } from '../store/dataStore';
import { getCachedData, setCachedData } from '../utils/cache';
import { parseStudentProfile } from '../parsers/profile';
import { hydrateProctorPhotoCached } from '../utils/facultyDirectory';
import { getUserProfileImage } from '../utils/pinSecurity';
import { StudentProfile } from '../types/vtop';
import { MtrlIcon } from '../components/mtrl';
import {
  formatBedType,
  formatHostelBlock,
  formatMessDetails,
} from '../utils/hostelFormat';

interface ProfilePageProps {
  network: VTOPNetwork;
}

const isValid = (val: string | null | undefined): val is string =>
  !!val &&
  val !== '-' &&
  val.trim() !== '' &&
  val.toUpperCase() !== 'N/A' &&
  val.toUpperCase() !== 'NA';

/** Same grouped-list geometry as retop-app: 18px outer corners, 4px inner corners. */
const groupedShape = (index: number, total: number): string => {
  if (total <= 1) return 'rounded-[18px]';
  if (index === 0) return 'rounded-t-[18px] rounded-b-[4px]';
  if (index === total - 1) return 'rounded-t-[4px] rounded-b-[18px]';
  return 'rounded-[4px]';
};

const KEEP_UPPER = new Set([
  'AC',
  'NAC',
  'MH',
  'LH',
  'DLX',
  'NRI',
  'PVT',
  'LTD',
  'II',
  'III',
  'IV',
  'VI',
  'OBC',
  'SC',
  'ST',
  'MBC',
  'FC',
  'CBSE',
  'ICSE',
  'HSC',
  'SSLC',
  'SCOPE',
  'SENSE',
  'SELECT',
  'SMEC',
  'SAS',
  'SSL',
  'VBS',
  'SCORE',
  'SCE',
  'CSE',
  'ECE',
  'EEE',
  'IT',
]);

const titleCaseWord = (word: string): string => {
  if (!word) return '';
  if (word.includes('-')) return word.split('-').map(titleCaseWord).join('-');
  const upper = word.toUpperCase();
  if (KEEP_UPPER.has(upper)) return upper;
  if (/^([A-Z]\.)+$/.test(upper) || /^[A-Z]\.$/.test(upper)) return upper;
  if (
    upper === 'DR.' ||
    upper === 'MR.' ||
    upper === 'MRS.' ||
    upper === 'PROF.'
  ) {
    return upper.charAt(0) + upper.slice(1).toLowerCase();
  }
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
};

const formatTitleCase = (text: string): string =>
  text
    .trim()
    .split(/[\s_]+/)
    .filter(Boolean)
    .map(titleCaseWord)
    .join(' ');

const formatProgramDegree = (program: string): string => {
  const trimmed = program.trim();
  const upper = trimmed.toUpperCase().replace(/\s+/g, '');
  if (upper === 'BTECH' || upper === 'B.TECH') return 'B.Tech';
  if (upper === 'MTECH' || upper === 'M.TECH') return 'M.Tech';
  if (upper === 'BSC' || upper === 'B.SC') return 'B.Sc';
  if (upper === 'MSC' || upper === 'M.SC') return 'M.Sc';
  if (upper === 'BCOM' || upper === 'B.COM') return 'B.Com';
  if (upper === 'PHD' || upper === 'PH.D') return 'Ph.D.';
  if (
    upper === 'BCA' ||
    upper === 'MCA' ||
    upper === 'BBA' ||
    upper === 'MBA'
  ) {
    return upper;
  }
  return formatTitleCase(trimmed) || trimmed;
};

const formatShortDob = (raw: string): string => {
  const trimmed = raw.trim().replace(/-/g, ' ');
  return trimmed.replace(/^0(\d)\s/, '$1 ');
};

const formatBloodGroup = (raw: string): string =>
  raw.trim().toUpperCase().replace(/VE$/i, '');

const formatRoomNumber = (raw: string): string => {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '-') return '';
  const stripped = trimmed
    .replace(/^(?:room\s*(?:no\.?|number)?|room)\s*[-:]*\s*/i, '')
    .trim();
  return stripped || trimmed;
};

const formatBlockLeading = (
  raw: string,
): { letter?: string; isAnnex: boolean } => {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '-') return { isAnnex: false };
  const skip = new Set([
    'MH',
    'LH',
    'MENS',
    'WOMENS',
    'LADIES',
    'HOSTEL',
    'BLOCK',
  ]);
  const parens = [...trimmed.matchAll(/\(\s*([^)]+?)\s*\)/g)];
  const chosen = parens.find((m) => !skip.has(m[1].trim().toUpperCase()));
  const base = chosen
    ? chosen[1]
        .replace(/\bblock\b/gi, '')
        .replace(/[-:]+/g, ' ')
        .trim()
    : trimmed
        .replace(/^(?:MH|LH|Men's\s+Hostel|Ladies\s+Hostel)\s*[-:]*\s*/i, '')
        .trim();
  const anx = /^([A-Za-z0-9]*?)(?:\s*[-:]*\s*(?:ANX|ANNEX)|ANX|ANNEX)$/i.exec(
    base,
  );
  if (anx) {
    return { letter: anx[1].trim().toUpperCase() || undefined, isAnnex: true };
  }
  if (/^(?:ANX|ANNEX)$/i.test(base)) return { isAnnex: true };
  const direct = /^([A-Za-z0-9]+)\s*[-:]*\s*(?:Block)?$/i.exec(base);
  return { letter: direct?.[1]?.toUpperCase(), isAnnex: false };
};

const formatSiblings = (brothers?: string, sisters?: string): string | null => {
  const b = parseInt((brothers || '').trim(), 10);
  const s = parseInt((sisters || '').trim(), 10);
  const bn = Number.isFinite(b) ? b : 0;
  const sn = Number.isFinite(s) ? s : 0;
  const parts: string[] = [];
  if (bn === 1) parts.push('1 brother');
  else if (bn > 1) parts.push(`${bn} brothers`);
  if (sn === 1) parts.push('1 sister');
  else if (sn > 1) parts.push(`${sn} sisters`);
  if (parts.length > 0) return parts.join(' and ');
  if (bn === 0 && sn === 0) return 'None';
  return null;
};

const formatIndianInteger = (value: number): string => {
  const neg = value < 0;
  const digits = String(Math.abs(Math.trunc(value)));
  if (digits.length <= 3) return (neg ? '-' : '') + digits;
  const head = digits.slice(0, -3);
  const tail = digits.slice(-3);
  const grouped = head.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return (neg ? '-' : '') + `${grouped},${tail}`;
};

const formatIncome = (raw: string): string => {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '-') return '';
  return trimmed
    .split(/\s+to\s+/i)
    .map((part) => {
      const clean = part.trim();
      return /^\d+$/.test(clean)
        ? `₹${formatIndianInteger(Number(clean))}`
        : formatTitleCase(clean);
    })
    .join(' to ');
};

const copyValue = (label: string, text: string) => {
  navigator.clipboard?.writeText(text)?.catch?.(() => {});
  window.dispatchEvent(
    new CustomEvent('retop-toast', {
      detail: { message: `Copied ${label}`, type: 'info' },
    }),
  );
};

const Section = ({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) => (
  <section className="flex flex-col">
    <h2 className="pb-1.5 pl-1.5 text-sm font-bold tracking-[0.2px] text-(--mtrl-sys-color-primary)">
      {title}
    </h2>
    <div className="flex flex-col gap-[2px]">{children}</div>
  </section>
);

const SkeletonSection = ({ title, rows }: { title: string; rows: number }) => (
  <Section title={title}>
    {Array.from({ length: rows }).map((_, index) => (
      <div
        key={index}
        className={`h-16 bg-(--mtrl-sys-color-surface-variant) ${groupedShape(index, rows)}`}
      />
    ))}
  </Section>
);

interface RowItem {
  label: string;
  value: string;
  subtitle?: string;
  copy?: string;
  trailingCopy?: boolean;
  icon?: string;
  leadingText?: string;
  leadingSubtext?: string;
}

/**
 * Matches retop-app's ProfileDetailRow:
 * Value first (font-normal), field label below (font-semibold),
 * optional subtitle, leading Material icon or hostel block code,
 * and optional trailing copy icon on identity rows.
 */
const DetailRow = ({
  label,
  value,
  subtitle,
  copy,
  trailingCopy,
  icon,
  leadingText,
  leadingSubtext,
  shape,
}: RowItem & { shape: string }) => {
  const isClickable = Boolean(copy);
  const content = (
    <>
      {leadingText || leadingSubtext ? (
        <span className="mr-3.5 flex min-w-7 shrink-0 flex-col items-center justify-center text-(--mtrl-sys-color-primary)">
          {leadingText && (
            <span
              className={`font-extrabold leading-tight ${
                leadingText.length <= 2 ? 'text-[22px]' : 'text-base'
              }`}
            >
              {leadingText}
            </span>
          )}
          {leadingSubtext && (
            <span className="text-[11px] font-extrabold leading-none tracking-wide">
              {leadingSubtext}
            </span>
          )}
        </span>
      ) : icon ? (
        <span className="mr-3.5 flex shrink-0 items-center justify-center text-(--mtrl-sys-color-primary)">
          <MtrlIcon name={icon} className="text-[24px]" />
        </span>
      ) : null}

      <span className="min-w-0 flex-1 text-left">
        <span className="block whitespace-pre-line break-words text-[15px] font-normal leading-[22px] text-(--mtrl-sys-color-on-surface)">
          {value}
        </span>
        <span className="mt-0.5 block text-[13px] font-semibold leading-4 text-(--mtrl-sys-color-on-surface-variant)">
          {label}
        </span>
        {isValid(subtitle) && (
          <span className="mt-0.5 block whitespace-pre-line break-words text-xs font-normal leading-4 text-(--mtrl-sys-color-on-surface-variant)">
            {subtitle}
          </span>
        )}
      </span>

      {trailingCopy && isClickable && (
        <span className="ml-2 shrink-0 text-(--mtrl-sys-color-on-surface-variant)">
          <MtrlIcon name="content_copy" className="text-[16px]" />
        </span>
      )}
    </>
  );

  if (isClickable) {
    return (
      <button
        type="button"
        onClick={() => copyValue(label, copy!)}
        title={`Copy ${label}`}
        className={`flex w-full items-center border-0 bg-(--mtrl-sys-color-surface-variant) px-4 py-3 text-left transition-colors hover:bg-(--mtrl-sys-color-surface-container-highest) cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-(--mtrl-sys-color-primary) ${shape}`}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      className={`flex w-full items-center bg-(--mtrl-sys-color-surface-variant) px-4 py-3 ${shape}`}
    >
      {content}
    </div>
  );
};

const ListRows = ({ items }: { items: RowItem[] }) => (
  <>
    {items.map((item, index) => (
      <DetailRow
        key={item.label}
        {...item}
        shape={groupedShape(index, items.length)}
      />
    ))}
  </>
);

/** Matches retop-app's ProfileProctorRow: flush-left 108px full-height photo. */
export const ProctorCard = ({
  data,
  shape,
}: {
  data: StudentProfile['proctor'];
  shape: string;
}) => {
  const [photoFailed, setPhotoFailed] = useState(false);
  const initials = (data.name || '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');

  return (
    <div
      className={`flex min-h-[108px] items-stretch overflow-hidden bg-(--mtrl-sys-color-surface-variant) ${shape}`}
    >
      {isValid(data.photoUrl) && !photoFailed ? (
        <img
          src={data.photoUrl}
          alt={data.name || 'Proctor photo'}
          className="w-[108px] shrink-0 self-stretch object-cover object-top bg-(--mtrl-sys-color-surface-container-highest)"
          onError={() => setPhotoFailed(true)}
        />
      ) : (
        <div className="flex w-[108px] shrink-0 self-stretch items-center justify-center bg-(--mtrl-sys-color-surface-container-highest)">
          {initials ? (
            <span className="text-base font-bold text-(--mtrl-sys-color-primary)">
              {initials}
            </span>
          ) : (
            <MtrlIcon
              name="person"
              className="text-[28px] text-(--mtrl-sys-color-primary)"
            />
          )}
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col justify-center px-3.5 py-3">
        <div className="break-words text-base font-normal leading-[22px] text-(--mtrl-sys-color-on-surface)">
          {isValid(data.name) ? formatTitleCase(data.name) : 'Proctor'}
        </div>
        {isValid(data.designation) && (
          <div className="mt-0.5 break-words text-xs font-normal leading-4 text-(--mtrl-sys-color-on-surface-variant)">
            {formatTitleCase(data.designation)}
          </div>
        )}
        {(isValid(data.school) || isValid(data.dept)) && (
          <div className="mt-0.5 whitespace-pre-line break-words text-xs font-normal leading-4 text-(--mtrl-sys-color-on-surface-variant)">
            {[data.school, data.dept].filter(isValid).join('\n')}
          </div>
        )}
      </div>
    </div>
  );
};

/** Matches retop-app's ProfileAddressRow: lines first, phone below, label last. */
const AddressRow = ({
  title,
  lines,
  phone,
  icon,
  shape,
}: {
  title: string;
  lines: string[];
  phone?: string;
  icon: string;
  shape: string;
}) => {
  const copyText = [...lines, ...(isValid(phone) ? [phone] : [])].join(', ');
  return (
    <button
      type="button"
      onClick={() => copyValue(title, copyText)}
      title={`Copy ${title}`}
      className={`flex w-full items-center border-0 bg-(--mtrl-sys-color-surface-variant) px-4 py-3 text-left transition-colors hover:bg-(--mtrl-sys-color-surface-container-highest) cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-(--mtrl-sys-color-primary) ${shape}`}
    >
      <span className="mr-3.5 flex shrink-0 items-center justify-center text-(--mtrl-sys-color-primary)">
        <MtrlIcon name={icon} className="text-[24px]" />
      </span>
      <span className="min-w-0 flex-1">
        {lines.map((line, index) => (
          <span
            key={index}
            className="block break-words text-sm font-normal leading-5 text-(--mtrl-sys-color-on-surface)"
          >
            {line}
          </span>
        ))}
        {isValid(phone) && (
          <span className="mt-0.5 block break-words text-xs font-normal leading-4 text-(--mtrl-sys-color-on-surface-variant)">
            {phone}
          </span>
        )}
        <span className="mt-0.5 block text-[13px] font-semibold leading-4 text-(--mtrl-sys-color-on-surface-variant)">
          {title}
        </span>
      </span>
    </button>
  );
};

export const ProfilePage: React.FC<ProfilePageProps> = ({ network }) => {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<StudentProfile | null>(null);

  useEffect(() => {
    const persistProfile = (authId: string, profile: StudentProfile) => {
      const userPrefix = authId && authId !== '...' ? `${authId}_` : '';
      setCachedData(`${userPrefix}student_profile_parsed`, {
        ...profile,
        basic: { ...profile.basic, photoUrl: '' },
        proctor: { ...profile.proctor, photoUrl: '' },
      });
    };
    const hydrateStudentPhoto = async (
      authId: string,
      profile: StudentProfile,
    ): Promise<string> => {
      try {
        return (
          (await getUserProfileImage(authId || profile.basic.regNo || '')) || ''
        );
      } catch {
        return '';
      }
    };

    const loadProfile = async () => {
      if (useDataStore.getState().status === 'Demo Mode Active') {
        setData({
          basic: {
            name: 'Demo User',
            regNo: '22ABC1234',
            program: 'B.Tech. Computer Science and Engineering',
            school: 'School of Computer Science and Engineering',
            email: 'demo.user2022@vitstudent.ac.in',
            photoUrl: '',
          },
          personal: {
            appNo: '999999999',
            bloodGroup: 'O+ve',
            dob: '01-Jan-2004',
            gender: 'Male',
            nationality: 'Indian',
            religion: 'N/A',
            community: 'N/A',
            caste: 'N/A',
            nativeLanguage: 'English',
            nativeState: 'Tamil Nadu',
            physicallyChallenged: 'No',
            mobile: '9876543210',
            email: 'demo@gmail.com',
            aadhar: '123412341234',
          },
          hostel: {
            appNo: '999999999',
            regNo: '22ABC1234',
            block: 'Demo Block (D)',
            room: '101',
            mess: 'Special Mess - Demo Caterer',
            bedType: '4-BED-AC',
          },
          proctor: {
            id: '123',
            name: 'Dr. John Doe',
            designation: 'Associate Professor',
            school: 'SCOPE',
            dept: 'Software Systems',
            mobile: '9988776655',
            email: 'john.doe@vit.ac.in',
            cabin: 'SJT 123',
            photoUrl: '',
          },
          currentAddress: {
            street: '123 Demo Street',
            area: 'Demo Area',
            city: 'Vellore',
            state: 'Tamil Nadu',
            country: 'India',
            pincode: '632014',
            phone: '',
          },
          permanentAddress: {
            street: '123 Demo Street',
            area: 'Demo Area',
            city: 'Vellore',
            state: 'Tamil Nadu',
            country: 'India',
            pincode: '632014',
            phone: '9876543210',
          },
          education: {
            school: 'Demo Public School',
            board: 'CBSE',
            medium: 'English',
            year: '2022',
            month: 'March',
            regNo: '1234567',
            degree: 'B.Tech',
            branch: 'CSE',
            qualification: 'High School',
            classObtained: 'First',
            breakInStudy: 'No',
            breakReason: '',
            address: {
              street: '',
              area: '',
              city: 'Vellore',
              state: 'Tamil Nadu',
              country: 'India',
              pincode: '632014',
              phone: '',
            },
          },
          family: {
            father: {
              name: 'Mr. Demo Father',
              designation: 'Engineer',
              organization: 'Demo Corp',
              qualification: 'B.E.',
              occupation: 'Private Service',
              income: '500000',
              mobile: '9999988888',
              email: 'father@demo.com',
              address: {
                street: '',
                area: '',
                city: 'Vellore',
                state: 'Tamil Nadu',
                country: 'India',
                pincode: '632014',
                phone: '',
              },
            },
            mother: {
              name: 'Mrs. Demo Mother',
              designation: 'Teacher',
              organization: 'Demo School',
              qualification: 'M.Sc.',
              occupation: 'Teaching',
              income: 'N/A',
              mobile: '8888899999',
              email: 'mother@demo.com',
              address: {
                street: '',
                area: '',
                city: 'Vellore',
                state: 'Tamil Nadu',
                country: 'India',
                pincode: '632014',
                phone: '',
              },
            },
            brothers: '1',
            sisters: '0',
            studyingInVit: '0',
            studiedInVit: '0',
            studyingDetails: '',
            studiedDetails: '',
            guardian: 'N/A',
            friendMobile: '9876501234',
          },
        });
        setLoading(false);
        return;
      }

      const authId =
        network.authorizedID || useDataStore.getState().user?.regNo;
      const userPrefix = authId && authId !== '...' ? `${authId}_` : '';
      const profileCacheKey = `${userPrefix}student_profile_parsed`;

      const cachedParsed = await getCachedData<StudentProfile>(profileCacheKey);
      if (cachedParsed?.basic?.name) {
        const photo = await hydrateStudentPhoto(authId, cachedParsed);
        setData({
          ...cachedParsed,
          basic: { ...cachedParsed.basic, photoUrl: photo },
        });
        setLoading(false);
      }

      try {
        const html = await network.fetchWithCache(
          'student_profile_data',
          async () =>
            await network.fetchFragment('studentsRecord/StudentProfileAllView'),
        );
        const parsedData: StudentProfile =
          typeof html === 'string' ? parseStudentProfile(html) : html;
        if (parsedData?.basic) {
          const storeUser = useDataStore.getState().user;
          if (
            !parsedData.basic.name &&
            storeUser?.name &&
            storeUser.name !== 'Student'
          ) {
            parsedData.basic.name = storeUser.name;
          }
          if (!parsedData.basic.regNo && (authId || storeUser?.regNo)) {
            parsedData.basic.regNo = authId || storeUser?.regNo || '';
          }
          parsedData.basic.photoUrl = await hydrateStudentPhoto(
            authId,
            parsedData,
          );

          setData(parsedData);
          persistProfile(authId, parsedData);

          hydrateProctorPhotoCached(network, parsedData)
            .then((withPhoto) => {
              if (withPhoto.proctor?.photoUrl === parsedData.proctor?.photoUrl)
                return;
              setData(withPhoto);
              persistProfile(authId, withPhoto);
            })
            .catch(() => {});
        }
      } catch (e) {
        console.error('Failed to load profile data:', e);
      } finally {
        setLoading(false);
      }
    };

    loadProfile();

    const handleRefresh = async () => {
      setLoading(true);
      const authId =
        network.authorizedID || useDataStore.getState().user?.regNo;
      try {
        const html = await network.fetchWithCache(
          'student_profile_data',
          async () =>
            await network.fetchFragment('studentsRecord/StudentProfileAllView'),
          true,
        );
        const parsedData: StudentProfile =
          typeof html === 'string' ? parseStudentProfile(html) : html;
        if (parsedData?.basic) {
          const storeUser = useDataStore.getState().user;
          if (
            !parsedData.basic.name &&
            storeUser?.name &&
            storeUser.name !== 'Student'
          ) {
            parsedData.basic.name = storeUser.name;
          }
          if (!parsedData.basic.regNo && (authId || storeUser?.regNo)) {
            parsedData.basic.regNo = authId || storeUser?.regNo || '';
          }
          parsedData.basic.photoUrl = await hydrateStudentPhoto(
            authId,
            parsedData,
          );

          setData(parsedData);
          persistProfile(authId, parsedData);

          hydrateProctorPhotoCached(network, parsedData)
            .then((withPhoto) => {
              if (withPhoto.proctor?.photoUrl === parsedData.proctor?.photoUrl)
                return;
              setData(withPhoto);
              persistProfile(authId, withPhoto);
            })
            .catch(() => {});
        }
      } catch (e) {
        console.error('Failed to refresh profile:', e);
      } finally {
        setLoading(false);
      }
    };
    const event = refreshEventFor('profile');
    window.addEventListener(event, handleRefresh);
    return () => window.removeEventListener(event, handleRefresh);
  }, [network]);

  if (loading) {
    return (
      <div className="h-full w-full overflow-y-auto bg-(--mtrl-sys-color-surface) px-5 pb-26 pt-4 custom-scrollbar">
        <div className="mx-auto grid w-full max-w-5xl animate-pulse grid-cols-1 items-start gap-6 lg:grid-cols-2">
          <div className="flex flex-col gap-5">
            <SkeletonSection title="Personal Details" rows={8} />
            <SkeletonSection title="Addresses" rows={2} />
          </div>
          <div className="flex flex-col gap-5">
            <SkeletonSection title="Academic Information" rows={4} />
            <SkeletonSection title="Campus Residence" rows={4} />
            <SkeletonSection title="Proctor Details" rows={3} />
          </div>
        </div>
      </div>
    );
  }

  if (!data) return null;

  // 1. Personal Details: identity rows first, matching ProfileScreen.kt.
  const personalItems: RowItem[] = [];
  if (isValid(data.basic.name)) {
    personalItems.push({
      label: 'Name',
      value: formatTitleCase(data.basic.name),
      copy: data.basic.name,
      trailingCopy: true,
      icon: 'person',
    });
  }
  if (isValid(data.personal.mobile)) {
    personalItems.push({
      label: 'Student Mobile',
      value: data.personal.mobile,
      copy: data.personal.mobile,
      trailingCopy: true,
      icon: 'call',
    });
  }
  const institutionalEmail = isValid(data.basic.email)
    ? data.basic.email
    : data.personal.email;
  if (isValid(institutionalEmail)) {
    personalItems.push({
      label: 'Institutional Email',
      value: institutionalEmail.toLowerCase(),
      copy: institutionalEmail,
      trailingCopy: true,
      icon: 'mail',
    });
  }
  if (isValid(data.basic.school)) {
    personalItems.push({
      label: 'Institution',
      value: data.basic.school,
      icon: 'school',
    });
  }
  if (isValid(data.personal.dob)) {
    personalItems.push({
      label: 'Date of Birth',
      value: formatShortDob(data.personal.dob),
      icon: 'calendar_month',
    });
  }
  if (isValid(data.personal.gender)) {
    personalItems.push({
      label: 'Gender',
      value: formatTitleCase(data.personal.gender),
      icon: 'person',
    });
  }
  if (isValid(data.personal.bloodGroup)) {
    personalItems.push({
      label: 'Blood Group',
      value: formatBloodGroup(data.personal.bloodGroup),
      icon: 'bloodtype',
    });
  }
  if (isValid(data.personal.nativeLanguage)) {
    personalItems.push({
      label: 'Native Language',
      value: formatTitleCase(data.personal.nativeLanguage),
      icon: 'translate_indic',
    });
  }
  if (isValid(data.personal.nativeState)) {
    personalItems.push({
      label: 'Native State',
      value: formatTitleCase(data.personal.nativeState),
      icon: 'location_on',
    });
  }
  if (isValid(data.personal.nationality)) {
    personalItems.push({
      label: 'Nationality',
      value: formatTitleCase(data.personal.nationality),
      icon: 'flag',
    });
  }
  const relComm = [
    isValid(data.personal.religion)
      ? formatTitleCase(data.personal.religion)
      : '',
    isValid(data.personal.community)
      ? data.personal.community.toUpperCase()
      : '',
  ]
    .filter(Boolean)
    .join(' / ');
  if (relComm) {
    personalItems.push({
      label: 'Religion / Community',
      value: relComm,
      icon: 'diversity_3',
    });
  }

  // 2. Academic Information: registration & application numbers first.
  const academicItems: RowItem[] = [];
  if (isValid(data.basic.regNo)) {
    academicItems.push({
      label: 'Registration Number',
      value: data.basic.regNo,
      copy: data.basic.regNo,
      trailingCopy: true,
      icon: 'confirmation_number',
    });
  }
  if (isValid(data.personal.appNo)) {
    academicItems.push({
      label: 'Application Number',
      value: data.personal.appNo,
      copy: data.personal.appNo,
      trailingCopy: true,
      icon: 'description',
    });
  }
  const program = isValid(data.education.degree)
    ? formatProgramDegree(data.education.degree)
    : isValid(data.basic.program)
      ? formatProgramDegree(data.basic.program)
      : '';
  if (isValid(program)) {
    academicItems.push({
      label: 'Degree',
      value: program,
      icon: 'school',
    });
  }
  if (isValid(data.education.branch)) {
    academicItems.push({
      label: 'Branch / Program',
      value: data.education.branch,
      icon: 'menu_book',
    });
  }

  // 3. Campus Residence
  const residenceItems: RowItem[] = [];
  const hasHostel = Boolean(data.hostel);
  residenceItems.push({
    label: 'Residence',
    value: hasHostel ? 'Hosteller' : 'Day Scholar',
    subtitle: hasHostel ? 'On-Campus Hostel' : 'Off-Campus Student',
    icon: hasHostel ? 'apartment' : 'directions_bus',
  });
  if (data.hostel) {
    const block = formatHostelBlock(data.hostel.block);
    const blockLeading = formatBlockLeading(data.hostel.block);
    const room = formatRoomNumber(data.hostel.room);
    const bed = formatBedType(data.hostel.bedType);
    const mess = formatMessDetails(data.hostel.mess);
    if (isValid(block.displayName)) {
      residenceItems.push({
        label: 'Hostel Block',
        value: block.displayName,
        leadingText: blockLeading.letter,
        leadingSubtext: blockLeading.isAnnex ? 'ANX' : undefined,
        icon:
          !blockLeading.letter && !blockLeading.isAnnex
            ? 'apartment'
            : undefined,
      });
    }
    if (isValid(room)) {
      residenceItems.push({
        label: 'Room Number',
        value: room,
        icon: 'meeting_room',
      });
    }
    if (isValid(bed)) {
      residenceItems.push({
        label: 'Bed Type',
        value: bed,
        icon: 'king_bed',
      });
    }
    if (isValid(mess.messType)) {
      residenceItems.push({
        label: 'Mess Facility',
        value: mess.messType,
        subtitle: mess.caterer,
        icon: 'restaurant',
      });
    }
  }

  // 4. Proctor Details
  const proctorContacts: RowItem[] = [];
  if (isValid(data.proctor.mobile)) {
    proctorContacts.push({
      label: 'Proctor Mobile',
      value: data.proctor.mobile,
      copy: data.proctor.mobile,
      icon: 'call',
    });
  }
  if (isValid(data.proctor.email)) {
    proctorContacts.push({
      label: 'Proctor Email',
      value: data.proctor.email.toLowerCase(),
      copy: data.proctor.email,
      icon: 'mail',
    });
  }
  if (isValid(data.proctor.cabin)) {
    proctorContacts.push({
      label: 'Proctor Cabin',
      value: data.proctor.cabin,
      icon: 'meeting_room',
    });
  }

  // 5. Family Details
  const familyItems: RowItem[] = [];
  const parentSubtitle = (parent: StudentProfile['family']['father']) =>
    [
      [
        isValid(parent.designation) ? formatTitleCase(parent.designation) : '',
        isValid(parent.organization)
          ? formatTitleCase(parent.organization)
          : '',
      ]
        .filter(Boolean)
        .join(' at '),
      [
        isValid(parent.qualification) ? parent.qualification : '',
        isValid(parent.occupation) ? formatTitleCase(parent.occupation) : '',
      ]
        .filter(Boolean)
        .join(' / '),
    ]
      .filter(Boolean)
      .join('\n') || undefined;

  if (isValid(data.family.father.name)) {
    familyItems.push({
      label: 'Father',
      value: formatTitleCase(data.family.father.name),
      subtitle: parentSubtitle(data.family.father),
      icon: 'person',
    });
    if (isValid(data.family.father.mobile)) {
      familyItems.push({
        label: 'Father Mobile',
        value: data.family.father.mobile,
        copy: data.family.father.mobile,
        icon: 'call',
      });
    }
    if (isValid(data.family.father.email)) {
      familyItems.push({
        label: 'Father Email',
        value: data.family.father.email.toLowerCase(),
        copy: data.family.father.email,
        icon: 'mail',
      });
    }
  }
  if (isValid(data.family.mother.name)) {
    familyItems.push({
      label: 'Mother',
      value: formatTitleCase(data.family.mother.name),
      subtitle: parentSubtitle(data.family.mother),
      icon: 'person',
    });
    if (isValid(data.family.mother.mobile)) {
      familyItems.push({
        label: 'Mother Mobile',
        value: data.family.mother.mobile,
        copy: data.family.mother.mobile,
        icon: 'call',
      });
    }
    if (isValid(data.family.mother.email)) {
      familyItems.push({
        label: 'Mother Email',
        value: data.family.mother.email.toLowerCase(),
        copy: data.family.mother.email,
        icon: 'mail',
      });
    }
  }
  const guardian = data.family.guardian;
  const redundantGuardian =
    !isValid(guardian) ||
    ['PARENT', 'FATHER', 'MOTHER'].includes(guardian.trim().toUpperCase()) ||
    (isValid(data.family.father.name) &&
      guardian.trim().toLowerCase() ===
        data.family.father.name.trim().toLowerCase());
  if (!redundantGuardian && isValid(guardian)) {
    familyItems.push({
      label: 'Local Guardian',
      value: formatTitleCase(guardian),
      icon: 'person',
    });
  }
  const siblingsText = formatSiblings(
    data.family.brothers,
    data.family.sisters,
  );
  if (
    siblingsText &&
    (isValid(data.family.brothers) || isValid(data.family.sisters))
  ) {
    familyItems.push({
      label: 'Siblings',
      value: siblingsText,
      icon: 'groups',
    });
  }
  const famIncome = [data.family.father.income, data.family.mother.income].find(
    isValid,
  );
  if (famIncome) {
    familyItems.push({
      label: 'Annual Income',
      value: formatIncome(famIncome),
      icon: 'payments',
    });
  }
  if (isValid(data.family.friendMobile)) {
    familyItems.push({
      label: 'Emergency / Friend Mobile',
      value: data.family.friendMobile,
      copy: data.family.friendMobile,
      icon: 'call',
    });
  }

  // 6. Addresses
  const buildAddress = (
    title: string,
    address: StudentProfile['currentAddress'],
  ) => {
    const areaCity = [address.area, address.city].filter(isValid).join(', ');
    const stateCountry = [address.state, address.country]
      .filter(isValid)
      .join(', ');
    const statePin = [stateCountry, address.pincode]
      .filter(isValid)
      .join(' - ');
    const lines = [address.street, areaCity, statePin].filter(isValid);
    return lines.length > 0 ? { title, lines, phone: address.phone } : null;
  };
  const addressItems = [
    buildAddress('Current Address', data.currentAddress),
    buildAddress('Permanent Address', data.permanentAddress),
  ].filter((item): item is NonNullable<typeof item> => item !== null);

  // 7. Education History
  const educationItems: RowItem[] = [];
  if (isValid(data.education.school)) {
    const boardMed = [
      isValid(data.education.board)
        ? `Board: ${formatTitleCase(data.education.board)}`
        : '',
      isValid(data.education.medium)
        ? `Medium: ${formatTitleCase(data.education.medium)}`
        : '',
    ]
      .filter(Boolean)
      .join(' / ');
    const year = [
      isValid(data.education.month)
        ? formatTitleCase(data.education.month)
        : '',
      isValid(data.education.year) ? data.education.year : '',
    ]
      .filter(Boolean)
      .join(' ');
    const yrReg = [
      year ? `Passing: ${year}` : '',
      isValid(data.education.regNo) ? `Roll No: ${data.education.regNo}` : '',
    ]
      .filter(Boolean)
      .join(' / ');
    educationItems.push({
      label: isValid(data.education.qualification)
        ? formatTitleCase(data.education.qualification)
        : 'Previous Education',
      value: formatTitleCase(data.education.school),
      subtitle: [boardMed, yrReg].filter(Boolean).join('\n') || undefined,
      icon: 'school',
    });
  }

  const hasProctor =
    isValid(data.proctor.name) ||
    isValid(data.proctor.mobile) ||
    isValid(data.proctor.email);

  return (
    <div className="h-full w-full overflow-y-auto bg-(--mtrl-sys-color-surface) px-5 pb-26 pt-4 custom-scrollbar lg:pr-14">
      <div className="mx-auto grid w-full max-w-5xl grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-5">
          {personalItems.length > 0 && (
            <Section title="Personal Details">
              <ListRows items={personalItems} />
            </Section>
          )}
          {addressItems.length > 0 && (
            <Section title="Addresses">
              {addressItems.map((item, index) => (
                <AddressRow
                  key={item.title}
                  {...item}
                  icon={
                    item.title.toLowerCase().includes('permanent')
                      ? 'home'
                      : 'location_on'
                  }
                  shape={groupedShape(index, addressItems.length)}
                />
              ))}
            </Section>
          )}
          {educationItems.length > 0 && (
            <Section title="Education History">
              <ListRows items={educationItems} />
            </Section>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          {academicItems.length > 0 && (
            <Section title="Academic Information">
              <ListRows items={academicItems} />
            </Section>
          )}
          {residenceItems.length > 0 && (
            <Section title="Campus Residence">
              <ListRows items={residenceItems} />
            </Section>
          )}
          {hasProctor && (
            <Section title="Proctor Details">
              <ProctorCard
                data={data.proctor}
                shape={groupedShape(0, 1 + proctorContacts.length)}
              />
              {proctorContacts.map((item, index) => (
                <DetailRow
                  key={item.label}
                  {...item}
                  shape={groupedShape(index + 1, 1 + proctorContacts.length)}
                />
              ))}
            </Section>
          )}
          {familyItems.length > 0 && (
            <Section title="Family Details">
              <ListRows items={familyItems} />
            </Section>
          )}
        </div>
      </div>
    </div>
  );
};
