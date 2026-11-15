import { TEST_QUIZZES, TEST_USER_TEACHER, TEST_USER_STUDENT, TEST_USER_ADMIN, TEST_QUESTION_BANKS } from '../fixtures/testData';
import { calculateQuizResult, StudentResponse } from '../../src/lib/gradingEngine';
import { Question, Quiz } from '../../src/types';

export interface TestDbState {
  profiles: any[];
  quizzes: any[];
  questions: any[];
  question_options: any[];
  question_grading_keys: any[];
  question_banks: any[];
  bank_questions: any[];
  live_sessions: any[];
  session_participants: any[];
  attempts: any[];
  answers: any[];
  results: any[];
  audit_events: any[];
  platform_settings: any[];
  admin_invitations: any[];
  firstAdminClaimed: boolean;
}

let dbState: TestDbState = initDb();

function initDb(): TestDbState {
  const profiles = [
    {
      id: TEST_USER_TEACHER.id,
      email: TEST_USER_TEACHER.email,
      full_name: TEST_USER_TEACHER.full_name,
      role: 'teacher',
      status: 'active',
      school_or_institution: TEST_USER_TEACHER.school_or_institution,
      created_at: TEST_USER_TEACHER.created_at,
      updated_at: TEST_USER_TEACHER.updated_at,
    },
    {
      id: TEST_USER_STUDENT.id,
      email: TEST_USER_STUDENT.email,
      full_name: TEST_USER_STUDENT.full_name,
      role: 'student',
      status: 'active',
      school_or_institution: TEST_USER_STUDENT.school_or_institution,
      created_at: TEST_USER_STUDENT.created_at,
      updated_at: TEST_USER_STUDENT.updated_at,
    },
    {
      id: TEST_USER_ADMIN.id,
      email: TEST_USER_ADMIN.email,
      full_name: TEST_USER_ADMIN.full_name,
      role: 'admin',
      status: 'active',
      school_or_institution: TEST_USER_ADMIN.school_or_institution,
      created_at: TEST_USER_ADMIN.created_at,
      updated_at: TEST_USER_ADMIN.updated_at,
    },
  ];

  const quizzes = TEST_QUIZZES.map((q) => ({
    id: q.id,
    teacher_id: q.teacher_id,
    class_id: q.class_id,
    title: q.title,
    description: q.description,
    topic: q.topic,
    difficulty: q.difficulty,
    is_published: q.is_published,
    is_archived: q.is_archived,
    time_limit_minutes: q.time_limit_minutes,
    attempt_limit: q.attempt_limit,
    passing_score: q.passing_score,
    allow_previous_editing: q.allow_previous_editing,
    feedback_release: q.feedback_release,
    settings: q.settings,
    created_at: q.created_at,
    updated_at: q.updated_at,
  }));

  const questions: any[] = [];
  const question_options: any[] = [];
  const question_grading_keys: any[] = [];

  TEST_QUIZZES.forEach((q) => {
    (q.questions || []).forEach((quest) => {
      questions.push({
        id: quest.id,
        quiz_id: q.id,
        order_index: quest.order_index,
        type: quest.type,
        prompt: quest.prompt,
        explanation: quest.explanation,
        marks: quest.marks,
        negative_marks: quest.negative_marks,
        allow_partial_credit: quest.allow_partial_credit,
        metadata: quest.metadata || {},
        image_url: (quest as any).image_url || quest.media_url,
        created_at: quest.created_at || new Date().toISOString(),
        updated_at: quest.updated_at || new Date().toISOString(),
      });

      if (quest.grading_key) {
        question_grading_keys.push({
          question_id: quest.id,
          grading_rubric: quest.grading_key,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
      }

      (quest.options || []).forEach((opt) => {
        question_options.push({
          id: opt.id,
          question_id: quest.id,
          order_index: opt.order_index,
          option_text: opt.option_text,
          is_correct: opt.is_correct,
          feedback: (opt as any).feedback,
          created_at: new Date().toISOString(),
        });
      });
    });
  });

  const question_banks = TEST_QUESTION_BANKS.map((b) => ({
    id: b.id,
    teacher_id: b.teacher_id,
    name: b.name,
    subject: b.subject,
    topic: b.topic,
    difficulty: b.difficulty,
    description: b.description,
    question_count: b.question_count,
    created_at: b.created_at,
    updated_at: b.updated_at,
  }));

  const platform_settings = [
    { key: 'maintenance_mode', value: false, updated_at: new Date().toISOString() },
    { key: 'first_admin_claimed', value: false, updated_at: new Date().toISOString() },
  ];

  return {
    profiles,
    quizzes,
    questions,
    question_options,
    question_grading_keys,
    question_banks,
    bank_questions: [],
    live_sessions: [
      {
        id: 'sess-demo-001',
        room_code: 'BIO101',
        quiz_id: 'qz-001',
        quiz_title: 'Cellular Respiration & Krebs Cycle Mastery',
        teacher_id: TEST_USER_TEACHER.id,
        status: 'active',
        started_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
      },
    ],
    session_participants: [
      { id: 'part-demo-001', session_id: 'sess-demo-001', user_id: 'usr-alex', student_name: 'Alex Rivera', status: 'active', is_approved: true, score: 9.0, joined_at: new Date().toISOString() },
      { id: 'part-demo-002', session_id: 'sess-demo-001', user_id: 'usr-maya', student_name: 'Maya Chen', status: 'active', is_approved: true, score: 11.0, joined_at: new Date().toISOString() },
      { id: 'part-demo-003', session_id: 'sess-demo-001', user_id: 'usr-liam', student_name: 'Liam Vance', status: 'active', is_approved: true, score: 8.0, joined_at: new Date().toISOString() },
      { id: 'part-demo-004', session_id: 'sess-demo-001', user_id: 'usr-chloe', student_name: 'Chloe Zhang', status: 'active', is_approved: true, score: 5.0, joined_at: new Date().toISOString() },
      { id: 'part-demo-005', session_id: 'sess-demo-001', user_id: 'usr-noah', student_name: 'Noah Patel', status: 'active', is_approved: true, score: 4.0, joined_at: new Date().toISOString() },
    ],
    attempts: [
      { id: 'att-demo-001', session_id: 'sess-demo-001', quiz_id: 'qz-001', student_id: 'usr-alex', participant_id: 'part-demo-001', status: 'submitted', total_score: 9.0, max_possible_score: 11.0, percentage: 81.82, started_at: new Date().toISOString(), submitted_at: new Date().toISOString(), created_at: new Date().toISOString() },
      { id: 'att-demo-002', session_id: 'sess-demo-001', quiz_id: 'qz-001', student_id: 'usr-maya', participant_id: 'part-demo-002', status: 'submitted', total_score: 11.0, max_possible_score: 11.0, percentage: 100.0, started_at: new Date().toISOString(), submitted_at: new Date().toISOString(), created_at: new Date().toISOString() },
      { id: 'att-demo-003', session_id: 'sess-demo-001', quiz_id: 'qz-001', student_id: 'usr-liam', participant_id: 'part-demo-003', status: 'submitted', total_score: 8.0, max_possible_score: 11.0, percentage: 72.73, started_at: new Date().toISOString(), submitted_at: new Date().toISOString(), created_at: new Date().toISOString() },
      { id: 'att-demo-004', session_id: 'sess-demo-001', quiz_id: 'qz-001', student_id: 'usr-chloe', participant_id: 'part-demo-004', status: 'submitted', total_score: 5.0, max_possible_score: 11.0, percentage: 45.45, started_at: new Date().toISOString(), submitted_at: new Date().toISOString(), created_at: new Date().toISOString() },
      { id: 'att-demo-005', session_id: 'sess-demo-001', quiz_id: 'qz-001', student_id: 'usr-noah', participant_id: 'part-demo-005', status: 'submitted', total_score: 4.0, max_possible_score: 11.0, percentage: 36.36, started_at: new Date().toISOString(), submitted_at: new Date().toISOString(), created_at: new Date().toISOString() },
    ],
    answers: [
      { id: 'ans-demo-001', attempt_id: 'att-demo-001', participant_id: 'part-demo-001', question_id: 'q-101', selected_option_ids: ['opt-101b'], score_awarded: 2.0, is_correct: true, is_unanswered: false, submitted_at: new Date().toISOString() },
      { id: 'ans-demo-002', attempt_id: 'att-demo-002', participant_id: 'part-demo-002', question_id: 'q-101', selected_option_ids: ['opt-101b'], score_awarded: 2.0, is_correct: true, is_unanswered: false, submitted_at: new Date().toISOString() },
      { id: 'ans-demo-003', attempt_id: 'att-demo-003', participant_id: 'part-demo-003', question_id: 'q-101', selected_option_ids: ['opt-101b'], score_awarded: 2.0, is_correct: true, is_unanswered: false, submitted_at: new Date().toISOString() },
      { id: 'ans-demo-004', attempt_id: 'att-demo-004', participant_id: 'part-demo-004', question_id: 'q-101', selected_option_ids: ['opt-101a'], score_awarded: 0.0, is_correct: false, is_unanswered: false, submitted_at: new Date().toISOString() },
      { id: 'ans-demo-005', attempt_id: 'att-demo-005', participant_id: 'part-demo-005', question_id: 'q-101', selected_option_ids: ['opt-101a'], score_awarded: 0.0, is_correct: false, is_unanswered: false, submitted_at: new Date().toISOString() },
    ],
    results: [
      { id: 'res-demo-001', attempt_id: 'att-demo-001', session_id: 'sess-demo-001', student_id: 'usr-alex', total_score: 9.0, max_possible_score: 11.0, percentage: 81.82, correct_count: 4, incorrect_count: 1, partial_count: 0, unanswered_count: 0, passed: true, is_released_to_student: true, released_at: new Date().toISOString(), created_at: new Date().toISOString() },
      { id: 'res-demo-002', attempt_id: 'att-demo-002', session_id: 'sess-demo-001', student_id: 'usr-maya', total_score: 11.0, max_possible_score: 11.0, percentage: 100.0, correct_count: 5, incorrect_count: 0, partial_count: 0, unanswered_count: 0, passed: true, is_released_to_student: true, released_at: new Date().toISOString(), created_at: new Date().toISOString() },
      { id: 'res-demo-003', attempt_id: 'att-demo-003', session_id: 'sess-demo-001', student_id: 'usr-liam', total_score: 8.0, max_possible_score: 11.0, percentage: 72.73, correct_count: 3, incorrect_count: 1, partial_count: 1, unanswered_count: 0, passed: true, is_released_to_student: true, released_at: new Date().toISOString(), created_at: new Date().toISOString() },
      { id: 'res-demo-004', attempt_id: 'att-demo-004', session_id: 'sess-demo-001', student_id: 'usr-chloe', total_score: 5.0, max_possible_score: 11.0, percentage: 45.45, correct_count: 2, incorrect_count: 3, partial_count: 0, unanswered_count: 0, passed: false, is_released_to_student: true, released_at: new Date().toISOString(), created_at: new Date().toISOString() },
      { id: 'res-demo-005', attempt_id: 'att-demo-005', session_id: 'sess-demo-001', student_id: 'usr-noah', total_score: 4.0, max_possible_score: 11.0, percentage: 36.36, correct_count: 1, incorrect_count: 4, partial_count: 0, unanswered_count: 0, passed: false, is_released_to_student: true, released_at: new Date().toISOString(), created_at: new Date().toISOString() },
    ],
    audit_events: [
      {
        id: 'aud-001',
        event_type: 'USER_LOGIN',
        action: 'LOGIN',
        created_at: new Date().toISOString(),
      },
    ],
    platform_settings,
    admin_invitations: [],
    firstAdminClaimed: false,
  };
}

export function resetTestDb() {
  dbState = initDb();
}

export function getTestDbState(): TestDbState {
  return dbState;
}

class QueryBuilder {
  private tableName: keyof TestDbState;
  private filters: ((row: any) => boolean)[] = [];
  private orderFn?: (a: any, b: any) => number;
  private isSingle = false;
  private isMaybeSingle = false;
  private queryOptions?: { count?: 'exact'; head?: boolean };
  private limitCount?: number;

  constructor(tableName: keyof TestDbState) {
    this.tableName = tableName;
  }

  select(_fields = '*', options?: any) {
    this.queryOptions = options;
    return this;
  }

  eq(column: string, value: any) {
    this.filters.push((row) => row[column] === value);
    return this;
  }

  neq(column: string, value: any) {
    this.filters.push((row) => row[column] !== value);
    return this;
  }

  in(column: string, values: any[]) {
    this.filters.push((row) => values.includes(row[column]));
    return this;
  }

  ilike(column: string, pattern: string) {
    const clean = pattern.replace(/%/g, '').toLowerCase();
    this.filters.push((row) => String(row[column] || '').toLowerCase().includes(clean));
    return this;
  }

  or(filterStr: string) {
    // Basic support for "column.ilike.%val%,column2.ilike.%val%"
    const parts = filterStr.split(',').map((p) => p.trim());
    this.filters.push((row) => {
      return parts.some((part) => {
        const [col, op, val] = part.split('.');
        if (op === 'ilike' && col && val) {
          const clean = val.replace(/%/g, '').toLowerCase();
          return String(row[col] || '').toLowerCase().includes(clean);
        }
        return false;
      });
    });
    return this;
  }

  order(column: string, options?: { ascending?: boolean }) {
    const ascending = options?.ascending ?? true;
    this.orderFn = (a, b) => {
      const valA = a[column];
      const valB = b[column];
      if (valA < valB) return ascending ? -1 : 1;
      if (valA > valB) return ascending ? 1 : -1;
      return 0;
    };
    return this;
  }

  limit(count: number) {
    this.limitCount = count;
    return this;
  }

  single() {
    this.isSingle = true;
    return this;
  }

  maybeSingle() {
    this.isMaybeSingle = true;
    return this;
  }

  private operation: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
  private operationData: any = null;

  insert(data: any | any[]) {
    this.operation = 'insert';
    this.operationData = data;
    return this;
  }

  update(patch: any) {
    this.operation = 'update';
    this.operationData = patch;
    return this;
  }

  upsert(data: any | any[], _options?: any) {
    this.operation = 'upsert';
    this.operationData = data;
    return this;
  }

  delete() {
    this.operation = 'delete';
    return this;
  }

  private execute() {
    const table = (dbState[this.tableName] || []) as any[];

    if (this.operation === 'insert') {
      const items = Array.isArray(this.operationData) ? this.operationData : [this.operationData];
      const created = items.map((item) => ({
        id: item.id || `gen-${Math.random().toString(36).substring(2, 9)}`,
        created_at: item.created_at || new Date().toISOString(),
        updated_at: item.updated_at || new Date().toISOString(),
        ...item,
      }));
      table.push(...created);
      const res = Array.isArray(this.operationData) ? created : (this.isSingle ? created[0] : created);
      return { data: this.isSingle ? created[0] : res, error: null };
    }

    if (this.operation === 'update') {
      const matching = table.filter((row) => this.filters.every((f) => f(row)));
      matching.forEach((row) => {
        Object.assign(row, this.operationData, { updated_at: new Date().toISOString() });
      });
      return { data: this.isSingle ? matching[0] || null : matching, error: null };
    }

    if (this.operation === 'upsert') {
      const items = Array.isArray(this.operationData) ? this.operationData : [this.operationData];
      const result: any[] = [];
      items.forEach((item) => {
        const idx = table.findIndex(
          (row) =>
            (item.id && row.id === item.id) ||
            (item.key && row.key === item.key) ||
            (item.question_id && row.question_id === item.question_id)
        );
        if (idx >= 0) {
          table[idx] = { ...table[idx], ...item, updated_at: new Date().toISOString() };
          result.push(table[idx]);
        } else {
          const row = {
            id: item.id || `gen-${Math.random().toString(36).substring(2, 9)}`,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            ...item,
          };
          table.push(row);
          result.push(row);
        }
      });
      return { data: this.isSingle ? result[0] : (Array.isArray(this.operationData) ? result : result[0]), error: null };
    }

    if (this.operation === 'delete') {
      const remaining = table.filter((row) => !this.filters.every((f) => f(row)));
      (dbState as any)[this.tableName] = remaining;
      return { data: null, error: null };
    }

    // Default: 'select'
    let rows = table.filter((row) => this.filters.every((f) => f(row)));

    if (this.orderFn) {
      rows.sort(this.orderFn);
    }

    if (this.limitCount !== undefined) {
      rows = rows.slice(0, this.limitCount);
    }

    if (this.tableName === 'live_sessions') {
      rows = rows.map((r) => {
        const teacher = dbState.profiles.find((p) => p.id === r.teacher_id);
        return {
          ...r,
          profiles: teacher ? { full_name: teacher.full_name, email: teacher.email } : null,
        };
      });
    }

    const count = rows.length;
    if (this.queryOptions?.head) {
      return { data: null, count, error: null };
    }

    if (this.isSingle) {
      if (rows.length === 0) {
        return { data: null, count: 0, error: { message: 'Row not found', code: 'PGRST116' } };
      }
      return { data: JSON.parse(JSON.stringify(rows[0])), count: 1, error: null };
    }

    if (this.isMaybeSingle) {
      return { data: rows.length > 0 ? JSON.parse(JSON.stringify(rows[0])) : null, count, error: null };
    }

    return { data: JSON.parse(JSON.stringify(rows)), count, error: null };
  }

  then(onfulfilled?: (value: any) => any, onrejected?: (reason: any) => any) {
    const result = this.execute();
    return Promise.resolve(result).then(onfulfilled, onrejected);
  }
}

export const mockSupabase: any = {
  from(tableName: keyof TestDbState) {
    return new QueryBuilder(tableName);
  },

  async rpc(funcName: string, params: any = {}) {
    if (funcName === 'duplicate_quiz') {
      const original = dbState.quizzes.find((q) => q.id === params.p_quiz_id);
      if (!original) {
        return { data: null, error: { message: 'Original quiz not found.' } };
      }
      const newQuizId = `qz-dup-${Date.now()}`;
      const clonedQuiz = {
        ...original,
        id: newQuizId,
        title: params.p_new_title || `${original.title} (Copy)`,
        is_published: false,
        is_archived: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      dbState.quizzes.push(clonedQuiz);

      // Clone questions and options
      const originalQuestions = dbState.questions.filter((q) => q.quiz_id === original.id);
      originalQuestions.forEach((q) => {
        const newQuestionId = `q-dup-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
        dbState.questions.push({
          ...q,
          id: newQuestionId,
          quiz_id: newQuizId,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });

        const originalOptions = dbState.question_options.filter((opt) => opt.question_id === q.id);
        originalOptions.forEach((opt) => {
          dbState.question_options.push({
            ...opt,
            id: `opt-dup-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            question_id: newQuestionId,
            created_at: new Date().toISOString(),
          });
        });
      });

      return { data: newQuizId, error: null };
    }

    if (funcName === 'is_first_admin_setup_available') {
      const claimed = dbState.platform_settings.find((s) => s.key === 'first_admin_claimed')?.value;
      return { data: !claimed, error: null };
    }

    if (funcName === 'setup_first_admin') {
      const validKeys = ['QS_MASTER_SETUP_2026_KEY', 'QUIZSPHERE-MASTER-SETUP-2026'];
      if (!validKeys.includes(params.p_setup_key?.trim()?.toUpperCase())) {
        return { data: null, error: { message: 'Invalid master setup key.' } };
      }
      const setting = dbState.platform_settings.find((s) => s.key === 'first_admin_claimed');
      if (setting && setting.value === true) {
        return { data: null, error: { message: 'First administrator has already been claimed.' } };
      }
      if (setting) setting.value = true;
      dbState.firstAdminClaimed = true;
      const lastUser = dbState.profiles[dbState.profiles.length - 1];
      if (lastUser) lastUser.role = 'admin';
      return { data: { success: true, message: 'Administrator role successfully granted.' }, error: null };
    }

    if (funcName === 'create_admin_invitation') {
      const token = `inv-${Math.random().toString(36).substring(2, 10)}`;
      const invitation = {
        id: `inv-${Date.now()}`,
        token,
        invited_email: params.p_invited_email,
        expires_at: new Date(Date.now() + (params.p_expires_days || 7) * 86400000).toISOString(),
        is_claimed: false,
        created_at: new Date().toISOString(),
      };
      dbState.admin_invitations.push(invitation);
      return {
        data: {
          invitation_id: invitation.id,
          token,
          invited_email: invitation.invited_email,
          expires_at: invitation.expires_at,
        },
        error: null,
      };
    }

    if (funcName === 'claim_admin_invitation') {
      const inv = dbState.admin_invitations.find((i) => i.token === params.p_token && !i.is_claimed);
      if (!inv) {
        return { data: null, error: { message: 'Invalid or expired invitation token.' } };
      }
      inv.is_claimed = true;
      const lastUser = dbState.profiles[dbState.profiles.length - 1];
      if (lastUser) lastUser.role = 'admin';
      return { data: { success: true, message: 'Admin invitation claimed successfully.' }, error: null };
    }

    if (funcName === 'admin_get_platform_metrics') {
      return {
        data: {
          total_users: dbState.profiles.length,
          total_teachers: dbState.profiles.filter((p) => p.role === 'teacher').length,
          total_students: dbState.profiles.filter((p) => p.role === 'student').length,
          total_admins: dbState.profiles.filter((p) => p.role === 'admin').length,
          active_live_rooms: dbState.live_sessions.filter((s) => s.status === 'active').length,
          total_quizzes: dbState.quizzes.length,
          total_completed_attempts: dbState.attempts.filter((a) => a.status === 'submitted' || a.status === 'graded').length,
          total_audit_events: dbState.audit_events.length,
        },
        error: null,
      };
    }

    if (funcName === 'admin_set_user_role') {
      const user = dbState.profiles.find((p) => p.id === params.p_target_user_id);
      if (user) user.role = params.p_new_role;
      dbState.audit_events.unshift({
        id: `aud-${Date.now()}`,
        event_type: 'SECURITY_ROLE_CHANGE',
        action: 'UPDATE_ROLE',
        entity_id: params.p_target_user_id,
        payload: { new_role: params.p_new_role },
        created_at: new Date().toISOString(),
      });
      return { data: null, error: null };
    }

    if (funcName === 'admin_set_user_status') {
      const user = dbState.profiles.find((p) => p.id === params.p_target_user_id);
      if (user) {
        user.is_suspended = params.p_is_suspended;
        user.status = params.p_is_suspended ? 'suspended' : 'active';
      }
      dbState.audit_events.unshift({
        id: `aud-${Date.now()}`,
        event_type: 'USER_STATUS_CHANGE',
        action: params.p_is_suspended ? 'SUSPEND_USER' : 'ACTIVATE_USER',
        entity_id: params.p_target_user_id,
        payload: { is_suspended: params.p_is_suspended },
        created_at: new Date().toISOString(),
      });
      return { data: null, error: null };
    }

    if (funcName === 'admin_terminate_session') {
      const sess = dbState.live_sessions.find((s) => s.id === params.p_session_id);
      if (sess) {
        sess.status = 'terminated';
        dbState.audit_events.unshift({
          id: `aud-${Date.now()}`,
          event_type: 'EMERGENCY_ROOM_KILL',
          action: 'KILL_ROOM',
          entity_id: sess.id,
          payload: { room_code: sess.room_code },
          created_at: new Date().toISOString(),
        });
      }
      return { data: null, error: null };
    }

    if (funcName === 'admin_update_platform_setting') {
      let parsedVal = params.p_value;
      try {
        parsedVal = JSON.parse(params.p_value);
      } catch {}
      const existing = dbState.platform_settings.find((s) => s.key === params.p_key);
      if (existing) {
        existing.value = parsedVal;
      } else {
        dbState.platform_settings.push({ key: params.p_key, value: parsedVal, updated_at: new Date().toISOString() });
      }
      dbState.audit_events.unshift({
        id: `aud-${Date.now()}`,
        event_type: 'PLATFORM_SETTING_CHANGE',
        action: 'UPDATE_SETTING',
        payload: { key: params.p_key, value: parsedVal },
        created_at: new Date().toISOString(),
      });
      return { data: null, error: null };
    }

    if (funcName === 'create_live_session') {
      const sessId = `sess-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
      const session = {
        id: sessId,
        session_id: sessId,
        room_code: params.p_room_code,
        quiz_id: params.p_quiz_id,
        teacher_id: params.p_teacher_id,
        class_id: params.p_class_id || null,
        mode: params.p_mode || 'student_paced',
        status: 'waiting',
        current_question_index: 0,
        is_locked: false,
        require_waiting_room: Boolean(params.p_require_waiting_room),
        allow_guest_join: params.p_allow_guest_join ?? true,
        expires_at:
          params.p_duration_minutes !== undefined && params.p_duration_minutes !== null
            ? new Date(Date.now() + params.p_duration_minutes * 60000).toISOString()
            : params.p_expires_at || null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      dbState.live_sessions.push(session);
      return { data: session, error: null };
    }

    if (funcName === 'delete_quiz') {
      dbState.quizzes = dbState.quizzes.filter((q) => q.id !== params.p_quiz_id);
      dbState.live_sessions = dbState.live_sessions.filter((s) => s.quiz_id !== params.p_quiz_id);
      dbState.attempts = dbState.attempts.filter((a) => a.quiz_id !== params.p_quiz_id);
      return { data: true, error: null };
    }

    if (funcName === 'join_live_session') {
      const session = dbState.live_sessions.find((s) => s.room_code === params.p_room_code);
      if (!session) {
        return { data: null, error: { message: 'Invalid room code.' } };
      }
      if (session.is_locked) {
        return { data: null, error: { message: 'This live session is locked.' } };
      }
      if (session.expires_at && new Date(session.expires_at) < new Date()) {
        return { data: null, error: { message: 'Session deadline has expired.' } };
      }

      let participant = dbState.session_participants.find(
        (p) =>
          p.session_id === session.id &&
          ((params.p_join_token && (p as Record<string, unknown>).join_token === params.p_join_token) ||
            (!params.p_join_token && p.student_name === params.p_student_name))
      );

      if (!participant) {
        participant = {
          id: `part-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          session_id: session.id,
          user_id: params.p_user_id || null,
          join_token: params.p_join_token || null,
          student_name: params.p_student_name,
          status: session.require_waiting_room ? 'waiting' : 'active',
          is_approved: !session.require_waiting_room,
          joined_at: new Date().toISOString(),
          last_active_at: new Date().toISOString(),
        };
        dbState.session_participants.push(participant);
      }

      const quiz = dbState.quizzes.find((q) => q.id === session.quiz_id);
      const attemptLimit = Math.max(1, Number(quiz?.attempt_limit) || 1);

      let attempt = dbState.attempts.find(
        (a) => a.session_id === session.id && a.participant_id === participant!.id && a.status === 'in_progress'
      );
      if (!attempt) {
        const participantAttempts = dbState.attempts.filter(
          (a) => a.session_id === session.id && a.participant_id === participant!.id
        );
        if (participantAttempts.length >= attemptLimit) {
          return {
            data: null,
            error: {
              message: `You have already completed this assessment (maximum ${attemptLimit} ${attemptLimit === 1 ? 'attempt' : 'attempts'} allowed).`,
            },
          };
        }
        const maxAttemptNumber = participantAttempts.reduce(
          (max, item) => Math.max(max, Number((item as Record<string, unknown>).attempt_number) || 1),
          0
        );
        attempt = {
          id: `att-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          session_id: session.id,
          quiz_id: session.quiz_id,
          student_id: params.p_user_id || participant.id,
          participant_id: participant.id,
          attempt_number: maxAttemptNumber + 1,
          status: 'in_progress',
          started_at: new Date().toISOString(),
          created_at: new Date().toISOString(),
        };
        dbState.attempts.push(attempt);
      }
      const rawLimit =
        quiz?.time_limit_minutes !== undefined && quiz.time_limit_minutes !== null && quiz.time_limit_minutes > 0
          ? Number(quiz.time_limit_minutes)
          : null;
      const expiresRemaining = session.expires_at
        ? Math.max(0, Math.floor((new Date(session.expires_at).getTime() - Date.now()) / 1000))
        : null;
      const studentStartedAt = (attempt as Record<string, unknown>).student_started_at as string | undefined;

      let hasTimeLimit = false;
      let timeLimitMinutes = 0;
      let remainingSeconds = 0;

      if (rawLimit !== null) {
        hasTimeLimit = true;
        timeLimitMinutes = rawLimit;
        const elapsed = studentStartedAt
          ? Math.max(0, Math.floor((Date.now() - new Date(studentStartedAt).getTime()) / 1000))
          : 0;
        remainingSeconds = Math.max(0, rawLimit * 60 - elapsed);
        if (expiresRemaining !== null) {
          remainingSeconds = Math.min(remainingSeconds, expiresRemaining);
        }
      } else if (session.expires_at) {
        hasTimeLimit = true;
        remainingSeconds = expiresRemaining ?? 0;
        timeLimitMinutes = Math.max(1, Math.ceil(remainingSeconds / 60));
      }

      return {
        data: {
          session_id: session.id,
          room_code: session.room_code,
          quiz_id: session.quiz_id,
          mode: session.mode,
          status: session.status,
          current_question_index: session.current_question_index || 0,
          participant_id: participant.id,
          student_name: participant.student_name,
          is_approved: Boolean(participant.is_approved || participant.status === 'active'),
          attempt_id: attempt.id,
          attempt_number: (attempt as Record<string, unknown>).attempt_number || 1,
          expires_at: session.expires_at,
          quiz_title: quiz?.title || 'Assessment',
          quiz_description: quiz?.description || null,
          quiz_topic: quiz?.topic || null,
          quiz_difficulty: quiz?.difficulty || 'medium',
          time_limit_minutes: timeLimitMinutes,
          has_time_limit: hasTimeLimit,
          has_started: Boolean(studentStartedAt),
          remaining_seconds: remainingSeconds,
        },
        error: null,
      };
    }

    if (funcName === 'get_student_assessment_policy') {
      const attempt = dbState.attempts.find((a) => a.id === params.p_attempt_id);
      const quiz = attempt ? dbState.quizzes.find((q) => q.id === attempt.quiz_id) : undefined;
      return {
        data: {
          allow_previous_editing: (quiz?.settings as Record<string, unknown> | undefined)?.allow_previous_editing !== false,
        },
        error: null,
      };
    }

    if (funcName === 'start_student_assessment') {
      const attempt = dbState.attempts.find(
        (a) => a.id === params.p_attempt_id && a.participant_id === params.p_participant_id
      ) as Record<string, any> | undefined;
      if (!attempt) {
        return { data: null, error: { message: 'Assessment attempt was not found for this participant.' } };
      }
      const session = dbState.live_sessions.find((s) => s.id === attempt.session_id);
      if (!session || session.status !== 'active') {
        return { data: null, error: { message: 'The instructor has not started this assessment yet.' } };
      }
      if (session.expires_at && new Date(session.expires_at) <= new Date()) {
        return { data: null, error: { message: 'The assessment deadline has expired.' } };
      }
      const quiz = dbState.quizzes.find((q) => q.id === attempt.quiz_id);
      if (!attempt.student_started_at) {
        attempt.student_started_at = new Date().toISOString();
        attempt.started_at = attempt.student_started_at;
      }

      const rawLimit =
        quiz?.time_limit_minutes !== undefined && quiz.time_limit_minutes !== null && quiz.time_limit_minutes > 0
          ? Number(quiz.time_limit_minutes)
          : null;
      const expiresRemaining = session.expires_at
        ? Math.max(0, Math.floor((new Date(session.expires_at).getTime() - Date.now()) / 1000))
        : null;

      let hasTimeLimit = false;
      let timeLimitMinutes = 0;
      let remainingSeconds = 0;

      if (rawLimit !== null) {
        hasTimeLimit = true;
        timeLimitMinutes = rawLimit;
        const elapsed = Math.max(
          0,
          Math.floor((Date.now() - new Date(attempt.student_started_at).getTime()) / 1000)
        );
        remainingSeconds = Math.max(0, rawLimit * 60 - elapsed);
        if (expiresRemaining !== null) {
          remainingSeconds = Math.min(remainingSeconds, expiresRemaining);
        }
      } else if (session.expires_at) {
        hasTimeLimit = true;
        remainingSeconds = expiresRemaining ?? 0;
        timeLimitMinutes = Math.max(1, Math.ceil(remainingSeconds / 60));
      }

      return {
        data: {
          remaining_seconds: remainingSeconds,
          has_time_limit: hasTimeLimit,
          time_limit_minutes: timeLimitMinutes,
        },
        error: null,
      };
    }

    if (funcName === 'get_session_sanitized_questions') {
      const session = dbState.live_sessions.find((s) => s.id === params.p_session_id);
      if (!session) return { data: [], error: null };

      const qs = dbState.questions.filter((q) => q.quiz_id === session.quiz_id);
      const sanitized = qs.map((q) => {
        const opts = dbState.question_options
          .filter((opt) => opt.question_id === q.id)
          .map((opt) => ({
            id: opt.id,
            question_id: opt.question_id,
            order_index: opt.order_index,
            option_text: opt.option_text,
            // Strictly omit is_correct and feedback
          }));

        return {
          id: q.id,
          quiz_id: q.quiz_id,
          order_index: q.order_index,
          type: q.type,
          prompt: q.prompt,
          marks: q.marks,
          negative_marks: q.negative_marks,
          allow_partial_credit: q.allow_partial_credit,
          metadata: q.metadata,
          image_url: q.image_url,
          options: opts,
          // Strictly omit explanation and grading_key
        };
      });

      return { data: sanitized, error: null };
    }

    if (funcName === 'autosave_answer') {
      const attempt = dbState.attempts.find((a) => a.id === params.p_attempt_id);
      if (attempt && (attempt.status === 'submitted' || attempt.status === 'graded')) {
        return { data: null, error: { message: 'Attempt is already submitted.' } };
      }

      const sessionId = params.p_session_id || attempt?.session_id;
      const session = dbState.live_sessions.find((s) => s.id === sessionId);
      if (session && session.expires_at && new Date(session.expires_at) < new Date()) {
        return { data: null, error: { message: 'Session deadline has expired.' } };
      }
      if (session && session.is_locked) {
        return { data: null, error: { message: 'Session is locked.' } };
      }

      const existingIdx = dbState.answers.findIndex(
        (ans) => ans.attempt_id === params.p_attempt_id && ans.question_id === params.p_question_id
      );

      const ansRecord = {
        id: existingIdx >= 0 ? dbState.answers[existingIdx].id : `ans-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        attempt_id: params.p_attempt_id,
        participant_id: params.p_participant_id || attempt?.participant_id,
        question_id: params.p_question_id,
        selected_option_ids: params.p_selected_option_ids || [],
        text_response: params.p_text_response || null,
        numeric_response: params.p_numeric_response ?? null,
        matching_pairs: params.p_matching_pairs || null,
        is_flagged_for_review: Boolean(params.p_is_flagged),
        submitted_at: new Date().toISOString(),
      };

      if (existingIdx >= 0) {
        dbState.answers[existingIdx] = ansRecord;
      } else {
        dbState.answers.push(ansRecord);
      }

      return { data: ansRecord, error: null };
    }

    if (funcName === 'submit_attempt') {
      const attempt = dbState.attempts.find((a) => a.id === params.p_attempt_id);
      if (!attempt) {
        return { data: null, error: { message: 'Attempt not found.' } };
      }

      // Check if already submitted (idempotency)
      const existingResult = dbState.results.find((r) => r.attempt_id === attempt.id);
      if (existingResult) {
        return { data: existingResult, error: null };
      }

      if (attempt.status !== 'in_progress' && attempt.status !== 'timed_out') {
        return { data: null, error: { message: `Attempt is ${attempt.status} and cannot be graded.` } };
      }

      // Retrieve full questions and options with correct flags
      const rawQuestions = dbState.questions.filter((q) => q.quiz_id === attempt.quiz_id);
      const fullQuestions: Question[] = rawQuestions.map((q) => {
        const opts = dbState.question_options.filter((opt) => opt.question_id === q.id);
        const gk = dbState.question_grading_keys.find((g) => g.question_id === q.id);
        const correctSet = new Set(
          gk?.correct_option_ids ||
          (Array.isArray((gk as any)?.grading_rubric?.correct_option_ids) ? (gk as any).grading_rubric.correct_option_ids : [])
        );
        const enrichedOpts = opts.map((opt) => ({
          ...opt,
          is_correct: correctSet.has(opt.id) || Boolean(opt.is_correct),
        }));

        const keyObj = gk
          ? {
              id: (gk as any).id || `key-${q.id}`,
              question_id: q.id,
              correct_option_ids: gk.correct_option_ids || (Array.isArray((gk as any).grading_rubric?.correct_option_ids) ? (gk as any).grading_rubric.correct_option_ids : []),
              accepted_text_answers: (gk as any).accepted_text_answers || (gk as any).grading_rubric?.accepted_text_answers || [],
              numeric_target: (gk as any).numeric_target ?? (gk as any).grading_rubric?.numeric_target ?? (q.metadata as any)?.numeric_target,
              numeric_tolerance: (gk as any).numeric_tolerance ?? (gk as any).grading_rubric?.numeric_tolerance ?? (q.metadata as any)?.numeric_tolerance,
              matching_pairs: (gk as any).matching_pairs || (gk as any).grading_rubric?.matching_pairs || [],
              grading_rubric: (gk as any).grading_rubric,
            }
          : undefined;

        return {
          ...q,
          options: enrichedOpts,
          grading_key: keyObj as any,
        };
      });

      const attemptAnswers = dbState.answers.filter((a) => a.attempt_id === attempt.id);
      const responsesMap: Record<string, StudentResponse> = {};
      attemptAnswers.forEach((a) => {
        responsesMap[a.question_id] = {
          question_id: a.question_id,
          selected_option_ids: a.selected_option_ids,
          text_response: a.text_response,
          numeric_response: a.numeric_response,
          matching_pairs: a.matching_pairs,
        };
      });

      const quizRecord = dbState.quizzes.find((q) => q.id === attempt.quiz_id) || {
        id: attempt.quiz_id,
        passing_score: 60,
      };

      const quizWithQuestions: Quiz = {
        ...quizRecord,
        questions: fullQuestions,
      };

      const calcResult = calculateQuizResult(quizWithQuestions, responsesMap);

      calcResult.question_results.forEach((qr) => {
        const ans = attemptAnswers.find((a) => a.question_id === qr.question_id);
        if (ans) {
          ans.score_awarded = qr.score_awarded;
          ans.is_correct = qr.is_correct;
          ans.feedback = qr.feedback;
        }
      });

      attempt.status = 'submitted';
      attempt.submitted_at = new Date().toISOString();
      attempt.total_score = calcResult.total_score;
      attempt.max_possible_score = calcResult.max_possible_score;
      attempt.percentage = calcResult.percentage;

      const newResult = {
        id: `res-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        attempt_id: attempt.id,
        session_id: attempt.session_id,
        student_id: attempt.student_id,
        total_score: calcResult.total_score,
        max_possible_score: calcResult.max_possible_score,
        percentage: calcResult.percentage,
        correct_count: calcResult.correct_count,
        incorrect_count: calcResult.incorrect_count,
        partial_count: calcResult.partial_count,
        unanswered_count: calcResult.unanswered_count,
        passed: calcResult.passed,
        is_released_to_student: false,
        released_at: null,
        created_at: new Date().toISOString(),
      };

      dbState.results.push(newResult);
      return { data: newResult, error: null };
    }

    if (funcName === 'admit_participant') {
      const part = dbState.session_participants.find((p) => p.id === params.p_participant_id);
      if (part) {
        part.status = 'active';
        part.is_approved = true;
      }
      return { data: null, error: null };
    }

    if (funcName === 'override_answer_score') {
      const ans = dbState.answers.find((a) => a.id === params.p_answer_id);
      if (ans) {
        const prevScore = ans.score_awarded || 0;
        const newScore = params.p_manual_score ?? params.p_new_score ?? 0;
        ans.score_awarded = newScore;
        ans.is_manually_graded = true;
        ans.manual_score = newScore;
        ans.manual_feedback = params.p_manual_feedback || null;
        const result = dbState.results.find((r) => r.attempt_id === ans.attempt_id);
        const attempt = dbState.attempts.find((at) => at.id === ans.attempt_id);
        if (result) {
          result.is_manually_adjusted = true;
          result.total_score = (result.total_score || 0) + (newScore - prevScore);
          if (attempt) {
            attempt.total_score = result.total_score;
          }
        }
        return { data: { success: true, attempt_id: ans.attempt_id }, error: null };
      }
      return { data: null, error: { message: 'Answer not found' } };
    }

    if (funcName === 'complete_live_session') {
      const session = dbState.live_sessions.find((s) => s.id === params.p_session_id);
      if (!session) {
        return { data: null, error: { message: 'Live session not found.' } };
      }

      session.status = 'completed';
      session.ended_at = session.ended_at || new Date().toISOString();
      if (session.settings && typeof session.settings === 'object') {
        delete session.settings.paused_remaining_ms;
        delete session.settings.paused_at;
      }

      const openAttempts = dbState.attempts.filter(
        (a) => a.session_id === session.id && (a.status === 'in_progress' || a.status === 'timed_out')
      );
      let finalizedAttempts = 0;
      for (const att of openAttempts) {
        await mockSupabase.rpc('submit_attempt', { p_attempt_id: att.id });
        finalizedAttempts++;
      }

      const quiz = dbState.quizzes.find((q) => q.id === session.quiz_id);
      if (quiz?.feedback_release === 'post_exam') {
        await mockSupabase.rpc('release_session_results', {
          p_session_id: session.id,
          p_is_released: true,
        });
      }

      return {
        data: {
          session_id: session.id,
          status: session.status,
          ended_at: session.ended_at,
          finalized_attempts: finalizedAttempts,
        },
        error: null,
      };
    }

    if (funcName === 'release_session_results') {
      const shouldRelease = params.p_is_released !== undefined
        ? Boolean(params.p_is_released)
        : (params.p_release !== false && params.p_release_to_students !== false);
      let count = 0;
      dbState.results
        .filter((r) => r.session_id === params.p_session_id)
        .forEach((r) => {
          r.is_released_to_student = shouldRelease;
          r.released_at = shouldRelease ? new Date().toISOString() : null;
          count++;
        });
      return { data: count, error: null };
    }

    return { data: null, error: { message: `Unknown RPC function: ${funcName}` } };
  },

  channel(_name: string) {
    return {
      on: () => ({
        subscribe: () => ({
          unsubscribe: () => {},
        }),
      }),
      subscribe: () => ({
        unsubscribe: () => {},
      }),
    };
  },

  auth: {
    getSession: () => Promise.resolve({ data: { session: null }, error: null }),
    getUser: () => Promise.resolve({ data: { user: null }, error: null }),
    onAuthStateChange: () => ({
      data: {
        subscription: {
          unsubscribe: () => {},
        },
      },
    }),
    signInWithPassword: async ({ email }: any) => {
      const user = dbState.profiles.find((p) => p.email === email);
      if (!user) return { data: { user: null, session: null }, error: { message: 'Invalid login credentials' } };
      return { data: { user: { id: user.id, email: user.email }, session: { user: { id: user.id } } }, error: null };
    },
    signUp: async ({ email, options }: any) => {
      const userId = `usr-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
      const profile = {
        id: userId,
        email,
        full_name: options?.data?.full_name || options?.data?.fullName || 'User',
        role: options?.data?.role || 'student',
        school_or_institution: options?.data?.school_or_institution || options?.data?.schoolOrInstitution,
        student_id_number: options?.data?.student_id_number || options?.data?.studentIdNumber,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      dbState.profiles.push(profile);
      return {
        data: {
          user: { id: userId, email },
          session: { user: { id: userId } },
        },
        error: null,
      };
    },
    signOut: () => Promise.resolve({ error: null }),
  },

  storage: {
    from: () => ({
      upload: (path: string) => Promise.resolve({ data: { path }, error: null }),
      getPublicUrl: (path: string) => ({
        data: { publicUrl: `https://aequmgnmjtljnczelnei.supabase.co/storage/v1/object/public/quiz-assets/${path}` },
      }),
    }),
  },
};
