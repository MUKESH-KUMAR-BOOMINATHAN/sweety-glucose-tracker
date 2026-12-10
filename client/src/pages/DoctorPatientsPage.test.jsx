import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { api } from '../api/client.js';
import DoctorPatientsPage from './DoctorPatientsPage.jsx';

vi.mock('../api/client.js', async (importOriginal) => {
  const original = await importOriginal();
  return { ...original, api: { get: vi.fn(), post: vi.fn() } };
});

const asha = { id: 5, name: 'Asha', email: 'asha@test.com', readingCount: 12, lastReadingDate: '2026-12-10' };
const request = { id: 6, name: 'Ravi', email: 'ravi@test.com', requestedAt: '2026-12-09T10:00:00.000Z' };

function mockServer({ patients = [], requests = [] }) {
  api.get.mockImplementation(async (path) => ({ data: path === '/doctor/requests' ? requests : patients }));
}
const renderPage = () =>
  render(
    <MemoryRouter>
      <DoctorPatientsPage />
    </MemoryRouter>,
  );

beforeEach(() => vi.resetAllMocks());

describe('DoctorPatientsPage', () => {
  test('shows requests and connected patients in separate places', async () => {
    mockServer({ patients: [asha], requests: [request] });
    renderPage();

    const requests = await screen.findByRole('region', { name: /Connection requests \(1\)/ });
    expect(requests).toHaveTextContent('Ravi');
    expect(requests).not.toHaveTextContent('Asha');
    expect(screen.getByRole('link', { name: 'View report' })).toHaveAttribute('href', '/doctor/patients/5');
  });

  test('without requests there is no requests section; without patients there is a hint', async () => {
    mockServer({});
    renderPage();

    expect(await screen.findByText(/No patients yet/)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /Connection requests/ })).not.toBeInTheDocument();
  });

  test('Accept moves the patient into the list', async () => {
    mockServer({ patients: [asha], requests: [request] });
    api.post.mockResolvedValue(null);
    const user = userEvent.setup();
    renderPage();

    // After accepting, the server's patient list includes Ravi.
    await user.click(await screen.findByRole('button', { name: 'Accept request from Ravi' }));
    mockServer({ patients: [asha, { ...asha, id: 6, name: 'Ravi', email: 'ravi@test.com' }], requests: [] });

    expect(api.post).toHaveBeenCalledWith('/doctor/requests/6/accept');
    expect(await screen.findByText('Ravi is now one of your patients.')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /Connection requests/ })).not.toBeInTheDocument();
  });

  test('Decline removes the request and adds no patient', async () => {
    mockServer({ patients: [asha], requests: [request] });
    api.post.mockResolvedValue(null);
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Decline request from Ravi' }));

    expect(api.post).toHaveBeenCalledWith('/doctor/requests/6/decline');
    expect(await screen.findByText('Request from Ravi declined.')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /Connection requests/ })).not.toBeInTheDocument();
    expect(within(screen.getByRole('table')).queryByText('Ravi')).not.toBeInTheDocument();
  });
});
