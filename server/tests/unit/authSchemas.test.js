const { registerSchema, loginSchema, parseOrThrow } = require('../../src/validation/authSchemas');

describe('registerSchema', () => {
  const valid = { name: 'Asha', email: 'asha@test.com', password: 'secret123' };

  test('accepts valid input', () => {
    expect(parseOrThrow(registerSchema, valid)).toEqual({ ...valid, role: 'patient' }); // patient unless asked
  });

  test('accepts role doctor with an invite code, and rejects any other role', () => {
    expect(parseOrThrow(registerSchema, { ...valid, role: 'doctor', inviteCode: ' abc ' })).toMatchObject({
      role: 'doctor',
      inviteCode: 'abc',
    });
    expect(() => parseOrThrow(registerSchema, { ...valid, role: 'admin' })).toThrow('Please choose an account type.');
  });

  test('trims the name and lowercases and trims the email', () => {
    const result = parseOrThrow(registerSchema, {
      ...valid,
      name: '  Asha  ',
      email: '  Asha@Test.COM ',
    });
    expect(result.name).toBe('Asha');
    expect(result.email).toBe('asha@test.com');
  });

  test.each([
    ['missing name', { ...valid, name: undefined }, 'Please enter your name.', 'name'],
    ['blank name', { ...valid, name: '   ' }, 'Please enter your name.', 'name'],
    ['missing email', { ...valid, email: undefined }, 'Please enter your email.', 'email'],
    ['invalid email', { ...valid, email: 'nope' }, 'Please enter a valid email address.', 'email'],
    ['missing password', { ...valid, password: undefined }, 'Please enter a password.', 'password'],
    ['short password', { ...valid, password: '1234567' }, 'Password must be at least 8 characters.', 'password'],
    ['very long password', { ...valid, password: 'x'.repeat(73) }, 'Password must be 72 characters or fewer.', 'password'],
  ])('rejects %s', (_label, body, message, field) => {
    expect(() => parseOrThrow(registerSchema, body)).toThrow(
      expect.objectContaining({ status: 400, message, field }),
    );
  });

  test('treats a missing body as empty instead of crashing', () => {
    expect(() => parseOrThrow(registerSchema, undefined)).toThrow(
      expect.objectContaining({ status: 400 }),
    );
  });
});

describe('loginSchema', () => {
  test('lowercases the email', () => {
    const result = parseOrThrow(loginSchema, { email: 'ASHA@Test.com', password: 'x' });
    expect(result.email).toBe('asha@test.com');
  });

  test('rejects an empty password', () => {
    expect(() => parseOrThrow(loginSchema, { email: 'a@b.com', password: '' })).toThrow(
      expect.objectContaining({ message: 'Please enter your password.', field: 'password' }),
    );
  });
});
