import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import App from './App';

// Mock the Canvas since 3js doesn't play well with jsdom
vi.mock('@react-three/fiber', () => ({
  Canvas: ({ children }) => <div data-testid="mock-canvas">{children}</div>,
  useFrame: vi.fn(),
}));
vi.mock('@react-three/drei', () => ({
  Points: ({ children }) => <div data-testid="mock-points">{children}</div>,
  PointMaterial: () => null,
  Environment: () => null,
}));

describe('App Walkie Talkie Flow', () => {
  it('renders welcome screen by default', () => {
    render(<App />, { wrapper: MemoryRouter });
    expect(screen.getByText(/EchoLink 3D/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Callsign \/ Handle/i)).toBeInTheDocument();
  });

  it('allows user to enter handle and reach dashboard', () => {
    render(<App />, { wrapper: MemoryRouter });
    
    const input = screen.getByPlaceholderText(/Callsign \/ Handle/i);
    const button = screen.getByRole('button', { name: /Initialize/i });

    fireEvent.change(input, { target: { value: 'Maverick' } });
    fireEvent.click(button);

    expect(screen.getByText(/Maverick's Dashboard/i)).toBeInTheDocument();
  });
});
