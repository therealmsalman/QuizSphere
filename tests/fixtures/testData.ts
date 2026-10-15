import { Quiz, QuestionBank, UserProfile, ClassGroup, Result } from '../../src/types';

/**
 * Unit Test Fixtures
 * Exclusively for pure algorithmic testing (grading engine calculations, schema validators).
 * These fixtures are NOT part of the application runtime and are never used as production fallbacks.
 */

export const TEST_USER_TEACHER: UserProfile = {
  id: 'usr-teach-001',
  email: 'teacher@quizsphere.edu',
  full_name: 'Dr. Sarah Mitchell',
  role: 'teacher',
  school_or_institution: 'Apex Science Academy',
  created_at: '2026-09-01T08:00:00Z',
  updated_at: '2026-10-10T12:00:00Z',
};

export const TEST_USER_STUDENT: UserProfile = {
  id: 'usr-stud-002',
  email: 'alex.rivera@student.edu',
  full_name: 'Alex Rivera',
  role: 'student',
  school_or_institution: 'Apex Science Academy',
  created_at: '2026-09-05T09:30:00Z',
  updated_at: '2026-10-12T14:15:00Z',
};

export const TEST_USER_ADMIN: UserProfile = {
  id: 'usr-adm-003',
  email: 'admin@quizsphere.edu',
  full_name: 'System Administrator',
  role: 'admin',
  school_or_institution: 'QuizSphere Platform Ops',
  created_at: '2026-08-15T00:00:00Z',
  updated_at: '2026-10-01T00:00:00Z',
};

export const TEST_CLASSES: ClassGroup[] = [
  {
    id: 'cls-101',
    teacher_id: 'usr-teach-001',
    name: 'Advanced Cellular Biology',
    section: 'Period 3',
    join_code: 'BIO301',
    description: 'Undergraduate preparation covering molecular genetics and cellular respiration.',
    student_count: 28,
    created_at: '2026-09-02T10:00:00Z',
  },
  {
    id: 'cls-102',
    teacher_id: 'usr-teach-001',
    name: 'General Chemistry & Stoichiometry',
    section: 'Period 5',
    join_code: 'CHEM52',
    description: 'Foundations of reaction kinetics, stoichiometry and chemical equilibria.',
    student_count: 32,
    created_at: '2026-09-03T11:30:00Z',
  },
];

export const TEST_QUIZZES: Quiz[] = [
  {
    id: 'qz-001',
    teacher_id: 'usr-teach-001',
    class_id: 'cls-101',
    title: 'Cellular Respiration & Krebs Cycle Mastery',
    description: 'Comprehensive assessment on glycolysis, oxidative phosphorylation, and ATP synthesis pathways.',
    topic: 'Biochemistry',
    difficulty: 'medium',
    is_published: true,
    is_archived: false,
    time_limit_minutes: 20,
    attempt_limit: 2,
    passing_score: 70.0,
    allow_previous_editing: true,
    feedback_release: 'immediate_score',
    settings: {
      shuffle_questions: false,
      shuffle_options: false,
      allow_partial_credit: true,
      enable_negative_marking: false,
    },
    created_at: '2026-10-01T14:00:00Z',
    updated_at: '2026-10-10T16:20:00Z',
    questions: [
      {
        id: 'q-101',
        quiz_id: 'qz-001',
        order_index: 0,
        type: 'single_choice',
        prompt: 'Which cellular organelle is the primary site of oxidative phosphorylation in eukaryotic cells?',
        explanation: 'Oxidative phosphorylation occurs at the inner mitochondrial membrane where the electron transport chain complexes reside.',
        marks: 2.0,
        negative_marks: 0.0,
        allow_partial_credit: false,
        options: [
          { id: 'opt-101a', question_id: 'q-101', order_index: 0, option_text: 'Ribosome', is_correct: false },
          { id: 'opt-101b', question_id: 'q-101', order_index: 1, option_text: 'Mitochondrion', is_correct: true },
          { id: 'opt-101c', question_id: 'q-101', order_index: 2, option_text: 'Endoplasmic Reticulum', is_correct: false },
          { id: 'opt-101d', question_id: 'q-101', order_index: 3, option_text: 'Golgi Apparatus', is_correct: false },
        ],
        created_at: '2026-10-01T14:05:00Z',
        updated_at: '2026-10-01T14:05:00Z',
      },
      {
        id: 'q-102',
        quiz_id: 'qz-001',
        order_index: 1,
        type: 'multiple_select',
        prompt: 'Select all products generated directly by the Citric Acid (Krebs) cycle per acetyl-CoA molecule:',
        explanation: 'Each turn of the Krebs cycle produces 3 NADH, 1 FADH2, 1 ATP (or GTP), and 2 CO2 molecules.',
        marks: 3.0,
        negative_marks: 0.5,
        allow_partial_credit: true,
        options: [
          { id: 'opt-102a', question_id: 'q-102', order_index: 0, option_text: '3 NADH', is_correct: true },
          { id: 'opt-102b', question_id: 'q-102', order_index: 1, option_text: '1 FADH2', is_correct: true },
          { id: 'opt-102c', question_id: 'q-102', order_index: 2, option_text: '2 Glucose', is_correct: false },
          { id: 'opt-102d', question_id: 'q-102', order_index: 3, option_text: '2 CO2', is_correct: true },
        ],
        created_at: '2026-10-01T14:10:00Z',
        updated_at: '2026-10-01T14:10:00Z',
      },
      {
        id: 'q-103',
        quiz_id: 'qz-001',
        order_index: 2,
        type: 'true_false',
        prompt: 'Glycolysis is an anaerobic pathway that does not require molecular oxygen.',
        explanation: 'Glycolysis occurs in the cytoplasm and functions identically in both aerobic and anaerobic conditions.',
        marks: 1.0,
        negative_marks: 0.0,
        allow_partial_credit: false,
        options: [
          { id: 'opt-103a', question_id: 'q-103', order_index: 0, option_text: 'True', is_correct: true },
          { id: 'opt-103b', question_id: 'q-103', order_index: 1, option_text: 'False', is_correct: false },
        ],
        created_at: '2026-10-01T14:15:00Z',
        updated_at: '2026-10-01T14:15:00Z',
      },
      {
        id: 'q-104',
        quiz_id: 'qz-001',
        order_index: 3,
        type: 'numeric',
        prompt: 'Under ideal stoichiometric conditions, what is the net yield of ATP produced per glucose molecule solely during glycolysis?',
        explanation: 'Glycolysis consumes 2 ATP and produces 4 ATP, resulting in a net yield of 2 ATP.',
        marks: 2.0,
        negative_marks: 0.0,
        allow_partial_credit: false,
        metadata: {
          numeric_target: 2,
          numeric_tolerance: 0,
        },
        created_at: '2026-10-01T14:20:00Z',
        updated_at: '2026-10-01T14:20:00Z',
      },
      {
        id: 'q-105',
        quiz_id: 'qz-001',
        order_index: 4,
        type: 'clinical_case',
        prompt: 'A 24-year-old marathon runner experiences severe lactic acidosis during an intense sprint. Which enzyme is responsible for catalyzing the reduction of pyruvate to lactate to regenerate NAD+?',
        clinical_scenario: 'Patient Profile: 24yo athletic male presenting with acute fatigue, blood pH 7.28, elevated serum lactate (6.2 mmol/L). Symptoms developed after maximal anaerobic exertion.',
        explanation: 'Lactate Dehydrogenase (LDH) reduces pyruvate to lactate while oxidizing NADH back to NAD+, allowing glycolysis to continue under hypoxic conditions.',
        marks: 3.0,
        negative_marks: 0.0,
        allow_partial_credit: false,
        options: [
          { id: 'opt-105a', question_id: 'q-105', order_index: 0, option_text: 'Hexokinase', is_correct: false },
          { id: 'opt-105b', question_id: 'q-105', order_index: 1, option_text: 'Lactate Dehydrogenase', is_correct: true },
          { id: 'opt-105c', question_id: 'q-105', order_index: 2, option_text: 'Phosphofructokinase-1', is_correct: false },
          { id: 'opt-105d', question_id: 'q-105', order_index: 3, option_text: 'Pyruvate Dehydrogenase', is_correct: false },
        ],
        created_at: '2026-10-01T14:25:00Z',
        updated_at: '2026-10-01T14:25:00Z',
      },
    ],
  },
];

export const TEST_QUESTION_BANKS: QuestionBank[] = [
  {
    id: 'bnk-001',
    teacher_id: 'usr-teach-001',
    name: 'Molecular Biology & Genetics Item Bank',
    subject: 'Biology',
    topic: 'Genetics',
    difficulty: 'medium',
    description: 'Standardized test items covering DNA replication, transcription, and translation.',
    question_count: 42,
    created_at: '2026-09-10T11:00:00Z',
    updated_at: '2026-10-08T15:30:00Z',
  },
];

export const TEST_STUDENT_RESULT: Result = {
  id: 'res-888',
  attempt_id: 'att-555',
  total_score: 9.0,
  max_possible_score: 11.0,
  percentage: 81.82,
  correct_count: 4,
  incorrect_count: 1,
  partial_count: 0,
  unanswered_count: 0,
  passed: true,
  is_released_to_student: true,
  released_at: '2026-10-13T12:25:00Z',
  created_at: '2026-10-13T12:22:00Z',
};

// Aliases for test backward-compatibility
export const DEMO_USER_TEACHER = TEST_USER_TEACHER;
export const DEMO_USER_STUDENT = TEST_USER_STUDENT;
export const DEMO_USER_ADMIN = TEST_USER_ADMIN;
export const DEMO_QUIZZES = TEST_QUIZZES;
export const DEMO_CLASSES = TEST_CLASSES;
export const DEMO_QUESTION_BANKS = TEST_QUESTION_BANKS;
export const DEMO_STUDENT_RESULT = TEST_STUDENT_RESULT;
