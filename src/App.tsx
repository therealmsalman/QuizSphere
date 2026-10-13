import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppLayout } from './components/layout/AppLayout';
import { LandingPage } from './pages/landing/LandingPage';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { StudentJoinPage } from './pages/student/StudentJoinPage';
import { ExaminationPage } from './pages/student/ExaminationPage';
import { ResultsPage } from './pages/student/ResultsPage';
import { TeacherDashboardPage } from './pages/teacher/TeacherDashboardPage';
import { QuizEditorPage } from './pages/teacher/QuizEditorPage';
import { QuestionBankPage } from './pages/teacher/QuestionBankPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { NotFoundPage } from './pages/NotFoundPage';

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <Routes>
        {/* Focused distraction-free student examination screen (no regular header/footer) */}
        <Route path="/exam" element={<ExaminationPage />} />

        {/* Standard application layout routes */}
        <Route element={<AppLayout />}>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/join" element={<StudentJoinPage />} />

          {/* Teacher views */}
          <Route path="/dashboard" element={<TeacherDashboardPage />} />
          <Route path="/quizzes" element={<TeacherDashboardPage />} />
          <Route path="/quizzes/new" element={<QuizEditorPage />} />
          <Route path="/quizzes/:id/edit" element={<QuizEditorPage />} />
          <Route path="/question-banks" element={<QuestionBankPage />} />
          <Route path="/classes" element={<TeacherDashboardPage />} />

          {/* Results & Analytics */}
          <Route path="/results/:sessionId" element={<ResultsPage />} />
          <Route path="/results" element={<Navigate to="/results/demo-session" replace />} />

          {/* Admin routes */}
          <Route path="/admin" element={<AdminDashboardPage />} />
          <Route path="/admin/*" element={<AdminDashboardPage />} />

          {/* Fallback 404 */}
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
};

export default App;
