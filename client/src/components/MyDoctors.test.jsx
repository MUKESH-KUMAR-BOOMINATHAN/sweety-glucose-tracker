import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { api, ApiError } from '../api/client.js';
import MyDoctors from './MyDoctors.jsx';

vi.mock('../api/client.js', async (importOriginal) => {
  const original = await importOriginal();
  return { ...original, api: { get: vi.fn(), post: vi.fn(), del: vi.fn() } };
});

const drRao = { id: 9, name: 'Dr Rao', email: 'rao@test.com' };

beforeEach(() => vi.resetAllMocks());

describe('MyDoctors', () => {
  test('says nothing is shared when the list is empty', async () => {
    api.get.mockResolvedValue({ data: [] });
    render(<MyDoctors />);
    expect(await screen.findByText('You are not sharing your readings with anyone.')).toBeInTheDocument();
  });

  test('lists the doctors the patient shares with', async () => {
    api.get.mockResolvedValue({ data: [drRao] });
    render(<MyDoctors />);
    expect(await screen.findByText('Dr Rao')).toBeInTheDocument();
    expect(screen.getByText('rao@test.com')).toBeInTheDocument();
  });

  test('requires an email before asking the server', async () => {
    api.get.mockResolvedValue({ data: [] });
    const user = userEvent.setup();
    render(<MyDoctors />);
    await screen.findByText(/not sharing/);

    await user.click(screen.getByRole('button', { name: 'Share with this doctor' }));

    expect(screen.getByText("Please enter the doctor's email.")).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

  test('shares with a doctor by email and shows them in the list', async () => {
    api.get.mockResolvedValue({ data: [] });
    api.post.mockResolvedValue(drRao);
    const user = userEvent.setup();
    render(<MyDoctors />);
    await screen.findByText(/not sharing/);

    await user.type(screen.getByLabelText("Doctor's email"), 'rao@test.com');
    await user.click(screen.getByRole('button', { name: 'Share with this doctor' }));

    expect(api.post).toHaveBeenCalledWith('/my-doctors', { email: 'rao@test.com' });
    expect(await screen.findByText('Dr Rao can now see your readings and reports.')).toBeInTheDocument();
    expect(screen.getByLabelText("Doctor's email")).toHaveValue('');
  });

  test('shows the server message under the field when the doctor is not found', async () => {
    api.get.mockResolvedValue({ data: [] });
    api.post.mockRejectedValue(new ApiError('No doctor account was found with that email.', 404, 'email'));
    const user = userEvent.setup();
    render(<MyDoctors />);
    await screen.findByText(/not sharing/);

    await user.type(screen.getByLabelText("Doctor's email"), 'nobody@test.com');
    await user.click(screen.getByRole('button', { name: 'Share with this doctor' }));

    expect(await screen.findByText('No doctor account was found with that email.')).toBeInTheDocument();
  });

  test('"Stop sharing" removes the doctor', async () => {
    api.get.mockResolvedValue({ data: [drRao] });
    api.del.mockResolvedValue(null);
    const user = userEvent.setup();
    render(<MyDoctors />);

    await user.click(await screen.findByRole('button', { name: 'Stop sharing with Dr Rao' }));

    expect(api.del).toHaveBeenCalledWith('/my-doctors/9');
    expect(await screen.findByText('Dr Rao can no longer see your readings.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Stop sharing with/ })).not.toBeInTheDocument();
  });
});
