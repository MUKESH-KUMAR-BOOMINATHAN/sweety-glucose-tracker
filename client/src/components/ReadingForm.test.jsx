import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import { ApiError } from '../api/client.js';
import { todayLocal } from '../utils/dates.js';
import ReadingForm from './ReadingForm.jsx';

const today = todayLocal();

// Renders the add form (or the edit form when `initial` is given) with spy callbacks.
function setup(props = {}) {
  const onSubmit = props.onSubmit ?? vi.fn().mockResolvedValue(undefined);
  const onCancel = vi.fn();
  const user = userEvent.setup();
  render(<ReadingForm onSubmit={onSubmit} onCancel={onCancel} {...props} />);
  return {
    user,
    onSubmit,
    onCancel,
    value: screen.getByLabelText('Glucose (mg/dl)'),
    slot: screen.getByLabelText('Time slot'),
    date: screen.getByLabelText('Date'),
    submit: () => user.click(screen.getByRole('button', { name: /add reading|save changes/i })),
  };
}

describe('ReadingForm: the add form', () => {
  test('starts with today, the first slot and an empty value', () => {
    const { date, slot, value } = setup();

    expect(date).toHaveValue(today);
    expect(slot).toHaveValue('morning_fasting');
    expect(value).toHaveValue(null); // an empty number input
    expect(screen.getByRole('button', { name: 'Add reading' })).toBeInTheDocument();
  });

  test('offers the four time slots in the order of the day', () => {
    setup();
    const labels = screen.getAllByRole('option').map((option) => option.textContent);
    expect(labels).toEqual(['Morning (fasting)', 'After breakfast', 'After lunch', 'After dinner']);
  });

  test('shows "Please enter a glucose value." when the value is empty, and does not submit', async () => {
    const { submit, onSubmit, value } = setup();

    await submit();

    expect(screen.getByText('Please enter a glucose value.')).toBeInTheDocument();
    expect(value).toHaveAttribute('aria-invalid', 'true');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test.each(['39', '601', '0', '-5', '145.5'])('rejects %s with the range message', async (bad) => {
    const { user, value, submit, onSubmit } = setup();

    await user.type(value, bad);
    await submit();

    expect(screen.getByText('Value must be between 40 and 600 mg/dl.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test.each(['40', '600'])('accepts the boundary value %s', async (good) => {
    const { user, value, submit, onSubmit } = setup();

    await user.type(value, good);
    await submit();

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('shows "Date cannot be in the future." for a future date, and does not submit', async () => {
    const { date, value, user, submit, onSubmit } = setup();

    fireEvent.change(date, { target: { value: '2999-01-01' } });
    await user.type(value, '120');
    await submit();

    expect(screen.getByText('Date cannot be in the future.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('shows every problem at once', async () => {
    const { date, submit } = setup();

    fireEvent.change(date, { target: { value: '2999-01-01' } });
    await submit();

    expect(screen.getByText('Date cannot be in the future.')).toBeInTheDocument();
    expect(screen.getByText('Please enter a glucose value.')).toBeInTheDocument();
  });

  test('typing in a field clears its error', async () => {
    const { user, value, submit } = setup();
    await submit();
    expect(screen.getByText('Please enter a glucose value.')).toBeInTheDocument();

    await user.type(value, '1');

    expect(screen.queryByText('Please enter a glucose value.')).not.toBeInTheDocument();
    expect(value).not.toHaveAttribute('aria-invalid');
  });

  test('submits the chosen date, slot and value (as a number), then clears only the value', async () => {
    const { user, value, slot, date, submit, onSubmit } = setup();

    await user.selectOptions(slot, 'after_lunch');
    await user.type(value, '145');
    await submit();

    expect(onSubmit).toHaveBeenCalledWith({ date: today, slot: 'after_lunch', value: 145 });
    await waitFor(() => expect(value).toHaveValue(null));
    expect(slot).toHaveValue('after_lunch'); // kept, ready for the next reading
    expect(date).toHaveValue(today);
  });

  test('disables the button and says "Saving..." while the request is running', async () => {
    let finish;
    const onSubmit = vi.fn(() => new Promise((resolve) => (finish = resolve)));
    const { user, value, submit } = setup({ onSubmit });

    await user.type(value, '145');
    await submit();

    expect(screen.getByRole('button', { name: 'Saving...' })).toBeDisabled();

    finish();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Add reading' })).toBeEnabled());
  });
});

describe('ReadingForm: messages from the server', () => {
  const duplicate = 'You already have an After lunch reading for this date.';

  test('a duplicate-slot error appears under the slot field', async () => {
    const onSubmit = vi.fn().mockRejectedValue(new ApiError(duplicate, 409, 'slot'));
    const { user, value, slot, submit } = setup({ onSubmit });

    await user.type(value, '145');
    await submit();

    const message = await screen.findByText(duplicate);
    expect(message).toHaveAttribute('id', 'slot-error');
    expect(slot).toHaveAttribute('aria-invalid', 'true');
    expect(value).toHaveValue(145); // nothing the user typed is lost
  });

  test('the "only 4 readings per day" error appears under the date field', async () => {
    const onSubmit = vi.fn().mockRejectedValue(new ApiError('You can add only 4 readings per day.', 409, 'date'));
    const { user, value, submit } = setup({ onSubmit });

    await user.type(value, '145');
    await submit();

    expect(await screen.findByText('You can add only 4 readings per day.')).toHaveAttribute('id', 'date-error');
  });

  test('an error with no field (for example the server is down) shows as a general alert', async () => {
    const onSubmit = vi.fn().mockRejectedValue(new ApiError('Cannot reach the server. Please check your connection and try again.', 0));
    const { user, value, submit } = setup({ onSubmit });

    await user.type(value, '145');
    await submit();

    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server.');
    expect(screen.getByRole('button', { name: 'Add reading' })).toBeEnabled(); // the user can try again
  });

  test('changing the date clears the "4 per day" message', async () => {
    const onSubmit = vi.fn().mockRejectedValue(new ApiError('You can add only 4 readings per day.', 409, 'date'));
    const { user, value, date, submit } = setup({ onSubmit });
    await user.type(value, '145');
    await submit();
    await screen.findByText('You can add only 4 readings per day.');

    fireEvent.change(date, { target: { value: '2020-01-01' } });

    expect(screen.queryByText('You can add only 4 readings per day.')).not.toBeInTheDocument();
  });
});

describe('ReadingForm: the edit form', () => {
  const reading = { id: 7, date: '2026-10-15', slot: 'after_dinner', value: 180 };

  test('is filled with the reading and says "Save changes"', () => {
    const { date, slot, value } = setup({ initial: reading });

    expect(date).toHaveValue('2026-10-15');
    expect(slot).toHaveValue('after_dinner');
    expect(value).toHaveValue(180);
    expect(screen.getByRole('form', { name: 'Edit reading' })).toBeInTheDocument();
  });

  test('saves the changed value and keeps it in the box', async () => {
    const { user, value, submit, onSubmit } = setup({ initial: reading });

    await user.clear(value);
    await user.type(value, '95');
    await submit();

    expect(onSubmit).toHaveBeenCalledWith({ date: '2026-10-15', slot: 'after_dinner', value: 95 });
    expect(value).toHaveValue(95);
  });

  test('still applies the 40 to 600 rule', async () => {
    const { user, value, submit, onSubmit } = setup({ initial: reading });

    await user.clear(value);
    await user.type(value, '700');
    await submit();

    expect(screen.getByText('Value must be between 40 and 600 mg/dl.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('Cancel calls onCancel and saves nothing', async () => {
    const { user, onCancel, onSubmit } = setup({ initial: reading });

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('the add form has no Cancel button', () => {
    setup();
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
  });
});
