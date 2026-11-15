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

export type SessionMode = 'teacher_paced' | 'student_paced' | 'practice';
export type SessionStatus = 'waiting' | 'active' | 'paused' | 'completed' | 'archived';
export type AttemptStatus = 'in_progress' | 'submitted' | 'graded' | 'timed_out' | 'abandoned';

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
          is_suspended: boolean;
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
          is_suspended?: boolean;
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
          is_suspended?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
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
        Relationships: [];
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
        Relationships: [];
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
          is_archived: boolean;
          time_limit_minutes: number | null;
          attempt_limit: number;
          passing_score: number;
          allow_previous_editing: boolean;
          feedback_release: string;
          settings: Json;
          available_from: string | null;
          available_until: string | null;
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
          is_archived?: boolean;
          time_limit_minutes?: number | null;
          attempt_limit?: number;
          passing_score?: number;
          allow_previous_editing?: boolean;
          feedback_release?: string;
          settings?: Json;
          available_from?: string | null;
          available_until?: string | null;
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
          is_archived?: boolean;
          time_limit_minutes?: number | null;
          attempt_limit?: number;
          passing_score?: number;
          allow_previous_editing?: boolean;
          feedback_release?: string;
          settings?: Json;
          available_from?: string | null;
          available_until?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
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
        Relationships: [];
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
        Relationships: [];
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
        Relationships: [];
      };
      question_banks: {
        Row: {
          id: string;
          teacher_id: string;
          name: string;
          subject: string | null;
          topic: string | null;
          difficulty: string;
          description: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          teacher_id: string;
          name: string;
          subject?: string | null;
          topic?: string | null;
          difficulty?: string;
          description?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          teacher_id?: string;
          name?: string;
          subject?: string | null;
          topic?: string | null;
          difficulty?: string;
          description?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      bank_questions: {
        Row: {
          id: string;
          bank_id: string;
          type: QuestionType;
          prompt: string;
          clinical_scenario: string | null;
          explanation: string | null;
          marks: number;
          negative_marks: number;
          allow_partial_credit: boolean;
          media_url: string | null;
          metadata: Json;
          options: Json;
          grading_key: Json;
          tags: string[];
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          bank_id: string;
          type: QuestionType;
          prompt: string;
          clinical_scenario?: string | null;
          explanation?: string | null;
          marks?: number;
          negative_marks?: number;
          allow_partial_credit?: boolean;
          media_url?: string | null;
          metadata?: Json;
          options?: Json;
          grading_key?: Json;
          tags?: string[];
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          bank_id?: string;
          type?: QuestionType;
          prompt?: string;
          clinical_scenario?: string | null;
          explanation?: string | null;
          marks?: number;
          negative_marks?: number;
          allow_partial_credit?: boolean;
          media_url?: string | null;
          metadata?: Json;
          options?: Json;
          grading_key?: Json;
          tags?: string[];
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      live_sessions: {
        Row: {
          id: string;
          room_code: string;
          teacher_id: string;
          quiz_id: string;
          class_id: string | null;
          mode: SessionMode;
          status: SessionStatus;
          current_question_index: number;
          allow_guest_join: boolean;
          require_waiting_room: boolean;
          is_locked: boolean;
          started_at: string | null;
          ended_at: string | null;
          expires_at: string | null;
          settings: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          room_code: string;
          teacher_id: string;
          quiz_id: string;
          class_id?: string | null;
          mode?: SessionMode;
          status?: SessionStatus;
          current_question_index?: number;
          allow_guest_join?: boolean;
          require_waiting_room?: boolean;
          is_locked?: boolean;
          started_at?: string | null;
          ended_at?: string | null;
          expires_at?: string | null;
          settings?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          room_code?: string;
          teacher_id?: string;
          quiz_id?: string;
          class_id?: string | null;
          mode?: SessionMode;
          status?: SessionStatus;
          current_question_index?: number;
          allow_guest_join?: boolean;
          require_waiting_room?: boolean;
          is_locked?: boolean;
          started_at?: string | null;
          ended_at?: string | null;
          expires_at?: string | null;
          settings?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      participants: {
        Row: {
          id: string;
          session_id: string;
          student_id: string | null;
          student_name: string;
          is_approved: boolean;
          joined_at: string;
          last_ping_at: string;
        };
        Insert: {
          id?: string;
          session_id: string;
          student_id?: string | null;
          student_name: string;
          is_approved?: boolean;
          joined_at?: string;
          last_ping_at?: string;
        };
        Update: {
          id?: string;
          session_id?: string;
          student_id?: string | null;
          student_name?: string;
          is_approved?: boolean;
          joined_at?: string;
          last_ping_at?: string;
        };
        Relationships: [];
      };
      attempts: {
        Row: {
          id: string;
          session_id: string | null;
          quiz_id: string;
          participant_id: string | null;
          student_id: string | null;
          attempt_number: number;
          status: AttemptStatus;
          started_at: string;
          submitted_at: string | null;
          duration_seconds: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          session_id?: string | null;
          quiz_id: string;
          participant_id?: string | null;
          student_id?: string | null;
          attempt_number?: number;
          status?: AttemptStatus;
          started_at?: string;
          submitted_at?: string | null;
          duration_seconds?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          session_id?: string | null;
          quiz_id?: string;
          participant_id?: string | null;
          student_id?: string | null;
          attempt_number?: number;
          status?: AttemptStatus;
          started_at?: string;
          submitted_at?: string | null;
          duration_seconds?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      answers: {
        Row: {
          id: string;
          attempt_id: string;
          question_id: string;
          selected_option_ids: string[];
          text_response: string | null;
          numeric_response: number | null;
          matching_pairs: Json;
          is_flagged_for_review: boolean;
          is_correct: boolean | null;
          is_partial: boolean;
          score_awarded: number;
          saved_at: string;
          graded_at: string | null;
        };
        Insert: {
          id?: string;
          attempt_id: string;
          question_id: string;
          selected_option_ids?: string[];
          text_response?: string | null;
          numeric_response?: number | null;
          matching_pairs?: Json;
          is_flagged_for_review?: boolean;
          is_correct?: boolean | null;
          is_partial?: boolean;
          score_awarded?: number;
          saved_at?: string;
          graded_at?: string | null;
        };
        Update: {
          id?: string;
          attempt_id?: string;
          question_id?: string;
          selected_option_ids?: string[];
          text_response?: string | null;
          numeric_response?: number | null;
          matching_pairs?: Json;
          is_flagged_for_review?: boolean;
          is_correct?: boolean | null;
          is_partial?: boolean;
          score_awarded?: number;
          saved_at?: string;
          graded_at?: string | null;
        };
        Relationships: [];
      };
      results: {
        Row: {
          id: string;
          attempt_id: string;
          total_score: number;
          max_possible_score: number;
          percentage: number;
          correct_count: number;
          incorrect_count: number;
          partial_count: number;
          unanswered_count: number;
          passed: boolean;
          is_released_to_student: boolean;
          released_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          attempt_id: string;
          total_score?: number;
          max_possible_score?: number;
          percentage?: number;
          correct_count?: number;
          incorrect_count?: number;
          partial_count?: number;
          unanswered_count?: number;
          passed?: boolean;
          is_released_to_student?: boolean;
          released_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          attempt_id?: string;
          total_score?: number;
          max_possible_score?: number;
          percentage?: number;
          correct_count?: number;
          incorrect_count?: number;
          partial_count?: number;
          unanswered_count?: number;
          passed?: boolean;
          is_released_to_student?: boolean;
          released_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      audit_events: {
        Row: {
          id: string;
          actor_id: string | null;
          actor_email: string | null;
          event_type: string;
          entity_name: string;
          entity_id: string | null;
          action: string;
          payload: Json;
          ip_address: string | null;
          user_agent: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          actor_id?: string | null;
          actor_email?: string | null;
          event_type: string;
          entity_name: string;
          entity_id?: string | null;
          action: string;
          payload?: Json;
          ip_address?: string | null;
          user_agent?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          actor_id?: string | null;
          actor_email?: string | null;
          event_type?: string;
          entity_name?: string;
          entity_id?: string | null;
          action?: string;
          payload?: Json;
          ip_address?: string | null;
          user_agent?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      platform_settings: {
        Row: {
          key: string;
          value: Json;
          description: string | null;
          updated_by: string | null;
          updated_at: string;
        };
        Insert: {
          key: string;
          value: Json;
          description?: string | null;
          updated_by?: string | null;
          updated_at?: string;
        };
        Update: {
          key?: string;
          value?: Json;
          description?: string | null;
          updated_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      get_student_assessment_history: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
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
      duplicate_quiz: {
        Args: { p_quiz_id: string; p_new_title?: string };
        Returns: string;
      };
      generate_room_code: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      create_live_session: {
        Args: {
          p_quiz_id: string;
          p_mode?: SessionMode;
          p_class_id?: string | null;
          p_duration_minutes?: number | null;
          p_require_waiting_room?: boolean;
          p_allow_guest_join?: boolean;
          p_room_code?: string | null;
          p_expires_at?: string | null;
        };
        Returns: Json;
      };
      complete_live_session: {
        Args: {
          p_session_id: string;
        };
        Returns: Json;
      };
      delete_quiz: {
        Args: {
          p_quiz_id: string;
        };
        Returns: Json;
      };
      join_live_session: {
        Args: {
          p_room_code: string;
          p_student_name: string;
          p_join_token: string;
        };
        Returns: Json;
      };
      start_student_assessment: {
        Args: {
          p_attempt_id: string;
          p_participant_id: string;
        };
        Returns: Json;
      };
      get_student_assessment_policy: {
        Args: {
          p_attempt_id: string;
          p_participant_id: string;
        };
        Returns: Json;
      };
      get_session_sanitized_questions: {
        Args: {
          p_session_id: string;
        };
        Returns: Json;
      };
      autosave_answer: {
        Args: {
          p_attempt_id: string;
          p_question_id: string;
          p_selected_option_ids?: string[];
          p_text_response?: string | null;
          p_numeric_response?: number | null;
          p_matching_pairs?: Json;
          p_is_flagged?: boolean;
        };
        Returns: boolean;
      };
      submit_attempt: {
        Args: {
          p_attempt_id: string;
        };
        Returns: Json;
      };
      override_answer_score: {
        Args: {
          p_answer_id: string;
          p_manual_score: number;
          p_manual_feedback?: string | null;
        };
        Returns: Json;
      };
      release_session_results: {
        Args: {
          p_session_id: string;
          p_is_released: boolean;
        };
        Returns: number;
      };
      get_released_attempt_result: {
        Args: {
          p_attempt_id: string;
          p_participant_id: string;
        };
        Returns: Json;
      };
      get_released_attempt_review: {
        Args: {
          p_attempt_id: string;
          p_participant_id: string;
        };
        Returns: Json;
      };
      get_session_analytics: {
        Args: {
          p_session_id: string;
        };
        Returns: Json;
      };
      admin_set_user_role: {
        Args: {
          p_target_user_id: string;
          p_new_role: UserRole;
        };
        Returns: Json;
      };
      admin_set_user_status: {
        Args: {
          p_target_user_id: string;
          p_is_suspended: boolean;
        };
        Returns: Json;
      };
      admin_terminate_session: {
        Args: {
          p_session_id: string;
        };
        Returns: Json;
      };
      admin_update_platform_setting: {
        Args: {
          p_key: string;
          p_value: Json;
        };
        Returns: Json;
      };
      admin_get_platform_metrics: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      get_audit_events: {
        Args: {
          p_limit?: number;
          p_offset?: number;
          p_event_type?: string | null;
          p_search?: string | null;
        };
        Returns: Json;
      };
      log_audit_event: {
        Args: {
          p_event_type: string;
          p_entity_name: string;
          p_entity_id: string;
          p_action: string;
          p_payload?: Json;
        };
        Returns: string;
      };
    };
    Enums: {
      user_role: UserRole;
      question_type: QuestionType;
      session_mode: SessionMode;
      session_status: SessionStatus;
      attempt_status: AttemptStatus;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
}
