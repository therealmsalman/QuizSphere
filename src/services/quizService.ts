import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { Quiz, Question, QuestionOption, QuestionGradingKey, QuizSettings } from '../types';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const toDatabaseUuid = (id: string | undefined): string =>
  id && UUID_PATTERN.test(id) ? id : crypto.randomUUID();

export const quizService = {
  /**
   * List quizzes belonging to a teacher
   */
  async getQuizzesByTeacher(
    teacherId: string,
    options: { includeArchived?: boolean } = {}
  ): Promise<Quiz[]> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    let query = supabase
      .from('quizzes')
      .select('*')
      .eq('teacher_id', teacherId)
      .order('created_at', { ascending: false });

    if (!options.includeArchived) {
      query = query.eq('is_archived', false);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(`Failed to load quizzes: ${error.message}`);
    }

    if (!data) return [];

    const quizIds = data.map((quiz) => quiz.id);
    const { data: questionRows, error: questionCountError } = await supabase
      .from('questions')
      .select('quiz_id')
      .in('quiz_id', quizIds);

    if (questionCountError) {
      throw new Error(`Failed to load quiz question counts: ${questionCountError.message}`);
    }

    const questionCounts = new Map<string, number>();
    questionRows?.forEach(({ quiz_id }) => {
      questionCounts.set(quiz_id, (questionCounts.get(quiz_id) || 0) + 1);
    });

    return data.map((row) => ({
      id: row.id,
      teacher_id: row.teacher_id,
      class_id: row.class_id ?? undefined,
      title: row.title,
      description: row.description ?? undefined,
      topic: row.topic ?? undefined,
      difficulty: (row.difficulty as 'easy' | 'medium' | 'hard') || 'medium',
      is_published: row.is_published,
      is_archived: row.is_archived ?? false,
      time_limit_minutes: row.time_limit_minutes ?? undefined,
      attempt_limit: row.attempt_limit,
      passing_score: Number(row.passing_score),
      allow_previous_editing: row.allow_previous_editing,
      feedback_release: row.feedback_release as 'immediate_score' | 'post_exam' | 'manual_release',
      settings: (row.settings as QuizSettings) || {
        shuffle_questions: false,
        shuffle_options: false,
        allow_partial_credit: true,
        enable_negative_marking: false,
      },
      question_count: questionCounts.get(row.id) || 0,
      available_from: row.available_from ?? undefined,
      available_until: row.available_until ?? undefined,
      created_at: row.created_at,
      updated_at: row.updated_at,
    }));
  },

  /**
   * Fetch a single quiz with its questions, options, and grading keys
   */
  async getQuizById(quizId: string): Promise<Quiz | null> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { data: qData, error: qErr } = await supabase
      .from('quizzes')
      .select('*')
      .eq('id', quizId)
      .single();

    if (qErr || !qData) {
      return null;
    }

    // Fetch questions
    const { data: questionsData, error: qDataErr } = await supabase
      .from('questions')
      .select('*')
      .eq('quiz_id', quizId)
      .order('order_index', { ascending: true });

    if (qDataErr) {
      throw new Error(`Failed to load questions: ${qDataErr.message}`);
    }

    const questions: Question[] = [];

    if (questionsData && questionsData.length > 0) {
      const questionIds = questionsData.map((q) => q.id);

      // Fetch options
      const { data: optionsData } = await supabase
        .from('question_options')
        .select('*')
        .in('question_id', questionIds)
        .order('order_index', { ascending: true });

      // Fetch grading keys (authorized teachers only)
      const { data: keysData } = await supabase
        .from('question_grading_keys')
        .select('*')
        .in('question_id', questionIds);

      const optionsByQ = new Map<string, QuestionOption[]>();
      optionsData?.forEach((opt) => {
        const list = optionsByQ.get(opt.question_id) || [];
        list.push({
          id: opt.id,
          question_id: opt.question_id,
          order_index: opt.order_index,
          option_text: opt.option_text,
          media_url: opt.media_url ?? undefined,
          is_correct: false,
        });
        optionsByQ.set(opt.question_id, list);
      });

      const keysByQ = new Map<string, QuestionGradingKey>();
      keysData?.forEach((k) => {
        keysByQ.set(k.question_id, {
          id: k.id,
          question_id: k.question_id,
          correct_option_ids: k.correct_option_ids ?? [],
          accepted_text_answers: k.accepted_text_answers ?? [],
          numeric_target: k.numeric_target ? Number(k.numeric_target) : undefined,
          numeric_tolerance: k.numeric_tolerance ? Number(k.numeric_tolerance) : undefined,
          matching_pairs: (k.matching_pairs as Array<{ left_id: string; right_option_id: string }>) ?? [],
          grading_rubric: k.grading_rubric ?? undefined,
        });
      });

      for (const q of questionsData) {
        const qOptions = optionsByQ.get(q.id) || [];
        const key = keysByQ.get(q.id);

        if (key && key.correct_option_ids) {
          const correctSet = new Set(key.correct_option_ids);
          qOptions.forEach((o) => {
            o.is_correct = correctSet.has(o.id);
          });
        }

        questions.push({
          id: q.id,
          quiz_id: q.quiz_id,
          order_index: q.order_index,
          type: q.type,
          prompt: q.prompt,
          clinical_scenario: q.clinical_scenario ?? undefined,
          explanation: q.explanation ?? undefined,
          marks: Number(q.marks),
          negative_marks: Number(q.negative_marks),
          allow_partial_credit: q.allow_partial_credit,
          time_limit_seconds: q.time_limit_seconds ?? undefined,
          media_url: q.media_url ?? undefined,
          metadata: (q.metadata as Record<string, unknown>) || {},
          options: qOptions,
          grading_key: key,
          created_at: q.created_at,
          updated_at: q.updated_at,
        });
      }
    }

    return {
      id: qData.id,
      teacher_id: qData.teacher_id,
      class_id: qData.class_id ?? undefined,
      title: qData.title,
      description: qData.description ?? undefined,
      topic: qData.topic ?? undefined,
      difficulty: (qData.difficulty as 'easy' | 'medium' | 'hard') || 'medium',
      is_published: qData.is_published,
      is_archived: qData.is_archived ?? false,
      time_limit_minutes: qData.time_limit_minutes ?? undefined,
      attempt_limit: qData.attempt_limit,
      passing_score: Number(qData.passing_score),
      allow_previous_editing: qData.allow_previous_editing,
      feedback_release: qData.feedback_release as 'immediate_score' | 'post_exam' | 'manual_release',
      settings: (qData.settings as QuizSettings) || {
        shuffle_questions: false,
        shuffle_options: false,
        allow_partial_credit: true,
        enable_negative_marking: false,
      },
      available_from: qData.available_from ?? undefined,
      available_until: qData.available_until ?? undefined,
      questions,
      created_at: qData.created_at,
      updated_at: qData.updated_at,
    };
  },

  /**
   * Save (create or update) a quiz and its questions
   */
  async saveQuiz(
    quizData: Partial<Quiz>,
    questionsData: Question[] = quizData.questions || []
  ): Promise<Quiz> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const isNew = !quizData.id || quizData.id.startsWith('new-') || quizData.id.startsWith('qz-temp');
    const quizId = isNew ? crypto.randomUUID() : quizData.id!;

    if (!quizData.teacher_id) {
      throw new Error('Teacher ID is required to save quiz.');
    }

    const payload: Quiz = {
      id: quizId,
      teacher_id: quizData.teacher_id,
      class_id: quizData.class_id,
      title: quizData.title || 'Untitled Assessment',
      description: quizData.description || '',
      topic: quizData.topic || '',
      difficulty: quizData.difficulty || 'medium',
      is_published: Boolean(quizData.is_published),
      is_archived: Boolean(quizData.is_archived),
      time_limit_minutes: quizData.time_limit_minutes,
      attempt_limit: quizData.attempt_limit ?? 1,
      passing_score: quizData.passing_score ?? 60.0,
      allow_previous_editing: quizData.allow_previous_editing !== false,
      feedback_release: quizData.feedback_release || 'immediate_score',
      settings: quizData.settings || {
        shuffle_questions: false,
        shuffle_options: false,
        allow_partial_credit: true,
        enable_negative_marking: false,
      },
      available_from: quizData.available_from,
      available_until: quizData.available_until,
      questions: questionsData.map((q, idx) => ({
        ...q,
        quiz_id: quizId,
        order_index: idx,
      })),
      created_at: quizData.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const { error: quizUpsertError } = await supabase.from('quizzes').upsert({
      id: payload.id,
      teacher_id: payload.teacher_id,
      class_id: payload.class_id || null,
      title: payload.title,
      description: payload.description || null,
      topic: payload.topic || null,
      difficulty: payload.difficulty,
      is_published: payload.is_published,
      is_archived: payload.is_archived,
      time_limit_minutes: payload.time_limit_minutes || null,
      attempt_limit: payload.attempt_limit,
      passing_score: payload.passing_score,
      allow_previous_editing: payload.allow_previous_editing,
      feedback_release: payload.feedback_release,
      settings: payload.settings as any,
      available_from: payload.available_from || null,
      available_until: payload.available_until || null,
      updated_at: payload.updated_at,
    });

    if (quizUpsertError) {
      throw new Error(`Failed to save quiz: ${quizUpsertError.message}`);
    }

    // Persist questions, options, and grading keys
    for (let i = 0; i < payload.questions!.length; i++) {
      const q = payload.questions![i]!;
      const qId = toDatabaseUuid(q.id);
      q.id = qId;

      const { error: qErr } = await supabase.from('questions').upsert({
        id: qId,
        quiz_id: payload.id,
        order_index: i,
        type: q.type,
        prompt: q.prompt,
        clinical_scenario: q.clinical_scenario || null,
        explanation: q.explanation || null,
        marks: q.marks,
        negative_marks: q.negative_marks || 0,
        allow_partial_credit: q.allow_partial_credit,
        time_limit_seconds: q.time_limit_seconds || null,
        media_url: q.media_url || null,
        metadata: (q.metadata as any) || {},
        updated_at: new Date().toISOString(),
      });

      if (qErr) {
        throw new Error(`Failed to save question ${i + 1}: ${qErr.message}`);
      }

      // Options
      if (q.options && q.options.length > 0) {
        for (let oIdx = 0; oIdx < q.options.length; oIdx++) {
          const opt = q.options[oIdx]!;
          const optId = toDatabaseUuid(opt.id);
          opt.id = optId;

          const { error: optionError } = await supabase.from('question_options').upsert({
            id: optId,
            question_id: qId,
            order_index: oIdx,
            option_text: opt.option_text,
            media_url: opt.media_url || null,
          });

          if (optionError) {
            throw new Error(`Failed to save an option for question ${i + 1}: ${optionError.message}`);
          }
        }
      }

      // Grading Key
      const correctOptionIds = q.options
        ?.filter((o) => o.is_correct)
        .map((o) => o.id) || [];
      const validGradingKeyOptionIds = q.grading_key?.correct_option_ids?.filter((optionId) =>
        q.options?.some((option) => option.id === optionId)
      ) || [];
      const acceptedTextAnswers = q.grading_key?.accepted_text_answers?.length
        ? q.grading_key.accepted_text_answers
        : ((q.metadata as Record<string, unknown> | undefined)?.accepted_answers as string[] | undefined) || [];
      const matchingPairs = q.grading_key?.matching_pairs?.length
        ? q.grading_key.matching_pairs
        : ((q.metadata as Record<string, unknown> | undefined)?.matching_pairs as QuestionGradingKey['matching_pairs']) || [];

      const gradingKeyPayload = {
        question_id: qId,
        // Import creates fresh option IDs. Prefer the option flags from the
        // current quiz so an exported grading key cannot retain stale IDs.
        correct_option_ids: correctOptionIds.length ? correctOptionIds : validGradingKeyOptionIds,
        accepted_text_answers: acceptedTextAnswers,
        numeric_target:
          q.grading_key?.numeric_target ??
          ((q.metadata as Record<string, unknown> | undefined)?.numeric_target as number | undefined) ??
          null,
        numeric_tolerance:
          q.grading_key?.numeric_tolerance ??
          ((q.metadata as Record<string, unknown> | undefined)?.numeric_tolerance as number | undefined) ??
          null,
        matching_pairs: matchingPairs,
        grading_rubric: q.grading_key?.grading_rubric || null,
      };

      const { error: gradingKeyError } = await supabase.from('question_grading_keys').upsert(gradingKeyPayload, {
        onConflict: 'question_id',
      });

      if (gradingKeyError) {
        throw new Error(`Failed to save the answer key for question ${i + 1}: ${gradingKeyError.message}`);
      }
    }

    return payload;
  },

  /**
   * Duplicate a quiz with transactional RPC
   */
  async duplicateQuiz(quizId: string, newTitle?: string): Promise<Quiz> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { data: newQuizId, error } = await supabase.rpc('duplicate_quiz', {
      p_quiz_id: quizId,
      p_new_title: newTitle,
    });

    if (error || !newQuizId) {
      throw new Error(`Failed to duplicate quiz: ${error?.message || 'Unknown error'}`);
    }

    const duplicated = await this.getQuizById(newQuizId);
    if (!duplicated) {
      throw new Error('Duplicated quiz could not be loaded.');
    }
    return duplicated;
  },

  /**
   * Archive or unarchive a quiz
   */
  async archiveQuiz(quizId: string, isArchived: boolean): Promise<void> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { error } = await supabase
      .from('quizzes')
      .update({ is_archived: isArchived, updated_at: new Date().toISOString() })
      .eq('id', quizId);

    if (error) {
      throw new Error(`Failed to update archive status: ${error.message}`);
    }
  },

  /**
   * Publish or unpublish a quiz
   */
  async publishQuiz(quizId: string, isPublished: boolean): Promise<void> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { error } = await supabase
      .from('quizzes')
      .update({ is_published: isPublished, updated_at: new Date().toISOString() })
      .eq('id', quizId);

    if (error) {
      throw new Error(`Failed to publish quiz: ${error.message}`);
    }
  },

  /**
   * Delete a quiz and its linked sessions/attempts cleanly.
   */
  async deleteQuiz(quizId: string): Promise<void> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    // 1. First attempt authoritative server-side cascade deletion RPC
    const { error: rpcErr } = await (supabase.rpc as any)('delete_quiz', {
      p_quiz_id: quizId,
    });

    if (!rpcErr) {
      return;
    }

    // 2. Fallback: Clean up associated live sessions first (which cascades to attempts)
    // to prevent foreign key RESTRICT violations if migration hasn't been applied yet.
    try {
      await supabase.from('live_sessions').delete().eq('quiz_id', quizId);
    } catch (sessionCleanupErr) {
      console.warn('Note: Non-critical issue cleaning up live_sessions:', sessionCleanupErr);
    }

    // 3. Delete the quiz record
    const { error } = await supabase.from('quizzes').delete().eq('id', quizId);
    if (error) {
      throw new Error(`Failed to delete quiz: ${error.message}`);
    }
  },
};
