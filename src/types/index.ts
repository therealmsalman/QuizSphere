export type UserRole = 'admin' | 'teacher' | 'student';

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  avatar_url?: string;
  role: UserRole;
  school_or_institution?: string;
  created_at: string;
  updated_at: string;
}

export type QuestionType =
  | 'single_choice'
  | 'multiple_select'
  | 'true_false'
  | 'short_answer'
  | 'fill_in_the_blank'
  | 'numeric'
  | 'matching'
  | 'image_based'
  | 'clinical_case';

export type SessionMode = 'teacher_paced' | 'student_paced' | 'practice';

export type SessionStatus = 'waiting' | 'active' | 'paused' | 'completed' | 'archived';

export type AttemptStatus = 'in_progress' | 'submitted' | 'graded' | 'timed_out' | 'abandoned';

export interface QuestionOption {
  id: string;
  question_id?: string;
  order_index: number;
  option_text: string;
  media_url?: string;
  is_correct?: boolean; // Strictly protected - only present in teacher/admin authoring contexts
}

export interface QuestionGradingKey {
  id: string;
  question_id: string;
  correct_option_ids: string[];
  accepted_text_answers: string[];
  numeric_target?: number;
  numeric_tolerance?: number;
  matching_pairs?: Array<{ left_id: string; right_option_id: string }>;
  grading_rubric?: string;
}

export interface Question {
  id: string;
  quiz_id: string;
  order_index: number;
  type: QuestionType;
  prompt: string;
  clinical_scenario?: string;
  explanation?: string;
  marks: number;
  negative_marks: number;
  allow_partial_credit: boolean;
  time_limit_seconds?: number;
  media_url?: string;
  metadata?: Record<string, unknown>;
  options?: QuestionOption[];
  grading_key?: QuestionGradingKey;
  created_at: string;
  updated_at: string;
}

export interface QuizSettings {
  shuffle_questions: boolean;
  shuffle_options: boolean;
  allow_partial_credit: boolean;
  enable_negative_marking: boolean;
  [key: string]: unknown;
}

export interface Quiz {
  id: string;
  teacher_id: string;
  class_id?: string;
  title: string;
  description?: string;
  topic?: string;
  difficulty: 'easy' | 'medium' | 'hard';
  is_published: boolean;
  is_archived: boolean;
  time_limit_minutes?: number;
  attempt_limit: number;
  passing_score: number;
  allow_previous_editing: boolean;
  feedback_release: 'immediate_score' | 'post_exam' | 'manual_release';
  settings: QuizSettings;
  available_from?: string | null;
  available_until?: string | null;
  questions?: Question[];
  created_at: string;
  updated_at: string;
}

export interface QuestionBank {
  id: string;
  teacher_id: string;
  name: string;
  subject?: string;
  topic?: string;
  difficulty: 'easy' | 'medium' | 'hard';
  description?: string;
  question_count?: number;
  questions?: BankQuestion[];
  created_at: string;
  updated_at: string;
}

export interface BankQuestion {
  id: string;
  bank_id: string;
  type: QuestionType;
  prompt: string;
  clinical_scenario?: string;
  explanation?: string;
  marks: number;
  negative_marks: number;
  allow_partial_credit: boolean;
  media_url?: string;
  metadata?: Record<string, unknown>;
  options?: QuestionOption[];
  grading_key?: QuestionGradingKey;
  tags: string[];
  created_at: string;
  updated_at: string;
}

export interface LiveSession {
  id: string;
  room_code: string;
  teacher_id: string;
  quiz_id: string;
  quiz_title?: string;
  class_id?: string;
  mode: SessionMode;
  status: SessionStatus;
  current_question_index: number;
  allow_guest_join: boolean;
  require_waiting_room: boolean;
  is_locked: boolean;
  total_participants?: number;
  started_at?: string;
  ended_at?: string;
  expires_at?: string;
  created_at: string;
}

export interface Participant {
  id: string;
  session_id: string;
  student_id?: string;
  student_name: string;
  is_approved: boolean;
  joined_at: string;
  last_ping_at: string;
}

export interface Attempt {
  id: string;
  session_id?: string;
  quiz_id: string;
  participant_id?: string;
  student_id?: string;
  attempt_number: number;
  status: AttemptStatus;
  started_at: string;
  submitted_at?: string;
  duration_seconds?: number;
}

export interface Answer {
  id: string;
  attempt_id: string;
  question_id: string;
  selected_option_ids: string[];
  text_response?: string;
  matching_pairs?: Record<string, string>;
  is_flagged_for_review: boolean;
  is_correct?: boolean;
  is_partial?: boolean;
  score_awarded?: number;
  saved_at: string;
}

export interface Result {
  id: string;
  attempt_id: string;
  total_score: number;
  max_possible_score: number;
  percentage: number;
  correct_count: number;
  incorrect_count: number;
  unanswered_count: number;
  passed: boolean;
  is_released_to_student: boolean;
  released_at?: string;
  created_at: string;
}

export interface ClassGroup {
  id: string;
  teacher_id: string;
  name: string;
  section?: string;
  join_code: string;
  description?: string;
  student_count?: number;
  created_at: string;
}
