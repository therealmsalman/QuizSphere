import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute } from './routes/ProtectedRoute';
import { RequireRole } from './routes/RequireRole';
import { AppLayout } from './components/layout/AppLayout';
import { LandingPage } from './pages/landing/LandingPage';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { StudentJoinPage } from './pages/student/StudentJoinPage';
import { ExaminationPage } from './pages/student/ExaminationPage';
import { ResultsPage } from './pages/student/ResultsPage';
import { TeacherDashboardPage } from './pages/teacher/TeacherDashboardPage';
import { QuizEditorPage } from './pages/teacher/QuizEditorPage';
import { QuestionBankPage } from './pages/teacher/QuestionBankPage';
import { TeacherHistoryPage } from './pages/teacher/TeacherHistoryPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ExamErrorBoundary } from './components/common/ExamErrorBoundary';

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Focused distraction-free student examination arena */}
          <Route path="/exam" element={<ExamErrorBoundary><ExaminationPage /></ExamErrorBoundary>} />

          {/* Standard application layout routes */}
          <Route element={<AppLayout />}>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/join" element={<StudentJoinPage />} />

            {/* Protected Teacher Views */}
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <RequireRole allowedRoles={['teacher', 'admin']}>
                    <TeacherDashboardPage />
                  </RequireRole>
                </ProtectedRoute>
              }
            />
            <Route
              path="/quizzes"
              element={
                <ProtectedRoute>
                  <RequireRole allowedRoles={['teacher', 'admin']}>
                    <TeacherDashboardPage />
                  </RequireRole>
                </ProtectedRoute>
              }
            />
            <Route
              path="/quizzes/new"
              element={
                <ProtectedRoute>
                  <RequireRole allowedRoles={['teacher', 'admin']}>
                    <QuizEditorPage />
                  </RequireRole>
                </ProtectedRoute>
              }
            />
            <Route
              path="/quizzes/:id/edit"
              element={
                <ProtectedRoute>
                  <RequireRole allowedRoles={['teacher', 'admin']}>
                    <QuizEditorPage />
                  </RequireRole>
                </ProtectedRoute>
              }
            />
            <Route
              path="/quizzes/:id"
              element={
                <ProtectedRoute>
                  <RequireRole allowedRoles={['teacher', 'admin']}>
                    <QuizEditorPage />
                  </RequireRole>
                </ProtectedRoute>
              }
            />
            <Route
              path="/question-banks"
              element={
                <ProtectedRoute>
                  <RequireRole allowedRoles={['teacher', 'admin']}>
                    <QuestionBankPage />
                  </RequireRole>
                </ProtectedRoute>
              }
            />
            <Route
              path="/classes"
              element={
                <ProtectedRoute>
                  <RequireRole allowedRoles={['teacher', 'admin']}>
                    <TeacherDashboardPage />
                  </RequireRole>
                </ProtectedRoute>
              }
            />
            <Route
              path="/teacher/history"
              element={
                <ProtectedRoute>
                  <RequireRole allowedRoles={['teacher', 'admin']}>
                    <TeacherHistoryPage />
                  </RequireRole>
                </ProtectedRoute>
              }
            />

            {/* Results & Scorecards */}
            <Route path="/results/:sessionId" element={<ResultsPage />} />
            <Route path="/results" element={<ResultsPage />} />

            {/* Protected Administrator Views */}
            <Route
              path="/admin"
              element={
                <ProtectedRoute>
                  <RequireRole allowedRoles={['admin']}>
                    <AdminDashboardPage />
                  </RequireRole>
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/*"
              element={
                <ProtectedRoute>
                  <RequireRole allowedRoles={['admin']}>
                    <AdminDashboardPage />
                  </RequireRole>
                </ProtectedRoute>
              }
            />

            {/* Fallback 404 */}
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
