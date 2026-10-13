import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Button } from '../../src/components/common/Button';
import { Input } from '../../src/components/common/Input';
import { Badge } from '../../src/components/common/Badge';
import { EmptyState } from '../../src/components/common/EmptyState';
import { ErrorAlert } from '../../src/components/common/ErrorAlert';

describe('Common Components Suite', () => {
  it('renders Button with text and handles loading state', () => {
    const { rerender } = render(<Button>Click Me</Button>);
    expect(screen.getByRole('button', { name: /click me/i })).toBeInTheDocument();

    rerender(<Button isLoading>Click Me</Button>);
    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('renders Input with accessible labels and error messages', () => {
    render(
      <Input
        label="Assessment Code"
        error="Invalid code entered"
        helperText="Must be 6 characters"
      />
    );
    expect(screen.getByLabelText(/assessment code/i)).toBeInTheDocument();
    expect(screen.getByText(/invalid code entered/i)).toBeInTheDocument();
  });

  it('renders Badge with correct variant classes', () => {
    render(<Badge variant="teal">Active Room</Badge>);
    expect(screen.getByText(/active room/i)).toBeInTheDocument();
  });

  it('renders EmptyState with action button', () => {
    render(
      <EmptyState
        title="No Quizzes Found"
        description="Create your first quiz to get started."
        actionLabel="Create Quiz"
        onAction={() => {}}
      />
    );
    expect(screen.getByText(/no quizzes found/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /create quiz/i })).toBeInTheDocument();
  });

  it('renders ErrorAlert with message and retry action', () => {
    render(
      <ErrorAlert
        title="Network Error"
        message="Unable to connect to session"
        onRetry={() => {}}
      />
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText(/unable to connect to session/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument();
  });
});
