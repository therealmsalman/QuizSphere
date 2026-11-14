import React, { useState, useEffect } from 'react';
import {
  Database,
  Search,
  Plus,
  FileQuestion,
  ArrowRight,
  Trash2,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { TeacherLayout } from '../../components/layout/TeacherLayout';
import { Card, CardContent } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { questionBankService } from '../../services/questionBankService';
import { QuestionBank, BankQuestion, QuestionType } from '../../types';
import { useAuth } from '../../context/AuthContext';

export const QuestionBankPage: React.FC = () => {
  const { profile } = useAuth();
  const teacherId = profile?.id || '';

  const [banks, setBanks] = useState<QuestionBank[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Create Bank Modal State
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newBankName, setNewBankName] = useState('');
  const [newBankSubject, setNewBankSubject] = useState('');
  const [newBankTopic, setNewBankTopic] = useState('');
  const [newBankDifficulty, setNewBankDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [newBankDescription, setNewBankDescription] = useState('');

  // Browse / Manage Bank Modal State
  const [activeBank, setActiveBank] = useState<QuestionBank | null>(null);
  const [activeBankQuestions, setActiveBankQuestions] = useState<BankQuestion[]>([]);
  const [isBrowseModalOpen, setIsBrowseModalOpen] = useState(false);

  // Add Question to Bank State inside Modal
  const [isAddQFormOpen, setIsAddQFormOpen] = useState(false);
  const [newQType, setNewQType] = useState<QuestionType>('single_choice');
  const [newQPrompt, setNewQPrompt] = useState('');
  const [newQMarks, setNewQMarks] = useState(1.0);
  const [newQExplanation, setNewQExplanation] = useState('');
  const [newQOptions] = useState([
    { text: 'Option A', is_correct: true },
    { text: 'Option B', is_correct: false },
    { text: 'Option C', is_correct: false },
  ]);

  const loadBanks = async () => {
    const list = await questionBankService.getQuestionBanks(teacherId);
    setBanks(list);
  };

  useEffect(() => {
    loadBanks();
  }, [teacherId]);

  const handleCreateBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBankName.trim()) return;

    await questionBankService.createQuestionBank({
      teacher_id: teacherId,
      name: newBankName.trim(),
      subject: newBankSubject.trim() || 'General',
      topic: newBankTopic.trim() || 'General',
      difficulty: newBankDifficulty,
      description: newBankDescription.trim(),
    });

    setStatusMsg(`Created question bank "${newBankName}"`);
    setIsCreateModalOpen(false);
    setNewBankName('');
    setNewBankSubject('');
    setNewBankTopic('');
    setNewBankDescription('');
    await loadBanks();
    setTimeout(() => setStatusMsg(null), 3000);
  };

  const handleOpenBrowse = async (bank: QuestionBank) => {
    setActiveBank(bank);
    const questions = await questionBankService.getBankQuestions(bank.id);
    setActiveBankQuestions(questions);
    setIsBrowseModalOpen(true);
    setIsAddQFormOpen(false);
  };

  const handleAddQuestionToBank = async () => {
    if (!activeBank || !newQPrompt.trim()) return;

    await questionBankService.addBankQuestion(activeBank.id, {
      type: newQType,
      prompt: newQPrompt.trim(),
      explanation: newQExplanation.trim(),
      marks: newQMarks,
      options: newQOptions.map((opt, idx) => ({
        id: `opt-bq-${Date.now()}-${idx}`,
        order_index: idx,
        option_text: opt.text,
        is_correct: opt.is_correct,
      })),
    });

    const refreshed = await questionBankService.getBankQuestions(activeBank.id);
    setActiveBankQuestions(refreshed);
    setNewQPrompt('');
    setNewQExplanation('');
    setIsAddQFormOpen(false);
    await loadBanks();
  };

  const handleDeleteBank = async (bankId: string, bankName: string) => {
    if (window.confirm(`Delete question bank "${bankName}" and all associated questions?`)) {
      await questionBankService.deleteQuestionBank(bankId);
      setStatusMsg(`Deleted question bank "${bankName}"`);
      await loadBanks();
      setTimeout(() => setStatusMsg(null), 3000);
    }
  };

  const filteredBanks = banks.filter((bank) => {
    const matchesSearch =
      bank.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      bank.description?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      bank.topic?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesSubject =
      selectedSubject === 'all' ||
      bank.subject?.toLowerCase() === selectedSubject.toLowerCase();
    return matchesSearch && matchesSubject;
  });

  return (
    <TeacherLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-navy-950 dark:text-white">
              Reusable Question Banks
            </h1>
            <p className="text-sm text-navy-500 dark:text-navy-400 mt-1">
              Curate, organize, and reuse standardized assessment questions across courses.
            </p>
          </div>
          <Button
            variant="primary"
            size="md"
            onClick={() => setIsCreateModalOpen(true)}
            leftIcon={<Plus className="h-4 w-4" />}
          >
            Create Item Bank
          </Button>
        </div>

        {/* Status Toast */}
        {statusMsg && (
          <div className="p-3 rounded-xl bg-brand-50 dark:bg-brand-950/60 border border-brand-200 dark:border-brand-800 text-xs font-semibold text-brand-700 dark:text-brand-300 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-brand-600 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        {/* Filter and Search Bar */}
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <div className="w-full sm:flex-1">
            <Input
              placeholder="Search question banks by title, topic, or keywords..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              leftIcon={<Search className="h-4 w-4" />}
            />
          </div>
          <div className="w-full sm:w-48">
            <select
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
              className="w-full rounded-xl input-3d py-2.5 px-3.5 text-sm font-medium text-navy-900 dark:text-navy-50"
            >
              <option value="all">All Disciplines</option>
              <option value="biology">Biology</option>
              <option value="chemistry">Chemistry</option>
              <option value="medicine">Medicine</option>
              <option value="physics">Physics</option>
            </select>
          </div>
        </div>

        {/* Bank Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredBanks.length === 0 ? (
            <div className="md:col-span-2 text-center py-16 card-3d rounded-2xl text-navy-500">
              <div className="h-14 w-14 rounded-2xl icon-3d-orb flex items-center justify-center mx-auto mb-3 text-navy-400">
                <Database className="h-7 w-7" />
              </div>
              <p className="font-bold text-navy-800 dark:text-navy-200">No questions available yet.</p>
              <p className="text-xs text-navy-400 mt-1">Create a new item bank to start curating reusable questions.</p>
            </div>
          ) : (
            filteredBanks.map((bank) => (
              <Card key={bank.id} hoverEffect className="flex flex-col justify-between">
                <CardContent className="p-6 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="h-10 w-10 rounded-xl icon-3d-orb text-brand-600 dark:text-brand-400 flex items-center justify-center shrink-0">
                      <Database className="h-5 w-5" />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Badge variant="teal">{bank.subject}</Badge>
                      <Badge variant="outline">{bank.difficulty}</Badge>
                      <button
                        type="button"
                        onClick={() => handleDeleteBank(bank.id, bank.name)}
                        title="Delete Bank"
                        className="p-1 rounded text-navy-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-lg font-bold text-navy-950 dark:text-white">{bank.name}</h3>
                    <p className="text-xs text-brand-600 dark:text-brand-400 font-medium mt-0.5">
                      Topic: {bank.topic}
                    </p>
                    <p className="text-sm text-navy-600 dark:text-navy-300 mt-2 line-clamp-2">
                      {bank.description || 'No description provided.'}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-navy-100 dark:border-navy-800 flex items-center justify-between text-xs text-navy-500">
                    <span className="flex items-center gap-1.5 font-medium text-navy-700 dark:text-navy-300">
                      <FileQuestion className="h-4 w-4 text-brand-600" />
                      {bank.question_count ?? 0} Curated Items
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleOpenBrowse(bank)}
                      rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                    >
                      Browse Items
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </div>

      {/* Create Item Bank Modal */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Create New Question Bank"
        maxWidth="md"
        footer={
          <div className="flex w-full sm:w-auto justify-end gap-2">
            <Button variant="ghost" size="sm" type="button" className="flex-1 sm:flex-initial" onClick={() => setIsCreateModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" type="submit" form="create-bank-form" className="flex-1 sm:flex-initial">
              Create Question Bank
            </Button>
          </div>
        }
      >
        <form id="create-bank-form" onSubmit={handleCreateBank} className="space-y-4">
          <Input
            label="Item Bank Name"
            value={newBankName}
            onChange={(e) => setNewBankName(e.target.value)}
            placeholder="e.g. Molecular Genetics & DNA Technology"
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Academic Discipline"
              value={newBankSubject}
              onChange={(e) => setNewBankSubject(e.target.value)}
              placeholder="e.g. Biology"
            />
            <Input
              label="Topic"
              value={newBankTopic}
              onChange={(e) => setNewBankTopic(e.target.value)}
              placeholder="e.g. Genetics"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-navy-800 dark:text-navy-200 mb-1">
              Target Difficulty Level
            </label>
            <select
              value={newBankDifficulty}
              onChange={(e) => setNewBankDifficulty(e.target.value as 'easy' | 'medium' | 'hard')}
              className="input-3d w-full rounded-xl border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-900 py-2.5 px-3 text-sm"
            >
              <option value="easy">Easy (Introductory)</option>
              <option value="medium">Medium (Standard College)</option>
              <option value="hard">Hard (Advanced / Board Level)</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-navy-800 dark:text-navy-200 mb-1">
              Description &amp; Scope
            </label>
            <textarea
              rows={3}
              value={newBankDescription}
              onChange={(e) => setNewBankDescription(e.target.value)}
              placeholder="Describe curriculum focus, target learning outcomes..."
              className="input-3d w-full rounded-xl border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-900 p-2.5 text-xs"
            />
          </div>
        </form>
      </Modal>

      {/* Browse & Manage Bank Items Modal */}
      <Modal
        isOpen={isBrowseModalOpen}
        onClose={() => setIsBrowseModalOpen(false)}
        title={activeBank ? `${activeBank.name} — Item Manager` : 'Item Manager'}
        maxWidth="lg"
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-navy-100 dark:border-navy-800">
            <div>
              <p className="text-xs text-navy-500">
                {activeBank?.subject} &bull; {activeBank?.topic} &bull; Difficulty:{' '}
                <span className="font-semibold">{activeBank?.difficulty}</span>
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsAddQFormOpen(!isAddQFormOpen)}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
            >
              {isAddQFormOpen ? 'Cancel' : 'Add Item'}
            </Button>
          </div>

          {/* Quick Add Question Form */}
          {isAddQFormOpen && (
            <div className="p-4 rounded-xl bg-brand-50/60 dark:bg-brand-950/30 border border-brand-200 dark:border-brand-800 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-navy-700 dark:text-navy-300 mb-1">
                    Question Type
                  </label>
                  <select
                    value={newQType}
                    onChange={(e) => setNewQType(e.target.value as QuestionType)}
                    className="w-full rounded-md border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-900 py-1.5 px-2 text-xs"
                  >
                    <option value="single_choice">Single Choice</option>
                    <option value="multiple_select">Multiple Select</option>
                    <option value="true_false">True / False</option>
                    <option value="numeric">Numeric</option>
                    <option value="clinical_case">Clinical Case</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-navy-700 dark:text-navy-300 mb-1">
                    Marks
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={newQMarks}
                    onChange={(e) => setNewQMarks(Number(e.target.value))}
                    className="w-full rounded-md border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-900 py-1.5 px-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-navy-700 dark:text-navy-300 mb-1">
                  Question Prompt
                </label>
                <textarea
                  rows={2}
                  value={newQPrompt}
                  onChange={(e) => setNewQPrompt(e.target.value)}
                  placeholder="Enter standardized question prompt..."
                  className="w-full rounded-md border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-900 p-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-navy-700 dark:text-navy-300 mb-1">
                  Explanation / Rationale
                </label>
                <input
                  type="text"
                  value={newQExplanation}
                  onChange={(e) => setNewQExplanation(e.target.value)}
                  placeholder="Pedagogical rationale..."
                  className="w-full rounded-md border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-900 py-1.5 px-2 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <Button variant="ghost" size="sm" onClick={() => setIsAddQFormOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" size="sm" onClick={handleAddQuestionToBank}>
                  Save to Bank
                </Button>
              </div>
            </div>
          )}

          {/* List of Questions in Bank */}
          <div className="max-h-96 overflow-y-auto space-y-2">
            {activeBankQuestions.length === 0 ? (
              <div className="text-center py-10 text-navy-400">
                <AlertCircle className="h-8 w-8 mx-auto text-navy-300 mb-1" />
                <p className="text-xs">No questions available yet.</p>
              </div>
            ) : (
              activeBankQuestions.map((q, idx) => (
                <div
                  key={q.id}
                  className="p-3 rounded-xl border border-navy-200 dark:border-navy-800 bg-white dark:bg-navy-900 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold uppercase text-brand-600 bg-brand-50 dark:bg-brand-950/60 px-2 py-0.5 rounded">
                        {q.type.replace('_', ' ')}
                      </span>
                      <span className="text-[10px] text-navy-500 font-semibold">{q.marks} Marks</span>
                    </div>
                    <p className="text-xs font-medium text-navy-900 dark:text-navy-100 mt-1">
                      {idx + 1}. {q.prompt}
                    </p>
                    {q.explanation && (
                      <p className="text-[11px] text-navy-500 dark:text-navy-400 mt-0.5 italic">
                        &quot;{q.explanation}&quot;
                      </p>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>
    </TeacherLayout>
  );
};
