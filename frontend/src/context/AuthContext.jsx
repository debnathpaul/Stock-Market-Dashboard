// Keeps the logged-in user in one place so every page can read it
import { createContext, useContext, useState } from 'react';
import api from '../api';

const AuthCtx = createContext();
export const useAuth = () => useContext(AuthCtx);

function readSavedUser() {
  try {
    return JSON.parse(localStorage.getItem('user') || 'null');
  } catch {
    // Clear corrupted value so the app recovers cleanly
    localStorage.removeItem('user');
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readSavedUser);

  const save = ({ token, user }) => {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
    setUser(user);
  };
  const login = async (email, password) => save((await api.post('/auth/login', { email, password })).data);
  const register = async (name, email, password, confirmPassword) =>
    save((await api.post('/auth/register', { name, email, password, confirmPassword })).data);
  const logout = () => {
    // Only remove auth keys so saved per-user recent searches survive logout
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
  };

  return <AuthCtx.Provider value={{ user, login, register, logout }}>{children}</AuthCtx.Provider>;
}
