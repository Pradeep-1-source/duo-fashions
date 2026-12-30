import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { getSupabaseClient, isSupabaseConfigured } from '../../lib/supabase';

export const ADMIN_SESSION_KEY = 'df_admin_session_v1';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const supabase = getSupabaseClient();
      if (supabase && isSupabaseConfigured) {
        const { data, error: authErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (authErr || !data.user) {
          throw new Error(authErr?.message || 'Invalid administrator credentials.');
        }

        const { data: adminRow, error: roleErr } = await supabase
          .from('admin_users')
          .select('id, email, full_name, role, is_active')
          .eq('id', data.user.id)
          .eq('is_active', true)
          .maybeSingle();

        if (roleErr || !adminRow) {
          await supabase.auth.signOut();
          throw new Error('This account does not have DUO FASHIONS Administrator privileges.');
        }

        sessionStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(adminRow));
        navigate('/admin/dashboard');
        return;
      }

      throw new Error(
        'Administrator authentication backend is not configured. Connect Supabase Auth to sign in.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0F172A] via-[#141414] to-[#1E1B4B] text-white flex items-center justify-center px-4">
      <div className="w-full max-w-md rounded-[28px] border border-white/10 bg-white/5 backdrop-blur-xl p-8 space-y-6 shadow-2xl">
        <div className="space-y-2 text-center">
          <img
            src="/images/duo-logo.jpg"
            alt="DUO FASHIONS Logo"
            className="w-16 h-16 rounded-2xl object-cover bg-white p-1 mx-auto shadow-lg"
          />
          <p className="text-[10px] uppercase tracking-[0.24em] text-[#D4B990] font-bold pt-1">
            DUO FASHIONS · RESTRICTED ACCESS
          </p>
          <h1 className="font-display text-2xl font-bold uppercase tracking-tight">
            Administrator Login
          </h1>
          <p className="text-xs text-slate-400 inline-flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#D4B990]" />
            Protected by Supabase Authentication
          </p>
        </div>

        {error && (
          <div className="rounded-2xl border border-red-500/40 bg-red-950/60 p-3 text-xs text-red-200">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} autoComplete="off" className="space-y-4">
          <label className="block space-y-1.5 text-xs">
            <span className="uppercase tracking-[0.14em] text-slate-300 font-semibold block">
              Admin Email
            </span>
            <input
              required
              type="email"
              name="admin_email"
              autoComplete="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter administrator email"
              className="w-full rounded-2xl bg-[#0F172A] border border-white/15 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A68555]"
            />
          </label>

          <label className="block space-y-1.5 text-xs">
            <span className="uppercase tracking-[0.14em] text-slate-300 font-semibold block">
              Password
            </span>
            <div className="relative">
              <input
                required
                type={showPassword ? 'text' : 'password'}
                name="admin_password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full rounded-2xl bg-[#0F172A] border border-white/15 pl-4 pr-11 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A68555]"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </label>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#C8AE86] to-[#B59464] text-[#141414] text-xs font-bold uppercase tracking-[0.18em] shadow-lg shadow-[#9E7E52]/25 hover:scale-[1.01] transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            {loading ? 'Verifying...' : 'Enter Dashboard'}
          </button>
        </form>
      </div>
    </div>
  );
}
