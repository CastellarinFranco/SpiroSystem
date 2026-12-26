import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatusBadge } from './StatusBadge';

describe('StatusBadge', () => {
  it('renders known statuses with their mapped label and variant', () => {
    render(<StatusBadge status="IMPRESO" />);
    const badge = screen.getByText('Impreso');
    expect(badge).toHaveClass('spiro-status-badge--ok');
  });

  it('safely falls back to neutral variant for prototype property names', () => {
    render(<StatusBadge status="toString" />);
    const badge = screen.getByText('toString');
    expect(badge).toHaveClass('spiro-status-badge--neutral');
  });
});
