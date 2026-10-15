import React from 'react';
import { Outlet } from 'react-router-dom';
import { Navbar } from './Navbar';
import { Footer } from './Footer';

export const AppLayout: React.FC = () => {
  return (
    <div className="min-h-screen min-h-[100dvh] flex flex-col bg-white pb-[env(safe-area-inset-bottom)] dark:bg-navy-950 text-navy-900 dark:text-navy-50">
      <Navbar />
      <main className="flex-1 flex flex-col">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
};
