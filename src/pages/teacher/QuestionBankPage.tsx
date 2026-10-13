import React, { useState } from 'react';
import {
  Database,
  Search,
  Plus,
  FileQuestion,
  ArrowRight,
} from 'lucide-react';
import { TeacherLayout } from '../../components/layout/TeacherLayout';
import { Card, CardContent } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Badge } from '../../components/common/Badge';
import { DEMO_QUESTION_BANKS } from '../../lib/mockData';

export const QuestionBankPage: React.FC = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubject, setSelectedSubject] = useState<string>('all');

  const filteredBanks = DEMO_QUESTION_BANKS.filter((bank) => {
    const matchesSearch =
      bank.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      bank.description?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesSubject =
      selectedSubject === 'all' || bank.subject?.toLowerCase() === selectedSubject.toLowerCase();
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
          <Button variant="primary" size="md" leftIcon={<Plus className="h-4 w-4" />}>
            Create Item Bank
          </Button>
        </div>

        {/* Filter and Search Bar */}
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <div className="w-full sm:flex-1">
            <Input
              placeholder="Search question banks by title or keywords..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              leftIcon={<Search className="h-4 w-4" />}
            />
          </div>
          <div className="w-full sm:w-48">
            <select
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
              className="w-full rounded-lg border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-900 py-2 px-3 text-sm text-navy-900 dark:text-navy-50"
            >
              <option value="all">All Disciplines</option>
              <option value="biology">Biology</option>
              <option value="chemistry">Chemistry</option>
              <option value="physics">Physics</option>
            </select>
          </div>
        </div>

        {/* Bank Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredBanks.map((bank) => (
            <Card key={bank.id} hoverEffect className="flex flex-col justify-between">
              <CardContent className="p-6 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="h-10 w-10 rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950 dark:text-brand-400 flex items-center justify-center shrink-0">
                    <Database className="h-5 w-5" />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge variant="teal">{bank.subject}</Badge>
                    <Badge variant="outline">{bank.difficulty}</Badge>
                  </div>
                </div>

                <div>
                  <h3 className="text-lg font-bold text-navy-950 dark:text-white">{bank.name}</h3>
                  <p className="text-xs text-brand-600 dark:text-brand-400 font-medium mt-0.5">
                    Topic: {bank.topic}
                  </p>
                  <p className="text-sm text-navy-600 dark:text-navy-300 mt-2 line-clamp-2">
                    {bank.description}
                  </p>
                </div>

                <div className="pt-4 border-t border-navy-100 dark:border-navy-800 flex items-center justify-between text-xs text-navy-500">
                  <span className="flex items-center gap-1.5 font-medium text-navy-700 dark:text-navy-300">
                    <FileQuestion className="h-4 w-4 text-brand-600" />
                    {bank.question_count} Validated Questions
                  </span>
                  <Button variant="ghost" size="sm" rightIcon={<ArrowRight className="h-3.5 w-3.5" />}>
                    Browse Items
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </TeacherLayout>
  );
};
