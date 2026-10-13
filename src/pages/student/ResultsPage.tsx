import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  Download,
  Printer,
  ArrowLeft,
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { DEMO_STUDENT_RESULT, DEMO_QUIZZES } from '../../lib/mockData';

export const ResultsPage: React.FC = () => {
  const [viewMode, setViewMode] = useState<'student' | 'teacher'>('student');
  const result = DEMO_STUDENT_RESULT;
  const quiz = DEMO_QUIZZES[0]!;

  const handleExportCsv = () => {
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      'Student,Score,MaxScore,Percentage,Correct,Incorrect,Passed\n' +
      `Alex Rivera,${result.total_score},${result.max_possible_score},${result.percentage}%,${result.correct_count},${result.incorrect_count},${result.passed}\n` +
      'Maya Chen,10.5,11.0,95.4%,5,0,true\n' +
      'Liam Vance,7.0,11.0,63.6%,3,2,false\n';
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `results-${quiz.title.toLowerCase().replace(/\s+/g, '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Top action and view switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <Link to="/dashboard">
          <Button variant="ghost" size="sm" leftIcon={<ArrowLeft className="h-4 w-4" />}>
            Back to Dashboard
          </Button>
        </Link>

        <div className="flex items-center gap-3">
          {/* Demo view switcher */}
          <div className="flex items-center p-1 rounded-lg bg-navy-100 dark:bg-navy-900 border border-navy-200 dark:border-navy-800 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setViewMode('student')}
              className={`px-3 py-1.5 rounded-md transition-colors ${
                viewMode === 'student'
                  ? 'bg-white dark:bg-navy-800 text-brand-700 dark:text-brand-300 shadow-sm'
                  : 'text-navy-600 dark:text-navy-400'
              }`}
            >
              Student Scorecard View
            </button>
            <button
              type="button"
              onClick={() => setViewMode('teacher')}
              className={`px-3 py-1.5 rounded-md transition-colors ${
                viewMode === 'teacher'
                  ? 'bg-white dark:bg-navy-800 text-brand-700 dark:text-brand-300 shadow-sm'
                  : 'text-navy-600 dark:text-navy-400'
              }`}
            >
              Teacher Class Analytics
            </button>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            leftIcon={<Printer className="h-4 w-4" />}
          >
            Print
          </Button>
        </div>
      </div>

      {viewMode === 'student' ? (
        /* Student Scorecard View */
        <div className="space-y-6">
          <Card className="border-t-4 border-t-emerald-500 shadow-md">
            <CardContent className="p-8 text-center space-y-4">
              <div className="inline-flex h-16 w-16 rounded-2xl bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 items-center justify-center shadow-inner">
                <Award className="h-8 w-8" />
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-navy-950 dark:text-white">
                Assessment Completed &amp; Graded
              </h1>
              <p className="text-sm text-navy-600 dark:text-navy-400 max-w-md mx-auto">
                Official results for <strong>Alex Rivera</strong> in {quiz.title}.
              </p>

              <div className="pt-4 flex flex-wrap items-center justify-center gap-6">
                <div className="p-4 rounded-xl bg-navy-50 dark:bg-navy-900 border border-navy-200 dark:border-navy-800 min-w-36">
                  <span className="text-xs text-navy-500 uppercase tracking-wider block font-semibold">
                    Score
                  </span>
                  <span className="text-3xl font-extrabold text-navy-950 dark:text-white">
                    {result.total_score} / {result.max_possible_score}
                  </span>
                </div>

                <div className="p-4 rounded-xl bg-navy-50 dark:bg-navy-900 border border-navy-200 dark:border-navy-800 min-w-36">
                  <span className="text-xs text-navy-500 uppercase tracking-wider block font-semibold">
                    Percentage
                  </span>
                  <span className="text-3xl font-extrabold text-brand-600 dark:text-brand-400">
                    {result.percentage}%
                  </span>
                </div>

                <div className="p-4 rounded-xl bg-navy-50 dark:bg-navy-900 border border-navy-200 dark:border-navy-800 min-w-36">
                  <span className="text-xs text-navy-500 uppercase tracking-wider block font-semibold">
                    Status
                  </span>
                  <div className="mt-1">
                    <Badge variant={result.passed ? 'success' : 'danger'} size="md">
                      {result.passed ? 'PASSED (70% req.)' : 'NEEDS IMPROVEMENT'}
                    </Badge>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Question-by-Question Pedagogical Review */}
          <div className="space-y-4">
            <h3 className="text-lg font-bold text-navy-950 dark:text-white">
              Pedagogical Question Review
            </h3>

            {quiz.questions?.map((q, idx) => (
              <Card key={q.id}>
                <CardContent className="p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-navy-500">Question {idx + 1}</span>
                    <Badge variant={idx === 1 ? 'warning' : 'success'}>
                      {idx === 1 ? 'Partial Credit (2/3 pts)' : 'Correct (+2 pts)'}
                    </Badge>
                  </div>
                  <p className="text-sm font-semibold text-navy-900 dark:text-white">{q.prompt}</p>
                  {q.explanation && (
                    <div className="p-3 rounded-lg bg-brand-50/70 dark:bg-brand-950/40 border border-brand-200 dark:border-brand-800 text-xs text-brand-900 dark:text-brand-200">
                      <span className="font-bold block mb-0.5">Teacher Explanation:</span>
                      {q.explanation}
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ) : (
        /* Teacher Class Analytics View */
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold text-navy-950 dark:text-white">
                Class Performance Analytics
              </h2>
              <p className="text-xs text-navy-500">Room BIO99 • 24 Students Submissions</p>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={handleExportCsv}
              leftIcon={<Download className="h-4 w-4" />}
            >
              Export CSV Report
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card>
              <CardContent className="p-5">
                <span className="text-xs font-semibold text-navy-500 uppercase">Class Average</span>
                <h4 className="text-2xl font-bold text-navy-900 dark:text-white mt-1">78.4%</h4>
                <p className="text-xs text-emerald-600 mt-1">✓ 83% Pass Rate</p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <span className="text-xs font-semibold text-navy-500 uppercase">Score Range</span>
                <h4 className="text-2xl font-bold text-navy-900 dark:text-white mt-1">45% – 100%</h4>
                <p className="text-xs text-navy-500 mt-1">Median: 81.8%</p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <span className="text-xs font-semibold text-navy-500 uppercase">Avg. Completion Time</span>
                <h4 className="text-2xl font-bold text-navy-900 dark:text-white mt-1">14m 20s</h4>
                <p className="text-xs text-navy-500 mt-1">Limit: 20m 00s</p>
              </CardContent>
            </Card>
          </div>

          {/* Socrative-style Live Response Matrix Table */}
          <Card>
            <CardHeader>
              <CardTitle>Live Student Response Matrix</CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-navy-50 dark:bg-navy-900 text-xs font-bold text-navy-500 border-b border-navy-200 dark:border-navy-800">
                  <tr>
                    <th className="py-3 px-4">Student Name</th>
                    <th className="py-3 px-2 text-center">Q1</th>
                    <th className="py-3 px-2 text-center">Q2</th>
                    <th className="py-3 px-2 text-center">Q3</th>
                    <th className="py-3 px-2 text-center">Q4</th>
                    <th className="py-3 px-2 text-center">Q5</th>
                    <th className="py-3 px-4 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-100 dark:divide-navy-800 text-xs font-medium">
                  <tr>
                    <td className="py-3 px-4 font-bold text-navy-900 dark:text-white">
                      Alex Rivera
                    </td>
                    <td className="py-3 px-2 text-center">
                      <span className="px-2 py-1 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-bold">
                        ✓
                      </span>
                    </td>
                    <td className="py-3 px-2 text-center">
                      <span className="px-2 py-1 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-bold">
                        ½
                      </span>
                    </td>
                    <td className="py-3 px-2 text-center">
                      <span className="px-2 py-1 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-bold">
                        ✓
                      </span>
                    </td>
                    <td className="py-3 px-2 text-center">
                      <span className="px-2 py-1 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-bold">
                        ✓
                      </span>
                    </td>
                    <td className="py-3 px-2 text-center">
                      <span className="px-2 py-1 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-bold">
                        ✓
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-extrabold text-brand-600 dark:text-brand-400">
                      81.8%
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 px-4 font-bold text-navy-900 dark:text-white">Maya Chen</td>
                    <td className="py-3 px-2 text-center">
                      <span className="px-2 py-1 rounded bg-emerald-100 text-emerald-800 font-bold">
                        ✓
                      </span>
                    </td>
                    <td className="py-3 px-2 text-center">
                      <span className="px-2 py-1 rounded bg-emerald-100 text-emerald-800 font-bold">
                        ✓
                      </span>
                    </td>
                    <td className="py-3 px-2 text-center">
                      <span className="px-2 py-1 rounded bg-emerald-100 text-emerald-800 font-bold">
                        ✓
                      </span>
                    </td>
                    <td className="py-3 px-2 text-center">
                      <span className="px-2 py-1 rounded bg-emerald-100 text-emerald-800 font-bold">
                        ✓
                      </span>
                    </td>
                    <td className="py-3 px-2 text-center">
                      <span className="px-2 py-1 rounded bg-emerald-100 text-emerald-800 font-bold">
                        ✓
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-extrabold text-brand-600">100%</td>
                  </tr>
                  <tr>
                    <td className="py-3 px-4 font-bold text-navy-900 dark:text-white">Liam Vance</td>
                    <td className="py-3 px-2 text-center">
                      <span className="px-2 py-1 rounded bg-rose-100 text-rose-800 font-bold">
                        ✗
                      </span>
                    </td>
                    <td className="py-3 px-2 text-center">
                      <span className="px-2 py-1 rounded bg-rose-100 text-rose-800 font-bold">
                        ✗
                      </span>
                    </td>
                    <td className="py-3 px-2 text-center">
                      <span className="px-2 py-1 rounded bg-emerald-100 text-emerald-800 font-bold">
                        ✓
                      </span>
                    </td>
                    <td className="py-3 px-2 text-center">
                      <span className="px-2 py-1 rounded bg-emerald-100 text-emerald-800 font-bold">
                        ✓
                      </span>
                    </td>
                    <td className="py-3 px-2 text-center">
                      <span className="px-2 py-1 rounded bg-emerald-100 text-emerald-800 font-bold">
                        ✓
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-extrabold text-brand-600">63.6%</td>
                  </tr>
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
};
