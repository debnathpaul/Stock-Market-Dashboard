// Note: The backend repeats these exact rules, because frontend validation alone can never be trusted.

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

// Checklist items shown under the password field on Create account
export function getPasswordChecks(password) {
  return [
    { id: 'len', label: 'At least 8 characters', met: password.length >= 8 },
    { id: 'upper', label: 'One uppercase letter', met: /[A-Z]/.test(password) },
    { id: 'lower', label: 'One lowercase letter', met: /[a-z]/.test(password) },
    { id: 'num', label: 'One number', met: /[0-9]/.test(password) },
    { id: 'special', label: 'One special character (for example ! @ # $ %)', met: /[^A-Za-z0-9\s]/.test(password) },
    { id: 'nospace', label: 'No spaces', met: password.length > 0 && !/\s/.test(password) },
  ];
}

// Returns the first problem message, or null when all rules pass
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

  const emailName = String(email || '').trim().toLowerCase().split('@')[0] || '';
  if (emailName.length >= 4 && lower.includes(emailName)) {
    return 'Password must not contain your email name';
  }

  return null;
}

// Calculates Weak / Good / Strong bar state from met rules and password length:
// - Weak: at least one rule fails (bar fills proportionally to met checklist rules)
// - Good: all rules pass and length is 8-11 characters (80% full)
// - Strong: all rules pass and length is 12+ characters (100% full)
export function getPasswordStrength(password, email = '') {
  if (!password) return { level: '', label: '', pct: 0 };

  const checks = getPasswordChecks(password);
  const passedCount = checks.filter((c) => c.met).length;
  const problem = checkPasswordStrength(password, email);

  if (problem) {
    // Keep proportional fill based on the 6 checklist rules, capped under 100% if an extra rule (like common password) failed
    const pct = Math.min(Math.round((passedCount / checks.length) * 100), 83);
    return { level: 'weak', label: 'Weak', pct };
  }

  return password.length >= 12
    ? { level: 'strong', label: 'Strong', pct: 100 }
    : { level: 'good', label: 'Good', pct: 80 };
}
