export const V_SEM_CIE2_VERSION = 'v-sem-cie2-2026-12-17';
export const V_SEM_SEE_VERSION = 'see-draft-2026-12-15';
export const V_SEM_LAB_VERSION = 'v-sem-lab-2026-12-28';
export const ONE_CREDIT_CIE2_VERSION = 'cie2-1credit-2026-12-17';

export const ONE_CREDIT_CIE2_LAB_ROOMS = {
  'Computer Science and Engineering': '310, 311, 312, 313, 314, 326, 508, 509, 510, 513, G05, A1, A2 (20 Each)',
  'Computer Science and Design': '310, 311, 312, 313, 314, 326, 508, 509, 510, 513, G05, A1, A2 (20 Each)',
  'Artificial Intelligence and Machine Learning': '310, 311, 312, 313, 314, 326, 508, 509, 510, 513, G05, A1, A2 (20 Each)',
  'Information Science and Engineering': '410, 411, 412, 413, 511, 512 (20 Each)',
  'Electronics and Communication Engineering': '214, 215, 325 (20 Each)',
  'Mechanical Engineering': 'G06 (40)',
  'Civil Engineering': 'CAD Lab 207 (20)',
  'All Departments': 'CSE: 310-314,326,508-513,G05,A1,A2 | ISE: 410-413,511,512 | ECE: 214,215,325 | ME: G06 | CIV: CAD Lab 207 | CoE: A11-A15 | MCA: 523,524'
};

export const CODE_ALIASES = {
  BAICB501: 'BAINB501',
  BSTQAB515A: 'BSTQB515A',
  BACNSB502: 'BACNF502',
  BCOVB515A: 'BCOVF515A',
  BIAEB503: 'BIAEG503',
  BAIMB501: 'BAIMI501'
};

// Official V Sem CIE-II Circular (Dec 21–24, 2026) — all branches
export const V_SEM_CIE2_ALL_SUBJECTS = [
  {
    code: 'BEFMK506',
    name: 'Economics and Financial Management',
    examDate: '2026-12-21',
    startTime: '10:00 AM',
    endTime: '11:00 AM',
    isOneCredit: true,
    labRoomsByDept: ONE_CREDIT_CIE2_LAB_ROOMS
  },
  { code: 'BDRSA501', name: 'Design of Reinforced Concrete Structures', examDate: '2026-12-21', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BVLDC501', name: 'VLSI Design', examDate: '2026-12-21', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BDBME501', name: 'Data Base Management System', examDate: '2026-12-21', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BICMG501', name: 'Intelligent Computing - Artificial Intelligence and Machine Learning', examDate: '2026-12-21', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BMLGH501', name: 'Machine Learning', examDate: '2026-12-21', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BAINB501', name: 'Artificial Intelligence Concepts and Practice', examDate: '2026-12-21', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BAIMI501', name: 'Artificial Intelligence and Machine Learning', examDate: '2026-12-21', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BDMED501', name: 'Design of Machine Elements', examDate: '2026-12-21', startTime: '02:00 PM', endTime: '04:00 PM' },

  { code: 'BGTEA502', name: 'Geotechnical Engineering', examDate: '2026-12-22', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BDSPC502', name: 'Digital Signal Processing', examDate: '2026-12-22', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BOWJE502', name: 'Oops with Java', examDate: '2026-12-22', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BDCNI502', name: 'Data Communication & Networking', examDate: '2026-12-22', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BACNF502', name: 'AI for Computer Networks', examDate: '2026-12-22', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BCNSB502', name: 'Computer Networks and Security', examDate: '2026-12-22', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BKOMD502', name: 'Kinematics and Dynamics of Machines', examDate: '2026-12-22', startTime: '02:00 PM', endTime: '04:00 PM' },

  { code: 'BIEHA503', name: 'Irrigation Engineering and Hydraulic Structures', examDate: '2026-12-23', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BDIPC503', name: 'Digital Image Processing', examDate: '2026-12-23', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BCCTE503', name: 'Communication & Coding Techniques', examDate: '2026-12-23', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BTOCI503', name: 'Theory of Computation', examDate: '2026-12-23', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BIDAB503', name: 'Intelligent Data Analytics', examDate: '2026-12-23', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BIAEG503', name: 'IOT System Architecture and Embedded Computing', examDate: '2026-12-23', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BDTID503', name: 'Digital Twin and Engineering Innovation', examDate: '2026-12-23', startTime: '02:00 PM', endTime: '04:00 PM' },

  { code: 'BBFEK506', name: 'Biology for Engineers', examDate: '2026-12-24', startTime: '10:00 AM', endTime: '12:00 PM' },
  { code: 'BSWMA515C', name: 'Solid Waste Management', examDate: '2026-12-24', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BPEVC515A', name: 'Power Electronics & EV Technology', examDate: '2026-12-24', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BIOTC515B', name: 'Industrial IoT', examDate: '2026-12-24', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BSYVC515D', name: 'System Verilog', examDate: '2026-12-24', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BBDAE515C', name: 'Big Data Analytics', examDate: '2026-12-24', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BDMWI515A', name: 'Data Mining and Data Warehousing', examDate: '2026-12-24', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BCSOI515C', name: 'Cyber Security Operation', examDate: '2026-12-24', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BPEGI515D', name: 'Prompt Engineering', examDate: '2026-12-24', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BDEMH515A', name: 'Data Engineering & MLOps', examDate: '2026-12-24', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BDSPH515C', name: 'Data Security & Privacy', examDate: '2026-12-24', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BCOVB515A', name: 'Computer Vision', examDate: '2026-12-24', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BIDAB515', name: 'Intelligent Data Analytics', examDate: '2026-12-24', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BSTQB515A', name: 'Software Testing and Quality Assurance', examDate: '2026-12-24', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BEHVD515C', name: 'Electric and Hybrid Vehicles', examDate: '2026-12-24', startTime: '02:00 PM', endTime: '04:00 PM' }
];

export const EXTRA_SUBJECT_NAMES = {
  BPAEK559: 'Ability Enhancement / Environmental Studies',
  BIITC515B: 'Industrial IoT',
  BCOVF515A: 'Computer Vision',
  BAINF501: 'Artificial Intelligence Concepts and Practice',
  BCNSG502: 'Computer Networks and Security',
  BDCNH502: 'Data Communication & Networking',
  BIDAF503: 'Intelligent Data Analytics',
  BTOCH503: 'Theory of Computation',
  BPEVE515A: 'Power Electronics & EV Technology',
  BIITE515B: 'Industrial IoT',
  BDSAG515C: 'Data Security & Privacy',
  BAUHVK306: 'Universal Human Values',
  BBUHVK306: 'Universal Human Values',
  BCENGK106: 'Communicative English',
  BENGK106: 'Communicative English',
  BBENGK106: 'Communicative English',
  BCOIK107: 'Indian Constitution and Engineering Ethics',
  BCICOK107: 'Indian Constitution and Engineering Ethics',
  BCKSKK109: 'Samskrutika Kannada',
  BCKBKK109: 'Balake Kannada',
  BCSDSK158: 'Sustainable Development, Startup Ecosystem & Project Development'
};

export const SUBJECT_NAME_BY_CODE = {
  ...Object.fromEntries(V_SEM_CIE2_ALL_SUBJECTS.map((s) => [s.code, s.name])),
  ...EXTRA_SUBJECT_NAMES
};

export function resolveSubjectName(code, explicitName = '') {
  const cleanName = String(explicitName || '').trim();
  if (cleanName) return cleanName;
  const cleanCode = String(code || '').trim().toUpperCase();
  return SUBJECT_NAME_BY_CODE[cleanCode] || cleanCode;
}

export const V_SEM_CSE_THEORY_IA = [
  {
    code: 'BEFMK506',
    name: 'Economics and Financial Management',
    examDate: '2026-12-21',
    startTime: '10:00 AM',
    endTime: '11:00 AM',
    isOneCredit: true,
    labRoomsByDept: ONE_CREDIT_CIE2_LAB_ROOMS
  },
  { code: 'BAINB501', name: 'Artificial Intelligence Concepts and Practice', examDate: '2026-12-21', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BCNSB502', name: 'Computer Networks and Security', examDate: '2026-12-22', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BIDAB503', name: 'Intelligent Data Analytics', examDate: '2026-12-23', startTime: '02:00 PM', endTime: '04:00 PM' },
  { code: 'BSTQB515A', name: 'Software Testing and Quality Assurance', examDate: '2026-12-24', startTime: '02:00 PM', endTime: '04:00 PM' }
];

function buildSeeEntries(dateTimeCodeGroups) {
  const list = [];
  for (const [examDate, startTime, endTime, scheme, codes] of dateTimeCodeGroups) {
    for (const code of codes) {
      list.push({
        code,
        name: resolveSubjectName(code),
        examDate,
        startTime,
        endTime,
        scheme
      });
    }
  }
  return list;
}

// Draft Timetable for Eligible students of Dec 2026 - Jan 2027 SEE (signed 15/12/2026)
export const V_SEM_SEE_ALL_EXAMS = buildSeeEntries([
  ['2027-01-22', '02:00 PM', '05:00 PM', '2024 Scheme', ['BDRSA501', 'BAINB501', 'BVLDC501', 'BDMED501', 'BDBME501', 'BAINF501', 'BICMG501', 'BMLGH501', 'BAIMI501']],
  ['2027-01-25', '02:00 PM', '05:00 PM', '2024 Scheme', ['BGTEA502', 'BCNSB502', 'BDSPC502', 'BKOMD502', 'BOWJE502', 'BACNF502', 'BCNSG502', 'BDCNH502', 'BDCNI502']],
  ['2027-01-28', '02:00 PM', '05:00 PM', '2024 Scheme', ['BIEHA503', 'BIDAB503', 'BDIPC503', 'BCCTE503', 'BIAEG503', 'BIDAF503', 'BTOCH503', 'BTOCI503']],
  ['2027-01-30', '02:00 PM', '05:00 PM', '2024 Scheme', ['BSWMA515C', 'BSTQB515A', 'BPEVC515A', 'BIITC515B', 'BSYVC515D', 'BEHVD515C', 'BPEVE515A', 'BIITE515B', 'BBDAE515C', 'BCOVF515A', 'BDSAG515C', 'BDEMH515A', 'BDSPH515C', 'BDMWI515A', 'BCSOI515C', 'BPEGI515D']],
  ['2027-02-02', '02:00 PM', '05:00 PM', '2024 Scheme', ['BBFEK506']],
  ['2027-02-04', '02:00 PM', '05:00 PM', '2024 Scheme', ['BPAEK559']]
]);

export const III_SEM_SEE_ALL_EXAMS = buildSeeEntries([
  ['2027-01-21', '02:00 PM', '05:00 PM', '2024 Scheme', ['BADDCB301', 'BAINDG301', 'BAADCC301', 'BAESVA301', 'BAMFJD301']],
  ['2027-01-21', '02:00 PM', '05:00 PM', '2025 Scheme', ['BBSGTA301', 'BBCOAB301', 'BBALCC301', 'BBMOMD301', 'BBDDCH301', 'BBCOAF301', 'BBDDCI301', 'BBMOMR301']],
  ['2027-01-23', '02:00 PM', '05:00 PM', '2024 Scheme', ['BADSAB302', 'BADDVC302', 'BASOMA302', 'BAMOMD302']],
  ['2027-01-23', '02:00 PM', '05:00 PM', '2025 Scheme', ['BBMOSA302', 'BBDSAB302', 'BBDSDC302', 'BBAMTD302', 'BBDSAF302', 'BBDSAH302', 'BBDSAI302', 'BBADER302']],
  ['2027-01-27', '02:00 PM', '05:00 PM', '2024 Scheme', ['BALAPB303', 'BANEAC303', 'BAGCEA303', 'BAFTND303']],
  ['2027-01-27', '02:00 PM', '05:00 PM', '2025 Scheme', ['BBBMCA303', 'BBPDSB303', 'BBNEAC303', 'BBFNTD303', 'BBPDSF303', 'BBPDSH303', 'BBPDSI303', 'BBPSTR303']],
  ['2027-01-29', '02:00 PM', '05:00 PM', '2024 Scheme', ['BAOPSB304', 'BAICSC304', 'BAETDD304', 'BABMCA304']],
  ['2027-01-29', '02:00 PM', '05:00 PM', '2025 Scheme', ['BBEGIA304', 'BBOPSB304', 'BBICSC304', 'BBSMSD304', 'BBOPSF304', 'BBOPSH304', 'BBOPSI304', 'BBMETR304']],
  ['2027-02-01', '02:00 PM', '05:00 PM', '2024 Scheme', ['BAUHVK306']],
  ['2027-02-01', '02:00 PM', '05:00 PM', '2025 Scheme', ['BBUHVK306']],
  ['2027-02-03', '02:00 PM', '05:00 PM', '2025 Scheme', ['BBAPEK358']]
]);

export const I_SEM_SEE_ALL_EXAMS = buildSeeEntries([
  ['2027-01-21', '09:30 AM', '12:30 PM', '2026 Scheme', ['BCMATA101', 'BCMATB101', 'BCMATC101', 'BCMATD101', 'BCMATQ101']],
  ['2027-01-23', '09:30 AM', '12:30 PM', '2026 Scheme', ['BCENGK106']],
  ['2027-01-27', '09:30 AM', '12:30 PM', '2026 Scheme', ['BCPHYA102', 'BCPHYB102', 'BCPHYD102', 'BCCHEB102', 'BCCHEC102', 'BCCHEQ102']],
  ['2027-01-29', '09:30 AM', '12:30 PM', '2026 Scheme', ['BCBSMA114', 'BCIECC114', 'BCIMED114']],
  ['2027-02-01', '09:30 AM', '12:30 PM', '2026 Scheme', ['BCEMEA105', 'BBPICB105', 'BCICPB105', 'BCPMED105']],
  ['2027-02-03', '09:30 AM', '12:30 PM', '2026 Scheme', ['BCAIAK103']],
  ['2027-02-05', '09:30 AM', '12:30 PM', '2026 Scheme', ['BCSDSK158', 'BCKSKK109', 'BCKBKK109']],
  ['2027-02-08', '09:30 AM', '12:30 PM', '2024/2025 Scheme (Backlog/Sup)', ['BMATA101', 'BMATB101', 'BMATC101', 'BMATD101', 'BBMATA101', 'BBMATB101', 'BBMATC101', 'BBMATD101']],
  ['2027-02-09', '09:30 AM', '12:30 PM', '2024/2025 Scheme (Backlog/Sup)', ['BPHYA102/202', 'BPHYB102/202', 'BPHYC102/202', 'BPHYD102/202', 'BBPHYA102/202', 'BBPHYB102/202', 'BBPHYC102/202', 'BBPHYD102/202']],
  ['2027-02-09', '02:00 PM', '05:00 PM', '2024/2025 Scheme (Backlog/Sup)', ['BCHEA102/202', 'BCHEB102/202', 'BCHEC102/202', 'BCHED102/202', 'BBCHEA102/202', 'BBCHEB102/202', 'BBCHEC102/202', 'BBCHED102/202']],
  ['2027-02-10', '09:30 AM', '12:30 PM', '2024/2025 Scheme (Backlog/Sup)', ['BSCEA104/204', 'BBIECC114', 'BBBSMA114', 'BBIMED114']],
  ['2027-02-10', '02:00 PM', '05:00 PM', '2024/2025 Scheme (Backlog/Sup)', ['BEFEC104/204', 'BETAC104', 'BBBSMA214', 'BBIECC214', 'BBIEEC214', 'BBIMED214']],
  ['2027-02-11', '09:30 AM', '12:30 PM', '2024/2025 Scheme (Backlog/Sup)', ['BIOTC105/205', 'BBICPB105', 'BBPICB105', 'BBEMEA105', 'BBPMED105']],
  ['2027-02-11', '02:00 PM', '05:00 PM', '2024/2025 Scheme (Backlog/Sup)', ['BIPPB105/205', 'BICPB105', 'BBPYPB205', 'BBICPB205', 'BBFECC205']],
  ['2027-02-12', '09:30 AM', '12:30 PM', '2024/2025 Scheme (Backlog/Sup)', ['BENGK106', 'BCOIK107/207', 'BIDTK158/258', 'BBENGK106']],
  ['2027-02-12', '02:00 PM', '05:00 PM', '2024/2025 Scheme (Backlog/Sup)', ['BENGK206', 'BKSKK107/207', 'BKBKK107/207', 'BSFHK158/258', 'BBSSKK206']],
  ['2027-02-13', '09:30 AM', '12:30 PM', '2024/2025 Scheme (Backlog/Sup)', ['BPOPB103/203', 'BEMEA203', 'BPEEC203', 'BPMED203', 'BBAIAK103']],
  ['2027-02-13', '02:00 PM', '05:00 PM', '2024/2025 Scheme (Backlog/Sup)', ['BFMED104/204', 'BBKBKK109', 'BBKSKK109', 'BBSDSK158']]
]);

export const ONE_CREDIT_CIE2_BY_SEMESTER = {
  I: [
    {
      code: 'BCKSKK109 / BCKBKK109 / BCSDSK158',
      name: 'Balake Kannada / Samskrutika Kannada / Sustainable Development, Startup Ecosystem & Project Development',
      examDate: '2026-12-21',
      startTime: '02:00 PM',
      endTime: '04:00 PM',
      isOneCredit: true,
      labRoomsByDept: ONE_CREDIT_CIE2_LAB_ROOMS
    },
    {
      code: 'BCOIK107',
      name: 'Indian Constitution and Engineering Ethics',
      examDate: '2026-12-22',
      startTime: '01:00 PM',
      endTime: '02:00 PM',
      isOneCredit: true,
      labRoomsByDept: ONE_CREDIT_CIE2_LAB_ROOMS
    }
  ],
  III: [
    {
      code: 'BBUHVK306',
      name: 'Universal Human Values',
      examDate: '2026-12-22',
      startTime: '02:00 PM',
      endTime: '04:00 PM',
      isOneCredit: true,
      labRoomsByDept: ONE_CREDIT_CIE2_LAB_ROOMS
    }
  ]
};

export const DEC_2026_SEE_BY_SEMESTER = {
  V: {
    commencingDate: '2027-01-22',
    allExams: V_SEM_SEE_ALL_EXAMS,
    coreCodes: ['BAINB501', 'BCNSB502', 'BIDAB503', 'BSTQB515A', 'BBFEK506', 'BPAEK559']
  },
  III: {
    commencingDate: '2027-01-21',
    allExams: III_SEM_SEE_ALL_EXAMS,
    coreCodes: ['BBCOAB301', 'BBDSAB302', 'BBPDSB303', 'BBOPSB304', 'BBUHVK306', 'BBAPEK358']
  },
  I: {
    commencingDate: '2027-01-21',
    allExams: I_SEM_SEE_ALL_EXAMS,
    coreCodes: []
  }
};

export const DEPARTMENT_SUBJECT_CODES = {
  'Computer Science and Engineering': {
    V: ['BEFMK506', 'BAINB501', 'BCNSB502', 'BIDAB503', 'BSTQB515A', 'BBFEK506', 'BPAEK559'],
    III: ['BADDCB301', 'BADSAB302', 'BALAPB303', 'BAOPSB304', 'BAUHVK306', 'BBCOAB301', 'BBDSAB302', 'BBPDSB303', 'BBOPSB304', 'BBUHVK306', 'BBAPEK358']
  },
  'Computer Science and Design': {
    V: ['BEFMK506', 'BAIMI501', 'BCNSB502', 'BIAEG503', 'BIDAB515', 'BBFEK506', 'BPAEK559'],
    III: ['BBCOAF301', 'BBDSAF302', 'BBPDSF303', 'BBOPSF304', 'BBUHVK306', 'BBAPEK358']
  },
  'Artificial Intelligence and Machine Learning': {
    V: ['BEFMK506', 'BAINB501', 'BACNF502', 'BIDAB503', 'BCOVB515A', 'BCOVF515A', 'BBFEK506', 'BPAEK559'],
    III: ['BBDDCH301', 'BBDSAH302', 'BBPDSH303', 'BBOPSH304', 'BBUHVK306', 'BBAPEK358']
  },
  'Information Science and Engineering': {
    V: ['BEFMK506', 'BMLGH501', 'BDCNI502', 'BDCNH502', 'BTOCI503', 'BTOCH503', 'BDMWI515A', 'BDEMH515A', 'BBFEK506', 'BPAEK559'],
    III: ['BBDDCI301', 'BBDSAI302', 'BBPDSI303', 'BBOPSI304', 'BBUHVK306', 'BBAPEK358']
  },
  'Electronics and Communication Engineering': {
    V: ['BEFMK506', 'BVLDC501', 'BDSPC502', 'BDIPC503', 'BPEVC515A', 'BIOTC515B', 'BIITC515B', 'BSYVC515D', 'BBFEK506', 'BPAEK559'],
    III: ['BAADCC301', 'BADDVC302', 'BANEAC303', 'BAICSC304', 'BAUHVK306', 'BBALCC301', 'BBDSDC302', 'BBNEAC303', 'BBICSC304', 'BBUHVK306', 'BBAPEK358']
  },
  'Electrical and Electronics Engineering': {
    V: ['BEFMK506', 'BDBME501', 'BOWJE502', 'BCCTE503', 'BPEVE515A', 'BIITE515B', 'BBDAE515C', 'BBFEK506', 'BPAEK559'],
    III: ['BBALCC301', 'BBDSDC302', 'BBNEAC303', 'BBICSC304', 'BBUHVK306', 'BBAPEK358']
  },
  'Mechanical Engineering': {
    V: ['BEFMK506', 'BDMED501', 'BKOMD502', 'BDTID503', 'BEHVD515C', 'BBFEK506', 'BPAEK559'],
    III: ['BAMFJD301', 'BAMOMD302', 'BAFTND303', 'BAETDD304', 'BAUHVK306', 'BBMOMD301', 'BBAMTD302', 'BBFNTD303', 'BBSMSD304', 'BBUHVK306', 'BBAPEK358']
  },
  'Civil Engineering': {
    V: ['BEFMK506', 'BDRSA501', 'BGTEA502', 'BIEHA503', 'BSWMA515C', 'BBFEK506', 'BPAEK559'],
    III: ['BBSGTA301', 'BBMOSA302', 'BBBMCA303', 'BBEGIA304', 'BBUHVK306', 'BBAPEK358']
  }
};

export function getDepartmentSubjectCodes(department, semester = 'V') {
  const deptMap = DEPARTMENT_SUBJECT_CODES[department];
  if (!deptMap) return new Set();
  const codes = deptMap[String(semester || 'V').toUpperCase()] || [];
  return new Set(codes.map((c) => c.toUpperCase()));
}
