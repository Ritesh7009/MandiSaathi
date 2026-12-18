// @vitest-environment jsdom
import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LanguageProvider } from '../frontend/src/context/LanguageContext';
import { NetworkProvider } from '../frontend/src/context/NetworkContext';
import { WatchlistBar } from '../frontend/src/components/ui/WatchlistBar';
import { AgriWeatherCalendar } from '../frontend/src/components/ui/AgriWeatherCalendar';
import { LegalDisclosures } from '../frontend/src/pages/LegalDisclosures';

function renderWithProviders(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <LanguageProvider>
        <NetworkProvider>
          <MemoryRouter>{ui}</MemoryRouter>
        </NetworkProvider>
      </LanguageProvider>
    </QueryClientProvider>,
  );
}

describe('Farmer-First Frontend Components', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('mandisaathi_lang', 'en');
    vi.restoreAllMocks();
  });

  it('WatchlistBar renders empty user-controlled watchlist and disabled alerts by default without permission nag', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify([]), { status: 200 })),
    );

    renderWithProviders(<WatchlistBar priceRecords={[]} />);
    expect(screen.getByTestId('watchlist-bar')).toBeInTheDocument();
    expect(screen.getByText(/\+ Pin a crop you grow/i)).toBeInTheDocument();
    expect(screen.getByText(/\+ Pin your local APMC mandi/i)).toBeInTheDocument();
    expect(screen.getByTestId('watchlist-alerts-toggle')).toHaveTextContent(/Enable Price Alerts/i);
    expect(screen.queryByText(/Permission:/i)).not.toBeInTheDocument();
  });

  it('AgriWeatherCalendar starts unselected and shows honest unavailable notice when selected district API errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network offline')));

    renderWithProviders(<AgriWeatherCalendar />);
    expect(screen.getByText(/Select your district above to load live weather observations/i)).toBeInTheDocument();
    expect(screen.getByText(/Select your crop and sowing date/i)).toBeInTheDocument();

    fireEvent.change(screen.getByTestId('weather-district-select'), { target: { value: 'Ludhiana' } });

    await waitFor(() => {
      expect(screen.getByText(/Live weather observation currently unavailable/i)).toBeInTheDocument();
    });
    expect(screen.getByText('Crop-Stage Reference (ICAR / PAU)')).toBeInTheDocument();
  });

  it('LegalDisclosures renders independent-platform notice, 365-day grievance policy, and contact email', () => {
    renderWithProviders(<LegalDisclosures />);
    expect(screen.getAllByText(/not an official portal of the Government of India/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/365 days/i)).toBeInTheDocument();
    expect(screen.getByText(/7009allthings@gmail\.com/i)).toBeInTheDocument();
  });
});
