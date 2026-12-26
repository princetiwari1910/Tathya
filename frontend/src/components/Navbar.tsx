import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

export function Navbar() {
  const { isAuthenticated, logout, openAuthModal } = useAuth();
  return (
    <div className="tathya">
      <header>
        <nav className="wrap row" aria-label="Main">
          <Link className="word" to="/">
            <img width="32" height="32" src="/favicon.svg" alt="" /> Tathya
          </Link>
          <div className="actions">
            <Link className="hidden sm:flex items-center gap-2" to="/">
              <ArrowLeft size={16}/> Overview
            </Link>
            <button className="cta" onClick={() => isAuthenticated ? logout() : openAuthModal('login')}>
              {isAuthenticated ? 'Sign out' : 'Sign in'}
            </button>
          </div>
        </nav>
      </header>
    </div>
  );
}
