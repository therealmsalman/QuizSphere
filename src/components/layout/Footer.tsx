import React from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, Shield } from 'lucide-react';

export const Footer: React.FC = () => {
  return (
    <footer className="bg-navy-950 text-navy-300 border-t border-navy-800 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Brand info */}
          <div className="space-y-4 md:col-span-2">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-lg bg-brand-600 text-white flex items-center justify-center">
                <Sparkles className="h-4 w-4" />
              </div>
              <span className="text-lg font-bold text-white tracking-tight">QuizSphere</span>
            </div>
            <p className="text-sm text-navy-400 max-w-sm">
              An online assessment and live classroom testing platform built for educators,
              featuring real-time monitoring, question banks, and secure grading.
            </p>
            <div className="flex items-center gap-2 text-xs text-navy-500">
              <Shield className="h-3.5 w-3.5 text-brand-400" />
              <span>Zero-Trust Server Grading • Supabase Backend</span>
            </div>
          </div>

          {/* Quick links */}
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-navy-200 mb-3">
              Platform
            </h4>
            <ul className="space-y-2 text-sm">
              <li>
                <Link to="/join" className="hover:text-white transition-colors">
                  Join Live Room
                </Link>
              </li>
              <li>
                <Link to="/dashboard" className="hover:text-white transition-colors">
                  Teacher Command Center
                </Link>
              </li>
              <li>
                <Link to="/quizzes/new" className="hover:text-white transition-colors">
                  Interactive Quiz Editor
                </Link>
              </li>
              <li>
                <Link to="/question-banks" className="hover:text-white transition-colors">
                  Question Banks
                </Link>
              </li>
            </ul>
          </div>

          {/* Administrative / Governance */}
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-navy-200 mb-3">
              System
            </h4>
            <ul className="space-y-2 text-sm">
              <li>
                <Link to="/admin" className="hover:text-white transition-colors">
                  Admin Dashboard
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-white transition-colors">
                  Authentication Portal
                </Link>
              </li>
              <li>
                <span className="inline-flex items-center gap-1.5 text-xs text-brand-400 bg-brand-950/60 border border-brand-800/80 px-2 py-0.5 rounded">
                  <span className="h-1.5 w-1.5 rounded-full bg-brand-400 animate-pulse" />
                  Stage 1 Verified
                </span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 pt-8 border-t border-navy-800/80 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-navy-500">
          <p>© {new Date().getFullYear()} QuizSphere. Built with React, TypeScript & Supabase.</p>
          <div className="flex items-center gap-1">
            <span>Designed for responsive classroom assessments</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
