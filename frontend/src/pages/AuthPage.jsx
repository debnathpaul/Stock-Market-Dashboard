import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { errMsg } from '../api';
import PasswordInput from '../components/PasswordInput';
import { checkPasswordStrength, getPasswordChecks, getPasswordStrength } from '../passwordRules';

// One component for both Login and Register
export default function AuthPage({ mode }) {
  const isLogin = mode === 'login';
  const { login, register } = useAuth();
  const [form, setForm] = useState({ name: '', email: '', password: '', confirmPassword: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Clear old server errors when switching between login and register
  useEffect(() => {
    setError('');
  }, [mode]);

  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  // Registration-only derived checks
  const checks = isLogin ? [] : getPasswordChecks(form.password);
  const passwordIssue = isLogin || !form.password
    ? null
    : checkPasswordStrength(form.password, form.email);
  const strength = isLogin ? null : getPasswordStrength(form.password, form.email);
  const hasConfirm = !isLogin && form.confirmPassword.length > 0;
  const passwordsMatch = form.confirmPassword === form.password;
  const allBasicChecksPass = checks.every((c) => c.met);
  const canRegister =
    form.name.trim().length >= 2 &&
    form.email.trim().length > 0 &&
    form.password.length > 0 &&
    !passwordIssue &&
    passwordsMatch;

  const submit = async (e) => {
    e.preventDefault();
    if (!isLogin) {
      // Repeat client check here so pressing Enter cannot bypass a disabled button
      if (passwordIssue) return setError(passwordIssue);
      if (!passwordsMatch) return setError('Passwords do not match');
    }
    setError('');
    setBusy(true);
    try {
      if (isLogin) await login(form.email, form.password);
      else await register(form.name, form.email, form.password, form.confirmPassword);
    } catch (err) {
      setError(errMsg(err));
    }
    setBusy(false);
  };

  return (
    <form className="auth" onSubmit={submit}>
      <h1>{isLogin ? 'Log in' : 'Create your account'}</h1>
      <p className="muted">Track stocks and keep a watchlist of the ones you follow.</p>

      {!isLogin && (
        <label>
          Name
          <input name="name" value={form.name} onChange={change} required minLength={2} />
        </label>
      )}

      <label>
        Email
        <input name="email" type="email" value={form.email} onChange={change} required />
      </label>

      <label>
        Password
        <PasswordInput
          name="password"
          value={form.password}
          onChange={change}
          required
          minLength={isLogin ? 1 : 8}
          aria-invalid={!isLogin && form.password.length > 0 && Boolean(passwordIssue)}
          aria-describedby={!isLogin ? (allBasicChecksPass && passwordIssue ? 'pw-requirements pw-issue' : 'pw-requirements') : undefined}
        />
      </label>

      {!isLogin && (
        <div id="pw-requirements" className="pw-panel" aria-live="polite">
          {form.password.length > 0 && (
            <>
              <div className="pw-strength-row">
                <div className="pw-strength-track">
                  <div
                    className={`pw-strength-fill ${strength.level}`}
                    style={{ width: `${strength.pct}%` }}
                  />
                </div>
                <span className={`pw-strength-label ${strength.level}`}>{strength.label}</span>
              </div>

              {strength.level === 'good' && (
                <p className="muted pw-tip">Tip: use 12 or more characters to make it Strong.</p>
              )}

              <ul className="pw-rules">
                {checks.map((rule) => (
                  <li key={rule.id} className={`pw-rule ${rule.met ? 'met' : 'unmet'}`}>
                    <span aria-hidden="true">{rule.met ? '✓' : '✗'}</span>{' '}
                    <span>{rule.label}</span>
                    <span className="sr-only"> {rule.met ? '(met)' : '(not met)'}</span>
                  </li>
                ))}
              </ul>

              {allBasicChecksPass && passwordIssue && (
                <p id="pw-issue" className="pw-issue">
                  <span aria-hidden="true">✗</span> {passwordIssue}
                </p>
              )}
            </>
          )}
        </div>
      )}

      {!isLogin && (
        <>
          <label>
            Confirm password
            <PasswordInput
              name="confirmPassword"
              value={form.confirmPassword}
              onChange={change}
              required
              minLength={8}
              aria-invalid={hasConfirm && !passwordsMatch}
              aria-describedby="confirm-status"
            />
          </label>
          <div id="confirm-status" aria-live="polite">
            {hasConfirm && (
              <p className={`pw-match ${passwordsMatch ? 'ok' : 'bad'}`}>
                <span aria-hidden="true">{passwordsMatch ? '✓' : '✗'}</span>{' '}
                {passwordsMatch ? 'Passwords match' : 'Passwords do not match'}
              </p>
            )}
          </div>
        </>
      )}

      {error && <p className="error" role="alert">{error}</p>}

      <button className="btn" disabled={busy || (!isLogin && !canRegister)}>
        {busy ? 'Please wait…' : isLogin ? 'Log in' : 'Sign up'}
      </button>

      <p className="muted">
        {isLogin ? (
          <>New here? <Link to="/register">Create an account</Link></>
        ) : (
          <>Have an account? <Link to="/login">Log in</Link></>
        )}
      </p>
    </form>
  );
}
