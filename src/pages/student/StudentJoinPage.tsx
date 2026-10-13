import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  GraduationCap,
  ArrowRight,
  User,
  ShieldAlert,
} from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Card, CardContent } from '../../components/common/Card';
import { DEMO_LIVE_SESSION } from '../../lib/mockData';

export const StudentJoinPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const [roomCode, setRoomCode] = useState(searchParams.get('code') || '');
  const [studentName, setStudentName] = useState('Alex Rivera');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const codeFromUrl = searchParams.get('code');
    if (codeFromUrl) {
      setRoomCode(codeFromUrl.toUpperCase());
    }
  }, [searchParams]);

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    const formattedCode = roomCode.trim().toUpperCase();
    if (!formattedCode) {
      setErrorMessage('Please enter a valid room PIN code.');
      return;
    }

    if (!studentName.trim()) {
      setErrorMessage('Please provide your name to enter the assessment session.');
      return;
    }

    setIsLoading(true);

    // Emulate server join validation
    setTimeout(() => {
      setIsLoading(false);
      // In Stage 1 demo, accept demo code BIO99 or any 4+ char code
      if (formattedCode === DEMO_LIVE_SESSION.room_code || formattedCode.length >= 4) {
        navigate('/exam');
      } else {
        setErrorMessage(
          `Room "${formattedCode}" is currently inactive or invalid. Try demo code "${DEMO_LIVE_SESSION.room_code}".`
        );
      }
    }, 500);
  };

  return (
    <div className="flex-1 flex items-center justify-center px-4 py-12 bg-navy-50/50 dark:bg-navy-950/60">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex h-12 w-12 rounded-2xl bg-gradient-to-tr from-brand-600 to-teal-400 text-white items-center justify-center shadow-lg shadow-brand-500/20">
            <GraduationCap className="h-6 w-6" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-navy-950 dark:text-white">
            Join Assessment Arena
          </h1>
          <p className="text-sm text-navy-600 dark:text-navy-400">
            Enter the room code provided by your instructor to begin.
          </p>
        </div>

        <Card className="shadow-lg shadow-navy-900/5">
          <CardContent className="pt-6 space-y-4">
            <form onSubmit={handleJoin} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-navy-800 dark:text-navy-200 mb-1">
                  Room PIN Code
                </label>
                <input
                  type="text"
                  required
                  maxLength={10}
                  value={roomCode}
                  onChange={(e) => {
                    setRoomCode(e.target.value.toUpperCase());
                    setErrorMessage('');
                  }}
                  placeholder="e.g. BIO99"
                  className="w-full text-center font-mono font-extrabold tracking-widest text-2xl py-3 rounded-xl border border-navy-300 dark:border-navy-700 bg-white dark:bg-navy-900 text-navy-950 dark:text-white focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 placeholder:text-navy-300 dark:placeholder:text-navy-600 uppercase"
                />
              </div>

              <Input
                label="Student Full Name"
                required
                value={studentName}
                onChange={(e) => {
                  setStudentName(e.target.value);
                  setErrorMessage('');
                }}
                leftIcon={<User className="h-4 w-4" />}
                placeholder="Alex Rivera"
                helperText="This name will appear on the teacher's live monitor grid"
              />

              {errorMessage && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <Button
                type="submit"
                variant="primary"
                size="lg"
                className="w-full shadow-md shadow-brand-500/20"
                isLoading={isLoading}
                rightIcon={<ArrowRight className="h-4 w-4" />}
              >
                Enter Examination Room
              </Button>
            </form>

            <div className="pt-3 border-t border-navy-100 dark:border-navy-800 text-center">
              <span className="text-xs text-navy-500 dark:text-navy-400">
                Demo active room is{' '}
                <button
                  type="button"
                  onClick={() => setRoomCode(DEMO_LIVE_SESSION.room_code)}
                  className="font-mono font-bold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  {DEMO_LIVE_SESSION.room_code}
                </button>
              </span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
