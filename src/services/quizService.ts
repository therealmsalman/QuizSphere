import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { Quiz, Question, QuestionOption, QuestionGradingKey, QuizSettings } from '../types';
import { DEMO_QUIZZES } from '../lib/mockData';

// In-memory store for fallback/dev/offline use
let memoryQuizzes: Quiz[] = [...DEMO_QUIZZES];

export const quizService = {
  /**
   * List quizzes belonging to a teacher
   */
  async getQuizzesByTeacher(
    teacherId: string,
    options: { includeArchived?: boolean } = {}
  ): Promise<Quiz[]> {
    if (isSupabaseConfigured) {
      try {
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
          console.warn('[quizService] Supabase query error, falling back to local store:', error.message);
        } else if (data && data.length > 0) {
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
            available_from: row.available_from ?? undefined,
            available_until: row.available_until ?? undefined,
            created_at: row.created_at,
            updated_at: row.updated_at,
          }));
        }
      } catch (err) {
        console.warn('[quizService] Network/database exception, falling back:', err);
      }
    }

    // Local in-memory fallback
    return memoryQuizzes.filter((q) => {
      const matchTeacher = q.teacher_id === teacherId || q.teacher_id === 'usr-teach-001';
      const matchArchive = options.includeArchived ? true : !q.is_archived;
      return matchTeacher && matchArchive;
    });
  },

  /**
   * Fetch a single quiz with its questions, options, and grading keys
   */
  async getQuizById(quizId: string): Promise<Quiz | null> {
    if (isSupabaseConfigured) {
      try {
        const { data: qData, error: qErr } = await supabase
          .from('quizzes')
          .select('*')
          .eq('id', quizId)
          .single();

        if (qErr) {
          console.warn('[quizService] Could not fetch quiz from Supabase:', qErr.message);
        } else if (qData) {
          // Fetch questions
          const { data: questionsData } = await supabase
            .from('questions')
            .select('*')
            .eq('quiz_id', quizId)
            .order('order_index', { ascending: true });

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
        }
      } catch (err) {
        console.warn('[quizService] getQuizById exception, falling back:', err);
      }
    }

    return memoryQuizzes.find((q) => q.id === quizId) || null;
  },

  /**
   * Save (create or update) a quiz and its questions
   */
  async saveQuiz(
    quizData: Partial<Quiz>,
    questionsData: Question[] = quizData.questions || []
  ): Promise<Quiz> {
    const isNew = !quizData.id || quizData.id.startsWith('new-') || quizData.id.startsWith('qz-temp');
    const quizId = isNew ? crypto.randomUUID() : quizData.id!;

    const payload: Quiz = {
      id: quizId,
      teacher_id: quizData.teacher_id || 'usr-teach-001',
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

    if (isSupabaseConfigured) {
      try {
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
          settings: payload.settings as unknown as import('../types/database.types').Json,
          available_from: payload.available_from || null,
          available_until: payload.available_until || null,
          updated_at: payload.updated_at,
        });

        if (quizUpsertError) {
          console.warn('[quizService] Supabase quiz upsert failed:', quizUpsertError.message);
        } else {
          // Process questions
          for (let i = 0; i < payload.questions!.length; i++) {
            const q = payload.questions![i]!;
            const qId = q.id.startsWith('q-') || q.id.startsWith('temp-') ? crypto.randomUUID() : q.id;

            await supabase.from('questions').upsert({
              id: qId,
              quiz_id: payload.id,
              order_index: i,
              type: q.type,
              prompt: q.prompt,
              clinical_scenario: q.clinical_scenario || null,
              explanation: q.explanation || null,
              marks: q.marks,
              negative_marks: q.negative_marks,
              allow_partial_credit: q.allow_partial_credit,
              media_url: q.media_url || null,
              metadata: (q.metadata as unknown as import('../types/database.types').Json) || {},
              updated_at: new Date().toISOString(),
            });

            // Upsert options
            if (q.options && q.options.length > 0) {
              const correctIds: string[] = [];

              for (let j = 0; j < q.options.length; j++) {
                const opt = q.options[j]!;
                const optId =
                  opt.id.startsWith('opt-') || opt.id.startsWith('temp-') ? crypto.randomUUID() : opt.id;

                if (opt.is_correct) {
                  correctIds.push(optId);
                }

                await supabase.from('question_options').upsert({
                  id: optId,
                  question_id: qId,
                  order_index: j,
                  option_text: opt.option_text,
                  media_url: opt.media_url || null,
                });
              }

              // Update confidential grading key separately
              await supabase.from('question_grading_keys').upsert({
                question_id: qId,
                correct_option_ids: correctIds,
                accepted_text_answers: (q.metadata?.accepted_answers as string[]) || [],
                numeric_target: (q.metadata?.numeric_target as number) || null,
                numeric_tolerance: (q.metadata?.numeric_tolerance as number) || null,
                matching_pairs: (q.metadata?.matching_pairs as unknown as import('../types/database.types').Json) || [],
                grading_rubric: q.explanation || null,
              });
            }
          }
        }
      } catch (err) {
        console.warn('[quizService] Error persisting to Supabase:', err);
      }
    }

    // Update in-memory store
    const existingIndex = memoryQuizzes.findIndex((q) => q.id === payload.id);
    if (existingIndex >= 0) {
      memoryQuizzes[existingIndex] = payload;
    } else {
      memoryQuizzes.unshift(payload);
    }

    return payload;
  },

  /**
   * Duplicate a quiz with transactional RPC or deep copy fallback
   */
  async duplicateQuiz(quizId: string, newTitle?: string): Promise<Quiz> {
    if (isSupabaseConfigured) {
      try {
        const { data: newQuizId, error } = await supabase.rpc('duplicate_quiz', {
          p_quiz_id: quizId,
          p_new_title: newTitle,
        });

        if (!error && newQuizId) {
          const duplicated = await this.getQuizById(newQuizId);
          if (duplicated) return duplicated;
        } else {
          console.warn('[quizService] duplicate_quiz RPC error:', error?.message);
        }
      } catch (err) {
        console.warn('[quizService] duplicateQuiz RPC call failed:', err);
      }
    }

    // Local clone fallback
    const source = memoryQuizzes.find((q) => q.id === quizId);
    if (!source) {
      throw new Error(`Source quiz ${quizId} not found.`);
    }

    const clonedId = `qz-${Date.now()}`;
    const clonedQuestions: Question[] = (source.questions || []).map((q, idx) => ({
      ...q,
      id: `q-dup-${Date.now()}-${idx}`,
      quiz_id: clonedId,
      options: q.options?.map((opt, oIdx) => ({
        ...opt,
        id: `opt-dup-${Date.now()}-${idx}-${oIdx}`,
        question_id: `q-dup-${Date.now()}-${idx}`,
      })),
    }));

    const clonedQuiz: Quiz = {
      ...source,
      id: clonedId,
      title: newTitle || `${source.title} (Copy)`,
      is_published: false,
      is_archived: false,
      questions: clonedQuestions,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    memoryQuizzes.unshift(clonedQuiz);
    return clonedQuiz;
  },

  /**
   * Archive or unarchive a quiz
   */
  async archiveQuiz(quizId: string, isArchived: boolean): Promise<void> {
    if (isSupabaseConfigured) {
      try {
        await supabase
          .from('quizzes')
          .update({ is_archived: isArchived, updated_at: new Date().toISOString() })
          .eq('id', quizId);
      } catch (err) {
        console.warn('[quizService] archiveQuiz error:', err);
      }
    }

    const target = memoryQuizzes.find((q) => q.id === quizId);
    if (target) {
      target.is_archived = isArchived;
      target.updated_at = new Date().toISOString();
    }
  },

  /**
   * Publish or unpublish a quiz
   */
  async publishQuiz(quizId: string, isPublished: boolean): Promise<void> {
    if (isSupabaseConfigured) {
      try {
        await supabase
          .from('quizzes')
          .update({ is_published: isPublished, updated_at: new Date().toISOString() })
          .eq('id', quizId);
      } catch (err) {
        console.warn('[quizService] publishQuiz error:', err);
      }
    }

    const target = memoryQuizzes.find((q) => q.id === quizId);
    if (target) {
      target.is_published = isPublished;
      target.updated_at = new Date().toISOString();
    }
  },

  /**
   * Delete a quiz
   */
  async deleteQuiz(quizId: string): Promise<void> {
    if (isSupabaseConfigured) {
      try {
        await supabase.from('quizzes').delete().eq('id', quizId);
      } catch (err) {
        console.warn('[quizService] deleteQuiz error:', err);
      }
    }

    memoryQuizzes = memoryQuizzes.filter((q) => q.id !== quizId);
  },
};
