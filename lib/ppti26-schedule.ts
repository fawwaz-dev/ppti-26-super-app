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
  courseCode: string | null
  courseName: string
  displayTitle: string
  sessionCategory: SessionCategory
  sksTheory: number
  sksPractice: number
  dayOfWeek: 1 | 2 | 3 | 4 | 5 | null // 1 = Senin .. 5 = Jumat
  dayName: 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Mandiri'
  shift: string | null
  shiftOrder: number
  lecturers: Ppti26Lecturer[]
}

/**
 * Data resmi Alokasi Dosen & Jadwal Perkuliahan khusus PPTI BCA Batch 26
 * Semester 2 / Cawu 2 — Periode: Mulai 14 Desember 2026 s/d 2027
 */
export const PPTI26_PERIOD_LABEL = '14 Desember 2026 s/d 2027'
export const PPTI26_SEMESTER_LABEL = 'Semester 2 (Cawu 2)'
export const PPTI26_START_DATE = '2026-12-14'

export const PPTI26_SCHEDULE: Ppti26ScheduleSession[] = [
  // SENIN
  {
    id: 'ppti26-acc-bca',
    cawu: 2,
    periodLabel: PPTI26_PERIOD_LABEL,
    startDate: PPTI26_START_DATE,
    courseCode: null,
    courseName: 'Accounting BCA',
    displayTitle: 'Accounting BCA',
    sessionCategory: 'Teori',
    sksTheory: 4,
    sksPractice: 0,
    dayOfWeek: 1,
    dayName: 'Senin',
    shift: '1-2',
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
    courseCode: 'MATH6183001',
    courseName: 'Scientific Computing',
    displayTitle: 'Lab. Scientific Computing',
    sessionCategory: 'Praktikum Lab',
    sksTheory: 0,
    sksPractice: 1,
    dayOfWeek: 1,
    dayName: 'Senin',
    shift: '3',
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
    courseCode: 'COMP6820001',
    courseName: 'Object Oriented Programming',
    displayTitle: 'Object Oriented Programming',
    sessionCategory: 'Teori',
    sksTheory: 2,
    sksPractice: 0,
    dayOfWeek: 2,
    dayName: 'Selasa',
    shift: '1',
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
    courseCode: 'COMP6048001',
    courseName: 'Data Structures',
    displayTitle: 'Lab. Data Structures',
    sessionCategory: 'Praktikum Lab',
    sksTheory: 0,
    sksPractice: 2,
    dayOfWeek: 2,
    dayName: 'Selasa',
    shift: '2',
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
    courseCode: 'COMP6048001',
    courseName: 'Data Structures',
    displayTitle: 'Data Structures',
    sessionCategory: 'Teori',
    sksTheory: 4,
    sksPractice: 0,
    dayOfWeek: 3,
    dayName: 'Rabu',
    shift: '1-2',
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
    courseCode: 'COMP6048001',
    courseName: 'Data Structures',
    displayTitle: 'Tut. Data Structures',
    sessionCategory: 'Tutorial',
    sksTheory: 0,
    sksPractice: 0,
    dayOfWeek: 3,
    dayName: 'Rabu',
    shift: '3',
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
    courseCode: 'CHAR6013001',
    courseName: 'Character Building: Pancasila',
    displayTitle: 'Character Building: Pancasila',
    sessionCategory: 'Teori',
    sksTheory: 2,
    sksPractice: 0,
    dayOfWeek: 4,
    dayName: 'Kamis',
    shift: '1',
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
    courseCode: 'COMP6800001',
    courseName: 'Human and Computer Interaction',
    displayTitle: 'Human and Computer Interaction',
    sessionCategory: 'Teori',
    sksTheory: 2,
    sksPractice: 0,
    dayOfWeek: 4,
    dayName: 'Kamis',
    shift: '3',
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
    courseCode: 'MATH6031001',
    courseName: 'Calculus',
    displayTitle: 'Calculus',
    sessionCategory: 'Teori',
    sksTheory: 4,
    sksPractice: 0,
    dayOfWeek: 5,
    dayName: 'Jumat',
    shift: '1-2',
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
    courseCode: 'MATH6183001',
    courseName: 'Scientific Computing',
    displayTitle: 'Scientific Computing',
    sessionCategory: 'Teori',
    sksTheory: 2,
    sksPractice: 0,
    dayOfWeek: 5,
    dayName: 'Jumat',
    shift: '3',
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
    courseCode: 'COMP6800001',
    courseName: 'Human and Computer Interaction',
    displayTitle: 'Lab. Human and Computer Interaction',
    sessionCategory: 'Praktikum Lab',
    sksTheory: 0,
    sksPractice: 1,
    dayOfWeek: 5,
    dayName: 'Jumat',
    shift: '4',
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
    courseCode: null,
    courseName: 'Beelingua',
    displayTitle: 'Beelingua',
    sessionCategory: 'Mandiri',
    sksTheory: 0,
    sksPractice: 0,
    dayOfWeek: null,
    dayName: 'Mandiri',
    shift: null,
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

/**
 * Mengembalikan sesi kuliah rutin PPTI 26 pada tanggal YYYY-MM-DD tertentu
 * (aktif mulai 14 Desember 2026, Senin - Jumat).
 */
export function getPpti26SessionsForDate(
  dateKey: string
): Ppti26ScheduleSession[] {
  if (dateKey < PPTI26_START_DATE) return []
  const [y, m, d] = dateKey.split('-').map(Number)
  if (!y || !m || !d) return []

  const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay() // 0 = Minggu, 1 = Senin .. 5 = Jumat, 6 = Sabtu
  if (utcDay < 1 || utcDay > 5) return []

  return PPTI26_SCHEDULE.filter((s) => s.dayOfWeek === utcDay).sort(
    (a, b) => a.shiftOrder - b.shiftOrder
  )
}
