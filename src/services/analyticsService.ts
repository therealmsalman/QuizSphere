import {
  Answer,
  Result,
  Quiz,
  SessionAnalytics,
  QuestionAccuracyMetric,
  TopicPerformanceMetric,
  ScoreDistributionBucket,
  StudentMatrixRow,
  StudentMatrixAnswerCell,
} from '../types';
import { sessionService } from './sessionService';
import { DEMO_QUIZZES } from '../lib/mockData';

export const analyticsService = {
  /**
   * Computes or fetches comprehensive session analytics and live response matrix.
   */
  async getSessionAnalytics(sessionId: string): Promise<SessionAnalytics> {
    // 1. Fetch core session metadata
    let session = await sessionService.getSessionById(sessionId);
    if (!session) {
      // If demo session requested or not found, fallback to default demo
      const store = sessionService.getMemoryStore();
      session = store.sessions.get('sess-demo-001') || Array.from(store.sessions.values())[0]!;
    }

    const quiz =
      DEMO_QUIZZES.find((q) => q.id === session!.quiz_id) || DEMO_QUIZZES[0]!;

    // 2. Fetch participants, attempts, answers, and results
    const participants = await sessionService.getSessionParticipants(session.id);
    const attempts = await sessionService.getAttemptsForSession(session.id);
    const results = await sessionService.getResultsForSession(session.id);

    // 3. Build student matrix rows
    const matrixRows: StudentMatrixRow[] = [];
    let totalScoreSum = 0;
    let submittedCount = 0;
    let passedCount = 0;
    let durationSum = 0;
    const percentages: number[] = [];

    // Collect all answers for each attempt
    for (const p of participants) {
      const att = attempts.find((a) => a.participant_id === p.id);
      const res = att ? results.find((r) => r.attempt_id === att.id) : undefined;
      const ansList: Answer[] = att ? await sessionService.getAnswersForAttempt(att.id) : [];

      const answersMap: Record<string, StudentMatrixAnswerCell> = {};
      (quiz.questions || []).forEach((q) => {
        const found = ansList.find((a) => a.question_id === q.id);
        answersMap[q.id] = {
          answer_id: found ? found.id : `ans-${att?.id || 'pending'}-${q.id}`,
          question_id: q.id,
          is_correct: found?.is_correct,
          is_partial: found?.is_partial,
          is_unanswered: found ? found.is_unanswered : true,
          is_manually_graded: found?.is_manually_graded,
          manual_score: found?.manual_score,
          manual_feedback: found?.manual_feedback,
          score_awarded: found ? found.score_awarded ?? 0 : 0,
          max_marks: q.marks,
          selected_option_ids: found?.selected_option_ids,
          text_response: found?.text_response,
          numeric_response: found?.numeric_response,
          matching_pairs: found?.matching_pairs,
        };
      });

      const isSubmitted = att?.status === 'submitted' || Boolean(res);
      const totalScore = res ? res.total_score : 0;
      const maxPossible = res ? res.max_possible_score : (quiz.questions || []).reduce((acc, q) => acc + q.marks, 0);
      const percentage = res ? res.percentage : 0;
      const passed = res ? res.passed : false;
      const duration = res?.duration_seconds || att?.duration_seconds || 420;

      if (isSubmitted && res) {
        submittedCount++;
        totalScoreSum += percentage;
        percentages.push(percentage);
        if (passed) passedCount++;
        durationSum += duration;
      }

      matrixRows.push({
        participant_id: p.id,
        student_name: p.student_name,
        student_id: p.student_id,
        attempt_id: att ? att.id : '',
        status: att ? att.status : 'in_progress',
        total_score: totalScore,
        max_possible_score: maxPossible,
        percentage,
        passed,
        duration_seconds: duration,
        is_released_to_student: res ? res.is_released_to_student : false,
        submitted_at: att?.submitted_at,
        answers: answersMap,
      });
    }

    // 4. Calculate aggregates
    percentages.sort((a, b) => a - b);
    const classAvgPct =
      submittedCount > 0 ? Math.round((totalScoreSum / submittedCount) * 10) / 10 : 0;
    const medianPct =
      percentages.length > 0
        ? percentages.length % 2 === 1
          ? percentages[Math.floor(percentages.length / 2)]!
          : Math.round(((percentages[percentages.length / 2 - 1]! + percentages[percentages.length / 2]!) / 2) * 10) / 10
        : 0;
    const highestScore = percentages.length > 0 ? Math.max(...percentages) : 0;
    const lowestScore = percentages.length > 0 ? Math.min(...percentages) : 0;
    const passRate =
      submittedCount > 0 ? Math.round((passedCount / submittedCount) * 1000) / 10 : 0;
    const avgDuration =
      submittedCount > 0 ? Math.round(durationSum / submittedCount) : 0;

    // 5. Score Distribution Buckets
    const dist90_100 = percentages.filter((p) => p >= 90).length;
    const dist75_89 = percentages.filter((p) => p >= 75 && p < 90).length;
    const dist60_74 = percentages.filter((p) => p >= 60 && p < 75).length;
    const distBelow60 = percentages.filter((p) => p < 60).length;

    const scoreDistribution: ScoreDistributionBucket[] = [
      {
        label: '90–100% (Mastery)',
        count: dist90_100,
        percentage: submittedCount > 0 ? Math.round((dist90_100 / submittedCount) * 100) : 0,
      },
      {
        label: '75–89% (Proficient)',
        count: dist75_89,
        percentage: submittedCount > 0 ? Math.round((dist75_89 / submittedCount) * 100) : 0,
      },
      {
        label: '60–74% (Passing)',
        count: dist60_74,
        percentage: submittedCount > 0 ? Math.round((dist60_74 / submittedCount) * 100) : 0,
      },
      {
        label: '<60% (Needs Review)',
        count: distBelow60,
        percentage: submittedCount > 0 ? Math.round((distBelow60 / submittedCount) * 100) : 0,
      },
    ];

    // 6. Question Accuracy Metrics
    const questionAccuracies: QuestionAccuracyMetric[] = (quiz.questions || []).map(
      (q, idx) => {
        let correctCount = 0;
        let partialCount = 0;
        let incorrectCount = 0;
        let unansweredCount = 0;
        let scoreSum = 0;
        let totalAnswered = 0;

        matrixRows.forEach((row) => {
          const ans = row.answers[q.id];
          if (!ans || ans.is_unanswered) {
            unansweredCount++;
          } else {
            totalAnswered++;
            scoreSum += ans.score_awarded;
            if (ans.is_correct) correctCount++;
            else if (ans.is_partial) partialCount++;
            else incorrectCount++;
          }
        });

        const accuracyPct =
          matrixRows.length > 0
            ? Math.round((correctCount / matrixRows.length) * 1000) / 10
            : 0;
        const avgScore =
          matrixRows.length > 0
            ? Math.round((scoreSum / matrixRows.length) * 100) / 100
            : 0;

        return {
          question_id: q.id,
          order_index: idx + 1,
          prompt: q.prompt,
          type: q.type,
          marks: q.marks,
          total_answers: totalAnswered,
          correct_count: correctCount,
          partial_count: partialCount,
          incorrect_count: incorrectCount,
          unanswered_count: unansweredCount,
          average_score: avgScore,
          accuracy_percentage: accuracyPct,
          is_frequently_missed: accuracyPct < 60,
          topic: quiz.topic || 'General',
        };
      }
    );

    // 7. Topic Performance Grouping
    const topicMap = new Map<string, { totalAcc: number; count: number }>();
    questionAccuracies.forEach((q) => {
      const topic = q.topic || 'General';
      const existing = topicMap.get(topic) || { totalAcc: 0, count: 0 };
      existing.totalAcc += q.accuracy_percentage;
      existing.count += 1;
      topicMap.set(topic, existing);
    });

    const topicPerformances: TopicPerformanceMetric[] = Array.from(
      topicMap.entries()
    ).map(([topic, data]) => ({
      topic,
      question_count: data.count,
      average_accuracy_percentage: Math.round((data.totalAcc / data.count) * 10) / 10,
    }));

    return {
      session_id: session.id,
      room_code: session.room_code,
      quiz_id: quiz.id,
      quiz_title: session.quiz_title || quiz.title,
      passing_score: quiz.passing_score || 60,
      total_participants: participants.length,
      total_submissions: submittedCount,
      class_average_percentage: classAvgPct,
      median_percentage: medianPct,
      highest_score: highestScore,
      lowest_score: lowestScore,
      pass_rate_percentage: passRate,
      average_duration_seconds: avgDuration,
      score_distribution: scoreDistribution,
      question_accuracies: questionAccuracies,
      topic_performances: topicPerformances,
      matrix: matrixRows,
    };
  },

  /**
   * Teacher manually overrides an individual answer score.
   */
  async overrideAnswerScore(
    answerId: string,
    manualScore: number,
    feedback?: string
  ): Promise<{ result: Result; answer: Answer }> {
    return sessionService.overrideAnswerScore(answerId, manualScore, feedback);
  },

  /**
   * Toggle results visibility for all students in a session.
   */
  async releaseSessionResults(sessionId: string, isReleased: boolean): Promise<number> {
    return sessionService.releaseSessionResults(sessionId, isReleased);
  },

  /**
   * Generates a fully formatted CSV export string according to RFC 4180.
   */
  exportResultsToCsv(analytics: SessionAnalytics, quiz: Quiz): string {
    const questions = quiz.questions || [];
    const questionHeaders = questions.map(
      (q, idx) => `"Q${idx + 1}: ${q.prompt.replace(/"/g, '""').slice(0, 40)}... (${q.marks} pts)"`
    );

    const headers = [
      '"Student Name"',
      '"Status"',
      '"Total Score"',
      '"Max Possible"',
      '"Percentage"',
      '"Result"',
      '"Time Taken (Mins)"',
      ...questionHeaders,
    ];

    const rows = analytics.matrix.map((row) => {
      const qScores = questions.map((q) => {
        const ans = row.answers[q.id];
        if (!ans || ans.is_unanswered) {
          return '"0.0 (Unanswered)"';
        }
        const markSymbol = ans.is_correct ? '✓' : ans.is_partial ? '½' : '✗';
        const manualNote = ans.is_manually_graded ? ' [manual]' : '';
        return `"${ans.score_awarded}/${q.marks} (${markSymbol}${manualNote})"`;
      });

      const durationMins = row.duration_seconds
        ? `${Math.floor(row.duration_seconds / 60)}m ${row.duration_seconds % 60}s`
        : 'N/A';

      return [
        `"${row.student_name.replace(/"/g, '""')}"`,
        `"${row.status}"`,
        `"${row.total_score}"`,
        `"${row.max_possible_score}"`,
        `"${row.percentage}%"`,
        `"${row.passed ? 'PASSED' : 'NEEDS REVIEW'}"`,
        `"${durationMins}"`,
        ...qScores,
      ].join(',');
    });

    // Summary footer row
    const avgDurationMins = `${Math.floor(analytics.average_duration_seconds / 60)}m ${
      analytics.average_duration_seconds % 60
    }s`;
    const qAvgScores = analytics.question_accuracies.map(
      (qa) => `"${qa.average_score}/${qa.marks} (${qa.accuracy_percentage}%)"`
    );

    const footer = [
      '"--- CLASS AVERAGE ---"',
      `"${analytics.total_submissions}/${analytics.total_participants} submitted"`,
      '""',
      '""',
      `"${analytics.class_average_percentage}%"`,
      `"${analytics.pass_rate_percentage}% Pass Rate"`,
      `"${avgDurationMins}"`,
      ...qAvgScores,
    ].join(',');

    return [headers.join(','), ...rows, '', footer].join('\r\n');
  },

  /**
   * Helper to trigger a client-side CSV file download.
   */
  downloadCsv(filename: string, csvContent: string): void {
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  },
};
