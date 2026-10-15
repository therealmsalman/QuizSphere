import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { Button } from './Button';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export const InstallAppButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);

  useEffect(() => {
    const handleInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };

    window.addEventListener('beforeinstallprompt', handleInstallPrompt);
    return () => window.removeEventListener('beforeinstallprompt', handleInstallPrompt);
  }, []);

  if (!installPrompt) return null;

  const install = async () => {
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={install}
      leftIcon={<Download className="h-4 w-4" />}
      aria-label="Install QuizSphere app"
    >
      {compact ? 'Install' : 'Install app'}
    </Button>
  );
};
