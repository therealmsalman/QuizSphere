import React from 'react';
import { Link } from 'react-router-dom';
import { Shield } from 'lucide-react';
import { BrandMark } from '../common/BrandMark';

export const Footer: React.FC = () => {
  return (
    <footer className="relative z-10 bg-navy-950 text-navy-300 border-t border-navy-800/80 transition-colors overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-brand-500/40 to-transparent"
      />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10">
          {/* Brand info */}
          <div className="space-y-4 md:col-span-2">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-xl border border-navy-700 bg-gradient-to-b from-white to-navy-100 p-1 flex items-center justify-center shadow-[0_2px_0_0_#334155]">
                <BrandMark className="h-full w-full rounded-md" />
              </div>
              <span className="text-lg font-extrabold text-white tracking-[-0.02em]">QuizSphere</span>
            </div>
            <p className="text-sm text-navy-400 max-w-sm leading-relaxed">
              An online assessment and live classroom testing platform built for educators,
              featuring real-time monitoring, question banks, and secure grading.
            </p>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-navy-900/90 border border-navy-800 text-xs text-navy-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
              <Shield className="h-3.5 w-3.5 text-brand-400" />
              <span>Zero-Trust Server Grading • Supabase Backend</span>
            </div>
          </div>

          {/* Quick links */}
          <div>
            <h4 className="text-[11px] font-bold uppercase tracking-[0.14em] text-navy-400 mb-3.5">
              Platform
            </h4>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link to="/join" className="text-navy-300 hover:text-white transition-colors">
                  Join Live Room
                </Link>
              </li>
              <li>
                <Link to="/dashboard" className="text-navy-300 hover:text-white transition-colors">
                  Teacher Command Center
                </Link>
              </li>
              <li>
                <Link to="/register" className="text-navy-300 hover:text-white transition-colors">
                  Create an account
                </Link>
              </li>
              <li>
                <Link to="/question-banks" className="text-navy-300 hover:text-white transition-colors">
                  Question Banks
                </Link>
              </li>
            </ul>
          </div>

          {/* Administrative / Governance */}
          <div>
            <h4 className="text-[11px] font-bold uppercase tracking-[0.14em] text-navy-400 mb-3.5">
              System
            </h4>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link to="/admin" className="text-navy-300 hover:text-white transition-colors">
                  Admin Dashboard
                </Link>
              </li>
              <li>
                <Link to="/login" className="text-navy-300 hover:text-white transition-colors">
                  Authentication Portal
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-8 border-t border-navy-900 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-navy-500">
          <div className="space-y-1 text-center sm:text-left">
            <p>© {new Date().getFullYear()} QuizSphere. Built with React, TypeScript &amp; Supabase.</p>
            <p className="text-navy-400">
              Created by <span className="font-semibold text-white">Muhammad Salman</span> — BS Cardiology Technology, KMU IHS Swabi
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            <span>Designed for responsive classroom assessments</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
