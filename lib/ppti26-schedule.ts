import type { AcademicEvent } from './types'

export type SessionCategory = 'Teori' | 'Tutorial' | 'Praktikum Lab' | 'Mandiri'

export interface Ppti26Lecturer {
  code: string | null
  binusianId: string | null
  name: string
  role: 'Dosen' | 'Asisten Lab'
}

export interface Ppti26ScheduleSession {
  id: string
  cawu: number
  periodLabel: string
  startDate: string // YYYY-MM-DD
  endDate: string // YYYY-MM-DD
  courseCode: string | null
  courseName: string
  displayTitle: string
  sessionCategory: SessionCategory
  sksTheory: number
  sksPractice: number
  dayOfWeek: 1 | 2 | 3 | 4 | 5 | null // 1 = Senin .. 5 = Jumat
  dayName: 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Mandiri'
  shift: string | null
  timeRange: string | null
  shiftOrder: number
  lecturers: Ppti26Lecturer[]
}

/**
 * Jam Resmi Shift Perkuliahan PPTI BCA (Kalender Akademik Semester 2 / Cawu 2)
 */
export const PPTI26_SHIFT_TIMES: {
  shift: string
  time: string
}[] = [
  { shift: 'Shift 1', time: '08:00 – 09:30' },
  { shift: 'Shift 2', time: '10:00 – 11:30' },
  { shift: 'Shift 3', time: '13:00 – 14:30' },
  { shift: 'Shift 4', time: '15:00 – 16:30' },
]

export function getShiftTimeLabel(shift: string | null | undefined): string | null {
  if (!shift) return null
  const clean = shift.trim()
  if (clean === '1') return '08:00 – 09:30'
  if (clean === '2') return '10:00 – 11:30'
  if (clean === '3') return '13:00 – 14:30'
  if (clean === '4') return '15:00 – 16:30'
  if (clean === '1-2') return '08:00 – 11:30'
  if (clean === '2-3') return '10:00 – 14:30'
  if (clean === '3-4') return '13:00 – 16:30'
  return null
}

/**
 * Data resmi Alokasi Dosen & Kalender Akademik khusus PPTI BCA Batch 26
 * Semester 2 / Cawu 2 — Periode: 14 Desember 2026 s/d 30 Mei 2027
 */
export const PPTI26_PERIOD_LABEL = '14 Desember 2026 – 30 Mei 2027'
export const PPTI26_SEMESTER_LABEL = 'Semester 2 (Cawu 2)'
export const PPTI26_START_DATE = '2026-12-14'
export const PPTI26_END_DATE = '2027-05-30'

/**
 * Milestone & Hari Libur Resmi dari Kalender Akademik PPTI BCA Semester 2
 */
export const PPTI26_BUILTIN_ACADEMIC_EVENTS: AcademicEvent[] = [
  {
    id: 'builtin-start-cawu2',
    cawu: 2,
    title: 'Awal Perkuliahan Semester 2 (Cawu 2) — PPTI BCA Batch 26',
    event_type: 'milestone',
    start_date: '2026-12-14',
    end_date: '2026-12-14',
    shift: null,
    course_name: null,
    lecturer_name: null,
    notes: 'Mulai jadwal kuliah efektif periode 14 Desember 2026 – 30 Mei 2027.',
    created_by: null,
    created_at: '2026-12-01T00:00:00Z',
  },
  {
    id: 'builtin-libur-nataru',
    cawu: 2,
    title: 'Libur Natal & Tahun Baru',
    event_type: 'libur',
    start_date: '2026-12-21',
    end_date: '2027-01-03',
    shift: null,
    course_name: null,
    lecturer_name: null,
    notes: 'Libur resmi Kalender Akademik PPTI BCA (21 Desember 2026 – 3 Januari 2027).',
    created_by: null,
    created_at: '2026-12-01T00:00:00Z',
  },
  {
    id: 'builtin-libur-isra-miraj',
    cawu: 2,
    title: "Libur Isra' Mi'raj Nabi Muhammad SAW",
    event_type: 'libur',
    start_date: '2027-01-05',
    end_date: '2027-01-05',
    shift: null,
    course_name: null,
    lecturer_name: null,
    notes: 'Tanggal merah / libur resmi Kalender Akademik PPTI BCA (5 Januari 2027).',
    created_by: null,
    created_at: '2026-12-01T00:00:00Z',
  },
]

export const PPTI26_SCHEDULE: Ppti26ScheduleSession[] = [
  // SENIN
  {
    id: 'ppti26-acc-bca',
    cawu: 2,
    periodLabel: PPTI26_PERIOD_LABEL,
    startDate: PPTI26_START_DATE,
    endDate: PPTI26_END_DATE,
    courseCode: null,
    courseName: 'Accounting BCA',
    displayTitle: 'Accounting BCA',
    sessionCategory: 'Teori',
    sksTheory: 4,
    sksPractice: 0,
    dayOfWeek: 1,
    dayName: 'Senin',
    shift: '1-2',
    timeRange: '08:00 – 11:30',
    shiftOrder: 1,
    lecturers: [
      {
        code: null,
        binusianId: null,
        name: 'Pak Winata',
        role: 'Dosen',
      },
    ],
  },
  {
    id: 'ppti26-scicomp-lab',
    cawu: 2,
    periodLabel: PPTI26_PERIOD_LABEL,
    startDate: PPTI26_START_DATE,
    endDate: PPTI26_END_DATE,
    courseCode: 'MATH6183001',
    courseName: 'Scientific Computing',
    displayTitle: 'Lab. Scientific Computing',
    sessionCategory: 'Praktikum Lab',
    sksTheory: 0,
    sksPractice: 1,
    dayOfWeek: 1,
    dayName: 'Senin',
    shift: '3',
    timeRange: '13:00 – 14:30',
    shiftOrder: 3,
    lecturers: [
      {
        code: 'JO22-2',
        binusianId: 'BN123728730',
        name: 'Jevon Danaristo, S.Kom.',
        role: 'Asisten Lab',
      },
      {
        code: 'GJ25-2',
        binusianId: 'BN125278566',
        name: 'Gavin Justine',
        role: 'Asisten Lab',
      },
    ],
  },

  // SELASA
  {
    id: 'ppti26-oop',
    cawu: 2,
    periodLabel: PPTI26_PERIOD_LABEL,
    startDate: PPTI26_START_DATE,
    endDate: PPTI26_END_DATE,
    courseCode: 'COMP6820001',
    courseName: 'Object Oriented Programming',
    displayTitle: 'Object Oriented Programming',
    sessionCategory: 'Teori',
    sksTheory: 2,
    sksPractice: 0,
    dayOfWeek: 2,
    dayName: 'Selasa',
    shift: '1',
    timeRange: '08:00 – 09:30',
    shiftOrder: 1,
    lecturers: [
      {
        code: 'D6954',
        binusianId: 'BN001183111',
        name: 'Christopher Limawan, S.Kom., M.Kom., CCEP, CAP',
        role: 'Dosen',
      },
    ],
  },
  {
    id: 'ppti26-ds-lab',
    cawu: 2,
    periodLabel: PPTI26_PERIOD_LABEL,
    startDate: PPTI26_START_DATE,
    endDate: PPTI26_END_DATE,
    courseCode: 'COMP6048001',
    courseName: 'Data Structures',
    displayTitle: 'Lab. Data Structures',
    sessionCategory: 'Praktikum Lab',
    sksTheory: 0,
    sksPractice: 2,
    dayOfWeek: 2,
    dayName: 'Selasa',
    shift: '2',
    timeRange: '10:00 – 11:30',
    shiftOrder: 2,
    lecturers: [
      {
        code: 'IO23-1',
        binusianId: 'BN124747983',
        name: 'Rico Aurelio Gunadi Sastra, S.Kom.',
        role: 'Asisten Lab',
      },
      {
        code: 'RL25-1',
        binusianId: 'BN124975336',
        name: 'Marcell Sutiono',
        role: 'Asisten Lab',
      },
    ],
  },

  // RABU
  {
    id: 'ppti26-ds-teori',
    cawu: 2,
    periodLabel: PPTI26_PERIOD_LABEL,
    startDate: PPTI26_START_DATE,
    endDate: PPTI26_END_DATE,
    courseCode: 'COMP6048001',
    courseName: 'Data Structures',
    displayTitle: 'Data Structures',
    sessionCategory: 'Teori',
    sksTheory: 4,
    sksPractice: 0,
    dayOfWeek: 3,
    dayName: 'Rabu',
    shift: '1-2',
    timeRange: '08:00 – 11:30',
    shiftOrder: 1,
    lecturers: [
      {
        code: 'D6845',
        binusianId: 'BN000990182',
        name: 'Nicholaus Hendrik Jeremy, S.Kom., M.Kom.',
        role: 'Dosen',
      },
    ],
  },
  {
    id: 'ppti26-ds-tut',
    cawu: 2,
    periodLabel: PPTI26_PERIOD_LABEL,
    startDate: PPTI26_START_DATE,
    endDate: PPTI26_END_DATE,
    courseCode: 'COMP6048001',
    courseName: 'Data Structures',
    displayTitle: 'Tut. Data Structures',
    sessionCategory: 'Tutorial',
    sksTheory: 0,
    sksPractice: 0,
    dayOfWeek: 3,
    dayName: 'Rabu',
    shift: '3',
    timeRange: '13:00 – 14:30',
    shiftOrder: 3,
    lecturers: [
      {
        code: 'D6845',
        binusianId: 'BN000990182',
        name: 'Nicholaus Hendrik Jeremy, S.Kom., M.Kom.',
        role: 'Dosen',
      },
    ],
  },

  // KAMIS
  {
    id: 'ppti26-cb-pancasila',
    cawu: 2,
    periodLabel: PPTI26_PERIOD_LABEL,
    startDate: PPTI26_START_DATE,
    endDate: PPTI26_END_DATE,
    courseCode: 'CHAR6013001',
    courseName: 'Character Building: Pancasila',
    displayTitle: 'Character Building: Pancasila',
    sessionCategory: 'Teori',
    sksTheory: 2,
    sksPractice: 0,
    dayOfWeek: 4,
    dayName: 'Kamis',
    shift: '1',
    timeRange: '08:00 – 09:30',
    shiftOrder: 1,
    lecturers: [
      {
        code: 'D3094',
        binusianId: '0660003122',
        name: 'Dr. Yustinus Suhardi Ruman, S.Fil., M.Si.',
        role: 'Dosen',
      },
    ],
  },
  {
    id: 'ppti26-hci-teori',
    cawu: 2,
    periodLabel: PPTI26_PERIOD_LABEL,
    startDate: PPTI26_START_DATE,
    endDate: PPTI26_END_DATE,
    courseCode: 'COMP6800001',
    courseName: 'Human and Computer Interaction',
    displayTitle: 'Human and Computer Interaction',
    sessionCategory: 'Teori',
    sksTheory: 2,
    sksPractice: 0,
    dayOfWeek: 4,
    dayName: 'Kamis',
    shift: '3',
    timeRange: '13:00 – 14:30',
    shiftOrder: 3,
    lecturers: [
      {
        code: 'D6426',
        binusianId: 'BN123817300',
        name: 'Kenny Jingga, S.Kom., M.T.',
        role: 'Dosen',
      },
    ],
  },

  // JUMAT
  {
    id: 'ppti26-calculus',
    cawu: 2,
    periodLabel: PPTI26_PERIOD_LABEL,
    startDate: PPTI26_START_DATE,
    endDate: PPTI26_END_DATE,
    courseCode: 'MATH6031001',
    courseName: 'Calculus',
    displayTitle: 'Calculus',
    sessionCategory: 'Teori',
    sksTheory: 4,
    sksPractice: 0,
    dayOfWeek: 5,
    dayName: 'Jumat',
    shift: '1-2',
    timeRange: '08:00 – 11:30',
    shiftOrder: 1,
    lecturers: [
      {
        code: 'D1492',
        binusianId: '0360014054',
        name: 'Dwi Listriana K, S.Si., MMSI, CBDMP, PSM I',
        role: 'Dosen',
      },
    ],
  },
  {
    id: 'ppti26-scicomp-teori',
    cawu: 2,
    periodLabel: PPTI26_PERIOD_LABEL,
    startDate: PPTI26_START_DATE,
    endDate: PPTI26_END_DATE,
    courseCode: 'MATH6183001',
    courseName: 'Scientific Computing',
    displayTitle: 'Scientific Computing',
    sessionCategory: 'Teori',
    sksTheory: 2,
    sksPractice: 0,
    dayOfWeek: 5,
    dayName: 'Jumat',
    shift: '3',
    timeRange: '13:00 – 14:30',
    shiftOrder: 3,
    lecturers: [
      {
        code: 'D7183',
        binusianId: 'BN138076144',
        name: 'Dr. Faisal Susanto, S.Mat., M.Si',
        role: 'Dosen',
      },
    ],
  },
  {
    id: 'ppti26-hci-lab',
    cawu: 2,
    periodLabel: PPTI26_PERIOD_LABEL,
    startDate: PPTI26_START_DATE,
    endDate: PPTI26_END_DATE,
    courseCode: 'COMP6800001',
    courseName: 'Human and Computer Interaction',
    displayTitle: 'Lab. Human and Computer Interaction',
    sessionCategory: 'Praktikum Lab',
    sksTheory: 0,
    sksPractice: 1,
    dayOfWeek: 5,
    dayName: 'Jumat',
    shift: '4',
    timeRange: '15:00 – 16:30',
    shiftOrder: 4,
    lecturers: [
      {
        code: 'LH19-2',
        binusianId: 'BN001494161',
        name: 'Louis Choules, S.Kom.',
        role: 'Asisten Lab',
      },
      {
        code: 'WW24-2',
        binusianId: 'BN125121054',
        name: 'Willsen Wiratan',
        role: 'Asisten Lab',
      },
    ],
  },

  // MANDIRI / ASYNCHRONOUS
  {
    id: 'ppti26-beelingua',
    cawu: 2,
    periodLabel: PPTI26_PERIOD_LABEL,
    startDate: PPTI26_START_DATE,
    endDate: PPTI26_END_DATE,
    courseCode: null,
    courseName: 'Beelingua',
    displayTitle: 'Beelingua',
    sessionCategory: 'Mandiri',
    sksTheory: 0,
    sksPractice: 0,
    dayOfWeek: null,
    dayName: 'Mandiri',
    shift: null,
    timeRange: 'Mandiri (Self-Paced)',
    shiftOrder: 99,
    lecturers: [],
  },
]

export const PPTI26_OFFICIAL_SUBJECTS: string[] = [
  'Accounting BCA',
  'Calculus',
  'Character Building: Pancasila',
  'Data Structures',
  'Human and Computer Interaction',
  'Object Oriented Programming',
  'Scientific Computing',
  'Beelingua',
]

export function isBuiltinPpti26Holiday(
  dateKey: string,
  extraEvents: AcademicEvent[] = []
): AcademicEvent | null {
  const all = [...PPTI26_BUILTIN_ACADEMIC_EVENTS, ...extraEvents]
  return (
    all.find(
      (ev) =>
        ev.event_type === 'libur' &&
        dateKey >= ev.start_date &&
        dateKey <= ev.end_date
    ) ?? null
  )
}

/**
 * Mengembalikan sesi kuliah rutin PPTI 26 pada tanggal YYYY-MM-DD tertentu
 * (aktif 14 Desember 2026 – 30 Mei 2027, Senin - Jumat, kecuali hari libur resmi).
 */
export function getPpti26SessionsForDate(
  dateKey: string,
  extraEvents: AcademicEvent[] = []
): Ppti26ScheduleSession[] {
  if (dateKey < PPTI26_START_DATE || dateKey > PPTI26_END_DATE) return []
  if (isBuiltinPpti26Holiday(dateKey, extraEvents)) return []

  const [y, m, d] = dateKey.split('-').map(Number)
  if (!y || !m || !d) return []

  const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  if (utcDay < 1 || utcDay > 5) return []

  return PPTI26_SCHEDULE.filter((s) => s.dayOfWeek === utcDay).sort(
    (a, b) => a.shiftOrder - b.shiftOrder
  )
}
