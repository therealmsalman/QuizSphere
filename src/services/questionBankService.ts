import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { QuestionBank, BankQuestion, Question, QuestionOption } from '../types';

export const questionBankService = {
  /**
   * List all question banks belonging to a teacher
   */
  async getQuestionBanks(teacherId: string): Promise<QuestionBank[]> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { data, error } = await supabase
      .from('question_banks')
      .select('*')
      .eq('teacher_id', teacherId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Failed to load question banks: ${error.message}`);
    }

    if (!data) return [];

    // Fetch count of questions in each bank
    const bankIds = data.map((b) => b.id);
    const { data: itemsCount } = await supabase
      .from('bank_questions')
      .select('bank_id, id')
      .in('bank_id', bankIds);

    const countsMap: Record<string, number> = {};
    if (itemsCount) {
      itemsCount.forEach((item) => {
        countsMap[item.bank_id] = (countsMap[item.bank_id] || 0) + 1;
      });
    }

    return data.map((b) => ({
      id: b.id,
      teacher_id: b.teacher_id,
      name: b.name,
      subject: b.subject ?? undefined,
      topic: b.topic ?? undefined,
      difficulty: (b.difficulty as 'easy' | 'medium' | 'hard') || 'medium',
      description: b.description ?? undefined,
      question_count: countsMap[b.id] || 0,
      created_at: b.created_at,
      updated_at: b.updated_at,
    }));
  },

  /**
   * Get single question bank by ID
   */
  async getQuestionBankById(bankId: string): Promise<QuestionBank | null> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { data, error } = await supabase
      .from('question_banks')
      .select('*')
      .eq('id', bankId)
      .single();

    if (error || !data) {
      return null;
    }

    const { count } = await supabase
      .from('bank_questions')
      .select('id', { count: 'exact', head: true })
      .eq('bank_id', bankId);

    return {
      id: data.id,
      teacher_id: data.teacher_id,
      name: data.name,
      subject: data.subject ?? undefined,
      topic: data.topic ?? undefined,
      difficulty: (data.difficulty as 'easy' | 'medium' | 'hard') || 'medium',
      description: data.description ?? undefined,
      question_count: count || 0,
      created_at: data.created_at,
      updated_at: data.updated_at,
    };
  },

  /**
   * Create a new question bank
   */
  async createQuestionBank(bank: Partial<QuestionBank>): Promise<QuestionBank> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    if (!bank.teacher_id) {
      throw new Error('Teacher ID is required to create a question bank.');
    }

    const payload = {
      id: bank.id || crypto.randomUUID(),
      teacher_id: bank.teacher_id,
      name: bank.name || 'Untitled Bank',
      subject: bank.subject || 'General',
      topic: bank.topic || null,
      difficulty: bank.difficulty || 'medium',
      description: bank.description || null,
    };

    const { data, error } = await supabase
      .from('question_banks')
      .insert(payload)
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Failed to create question bank: ${error?.message || 'Unknown error'}`);
    }

    return {
      id: data.id,
      teacher_id: data.teacher_id,
      name: data.name,
      subject: data.subject ?? undefined,
      topic: data.topic ?? undefined,
      difficulty: (data.difficulty as 'easy' | 'medium' | 'hard') || 'medium',
      description: data.description ?? undefined,
      question_count: 0,
      created_at: data.created_at,
      updated_at: data.updated_at,
    };
  },

  /**
   * Delete a question bank
   */
  async deleteQuestionBank(bankId: string): Promise<void> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { error } = await supabase.from('question_banks').delete().eq('id', bankId);
    if (error) {
      throw new Error(`Failed to delete question bank: ${error.message}`);
    }
  },

  /**
   * Get all questions inside a question bank
   */
  async getBankQuestions(bankId: string): Promise<BankQuestion[]> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { data, error } = await supabase
      .from('bank_questions')
      .select('*')
      .eq('bank_id', bankId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Failed to load bank questions: ${error.message}`);
    }

    if (!data) return [];

    return data.map((row) => ({
      id: row.id,
      bank_id: row.bank_id,
      type: row.type,
      prompt: row.prompt,
      clinical_scenario: row.clinical_scenario ?? undefined,
      explanation: row.explanation ?? undefined,
      marks: Number(row.marks),
      negative_marks: Number(row.negative_marks),
      allow_partial_credit: row.allow_partial_credit,
      media_url: row.media_url ?? undefined,
      metadata: (row.metadata as Record<string, unknown>) || {},
      options: (row.options as unknown[])?.map((opt: unknown, idx: number) => {
        const o = opt as Record<string, unknown>;
        return {
          id: (o.id as string) || `bopt-${idx}`,
          order_index: idx,
          option_text: (o.text as string) || (o.option_text as string) || '',
          is_correct: Boolean(o.is_correct),
        };
      }) || [],
      tags: row.tags || [],
      created_at: row.created_at,
      updated_at: row.updated_at,
    }));
  },

  /**
   * Add a question to a bank
   */
  async addQuestionToBank(
    bankId: string,
    question: Partial<BankQuestion>
  ): Promise<BankQuestion> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const payload = {
      id: question.id || crypto.randomUUID(),
      bank_id: bankId,
      type: question.type || 'single_choice',
      prompt: question.prompt || '',
      clinical_scenario: question.clinical_scenario || null,
      explanation: question.explanation || null,
      marks: question.marks ?? 1.0,
      negative_marks: question.negative_marks ?? 0.0,
      allow_partial_credit: Boolean(question.allow_partial_credit),
      media_url: question.media_url || null,
      metadata: question.metadata || {},
      options: question.options || [],
      tags: question.tags || [],
    };

    const { data, error } = await supabase
      .from('bank_questions')
      .insert(payload as any)
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Failed to add question to bank: ${error?.message || 'Unknown error'}`);
    }

    return {
      id: data.id,
      bank_id: data.bank_id,
      type: data.type,
      prompt: data.prompt,
      clinical_scenario: data.clinical_scenario ?? undefined,
      explanation: data.explanation ?? undefined,
      marks: Number(data.marks),
      negative_marks: Number(data.negative_marks),
      allow_partial_credit: data.allow_partial_credit,
      media_url: data.media_url ?? undefined,
      metadata: (data.metadata as Record<string, unknown>) || {},
      options: (data.options as unknown as QuestionOption[]) || [],
      tags: data.tags || [],
      created_at: data.created_at,
      updated_at: data.updated_at,
    };
  },

  /**
   * Alias for addQuestionToBank for backward compatibility with tests.
   */
  async addBankQuestion(bankId: string, question: Partial<BankQuestion>): Promise<BankQuestion> {
    return this.addQuestionToBank(bankId, question);
  },

  /**
   * Delete a question from a bank
   */
  async deleteBankQuestion(questionId: string): Promise<void> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { error } = await supabase.from('bank_questions').delete().eq('id', questionId);
    if (error) {
      throw new Error(`Failed to delete question: ${error.message}`);
    }
  },

  /**
   * Import a bank question into an active quiz editor Question object
   */
  convertBankQuestionToQuizQuestion(bq: BankQuestion, quizId: string, orderIndex: number): Question {
    return {
      id: `q-${Date.now()}-${orderIndex}`,
      quiz_id: quizId,
      order_index: orderIndex,
      type: bq.type,
      prompt: bq.prompt,
      clinical_scenario: bq.clinical_scenario,
      explanation: bq.explanation,
      marks: bq.marks,
      negative_marks: bq.negative_marks,
      allow_partial_credit: bq.allow_partial_credit,
      media_url: bq.media_url,
      metadata: bq.metadata,
      options: bq.options?.map((opt, idx) => ({
        id: `opt-${Date.now()}-${idx}`,
        order_index: idx,
        option_text: opt.option_text,
        is_correct: opt.is_correct,
      })),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
  },

  /**
   * Convert an array of bank questions into quiz questions
   */
  convertBankQuestionsToQuizQuestions(bqs: BankQuestion[], quizId: string): Question[] {
    return bqs.map((bq, idx) => this.convertBankQuestionToQuizQuestion(bq, quizId, idx));
  },
};
