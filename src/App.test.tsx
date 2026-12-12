import { render, screen } from '@testing-library/react';
import { App } from './App';

describe('App', () => {
  it('renders the placeholder page', () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: 'TMU Orchestra Cabinet' })).toBeVisible();
  });
});
