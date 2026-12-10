import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { api, ApiError } from '../api/client.js';
import PeriodReports from './PeriodReports.jsx';

vi.mock('../api/client.js', async (importOriginal) => {
  const original = await importOriginal();
  return { ...original, api: { get: vi.fn() } };
});

// Shaped exactly like GET /api/reports?date=2026-10-15
const full = {
  date: '2026-10-15',
  daily: {
    range: { from: '2026-10-15', to: '2026-10-15' },
    stats: { count: 2, highest: 180, lowest: 100, average: 140 },
    readings: [
      { id: 1, date: '2026-10-15', slot: 'morning_fasting', value: 100 },
      { id: 2, date: '2026-10-15', slot: 'after_lunch', value: 180 },
    ],
  },
  monthToDate: {
    range: { from: '2026-10-01', to: '2026-10-15' },
    stats: { count: 7, highest: 210, lowest: 92, average: 133.4 },
  },
  previousMonth: {
    range: { from: '2026-09-01', to: '2026-09-30' },
    stats: { count: 0, highest: null, lowest: null, average: null },
  },
};

beforeEach(() => vi.resetAllMocks());

describe('PeriodReports', () => {
  test('asks the API for the chosen date and shows the three reports with their date ranges', async () => {
    api.get.mockResolvedValue(full);
    render(<PeriodReports date="2026-10-15" />);

    expect(await screen.findByRole('article', { name: 'Daily' })).toHaveTextContent('15 Oct 2026');
    expect(api.get).toHaveBeenCalledWith('/reports?date=2026-10-15');
    expect(screen.getByRole('article', { name: 'Month-to-date' })).toHaveTextContent('1 Oct – 15 Oct 2026');
    expect(screen.getByRole('article', { name: 'Previous month' })).toHaveTextContent('1 Sep – 30 Sep 2026');
  });

  test('shows highest, lowest, average (1 decimal) and the number of readings', async () => {
    api.get.mockResolvedValue(full);
    render(<PeriodReports date="2026-10-15" />);

    const daily = await screen.findByRole('article', { name: 'Daily' });
    expect(daily).toHaveTextContent('Highest180 mg/dl');
    expect(daily).toHaveTextContent('Lowest100 mg/dl');
    expect(daily).toHaveTextContent('Average140.0 mg/dl'); // always one decimal
    expect(daily).toHaveTextContent('Readings2');

    const monthToDate = screen.getByRole('article', { name: 'Month-to-date' });
    expect(monthToDate).toHaveTextContent('Average133.4 mg/dl');
    expect(monthToDate).toHaveTextContent('Readings7');
  });

  test('a period with no readings shows a friendly message instead of numbers', async () => {
    api.get.mockResolvedValue(full);
    render(<PeriodReports date="2026-10-15" />);

    const previous = await screen.findByRole('article', { name: 'Previous month' });
    expect(previous).toHaveTextContent('No readings for this period.');
    expect(previous).not.toHaveTextContent('Highest');
  });

  test('the daily report lists every reading with its time slot', async () => {
    api.get.mockResolvedValue(full);
    render(<PeriodReports date="2026-10-15" />);

    const table = await screen.findByRole('table');
    const rows = within(table).getAllByRole('row').slice(1); // skip the header
    expect(rows.map((row) => row.textContent)).toEqual(['Morning (fasting)100', 'After lunch180']);
    expect(screen.getByText('Readings on 15 Oct 2026')).toBeInTheDocument();
  });

  test('a day with no readings says so and shows no table', async () => {
    api.get.mockResolvedValue({
      ...full,
      daily: { range: full.daily.range, stats: { count: 0, highest: null, lowest: null, average: null }, readings: [] },
    });
    render(<PeriodReports date="2026-10-15" />);

    expect(await screen.findByText('No readings on this day.')).toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Daily' })).toHaveTextContent('No readings for this period.');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  test("a doctor's view reads the patient's reports through the doctor URL", async () => {
    api.get.mockResolvedValue(full);
    render(<PeriodReports date="2026-10-15" basePath="/doctor/patients/7" />);

    await screen.findByRole('article', { name: 'Daily' });
    expect(api.get).toHaveBeenCalledWith('/doctor/patients/7/reports?date=2026-10-15');
  });

  test('loads again for a new date', async () => {
    api.get.mockResolvedValue(full);
    const { rerender } = render(<PeriodReports date="2026-10-15" />);
    await screen.findByRole('article', { name: 'Daily' });

    rerender(<PeriodReports date="2026-10-16" />);

    await vi.waitFor(() => expect(api.get).toHaveBeenCalledWith('/reports?date=2026-10-16'));
  });

  test('shows the error with a working "Try again"', async () => {
    api.get.mockRejectedValueOnce(new ApiError('Cannot reach the server. Please check your connection and try again.', 0));
    api.get.mockResolvedValueOnce(full);
    const user = userEvent.setup();
    render(<PeriodReports date="2026-10-15" />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server.');
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('article', { name: 'Daily' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
