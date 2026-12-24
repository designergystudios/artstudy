export type SectionId = 'A' | 'B' | 'C' | 'D' | 'E';

export type BioKey =
  | 'Bio_Full_Name'
  | 'Bio_Participant_Code'
  | 'Bio_Date_Of_Birth'
  | 'Bio_Phone'
  | 'Bio_Subcounty'
  | 'Bio_Art_Duration'
  | 'Bio_Caregiver_Name'
  | 'Bio_Clinic_Date';

export type QuestionKey =
  | BioKey
  | 'Q1_Age'
  | 'Q2_Sex'
  | 'Q3_Schooling'
  | 'Q4_Living'
  | 'Q4_Other'
  | 'Q5_Residence'
  | 'Q6_Understand_why'
  | 'Q7_Forgotten'
  | 'Q8_Forget_reason'
  | 'Q8_Other'
  | 'Q9_Side_effects'
  | 'Q10_Side_effects_missed'
  | 'Q11_Tired'
  | 'Q12_Consistent_importance'
  | 'Q13_Support_person'
  | 'Q14_Main_support'
  | 'Q14_Other'
  | 'Q15_Fear_disclosure'
  | 'Q16_Fear_missed'
  | 'Q17_School_difficulty'
  | 'Q18_Family_support'
  | 'Q19_Travel_time'
  | 'Q20_Transport_cost'
  | 'Q21_Worker_attitude'
  | 'Q22_Privacy'
  | 'Q23_Counselling'
  | 'Q24_Waiting_time'
  | 'Q25_Appointment_conflict'
  | 'Q26_Missed_7_days'
  | 'Q27_Missed_appointment'
  | 'Q28_Main_reason'
  | 'Q28_Other'
  | 'Q29_Adherence'
  | 'Q30_Suggestions';

export interface BioFieldDefinition {
  key: BioKey;
  label: string;
  placeholder: string;
  type: 'text' | 'date' | 'tel' | 'select';
  options?: string[];
}

export const BIO_FIELDS: BioFieldDefinition[] = [
  {
    key: 'Bio_Full_Name',
    label: 'Full name',
    placeholder: 'Leave blank to remain anonymous',
    type: 'text',
  },
  {
    key: 'Bio_Participant_Code',
    label: 'Study / Clinic ID',
    placeholder: 'e.g. UGCH-001',
    type: 'text',
  },
  {
    key: 'Bio_Date_Of_Birth',
    label: 'Date of birth',
    placeholder: '',
    type: 'date',
  },
  {
    key: 'Bio_Phone',
    label: 'Phone / contact number',
    placeholder: 'e.g. 07XX XXX XXX',
    type: 'tel',
  },
  {
    key: 'Bio_Subcounty',
    label: 'Sub-county / ward',
    placeholder: 'e.g. Kapseret, Turbo, Soy',
    type: 'text',
  },
  {
    key: 'Bio_Art_Duration',
    label: 'Time on ART',
    placeholder: 'Select duration',
    type: 'select',
    options: [
      'Less than 6 months',
      '6–12 months',
      '1–3 years',
      '3–5 years',
      'More than 5 years',
    ],
  },
  {
    key: 'Bio_Caregiver_Name',
    label: 'Caregiver / parent name',
    placeholder: 'Optional',
    type: 'text',
  },
  {
    key: 'Bio_Clinic_Date',
    label: 'Date of visit',
    placeholder: '',
    type: 'date',
  },
];

export interface QuestionDefinition {
  id: number;
  key: QuestionKey;
  otherKey?: QuestionKey;
  section: SectionId;
  label: string;
  shortLabel: string;
  type: 'radio' | 'textarea';
  options?: string[];
  conditionalHint?: string;
}

export interface StudySection {
  id: SectionId;
  code: string;
  title: string;
  shortTitle: string;
  description: string;
}

export type QuestionnaireAnswers = Partial<Record<QuestionKey, string>>;

export interface StudyResponse {
  id: string;
  submittedAt: string;
  source: 'form' | 'csv' | 'sample';
  sourceLabel?: string;
  answers: QuestionnaireAnswers;
  fingerprint: string;
}

export interface FilterState {
  age: string;
  sex: string;
  residence: string;
  adherence: string;
}

export const STUDY_META = {
  title: 'Factors Influencing Adherence to Antiretroviral Therapy among Adolescents Attending Uasin Gishu County Hospital, Uasin Gishu County, Kenya',
  shortTitle: 'Adolescent ART Adherence Study',
  facility: 'Uasin Gishu County Hospital',
  location: 'Uasin Gishu County, Kenya',
  originalFormPath: '/assets/aistudio/ART_Adherence_Questionnaire_979e966e.html',
};

export const SECTIONS: StudySection[] = [
  {
    id: 'A',
    code: 'Section A',
    title: 'Socio-Demographic Information',
    shortTitle: 'Socio-Demographic',
    description: 'Participant age group, sex, schooling status, living arrangement, and residence.',
  },
  {
    id: 'B',
    code: 'Section B',
    title: 'Individual Factors',
    shortTitle: 'Individual Factors',
    description: 'ART understanding, forgetfulness patterns, side effects, and treatment fatigue.',
  },
  {
    id: 'C',
    code: 'Section C',
    title: 'Social Factors',
    shortTitle: 'Social Factors',
    description: 'Caregiver reminders, disclosure fears, stigma-related missed doses, and school barriers.',
  },
  {
    id: 'D',
    code: 'Section D',
    title: 'Health-Facility-Related Factors',
    shortTitle: 'Health Facility',
    description: 'Travel time, transport costs, staff attitudes, privacy, counselling, and clinic wait times.',
  },
  {
    id: 'E',
    code: 'Section E',
    title: 'ART Adherence',
    shortTitle: 'ART Adherence',
    description: '7-day missed doses, monthly clinic attendance, primary barriers, and overall adherence.',
  },
];

export const QUESTIONS: QuestionDefinition[] = [
  {
    id: 1,
    key: 'Q1_Age',
    section: 'A',
    label: '1. Age',
    shortLabel: 'Age Group',
    type: 'radio',
    options: ['10–12 years', '13–15 years', '16–17 years', '18–19 years'],
  },
  {
    id: 2,
    key: 'Q2_Sex',
    section: 'A',
    label: '2. Sex',
    shortLabel: 'Sex',
    type: 'radio',
    options: ['Male', 'Female', 'Prefer not to say'],
  },
  {
    id: 3,
    key: 'Q3_Schooling',
    section: 'A',
    label: '3. Current schooling status',
    shortLabel: 'Schooling Status',
    type: 'radio',
    options: [
      'Primary school',
      'Secondary school',
      'College/vocational training',
      'Not currently in school',
    ],
  },
  {
    id: 4,
    key: 'Q4_Living',
    otherKey: 'Q4_Other',
    section: 'A',
    label: '4. Who do you mainly live with?',
    shortLabel: 'Living Arrangement',
    type: 'radio',
    options: ['Both parents', 'Mother', 'Father', 'Guardian', 'Other'],
  },
  {
    id: 5,
    key: 'Q5_Residence',
    section: 'A',
    label: '5. Place of residence',
    shortLabel: 'Place of Residence',
    type: 'radio',
    options: ['Urban', 'Rural'],
  },
  {
    id: 6,
    key: 'Q6_Understand_why',
    section: 'B',
    label: '6. Do you understand why you are taking ART?',
    shortLabel: 'Understands Why Taking ART',
    type: 'radio',
    options: ['Yes', 'No', 'Not sure'],
  },
  {
    id: 7,
    key: 'Q7_Forgotten',
    section: 'B',
    label: '7. Have you ever forgotten to take your ART?',
    shortLabel: 'Ever Forgotten ART',
    type: 'radio',
    options: ['Never', 'Rarely', 'Sometimes', 'Often'],
  },
  {
    id: 8,
    key: 'Q8_Forget_reason',
    otherKey: 'Q8_Other',
    section: 'B',
    label: '8. What is the main reason you forget to take your medication?',
    shortLabel: 'Main Reason for Forgetting',
    type: 'radio',
    options: [
      'Busy schedule',
      'School activities',
      'Sleeping',
      'Travelling',
      'Lack of reminder',
      'Other',
    ],
  },
  {
    id: 9,
    key: 'Q9_Side_effects',
    section: 'B',
    label: '9. Have you experienced side effects from your ART?',
    shortLabel: 'Experienced Side Effects',
    type: 'radio',
    options: ['Yes', 'No', 'Not sure'],
  },
  {
    id: 10,
    key: 'Q10_Side_effects_missed',
    section: 'B',
    label: '10. If yes, have the side effects ever made you miss medication?',
    shortLabel: 'Missed Due to Side Effects',
    type: 'radio',
    options: ['Yes', 'No'],
    conditionalHint: 'Answer if side effects were reported in Question 9.',
  },
  {
    id: 11,
    key: 'Q11_Tired',
    section: 'B',
    label: '11. Do you ever feel tired of taking medication every day?',
    shortLabel: 'Treatment Fatigue',
    type: 'radio',
    options: ['Never', 'Sometimes', 'Often'],
  },
  {
    id: 12,
    key: 'Q12_Consistent_importance',
    section: 'B',
    label: '12. Do you understand the importance of taking ART consistently?',
    shortLabel: 'Understands Consistency',
    type: 'radio',
    options: ['Yes', 'No', 'Not sure'],
  },
  {
    id: 13,
    key: 'Q13_Support_person',
    section: 'C',
    label: '13. Is there someone who reminds or supports you to take your medication?',
    shortLabel: 'Has Support Person',
    type: 'radio',
    options: ['Yes', 'No'],
  },
  {
    id: 14,
    key: 'Q14_Main_support',
    otherKey: 'Q14_Other',
    section: 'C',
    label: '14. Who mainly supports you?',
    shortLabel: 'Primary Support Person',
    type: 'radio',
    options: [
      'Parent',
      'Guardian',
      'Sibling',
      'Friend/peer',
      'Healthcare worker',
      'Other',
    ],
  },
  {
    id: 15,
    key: 'Q15_Fear_disclosure',
    section: 'C',
    label: '15. Are you afraid that other people may discover your HIV status?',
    shortLabel: 'Fear of Status Disclosure',
    type: 'radio',
    options: ['Yes', 'No', 'Not sure'],
  },
  {
    id: 16,
    key: 'Q16_Fear_missed',
    section: 'C',
    label: '16. Have you ever missed ART because you were afraid someone would see you taking it?',
    shortLabel: 'Missed Due to Stigma / Fear',
    type: 'radio',
    options: ['Yes', 'No'],
  },
  {
    id: 17,
    key: 'Q17_School_difficulty',
    section: 'C',
    label: '17. Do school activities ever make it difficult for you to take your medication or attend clinic appointments?',
    shortLabel: 'School Interferes with ART',
    type: 'radio',
    options: ['Yes', 'No', 'Not applicable'],
  },
  {
    id: 18,
    key: 'Q18_Family_support',
    section: 'C',
    label: '18. Do you receive support from your family/caregiver concerning your HIV treatment?',
    shortLabel: 'Family / Caregiver Support',
    type: 'radio',
    options: ['Always', 'Sometimes', 'Rarely', 'Never'],
  },
  {
    id: 19,
    key: 'Q19_Travel_time',
    section: 'D',
    label: '19. How long does it normally take you to travel to the hospital?',
    shortLabel: 'Travel Time to Hospital',
    type: 'radio',
    options: [
      'Less than 30 minutes',
      '30–60 minutes',
      '1–2 hours',
      'More than 2 hours',
    ],
  },
  {
    id: 20,
    key: 'Q20_Transport_cost',
    section: 'D',
    label: '20. Does transport cost make it difficult for you to attend clinic appointments?',
    shortLabel: 'Transport Cost Barrier',
    type: 'radio',
    options: ['Yes', 'No'],
  },
  {
    id: 21,
    key: 'Q21_Worker_attitude',
    section: 'D',
    label: '21. How would you describe the attitude of healthcare workers towards adolescents?',
    shortLabel: 'Healthcare Worker Attitude',
    type: 'radio',
    options: [
      'Very supportive',
      'Supportive',
      'Not supportive',
      'Very unsupportive',
    ],
  },
  {
    id: 22,
    key: 'Q22_Privacy',
    section: 'D',
    label: '22. Are HIV services provided in a way that protects your privacy?',
    shortLabel: 'Privacy Protection',
    type: 'radio',
    options: ['Always', 'Sometimes', 'Rarely', 'Never'],
  },
  {
    id: 23,
    key: 'Q23_Counselling',
    section: 'D',
    label: '23. Are you satisfied with the counselling services provided?',
    shortLabel: 'Counselling Satisfaction',
    type: 'radio',
    options: [
      'Very satisfied',
      'Satisfied',
      'Not satisfied',
      'Very dissatisfied',
    ],
  },
  {
    id: 24,
    key: 'Q24_Waiting_time',
    section: 'D',
    label: '24. Do you experience long waiting times at the clinic?',
    shortLabel: 'Long Clinic Wait Times',
    type: 'radio',
    options: ['Yes', 'No'],
  },
  {
    id: 25,
    key: 'Q25_Appointment_conflict',
    section: 'D',
    label: '25. Do clinic appointment times interfere with school or other activities?',
    shortLabel: 'Appointment Schedule Conflict',
    type: 'radio',
    options: ['Yes', 'No'],
  },
  {
    id: 26,
    key: 'Q26_Missed_7_days',
    section: 'E',
    label: '26. During the past 7 days, how many times did you miss taking your ART?',
    shortLabel: 'Missed Doses (Past 7 Days)',
    type: 'radio',
    options: ['None', 'Once', '2–3 times', '4 or more times'],
  },
  {
    id: 27,
    key: 'Q27_Missed_appointment',
    section: 'E',
    label: '27. During the past month, have you missed any clinic appointment?',
    shortLabel: 'Missed Clinic Appointment',
    type: 'radio',
    options: ['Yes', 'No'],
  },
  {
    id: 28,
    key: 'Q28_Main_reason',
    otherKey: 'Q28_Other',
    section: 'E',
    label: '28. What is the main reason you have ever missed taking ART?',
    shortLabel: 'Primary Reason Ever Missed',
    type: 'radio',
    options: [
      'Forgot',
      'Side effects',
      'Fear of disclosure',
      'Travel',
      'Lack of medication',
      'School activities',
      'Felt better',
      'Other',
    ],
  },
  {
    id: 29,
    key: 'Q29_Adherence',
    section: 'E',
    label: '29. Overall, how would you describe your adherence to ART?',
    shortLabel: 'Overall Self-Reported Adherence',
    type: 'radio',
    options: ['Very good', 'Good', 'Fair', 'Poor'],
  },
  {
    id: 30,
    key: 'Q30_Suggestions',
    section: 'E',
    label: '30. What do you think would help adolescents take ART more consistently?',
    shortLabel: 'Participant Suggestions',
    type: 'textarea',
  },
];

export const ALL_CSV_HEADERS: QuestionKey[] = [
  'Bio_Full_Name',
  'Bio_Participant_Code',
  'Bio_Date_Of_Birth',
  'Bio_Phone',
  'Bio_Subcounty',
  'Bio_Art_Duration',
  'Bio_Caregiver_Name',
  'Bio_Clinic_Date',
  'Q1_Age',
  'Q2_Sex',
  'Q3_Schooling',
  'Q4_Living',
  'Q4_Other',
  'Q5_Residence',
  'Q6_Understand_why',
  'Q7_Forgotten',
  'Q8_Forget_reason',
  'Q8_Other',
  'Q9_Side_effects',
  'Q10_Side_effects_missed',
  'Q11_Tired',
  'Q12_Consistent_importance',
  'Q13_Support_person',
  'Q14_Main_support',
  'Q14_Other',
  'Q15_Fear_disclosure',
  'Q16_Fear_missed',
  'Q17_School_difficulty',
  'Q18_Family_support',
  'Q19_Travel_time',
  'Q20_Transport_cost',
  'Q21_Worker_attitude',
  'Q22_Privacy',
  'Q23_Counselling',
  'Q24_Waiting_time',
  'Q25_Appointment_conflict',
  'Q26_Missed_7_days',
  'Q27_Missed_appointment',
  'Q28_Main_reason',
  'Q28_Other',
  'Q29_Adherence',
  'Q30_Suggestions',
];

export const ADHERENCE_COLORS: Record<string, string> = {
  'Very good': '#0F766E',
  Good: '#176B87',
  Fair: '#B45309',
  Poor: '#BE123C',
  'Not reported': '#94A3B8',
};

export const CHART_PALETTE = [
  '#176B87',
  '#0F766E',
  '#2E86AB',
  '#B45309',
  '#BE123C',
  '#64748B',
  '#475569',
  '#0E7490',
];
