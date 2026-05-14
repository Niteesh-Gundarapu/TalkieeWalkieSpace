import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import Room from './components/Room';
import { WebRTCProvider } from './context/WebRTCContext';

vi.mock('@react-three/fiber', () => ({
  Canvas: ({ children }) => <div data-testid="mock-canvas">{children}</div>,
  useFrame: vi.fn(),
}));

describe('Room Component', () => {
  it('renders Room and tests emoji picker toggle', () => {
    render(
      <MemoryRouter>
        <WebRTCProvider username="TestUser">
          <Room username="TestUser" />
        </WebRTCProvider>
      </MemoryRouter>
    );

    expect(screen.getByText(/Walkie Talkie PTT/i)).toBeInTheDocument();
    expect(screen.getByText(/Hold button or SPACEBAR to broadcast/i)).toBeInTheDocument();

    // Toggle emoji picker
    const buttons = screen.getAllByRole('button');
    // Index 1 should be the smile button (Index 0 is Back button)
    fireEvent.click(buttons[1]);

    // Check if emojis are visible
    expect(screen.getByText('😂')).toBeInTheDocument();
  });
});
