// Small list of common weak passwords (all lowercase so comparisons are case-insensitive)
const COMMON_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
  'password@123',
  '12345678',
  '123456789',
  '1234567890',
  'qwerty123',
  'qwertyuiop',
  'iloveyou',
  'admin123',
  'admin@123',
  'welcome1',
  'welcome123',
  'letmein123',
  'abc12345',
  'abcd1234',
  'football',
  'monkey123',
  'sunshine',
]);

// Returns the first problem message, or null if the password meets all rules
export function checkPasswordStrength(password, email = '') {
  if (typeof password !== 'string' || password.length < 8) {
    return 'Password must be at least 8 characters';
  }
  if (password.length > 64) {
    return 'Password must be at most 64 characters';
  }
  if (/\s/.test(password)) {
    return 'Password must not contain spaces';
  }
  if (!/[a-z]/.test(password)) {
    return 'Password needs at least one lowercase letter';
  }
  if (!/[A-Z]/.test(password)) {
    return 'Password needs at least one uppercase letter';
  }
  if (!/[0-9]/.test(password)) {
    return 'Password needs at least one number';
  }
  if (!/[^A-Za-z0-9\s]/.test(password)) {
    return 'Password needs at least one special character';
  }

  const lower = password.toLowerCase();
  if (COMMON_PASSWORDS.has(lower)) {
    return 'Password is too common. Choose a harder one';
  }

  // Block passwords containing the email name (before @) when it is 4+ characters
  const emailName = String(email || '').trim().toLowerCase().split('@')[0] || '';
  if (emailName.length >= 4 && lower.includes(emailName)) {
    return 'Password must not contain your email name';
  }

  return null;
}
