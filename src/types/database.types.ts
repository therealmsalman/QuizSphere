export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type UserRole = 'admin' | 'teacher' | 'student';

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

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          email: string;
          full_name: string;
          avatar_url: string | null;
          role: UserRole;
          school_or_institution: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email: string;
          full_name: string;
          avatar_url?: string | null;
          role?: UserRole;
          school_or_institution?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          full_name?: string;
          avatar_url?: string | null;
          role?: UserRole;
          school_or_institution?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      classes: {
        Row: {
          id: string;
          teacher_id: string;
          name: string;
          section: string | null;
          join_code: string | null;
          description: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          teacher_id: string;
          name: string;
          section?: string | null;
          join_code?: string | null;
          description?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          teacher_id?: string;
          name?: string;
          section?: string | null;
          join_code?: string | null;
          description?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      class_memberships: {
        Row: {
          id: string;
          class_id: string;
          student_id: string;
          enrolled_at: string;
          status: string;
        };
        Insert: {
          id?: string;
          class_id: string;
          student_id: string;
          enrolled_at?: string;
          status?: string;
        };
        Update: {
          id?: string;
          class_id?: string;
          student_id?: string;
          enrolled_at?: string;
          status?: string;
        };
      };
      quizzes: {
        Row: {
          id: string;
          teacher_id: string;
          class_id: string | null;
          title: string;
          description: string | null;
          topic: string | null;
          difficulty: string;
          is_published: boolean;
          time_limit_minutes: number | null;
          attempt_limit: number;
          passing_score: number;
          allow_previous_editing: boolean;
          feedback_release: string;
          settings: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          teacher_id: string;
          class_id?: string | null;
          title: string;
          description?: string | null;
          topic?: string | null;
          difficulty?: string;
          is_published?: boolean;
          time_limit_minutes?: number | null;
          attempt_limit?: number;
          passing_score?: number;
          allow_previous_editing?: boolean;
          feedback_release?: string;
          settings?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          teacher_id?: string;
          class_id?: string | null;
          title?: string;
          description?: string | null;
          topic?: string | null;
          difficulty?: string;
          is_published?: boolean;
          time_limit_minutes?: number | null;
          attempt_limit?: number;
          passing_score?: number;
          allow_previous_editing?: boolean;
          feedback_release?: string;
          settings?: Json;
          created_at?: string;
          updated_at?: string;
        };
      };
      questions: {
        Row: {
          id: string;
          quiz_id: string;
          order_index: number;
          type: QuestionType;
          prompt: string;
          clinical_scenario: string | null;
          explanation: string | null;
          marks: number;
          negative_marks: number;
          allow_partial_credit: boolean;
          time_limit_seconds: number | null;
          media_url: string | null;
          metadata: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          quiz_id: string;
          order_index?: number;
          type: QuestionType;
          prompt: string;
          clinical_scenario?: string | null;
          explanation?: string | null;
          marks?: number;
          negative_marks?: number;
          allow_partial_credit?: boolean;
          time_limit_seconds?: number | null;
          media_url?: string | null;
          metadata?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          quiz_id?: string;
          order_index?: number;
          type?: QuestionType;
          prompt?: string;
          clinical_scenario?: string | null;
          explanation?: string | null;
          marks?: number;
          negative_marks?: number;
          allow_partial_credit?: boolean;
          time_limit_seconds?: number | null;
          media_url?: string | null;
          metadata?: Json;
          created_at?: string;
          updated_at?: string;
        };
      };
      question_options: {
        Row: {
          id: string;
          question_id: string;
          order_index: number;
          option_text: string;
          media_url: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          question_id: string;
          order_index?: number;
          option_text: string;
          media_url?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          question_id?: string;
          order_index?: number;
          option_text?: string;
          media_url?: string | null;
          created_at?: string;
        };
      };
      question_grading_keys: {
        Row: {
          id: string;
          question_id: string;
          correct_option_ids: string[];
          accepted_text_answers: string[];
          numeric_target: number | null;
          numeric_tolerance: number | null;
          matching_pairs: Json;
          grading_rubric: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          question_id: string;
          correct_option_ids?: string[];
          accepted_text_answers?: string[];
          numeric_target?: number | null;
          numeric_tolerance?: number | null;
          matching_pairs?: Json;
          grading_rubric?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          question_id?: string;
          correct_option_ids?: string[];
          accepted_text_answers?: string[];
          numeric_target?: number | null;
          numeric_tolerance?: number | null;
          matching_pairs?: Json;
          grading_rubric?: string | null;
          created_at?: string;
        };
      };
    };
    Functions: {
      get_user_role: {
        Args: { p_user_id?: string };
        Returns: UserRole;
      };
      is_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_teacher: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      set_user_role: {
        Args: { p_target_user_id: string; p_new_role: UserRole };
        Returns: void;
      };
    };
  };
}
