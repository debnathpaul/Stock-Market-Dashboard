import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, logout } = useAuth();
  return (
    <header className="nav">
      <strong className="brand">Stock Market Dashboard</strong>
      <nav>
        <NavLink to="/" end>Dashboard</NavLink>
        <NavLink to="/watchlist">Watchlist</NavLink>
      </nav>
      <span className="who">{user.name}</span>
      <button className="btn ghost" onClick={logout}>Log out</button>
    </header>
  );
}
