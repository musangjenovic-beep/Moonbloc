import { FormEvent, useState } from 'react';
import { Clapperboard, KeyRound, LoaderCircle, Mail } from 'lucide-react';
import { supabaseClient, supabaseUrl } from '../lib/supabase';

interface AuthPageProps {
  initialError?: string;
}

export function AuthPage({ initialError = '' }: AuthPageProps) {
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  const [notice, setNotice] = useState('');

  const handleEmailSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabaseClient) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (mode === 'sign-up') {
        const { data, error: authError } = await supabaseClient.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.href },
        });
        if (authError) throw authError;
        if (!data.session) {
          setNotice('Vérifiez votre boîte mail pour confirmer votre adresse.');
        }
      } else {
        const { error: authError } = await supabaseClient.auth.signInWithPassword({
          email,
          password,
        });
        if (authError) throw authError;
      }
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : 'La connexion a échoué.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (!supabaseClient) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const { error: authError } = await supabaseClient.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.href },
      });
      if (authError) throw authError;
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : 'La connexion Google a échoué.');
      setBusy(false);
    }
  };

  const handleResendConfirmation = async () => {
    if (!supabaseClient || !email) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const { error: authError } = await supabaseClient.auth.resend({
        type: 'signup',
        email,
        options: { emailRedirectTo: window.location.href },
      });
      if (authError) throw authError;
      setNotice('Un nouvel e-mail de confirmation a été envoyé.');
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : 'Le renvoi de l’e-mail a échoué.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#0B0D11] px-4 py-10 text-[#F1F3F6]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(245,158,11,0.16),_transparent_55%)]" />
      <section className="relative w-full max-w-md rounded-2xl border border-white/12 bg-[#12161E]/95 p-6 shadow-2xl backdrop-blur">
        <div className="mb-6 flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500 text-[#111318]">
            <Clapperboard className="h-5 w-5" />
          </span>
          <div>
            <h1 className="font-[var(--font-display)] text-2xl font-extrabold">Moonbloc</h1>
            <p className="text-xs text-white/55">Connectez-vous pour retrouver vos projets.</p>
          </div>
        </div>

        {!supabaseClient ? (
          <p className="rounded-lg border border-red-400/30 bg-red-500/10 p-3 text-sm text-red-200">
            Supabase n’est pas configuré. Ajoutez les variables VITE_SUPABASE_URL et
            VITE_SUPABASE_PUBLISHABLE_KEY, puis relancez l’application.
          </p>
        ) : (
          <>
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.06] px-4 py-2.5 text-sm font-semibold hover:bg-white/[0.1] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <span aria-hidden="true">G</span>}
              Continuer avec Google
            </button>
            <div className="my-5 flex items-center gap-3 text-[10px] uppercase tracking-widest text-white/35">
              <span className="h-px flex-1 bg-white/10" />
              ou avec votre e-mail
              <span className="h-px flex-1 bg-white/10" />
            </div>

            <form className="space-y-3" onSubmit={handleEmailSubmit}>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-white/70">Adresse e-mail</span>
                <span className="flex items-center gap-2 rounded-lg border border-white/12 bg-black/25 px-3">
                  <Mail className="h-4 w-4 text-white/40" />
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className="h-11 min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/30"
                    placeholder="vous@exemple.fr"
                  />
                </span>
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-white/70">Mot de passe</span>
                <span className="flex items-center gap-2 rounded-lg border border-white/12 bg-black/25 px-3">
                  <KeyRound className="h-4 w-4 text-white/40" />
                  <input
                    type="password"
                    autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="h-11 min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/30"
                    placeholder="6 caractères minimum"
                  />
                </span>
              </label>
              {error && (
                <p role="alert" className="rounded-lg border border-red-400/25 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                  {error}
                </p>
              )}
              {notice && (
                <p role="status" className="rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
                  {notice}
                </p>
              )}
              {mode === 'sign-up' && email.trim() && (
                <button
                  type="button"
                  onClick={() => void handleResendConfirmation()}
                  disabled={busy}
                  className="w-full text-center text-xs text-amber-200 hover:text-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Renvoyer l’e-mail de confirmation
                </button>
              )}
              <button
                type="submit"
                disabled={busy}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-[#111318] hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy && <LoaderCircle className="h-4 w-4 animate-spin" />}
                {mode === 'sign-up' ? 'Créer mon compte' : 'Se connecter'}
              </button>
            </form>
            <button
              type="button"
              onClick={() => {
                setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in');
                setError('');
                setNotice('');
              }}
              className="mt-4 w-full text-center text-xs text-white/60 hover:text-white"
            >
              {mode === 'sign-up'
                ? 'Déjà un compte ? Se connecter'
                : 'Pas encore de compte ? Créer un compte'}
            </button>
            <p className="mt-5 text-center text-[10px] leading-relaxed text-white/35">
              Pour Google, ajoutez vos identifiants OAuth dans{' '}
              <a
                className="text-amber-200 underline"
                href="https://supabase.com/dashboard/project/euwihmldvzjznmjxuoxc/auth/providers"
                target="_blank"
                rel="noreferrer"
              >
                Supabase Auth
              </a>
              {' '}et cette URI de rappel dans Google Cloud :
              <code className="mt-1 block break-all text-white/55">
                {supabaseUrl}/auth/v1/callback
              </code>
              <span className="mt-2 block">
                Ajoutez aussi l’adresse de cette application aux redirections autorisées dans{' '}
                <a
                  className="text-amber-200 underline"
                  href="https://supabase.com/dashboard/project/euwihmldvzjznmjxuoxc/auth/url-configuration"
                  target="_blank"
                  rel="noreferrer"
                >
                  URL Configuration
                </a>
                .
              </span>
            </p>
            <p className="mt-4 text-center text-xs text-white/50">
              <a
                className="text-amber-200 underline"
                href={`${import.meta.env.BASE_URL}privacy.html`}
                target="_blank"
                rel="noreferrer"
              >
                Politique de confidentialité
              </a>
            </p>
          </>
        )}
      </section>
    </main>
  );
}
