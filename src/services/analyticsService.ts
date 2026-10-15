import {
  Answer,
  Attempt,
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
import { quizService } from './quizService';

export const analyticsService = {
  /**
   * Computes or fetches comprehensive session analytics and live response matrix.
   */
  async getSessionAnalytics(sessionId: string): Promise<SessionAnalytics> {
    // 1. Fetch core session metadata from database
    const session = await sessionService.getSessionById(sessionId);
    if (!session) {
      throw new Error(`Assessment session "${sessionId}" does not exist.`);
    }

    const quiz = await quizService.getQuizById(session.quiz_id);
    if (!quiz) {
      throw new Error(`Assessment quiz for session "${sessionId}" could not be found.`);
    }

    // 2. Fetch participants, attempts, and results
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
      const participantAttempts = attempts.filter((attempt) => attempt.participant_id === p.id);
      const attemptsToShow: Array<Attempt | undefined> = participantAttempts.length
        ? participantAttempts
        : [undefined];

      for (const att of attemptsToShow) {
        const res = att ? results.find((result) => result.attempt_id === att.id) : undefined;
        const ansList: Answer[] = att ? await sessionService.getAnswersForAttempt(att.id) : [];

        const answersMap: Record<string, StudentMatrixAnswerCell> = {};
        (quiz.questions || []).forEach((q) => {
          const found = ansList.find((answer) => answer.question_id === q.id);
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

        const isSubmitted = att?.status === 'submitted' || att?.status === 'graded';
        if (isSubmitted && res) {
          submittedCount++;
          totalScoreSum += res.total_score;
          percentages.push(res.percentage);
          if (res.passed) passedCount++;
          if (res.duration_seconds) durationSum += res.duration_seconds;
        }

        matrixRows.push({
          participant_id: p.id,
          student_name: p.student_name,
          student_id: p.student_id,
          attempt_id: att?.id,
          attempt_number: att?.attempt_number,
          status: att ? att.status : 'joined',
          total_score: res ? res.total_score : 0,
          max_possible_score: res ? res.max_possible_score : 0,
          percentage: res ? res.percentage : 0,
          passed: res ? res.passed : false,
          duration_seconds: res?.duration_seconds ?? att?.duration_seconds,
          submitted_at: att?.submitted_at,
          is_released_to_student: res ? res.is_released_to_student : false,
          answers: answersMap,
        });
      }
    }

    // 4. Calculate Aggregate Metrics
    const classAvgPct =
      submittedCount > 0
        ? Math.round((percentages.reduce((a, b) => a + b, 0) / submittedCount) * 10) / 10
        : 0;

    const sortedPcts = [...percentages].sort((a, b) => a - b);
    const medianPct =
      sortedPcts.length > 0
        ? sortedPcts.length % 2 === 0
          ? Math.round(
              ((sortedPcts[sortedPcts.length / 2 - 1]! + sortedPcts[sortedPcts.length / 2]!) / 2) * 10
            ) / 10
          : sortedPcts[Math.floor(sortedPcts.length / 2)]!
        : 0;

    const highestScore = sortedPcts.length > 0 ? sortedPcts[sortedPcts.length - 1]! : 0;
    const lowestScore = sortedPcts.length > 0 ? sortedPcts[0]! : 0;
    const passRate =
      submittedCount > 0 ? Math.round((passedCount / submittedCount) * 1000) / 10 : 0;
    const avgDuration = submittedCount > 0 ? Math.round(durationSum / submittedCount) : 0;

    // 5. Score Distribution Buckets
    const distributionMap: Record<string, number> = {
      '90-100%': 0,
      '75-89%': 0,
      '60-74%': 0,
      '0-59%': 0,
    };

    percentages.forEach((pct) => {
      if (pct >= 90) distributionMap['90-100%']!++;
      else if (pct >= 75) distributionMap['75-89%']!++;
      else if (pct >= 60) distributionMap['60-74%']!++;
      else distributionMap['0-59%']!++;
    });

    const scoreDistribution: ScoreDistributionBucket[] = Object.entries(distributionMap).map(
      ([range, count]) => ({
        label: range,
        range,
        count,
        percentage_of_class:
          submittedCount > 0 ? Math.round((count / submittedCount) * 1000) / 10 : 0,
      })
    );

    // 6. Question Accuracy Metrics
    const questionAccuracies: QuestionAccuracyMetric[] = (quiz.questions || []).map(
      (q, idx) => {
        let correctOrPartialScoreSum = 0;
        let answeredCount = 0;

        matrixRows.forEach((row) => {
          const cell = row.answers[q.id];
          if (cell && !cell.is_unanswered) {
            answeredCount++;
            correctOrPartialScoreSum += cell.score_awarded;
          }
        });

        const maxTotalPoints = (participants.length || 1) * q.marks;
        const accuracyPct =
          maxTotalPoints > 0
            ? Math.round((correctOrPartialScoreSum / maxTotalPoints) * 1000) / 10
            : 0;

        return {
          question_id: q.id,
          order_index: idx,
          prompt: q.prompt,
          type: q.type,
          marks: q.marks,
          topic: q.clinical_scenario ? 'Clinical Cases' : 'Core Curriculum',
          accuracy_percentage: accuracyPct,
          average_score:
            participants.length > 0
              ? Math.round((correctOrPartialScoreSum / participants.length) * 10) / 10
              : 0,
          times_answered: answeredCount,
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
      '"Student ID"',
      '"Attempt Number"',
      '"Status"',
      '"Submitted At"',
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
        `"${(row.student_id || '').replace(/"/g, '""')}"`,
        `"${row.attempt_number ?? ''}"`,
        `"${row.status}"`,
        `"${row.submitted_at ? new Date(row.submitted_at).toISOString() : ''}"`,
        `"${row.total_score}"`,
        `"${row.max_possible_score}"`,
        `"${row.percentage}%"`,
        `"${row.passed ? 'PASSED' : 'NOT PASSED'}"`,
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
