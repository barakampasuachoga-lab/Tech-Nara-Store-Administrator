import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery } from '@tanstack/react-query';
import { ShieldCheck, CheckCircle2 } from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

const registerSchema = z.object({
  name: z.string().min(2, 'Full name is required'),
  email: z.string().email('Enter a valid email address'),
  phone: z.string().min(9, 'Phone number is required'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

const adminBootstrapSchema = z.object({
  name: z.string().min(2, 'Administrator name is required'),
  email: z.string().email('Enter a valid administrator email'),
  password: z.string().min(8, 'Admin password must be at least 8 characters'),
});

export function LoginPage() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'forgot' | 'reset'>('login');
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof loginSchema>>({ resolver: zodResolver(loginSchema) });

  const onSubmit = async (values: z.infer<typeof loginSchema>) => {
    try {
      const usr = await login(values.email, values.password);
      showToast(`Welcome back, ${usr.name}`, 'success');
      navigate(usr.role === 'Admin' ? '/admin/dashboard' : '/account/dashboard');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Invalid credentials'), 'error');
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.post('/auth/forgot-password', { email: forgotEmail });
      showToast(res.data.message, 'info');
      if (res.data.data?.sandboxResetToken) {
        setResetToken(res.data.data.sandboxResetToken);
      }
      setMode('reset');
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.post('/auth/reset-password', { token: resetToken, newPassword });
      showToast(res.data.message, 'success');
      setMode('login');
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-14">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {mode === 'login' ? 'Sign In to Tech-Nara' : mode === 'forgot' ? 'Reset Password' : 'Set New Password'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Access your orders, saved addresses, wishlist, and support tickets.
          </p>
        </div>

        {mode === 'login' && (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold mb-1.5">Email Address</label>
              <input
                type="email"
                {...register('email')}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm"
              />
              {errors.email && <p className="text-xs text-rose-600 mt-1">{errors.email.message}</p>}
            </div>

            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="text-xs font-semibold">Password</label>
                <button type="button" onClick={() => setMode('forgot')} className="text-xs text-blue-700 dark:text-blue-400 hover:underline">
                  Forgot password?
                </button>
              </div>
              <input
                type="password"
                {...register('password')}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm"
              />
              {errors.password && <p className="text-xs text-rose-600 mt-1">{errors.password.message}</p>}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold disabled:opacity-50"
            >
              {isSubmitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        )}

        {mode === 'forgot' && (
          <form onSubmit={handleForgot} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold mb-1.5">Account Email</label>
              <input
                type="email"
                required
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm"
              />
            </div>
            <button type="submit" className="w-full py-2.5 rounded-lg bg-blue-700 text-white text-sm font-semibold">
              Issue Reset Token
            </button>
            <button type="button" onClick={() => setMode('login')} className="w-full text-xs text-slate-500 hover:underline">
              Back to Sign In
            </button>
          </form>
        )}

        {mode === 'reset' && (
          <form onSubmit={handleReset} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold mb-1.5">Reset Token</label>
              <input
                type="text"
                required
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">New Password (min 8 chars)</label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm"
              />
            </div>
            <button type="submit" className="w-full py-2.5 rounded-lg bg-blue-700 text-white text-sm font-semibold">
              Update Password
            </button>
          </form>
        )}

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
          <span>New to Tech-Nara?</span>
          <Link to="/register" className="font-semibold text-blue-700 dark:text-blue-400 hover:underline">
            Create Customer Account
          </Link>
        </div>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { register: registerAccount, refreshProfile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [verifyToken, setVerifyToken] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof registerSchema>>({ resolver: zodResolver(registerSchema) });

  const onSubmit = async (values: z.infer<typeof registerSchema>) => {
    try {
      const res = await registerAccount(values);
      showToast('Account created successfully.', 'success');
      if (res.verificationTokenPreview) {
        setVerifyToken(res.verificationTokenPreview);
      } else {
        navigate('/account/dashboard');
      }
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to register account'), 'error');
    }
  };

  const handleVerifyEmail = async () => {
    if (!verifyToken) return;
    setVerifying(true);
    try {
      await api.post('/auth/verify-email', { token: verifyToken });
      await refreshProfile();
      showToast('Email verified!', 'success');
      navigate('/account/dashboard');
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-14">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 space-y-6">
        {verifyToken ? (
          <div className="space-y-4">
            <CheckCircle2 className="h-9 w-9 text-emerald-600" />
            <h1 className="font-display text-xl font-bold">Verify Your Email</h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Your Tech-Nara customer account is active. Complete one-click verification below or continue to your dashboard.
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={handleVerifyEmail}
                disabled={verifying}
                className="flex-1 py-2.5 rounded-lg bg-blue-700 text-white text-sm font-semibold"
              >
                {verifying ? 'Verifying...' : 'Verify Email Now'}
              </button>
              <Link to="/account/dashboard" className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium">
                Skip
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div>
              <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Create Tech-Nara Account</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Fast M-Pesa checkout, saved Kenyan delivery addresses, and order tracking.
              </p>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1.5">Full Name</label>
                <input
                  {...register('name')}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm"
                />
                {errors.name && <p className="text-xs text-rose-600 mt-1">{errors.name.message}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">Email Address</label>
                <input
                  type="email"
                  {...register('email')}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm"
                />
                {errors.email && <p className="text-xs text-rose-600 mt-1">{errors.email.message}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">Phone Number</label>
                <input
                  type="tel"
                  placeholder="0712345678"
                  {...register('phone')}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm font-mono"
                />
                {errors.phone && <p className="text-xs text-rose-600 mt-1">{errors.phone.message}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">Password (min 8 chars)</label>
                <input
                  type="password"
                  {...register('password')}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm"
                />
                {errors.password && <p className="text-xs text-rose-600 mt-1">{errors.password.message}</p>}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold disabled:opacity-50"
              >
                {isSubmitting ? 'Creating Account...' : 'Register'}
              </button>
            </form>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>Already have an account?</span>
              <Link to="/login" className="font-semibold text-blue-700 dark:text-blue-400 hover:underline">
                Sign In
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function AdminLoginPage() {
  const { login, bootstrapAdmin } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const statusQuery = useQuery({
    queryKey: ['admin-bootstrap-status'],
    queryFn: async () => (await api.get('/auth/admin-bootstrap-status')).data.data as { needsSetup: boolean },
  });

  const bootstrapForm = useForm<z.infer<typeof adminBootstrapSchema>>({
    resolver: zodResolver(adminBootstrapSchema),
    defaultValues: { name: 'Tech-Nara Store Administrator', email: '', password: '' },
  });

  const loginForm = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
  });

  const onBootstrap = async (values: z.infer<typeof adminBootstrapSchema>) => {
    try {
      await bootstrapAdmin(values);
      showToast('Administrator access claimed and initialized.', 'success');
      navigate('/admin/dashboard');
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const onLogin = async (values: z.infer<typeof loginSchema>) => {
    try {
      const usr = await login(values.email, values.password);
      if (usr.role !== 'Admin') {
        showToast('Administrator role required for staff console access.', 'error');
        return;
      }
      showToast('Signed in to Tech-Nara Admin Console.', 'success');
      navigate('/admin/dashboard');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Invalid administrator credentials'), 'error');
    }
  };

  const needsSetup = statusQuery.data?.needsSetup;

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 space-y-6 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-slate-900 dark:bg-blue-600 text-white flex items-center justify-center">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              {needsSetup ? 'First-Run Admin Setup' : 'Tech-Nara Admin Console'}
            </h1>
            <p className="text-xs text-slate-500">
              {needsSetup
                ? 'Claim the initial administrator account to manage inventory, orders, and analytics.'
                : 'Protected operations dashboard for authorized Tech-Nara administrators.'}
            </p>
          </div>
        </div>

        {statusQuery.isLoading ? (
          <div className="h-40 bg-slate-100 dark:bg-slate-800 rounded-xl animate-pulse" />
        ) : needsSetup ? (
          <form onSubmit={bootstrapForm.handleSubmit(onBootstrap)} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold mb-1.5">Administrator Name</label>
              <input
                {...bootstrapForm.register('name')}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
              />
              {bootstrapForm.formState.errors.name && (
                <p className="text-xs text-rose-600 mt-1">{bootstrapForm.formState.errors.name.message}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Administrator Email</label>
              <input
                type="email"
                {...bootstrapForm.register('email')}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
              />
              {bootstrapForm.formState.errors.email && (
                <p className="text-xs text-rose-600 mt-1">{bootstrapForm.formState.errors.email.message}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Choose Password (min 8 chars)</label>
              <input
                type="password"
                {...bootstrapForm.register('password')}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
              />
              {bootstrapForm.formState.errors.password && (
                <p className="text-xs text-rose-600 mt-1">{bootstrapForm.formState.errors.password.message}</p>
              )}
            </div>
            <button
              type="submit"
              disabled={bootstrapForm.formState.isSubmitting}
              className="w-full py-2.5 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
            >
              {bootstrapForm.formState.isSubmitting ? 'Initializing Admin...' : 'Claim Administrator Access'}
            </button>
          </form>
        ) : (
          <form onSubmit={loginForm.handleSubmit(onLogin)} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold mb-1.5">Staff Email</label>
              <input
                type="email"
                {...loginForm.register('email')}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Password</label>
              <input
                type="password"
                {...loginForm.register('password')}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={loginForm.formState.isSubmitting}
              className="w-full py-2.5 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
            >
              {loginForm.formState.isSubmitting ? 'Authenticating...' : 'Sign In to Admin Console'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
