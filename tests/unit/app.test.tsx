import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import App from '../../src/App';

describe('App Root & Navigation', () => {
  it('renders landing page with QuizSphere brand and room join box', () => {
    render(<App />);
    expect(screen.getAllByText(/Quiz/i)[0]).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(/ENTER ROOM CODE/i)
    ).toBeInTheDocument();
  });
});
