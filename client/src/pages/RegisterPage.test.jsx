import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, test, vi } from 'vitest';
import { ApiError } from '../api/client.js';
import { AuthContext } from '../context/AuthContext.jsx';
import RegisterPage from './RegisterPage.jsx';

// Renders the page with a fake `register` so no server is needed.
function setup(register = vi.fn().mockResolvedValue({})) {
  const user = userEvent.setup();
  render(
    <AuthContext.Provider value={{ user: null, loading: false, register }}>
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
  return { user, register };
}

async function fillBasics(user) {
  await user.type(screen.getByLabelText('Name'), 'Asha');
  await user.type(screen.getByLabelText('Email'), 'asha@test.com');
  await user.type(screen.getByLabelText('Password'), 'secret123');
}

describe('RegisterPage', () => {
  test('a patient signs up without an invite code', async () => {
    const { user, register } = setup();
    expect(screen.queryByLabelText('Doctor invite code')).not.toBeInTheDocument();

    await fillBasics(user);
    await user.click(screen.getByRole('button', { name: 'Sign up' }));

    expect(register).toHaveBeenCalledWith('Asha', 'asha@test.com', 'secret123', { role: 'patient', inviteCode: undefined });
  });

  test('ticking "I am a doctor" shows the invite code field, and it is required', async () => {
    const { user, register } = setup();
    await fillBasics(user);
    await user.click(screen.getByLabelText('I am a doctor'));

    expect(screen.getByLabelText('Doctor invite code')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sign up' }));

    expect(screen.getByText('Please enter the doctor invite code.')).toBeInTheDocument();
    expect(register).not.toHaveBeenCalled();
  });

  test('a doctor signs up with the invite code', async () => {
    const { user, register } = setup();
    await fillBasics(user);
    await user.click(screen.getByLabelText('I am a doctor'));
    await user.type(screen.getByLabelText('Doctor invite code'), 'my-code');
    await user.click(screen.getByRole('button', { name: 'Sign up' }));

    expect(register).toHaveBeenCalledWith('Asha', 'asha@test.com', 'secret123', { role: 'doctor', inviteCode: 'my-code' });
  });

  test("a wrong code from the server shows under the invite code field", async () => {
    const message = 'That doctor invite code is not valid.';
    const { user } = setup(vi.fn().mockRejectedValue(new ApiError(message, 403, 'inviteCode')));
    await fillBasics(user);
    await user.click(screen.getByLabelText('I am a doctor'));
    await user.type(screen.getByLabelText('Doctor invite code'), 'wrong');
    await user.click(screen.getByRole('button', { name: 'Sign up' }));

    expect(await screen.findByText(message)).toHaveAttribute('id', 'inviteCode-error');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sign up' })).toBeEnabled());
  });

  test('unticking "I am a doctor" signs up as a patient again', async () => {
    const { user, register } = setup();
    await fillBasics(user);
    await user.click(screen.getByLabelText('I am a doctor'));
    await user.type(screen.getByLabelText('Doctor invite code'), 'x');
    await user.click(screen.getByLabelText('I am a doctor'));
    await user.click(screen.getByRole('button', { name: 'Sign up' }));

    expect(register).toHaveBeenCalledWith('Asha', 'asha@test.com', 'secret123', { role: 'patient', inviteCode: undefined });
  });
});
