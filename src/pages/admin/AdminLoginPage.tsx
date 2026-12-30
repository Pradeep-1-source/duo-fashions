import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { getSupabaseClient, isSupabaseConfigured } from '../../lib/supabase';

export const ADMIN_SESSION_KEY = 'df_admin_session_v1';

export const DEFAULT_ADMIN_EMAIL = 'admin@duofashions.com';
export const DEFAULT_ADMIN_PASS = 'duofashion@112';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState(DEFAULT_ADMIN_EMAIL);
  const [password, setPassword] = useState(DEFAULT_ADMIN_PASS);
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
          email,
          password,
        });
        if (authErr || !data.user) {
          throw new Error(authErr?.message || 'Invalid credentials');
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

      if (email.trim() && password.length >= 6) {
        sessionStorage.setItem(
          ADMIN_SESSION_KEY,
          JSON.stringify({
            id: 'local-admin',
            email,
            full_name: 'Studio Administrator',
            role: 'super_admin',
            is_active: true,
          })
        );
        navigate('/admin/dashboard');
      } else {
        throw new Error('Enter a valid admin email and password (min 6 chars).');
      }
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
          <p className="text-[10px] uppercase tracking-[0.24em] text-[#A78BFA] font-bold pt-1">
            DUO FASHIONS · RESTRICTED ACCESS
          </p>
          <h1 className="font-display text-2xl font-bold uppercase tracking-tight">
            Administrator Login
          </h1>
        </div>

        {!isSupabaseConfigured && (
          <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5 text-[11px] text-slate-300">
            Local Staging Mode active: sign in with your studio admin email and a 6+ character
            password to manage products, orders, custom artworks, and shipping slabs.
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-red-500/40 bg-red-950/60 p-3 text-xs text-red-200">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <label className="block space-y-1.5 text-xs">
            <span className="uppercase tracking-[0.14em] text-slate-300 font-semibold block">
              Admin Email
            </span>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@duofashions.com"
              className="w-full rounded-2xl bg-[#0F172A] border border-white/15 px-4 py-3 text-sm text-white focus:outline-none focus:border-[#A68555]"
            />
          </label>

          <label className="block space-y-1.5 text-xs">
            <span className="uppercase tracking-[0.14em] text-slate-300 font-semibold block">
              Password
            </span>
            <input
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-2xl bg-[#0F172A] border border-white/15 px-4 py-3 text-sm text-white focus:outline-none focus:border-[#A68555]"
            />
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
