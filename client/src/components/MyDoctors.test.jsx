import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { api, ApiError } from '../api/client.js';
import MyDoctors from './MyDoctors.jsx';

vi.mock('../api/client.js', async (importOriginal) => {
  const original = await importOriginal();
  return { ...original, api: { get: vi.fn(), post: vi.fn(), del: vi.fn() } };
});

const rao = { id: 9, name: 'Dr Rao', email: 'r***@test.com' };

// api.get answers by path: the list of connections, and the search.
function mockServer({ connections = [], search = [] } = {}) {
  api.get.mockImplementation(async (path) => (path.startsWith('/my-doctors/search') ? { data: search } : { data: connections }));
}

const search = (user, text) => user.type(screen.getByLabelText('Search by name or email'), text);

beforeEach(() => vi.resetAllMocks());

describe('MyDoctors: connections', () => {
  test('says so when there are no connections', async () => {
    mockServer();
    render(<MyDoctors />);
    expect(await screen.findByText('You are not connected with any doctor yet.')).toBeInTheDocument();
  });

  test('lists connected doctors and, separately, pending requests', async () => {
    mockServer({
      connections: [
        { ...rao, status: 'accepted' },
        { id: 10, name: 'Dr Iyer', email: 'i***@test.com', status: 'pending' },
      ],
    });
    render(<MyDoctors />);

    const connected = await screen.findByRole('list', { name: 'Connected doctors' });
    expect(connected).toHaveTextContent('Dr Rao');
    expect(connected).not.toHaveTextContent('Dr Iyer');
    expect(screen.getByRole('list', { name: 'Pending requests' })).toHaveTextContent('Dr Iyer');
  });

  test('"Stop sharing" disconnects a doctor', async () => {
    mockServer({ connections: [{ ...rao, status: 'accepted' }] });
    api.del.mockResolvedValue(null);
    const user = userEvent.setup();
    render(<MyDoctors />);

    await user.click(await screen.findByRole('button', { name: 'Stop sharing with Dr Rao' }));

    expect(api.del).toHaveBeenCalledWith('/my-doctors/9');
    expect(await screen.findByText('Dr Rao can no longer see your readings.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Stop sharing/ })).not.toBeInTheDocument();
  });

  test('"Cancel request" withdraws a pending request', async () => {
    mockServer({ connections: [{ ...rao, status: 'pending' }] });
    api.del.mockResolvedValue(null);
    const user = userEvent.setup();
    render(<MyDoctors />);

    await user.click(await screen.findByRole('button', { name: 'Cancel request to Dr Rao' }));

    expect(api.del).toHaveBeenCalledWith('/my-doctors/9');
    expect(await screen.findByText('Request to Dr Rao cancelled.')).toBeInTheDocument();
  });
});

describe('MyDoctors: searching and requesting', () => {
  test('does not search for fewer than 2 characters', async () => {
    mockServer();
    const user = userEvent.setup();
    render(<MyDoctors />);
    await screen.findByText(/not connected/);

    await search(user, 'r');
    await new Promise((resolve) => setTimeout(resolve, 450)); // longer than the typing pause

    expect(api.get).not.toHaveBeenCalledWith(expect.stringContaining('/my-doctors/search'));
  });

  test('searches after a pause in typing, with one request for the whole word', async () => {
    mockServer({ search: [{ ...rao, status: null }] });
    const user = userEvent.setup();
    render(<MyDoctors />);
    await screen.findByText(/not connected/);

    await search(user, 'rao');

    expect(await screen.findByRole('list', { name: 'Search results' })).toHaveTextContent('Dr Rao');
    const searches = api.get.mock.calls.filter(([path]) => path.startsWith('/my-doctors/search'));
    expect(searches).toEqual([['/my-doctors/search?q=rao']]);
  });

  test('says so when nobody matches', async () => {
    mockServer({ search: [] });
    const user = userEvent.setup();
    render(<MyDoctors />);
    await screen.findByText(/not connected/);

    await search(user, 'zzz');

    expect(await screen.findByText(/No doctor found/)).toBeInTheDocument();
  });

  test('"Send request" asks the doctor, and the patient sees it as pending', async () => {
    mockServer({ search: [{ ...rao, status: null }] });
    api.post.mockResolvedValue({ id: 9, name: 'Dr Rao', status: 'pending' });
    const user = userEvent.setup();
    render(<MyDoctors />);
    await screen.findByText(/not connected/);
    await search(user, 'rao');

    await user.click(await screen.findByRole('button', { name: 'Send request to Dr Rao' }));

    expect(api.post).toHaveBeenCalledWith('/my-doctors', { doctorId: 9 });
    expect(await screen.findByText(/Request sent to Dr Rao/)).toBeInTheDocument();
    expect(screen.getByText('Request sent')).toBeInTheDocument(); // in the results
    expect(screen.queryByRole('button', { name: 'Send request to Dr Rao' })).not.toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Pending requests' })).toHaveTextContent('Dr Rao');
  });

  test('doctors already connected or pending have no "Send request" button', async () => {
    mockServer({
      search: [
        { ...rao, status: 'accepted' },
        { id: 10, name: 'Dr Iyer', email: 'i***@test.com', status: 'pending' },
        { id: 11, name: 'Dr Nair', email: 'n***@test.com', status: null },
      ],
    });
    const user = userEvent.setup();
    render(<MyDoctors />);
    await screen.findByText(/not connected/);

    await search(user, 'dr');

    const results = await screen.findByRole('list', { name: 'Search results' });
    expect(results).toHaveTextContent('Connected');
    expect(results).toHaveTextContent('Request sent');
    expect(screen.getAllByRole('button', { name: /Send request/ })).toHaveLength(1);
  });

  test('shows the server message when a request is refused', async () => {
    mockServer({ search: [{ ...rao, status: null }] });
    api.post.mockRejectedValue(new ApiError('You already sent a request to this doctor.', 409));
    const user = userEvent.setup();
    render(<MyDoctors />);
    await screen.findByText(/not connected/);
    await search(user, 'rao');

    await user.click(await screen.findByRole('button', { name: 'Send request to Dr Rao' }));

    expect(await screen.findByText('You already sent a request to this doctor.')).toBeInTheDocument();
  });
});
