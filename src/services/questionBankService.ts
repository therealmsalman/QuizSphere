import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { QuestionBank, BankQuestion, Question } from '../types';
import { DEMO_QUESTION_BANKS } from '../lib/mockData';

let memoryBanks: QuestionBank[] = [...DEMO_QUESTION_BANKS];
let memoryBankQuestions: BankQuestion[] = [
  {
    id: 'bq-001',
    bank_id: 'bnk-001',
    type: 'single_choice',
    prompt: 'During which phase of the eukaryotic cell cycle does DNA replication occur?',
    explanation: 'DNA replication occurs during the Synthesis (S) phase of interphase.',
    marks: 1.0,
    negative_marks: 0.0,
    allow_partial_credit: false,
    options: [
      { id: 'bopt-1a', order_index: 0, option_text: 'G1 phase', is_correct: false },
      { id: 'bopt-1b', order_index: 1, option_text: 'S phase', is_correct: true },
      { id: 'bopt-1c', order_index: 2, option_text: 'G2 phase', is_correct: false },
      { id: 'bopt-1d', order_index: 3, option_text: 'M phase (Mitosis)', is_correct: false },
    ],
    tags: ['genetics', 'mitosis', 's-phase'],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'bq-002',
    bank_id: 'bnk-001',
    type: 'true_false',
    prompt: 'Okazaki fragments are formed on the leading strand during DNA synthesis.',
    explanation: 'Okazaki fragments form on the lagging strand due to the antiparallel nature of DNA.',
    marks: 1.0,
    negative_marks: 0.25,
    allow_partial_credit: false,
    options: [
      { id: 'bopt-2a', order_index: 0, option_text: 'True', is_correct: false },
      { id: 'bopt-2b', order_index: 1, option_text: 'False', is_correct: true },
    ],
    tags: ['dna-replication', 'molecular-genetics'],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'bq-003',
    bank_id: 'bnk-002',
    type: 'numeric',
    prompt: 'Calculate the pH of a 0.01 M aqueous solution of hydrochloric acid (HCl) at 25°C.',
    explanation: 'HCl is a strong monoprotic acid. [H+] = 0.01 M = 10^-2 M. pH = -log(0.01) = 2.0.',
    marks: 2.0,
    negative_marks: 0.0,
    allow_partial_credit: false,
    metadata: {
      numeric_target: 2.0,
      numeric_tolerance: 0.05,
    },
    tags: ['chemistry', 'acids-bases', 'stoichiometry'],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

export const questionBankService = {
  /**
   * List all question banks belonging to a teacher
   */
  async getQuestionBanks(teacherId: string): Promise<QuestionBank[]> {
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('question_banks')
          .select('*')
          .eq('teacher_id', teacherId)
          .order('created_at', { ascending: false });

        if (error) {
          console.warn('[questionBankService] Supabase error:', error.message);
        } else if (data && data.length > 0) {
          return data.map((b) => ({
            id: b.id,
            teacher_id: b.teacher_id,
            name: b.name,
            subject: b.subject ?? undefined,
            topic: b.topic ?? undefined,
            difficulty: (b.difficulty as 'easy' | 'medium' | 'hard') || 'medium',
            description: b.description ?? undefined,
            question_count: 0,
            created_at: b.created_at,
            updated_at: b.updated_at,
          }));
        }
      } catch (err) {
        console.warn('[questionBankService] Fetch exception, falling back:', err);
      }
    }

    return memoryBanks.filter(
      (b) => b.teacher_id === teacherId || b.teacher_id === 'usr-teach-001'
    );
  },

  /**
   * Get single question bank by ID
   */
  async getQuestionBankById(bankId: string): Promise<QuestionBank | null> {
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('question_banks')
          .select('*')
          .eq('id', bankId)
          .single();

        if (error) {
          console.warn('[questionBankService] Error:', error.message);
        } else if (data) {
          return {
            id: data.id,
            teacher_id: data.teacher_id,
            name: data.name,
            subject: data.subject ?? undefined,
            topic: data.topic ?? undefined,
            difficulty: (data.difficulty as 'easy' | 'medium' | 'hard') || 'medium',
            description: data.description ?? undefined,
            created_at: data.created_at,
            updated_at: data.updated_at,
          };
        }
      } catch (err) {
        console.warn('[questionBankService] Fetch bank exception:', err);
      }
    }

    return memoryBanks.find((b) => b.id === bankId) || null;
  },

  /**
   * Create a new question bank
   */
  async createQuestionBank(bank: Partial<QuestionBank>): Promise<QuestionBank> {
    const newId = bank.id || crypto.randomUUID();
    const payload: QuestionBank = {
      id: newId,
      teacher_id: bank.teacher_id || 'usr-teach-001',
      name: bank.name || 'Untitled Bank',
      subject: bank.subject || 'General',
      topic: bank.topic || '',
      difficulty: bank.difficulty || 'medium',
      description: bank.description || '',
      question_count: 0,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    if (isSupabaseConfigured) {
      try {
        await supabase.from('question_banks').insert({
          id: payload.id,
          teacher_id: payload.teacher_id,
          name: payload.name,
          subject: payload.subject || null,
          topic: payload.topic || null,
          difficulty: payload.difficulty,
          description: payload.description || null,
        });
      } catch (err) {
        console.warn('[questionBankService] Insert error:', err);
      }
    }

    memoryBanks.unshift(payload);
    return payload;
  },

  /**
   * Delete a question bank
   */
  async deleteQuestionBank(bankId: string): Promise<void> {
    if (isSupabaseConfigured) {
      try {
        await supabase.from('question_banks').delete().eq('id', bankId);
      } catch (err) {
        console.warn('[questionBankService] Delete bank error:', err);
      }
    }

    memoryBanks = memoryBanks.filter((b) => b.id !== bankId);
    memoryBankQuestions = memoryBankQuestions.filter((q) => q.bank_id !== bankId);
  },

  /**
   * Get all questions inside a question bank
   */
  async getBankQuestions(bankId: string): Promise<BankQuestion[]> {
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('bank_questions')
          .select('*')
          .eq('bank_id', bankId)
          .order('created_at', { ascending: false });

        if (!error && data && data.length > 0) {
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
            }),
            tags: row.tags || [],
            created_at: row.created_at,
            updated_at: row.updated_at,
          }));
        }
      } catch (err) {
        console.warn('[questionBankService] getBankQuestions error:', err);
      }
    }

    return memoryBankQuestions.filter((q) => q.bank_id === bankId);
  },

  /**
   * Add a question to a question bank
   */
  async addBankQuestion(bankId: string, question: Partial<BankQuestion>): Promise<BankQuestion> {
    const newId = question.id || crypto.randomUUID();
    const payload: BankQuestion = {
      id: newId,
      bank_id: bankId,
      type: question.type || 'single_choice',
      prompt: question.prompt || '',
      clinical_scenario: question.clinical_scenario,
      explanation: question.explanation,
      marks: question.marks ?? 1.0,
      negative_marks: question.negative_marks ?? 0.0,
      allow_partial_credit: Boolean(question.allow_partial_credit),
      media_url: question.media_url,
      metadata: question.metadata || {},
      options: question.options || [],
      tags: question.tags || [],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    if (isSupabaseConfigured) {
      try {
        await supabase.from('bank_questions').insert({
          id: payload.id,
          bank_id: payload.bank_id,
          type: payload.type,
          prompt: payload.prompt,
          clinical_scenario: payload.clinical_scenario || null,
          explanation: payload.explanation || null,
          marks: payload.marks,
          negative_marks: payload.negative_marks,
          allow_partial_credit: payload.allow_partial_credit,
          media_url: payload.media_url || null,
          metadata: (payload.metadata as unknown as import('../types/database.types').Json) || {},
          options: (payload.options as unknown as import('../types/database.types').Json) || [],
          tags: payload.tags,
        });
      } catch (err) {
        console.warn('[questionBankService] addBankQuestion error:', err);
      }
    }

    memoryBankQuestions.unshift(payload);

    // Update count in bank
    const bank = memoryBanks.find((b) => b.id === bankId);
    if (bank) {
      bank.question_count = (bank.question_count || 0) + 1;
    }

    return payload;
  },

  /**
   * Convert bank questions to standard Quiz questions for import into a quiz
   */
  convertBankQuestionsToQuizQuestions(
    bankQuestions: BankQuestion[],
    targetQuizId: string
  ): Question[] {
    return bankQuestions.map((bq, idx) => ({
      id: `q-from-bank-${Date.now()}-${idx}`,
      quiz_id: targetQuizId,
      order_index: idx,
      type: bq.type,
      prompt: bq.prompt,
      clinical_scenario: bq.clinical_scenario,
      explanation: bq.explanation,
      marks: bq.marks,
      negative_marks: bq.negative_marks,
      allow_partial_credit: bq.allow_partial_credit,
      media_url: bq.media_url,
      metadata: bq.metadata,
      options: bq.options?.map((opt, oIdx) => ({
        id: `opt-from-bank-${Date.now()}-${idx}-${oIdx}`,
        order_index: oIdx,
        option_text: opt.option_text,
        is_correct: opt.is_correct,
      })),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }));
  },
};
