import { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { AlertCircle, ArrowRight, Eye, EyeOff, Loader2, Lock, ShieldCheck, User } from 'lucide-react';
import Logo from '../components/common/Logo';
import { getHomeRouteForRole, useAuth } from '../context/AuthContext';

export default function Login() {
  const { isAuthenticated, role, login } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const usernameRef = useRef(null);

  useEffect(() => {
    usernameRef.current?.focus();
  }, []);

  if (isAuthenticated) {
    return <Navigate to={getHomeRouteForRole(role)} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!username.trim()) {
      setError('Please enter your username.');
      usernameRef.current?.focus();
      return;
    }

    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const result = await login(username, password);
      if (!result.ok) {
        setError(result.error || 'Invalid username or password.');
        return;
      }

      navigate(result.redirectTo, { replace: true });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#FAFAF8] text-[#1C1E21]">
      <main className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-md"
        >
          {/* Brand header */}
          <div className="mb-8 flex justify-center">
            <Logo to="/login" />
          </div>

          {/* Login Card */}
          <div className="rounded-xl border border-[#E6E8EC] bg-white p-6 shadow-[0_2px_12px_rgba(16,24,40,0.04)] sm:p-8">
            <div className="text-center">
              <h1 className="text-2xl font-semibold tracking-tight text-[#1C1E21]">
                Welcome to BriefReady
              </h1>
              <p className="mt-1.5 text-sm text-[#555B64]">
                Sign in to continue to your workspace.
              </p>
            </div>

            <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="login-username"
                  className="mb-1.5 block text-xs font-medium text-[#555B64]"
                >
                  Username
                </label>
                <div className="relative">
                  <User
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8B929C]"
                    aria-hidden="true"
                  />
                  <input
                    ref={usernameRef}
                    id="login-username"
                    name="username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Enter your username"
                    className="w-full rounded-lg border border-[#D9DCE2] bg-[#FAFAF8] py-2.5 pr-3 pl-9 text-sm text-[#1C1E21] placeholder:text-[#8B929C] transition-colors focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1.5 block text-xs font-medium text-[#555B64]"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8B929C]"
                    aria-hidden="true"
                  />
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Enter your password"
                    className="w-full rounded-lg border border-[#D9DCE2] bg-[#FAFAF8] py-2.5 pr-10 pl-9 text-sm text-[#1C1E21] placeholder:text-[#8B929C] transition-colors focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded-md p-1 text-[#6E747E] transition-colors hover:bg-[#EFEFF2] hover:text-[#1C1E21] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5BDB]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-lg border border-[#C92A2A]/25 bg-[#FFF5F5] px-3.5 py-2.5 text-xs font-medium text-[#C92A2A]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <motion.button
                type="submit"
                disabled={submitting}
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.98 }}
                transition={{ duration: 0.15 }}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#3B5BDB] px-5 py-2.5 text-sm font-medium text-white shadow-[0_1px_2px_rgba(0,0,0,0.06)] transition-colors hover:bg-[#324EC2] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5BDB] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Signing in...
                  </>
                ) : (
                  <>
                    Login
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </>
                )}
              </motion.button>
            </form>

            {/* Demo Access */}
            <div className="mt-6 border-t border-[#F0F1F4] pt-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#6E747E]">
                  Demo Access
                </h2>
                <span className="text-[11px] text-[#8B929C]">Hackathon Preview</span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {/* Admin Account Card */}
                <div className="rounded-lg border border-[#3B5BDB]/25 bg-[#F5F7FF]/60 p-3">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1C1E21]">
                      <ShieldCheck className="h-3.5 w-3.5 text-[#3B5BDB]" aria-hidden="true" />
                      Admin Account
                    </span>
                    <span className="rounded bg-[#EEF2FF] px-1.5 py-0.5 text-[10px] font-semibold text-[#3B5BDB]">
                      Admin
                    </span>
                  </div>
                  <dl className="mt-2.5 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[#6E747E]">Username:</dt>
                      <dd className="font-mono font-medium text-[#1C1E21]">admin</dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[#6E747E]">Password:</dt>
                      <dd className="font-mono font-medium text-[#1C1E21]">123</dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[#6E747E]">Role:</dt>
                      <dd className="font-medium text-[#3B5BDB]">Admin</dd>
                    </div>
                  </dl>
                </div>

                {/* User Account Card */}
                <div className="rounded-lg border border-[#E2E4E9] bg-[#FAFAF8] p-3">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1C1E21]">
                      <User className="h-3.5 w-3.5 text-[#2F6F5E]" aria-hidden="true" />
                      User Account
                    </span>
                    <span className="rounded bg-[#EDF5F2] px-1.5 py-0.5 text-[10px] font-semibold text-[#2F6F5E]">
                      User
                    </span>
                  </div>
                  <dl className="mt-2.5 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[#6E747E]">Username:</dt>
                      <dd className="font-mono font-medium text-[#1C1E21]">user</dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[#6E747E]">Password:</dt>
                      <dd className="font-mono font-medium text-[#1C1E21]">123</dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[#6E747E]">Role:</dt>
                      <dd className="font-medium text-[#2F6F5E]">User</dd>
                    </div>
                  </dl>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </main>
    </div>
  );
}

