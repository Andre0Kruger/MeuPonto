import { Clock, LogIn, Mail } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { AUTHORIZED_USERS } from '../domain/auth';
import { useAppData } from '../hooks/useAppData';

export function LoginPage() {
  const { isLocalMockMode, signInWithGoogle, signInWithEmail } = useAppData();

  const [showMockPicker, setShowMockPicker] = useState<boolean>(false);
  const [otherGoogleEmail, setOtherGoogleEmail] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const runAuthAction = async (action: () => Promise<unknown>) => {
    if (isSubmitting) {
      return;
    }
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      await action();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível concluir o login.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleButtonClick = () => {
    setErrorMessage(null);
    if (isLocalMockMode) {
      setShowMockPicker((prev) => !prev);
      return;
    }
    void runAuthAction(() => signInWithGoogle());
  };

  const handleMockGoogleSelect = (mockEmail: string) => {
    void runAuthAction(() => signInWithGoogle(mockEmail));
  };

  const handleMockOtherSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!otherGoogleEmail.trim()) {
      setErrorMessage('Informe um email para testar a entrada.');
      return;
    }
    void runAuthAction(() => signInWithGoogle(otherGoogleEmail));
  };

  const handleEmailSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!email.trim()) {
      setErrorMessage('Informe o email da conta.');
      return;
    }
    if (!password) {
      setErrorMessage('Informe a senha da conta.');
      return;
    }
    void runAuthAction(() => signInWithEmail(email, password));
  };

  return (
    <div className="flex min-h-dvh w-full flex-col justify-center px-4 py-8">
      <div className="mx-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <div
            className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl text-white shadow-sm"
            style={{ backgroundColor: 'var(--mp-primary)' }}
          >
            <Clock className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            MeuPonto
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Acesso exclusivo para usuários autorizados
          </p>
        </div>

        <button
          type="button"
          data-testid="login-google-btn"
          disabled={isSubmitting}
          onClick={handleGoogleButtonClick}
          className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl bg-teal-700 px-4 py-3 text-base font-semibold text-white shadow-xs transition-colors hover:bg-teal-800 disabled:opacity-60"
        >
          <LogIn className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>Entrar com Google</span>
        </button>

        {isLocalMockMode && showMockPicker && (
          <div
            data-testid="login-mock-google-picker"
            className="mt-3 space-y-2 rounded-xl border border-teal-200 bg-teal-50/70 p-3"
          >
            <p className="text-xs font-semibold text-teal-900">
              Modo local: escolha a conta Google simulada
            </p>
            {AUTHORIZED_USERS.map((user, index) => (
              <button
                key={user.email}
                type="button"
                data-testid="login-mock-google-user"
                data-user-email={user.email}
                data-user-index={index}
                disabled={isSubmitting}
                onClick={() => handleMockGoogleSelect(user.email)}
                className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg border border-teal-300 bg-white px-3 py-2 text-left text-sm font-medium text-slate-900 hover:bg-teal-50 disabled:opacity-60"
              >
                <span className="min-w-0 truncate font-semibold">
                  {user.defaultName}
                </span>
                <span className="min-w-0 truncate text-right text-xs text-slate-500">
                  {user.email}
                </span>
              </button>
            ))}

            <form
              onSubmit={handleMockOtherSubmit}
              noValidate
              className="flex flex-col gap-2 pt-1 sm:flex-row"
            >
              <input
                type="email"
                data-testid="login-mock-google-other-input"
                value={otherGoogleEmail}
                disabled={isSubmitting}
                onChange={(event) => setOtherGoogleEmail(event.target.value)}
                placeholder="Outro email (ex.: terceiro@gmail.com)"
                className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
              />
              <button
                type="submit"
                data-testid="login-mock-google-other-submit"
                disabled={isSubmitting}
                className="min-h-[44px] shrink-0 rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-900 disabled:opacity-60"
              >
                Testar email
              </button>
            </form>
          </div>
        )}

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-slate-200" />
          <span className="text-xs font-medium text-slate-500">
            ou entre com email e senha
          </span>
          <div className="h-px flex-1 bg-slate-200" />
        </div>

        <form onSubmit={handleEmailSubmit} noValidate className="space-y-3.5">
          <div>
            <label
              htmlFor="login-email-input"
              className="mb-1 block text-sm font-medium text-slate-700"
            >
              Email
            </label>
            <input
              id="login-email-input"
              data-testid="login-email-input"
              type="email"
              autoComplete="email"
              value={email}
              disabled={isSubmitting}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="seu.email@gmail.com"
              className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="login-password-input"
              className="mb-1 block text-sm font-medium text-slate-700"
            >
              Senha
            </label>
            <input
              id="login-password-input"
              data-testid="login-password-input"
              type="password"
              autoComplete="current-password"
              value={password}
              disabled={isSubmitting}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Sua senha"
              className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            data-testid="login-email-submit"
            disabled={isSubmitting}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-900 px-4 py-3 text-base font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
          >
            <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Entrar com Email e Senha</span>
          </button>
        </form>

        {errorMessage && (
          <div
            data-testid="login-error"
            role="alert"
            className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700"
          >
            {errorMessage}
          </div>
        )}
      </div>
    </div>
  );
}
