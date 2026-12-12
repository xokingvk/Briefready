import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useProject } from '../../context/ProjectContext';
import Logo from './Logo';

const NAV_LINKS = [
  { label: 'How it works', href: '#how-it-works' },
  { label: 'Features', href: '#features' },
  { label: 'About', href: '#about' },
];

export default function Navbar({ onGetStarted }) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { logout } = useAuth();
  const { resetProjectWorkflow } = useProject();
  const navigate = useNavigate();

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 12);
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleLinkClick = (e, href) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    const target = document.querySelector(href);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleGetStartedClick = () => {
    setMobileMenuOpen(false);
    if (onGetStarted) {
      onGetStarted();
    }
  };

  const handleLogout = () => {
    setMobileMenuOpen(false);
    resetProjectWorkflow();
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <motion.header
      initial={false}
      animate={{
        backgroundColor: scrolled ? 'rgba(250, 250, 248, 0.96)' : 'rgba(250, 250, 248, 0)',
        borderBottomColor: scrolled ? 'rgba(230, 232, 236, 1)' : 'rgba(230, 232, 236, 0)',
      }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      className={`sticky top-0 z-50 border-b ${scrolled ? 'shadow-[0_1px_2px_rgba(0,0,0,0.03)]' : ''}`}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Logo />

        {/* Desktop navigation */}
        <nav aria-label="Primary" className="hidden items-center gap-8 md:flex">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={(e) => handleLinkClick(e, link.href)}
              className="text-sm font-medium text-[#555B64] transition-colors hover:text-[#1C1E21]"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2.5 md:flex">
          <motion.button
            type="button"
            onClick={handleGetStartedClick}
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.98 }}
            transition={{ duration: 0.15 }}
            className="cursor-pointer rounded-lg border border-[#D9DCE2] bg-white px-4 py-2 text-sm font-medium text-[#1C1E21] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors hover:border-[#C5CAD3] hover:bg-[#F7F8FA] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5BDB]"
          >
            Get Started
          </motion.button>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-transparent px-3 py-2 text-sm font-medium text-[#555B64] transition-colors hover:border-[#E2E4E9] hover:bg-white hover:text-[#1C1E21] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5BDB]"
          >
            <LogOut className="h-3.5 w-3.5 text-[#555B64]" aria-hidden="true" />
            Logout
          </button>
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-expanded={mobileMenuOpen}
          aria-label="Toggle navigation menu"
          className="inline-flex items-center justify-center rounded-lg p-2 text-[#555B64] transition-colors hover:bg-[#EFEFF2] hover:text-[#1C1E21] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5BDB] md:hidden"
        >
          {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile menu */}
      {mobileMenuOpen && (
        <div className="border-t border-[#E6E8EC] bg-[#FAFAF8] px-4 py-4 md:hidden">
          <nav aria-label="Mobile" className="flex flex-col gap-3">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={(e) => handleLinkClick(e, link.href)}
                className="rounded-md px-2 py-1.5 text-sm font-medium text-[#555B64] transition-colors hover:bg-[#F0F1F4] hover:text-[#1C1E21]"
              >
                {link.label}
              </a>
            ))}
            <button
              type="button"
              onClick={handleGetStartedClick}
              className="mt-1 w-full cursor-pointer rounded-lg border border-[#D9DCE2] bg-white px-4 py-2.5 text-center text-sm font-medium text-[#1C1E21] transition-colors hover:bg-[#F7F8FA]"
            >
              Get Started
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#E6E8EC] bg-white px-4 py-2 text-sm font-medium text-[#555B64] transition-colors hover:bg-[#F0F1F4] hover:text-[#1C1E21]"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Logout
            </button>
          </nav>
        </div>
      )}
    </motion.header>
  );
}

