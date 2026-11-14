import React from 'react';
import { Outlet } from 'react-router-dom';
import { Navbar } from './Navbar';
import { Footer } from './Footer';

export const AppLayout: React.FC = () => {
  return (
    <div className="relative min-h-screen min-h-[100dvh] flex flex-col bg-[#fafbfc] pb-[env(safe-area-inset-bottom)] dark:bg-navy-950 text-navy-900 dark:text-navy-50 overflow-x-hidden">
      {/* Subtle 3D Spatial Grid & Ambient Top Spotlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-spatial-grid [mask-image:radial-gradient(ellipse_80%_60%_at_50%_0%,#000_40%,transparent_100%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-1/2 -translate-x-1/2 z-0 h-[420px] w-full max-w-5xl bg-gradient-to-b from-brand-500/[0.07] via-teal-400/[0.03] to-transparent blur-3xl dark:from-brand-500/[0.12] dark:via-teal-500/[0.04]"
      />
      <Navbar />
      <main className="relative z-10 flex-1 flex flex-col">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
};
