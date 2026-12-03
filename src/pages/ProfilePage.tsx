import { ArrowLeft, KeyRound, LogOut, Save, ShieldCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { validateDisplayName, validatePassword } from '../domain/auth';
import { useAppData } from '../hooks/useAppData';

interface ProfilePageProps {
  onBack?: () => void;
}

export function ProfilePage({ onBack }: ProfilePageProps) {
  const { currentProfile, updateDisplayName, updatePassword, signOut } =
    useAppData();

  const [displayName, setDisplayName] = useState<string>(
    currentProfile?.displayName ?? '',
  );
  const [nameSaving, setNameSaving] = useState<boolean>(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [nameSuccess, setNameSuccess] = useState<string | null>(null);

  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [passwordSaving, setPasswordSaving] = useState<boolean>(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  const [isLoggingOut, setIsLoggingOut] = useState<boolean>(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  useEffect(() => {
    if (currentProfile?.displayName !== undefined) {
      setDisplayName(currentProfile.displayName);
    }
  }, [currentProfile?.displayName]);

  if (!currentProfile) {
    return null;
  }

  const roleLabel = currentProfile.role === 'admin' ? 'Admin' : 'Membro';

  const handleSaveName = async (event: FormEvent) => {
    event.preventDefault();
    setNameError(null);
    setNameSuccess(null);

    const validation = validateDisplayName(displayName);
    if (!validation.valid) {
      setNameError(validation.error ?? 'Informe um nome válido.');
      return;
    }

    setNameSaving(true);
    try {
      const updated = await updateDisplayName(displayName);
      setDisplayName(updated.displayName);
      setNameSuccess('Nome de exibição atualizado com sucesso.');
    } catch (error) {
      setNameError(
        error instanceof Error
          ? error.message
          : 'Não foi possível atualizar o nome.',
      );
    } finally {
      setNameSaving(false);
    }
  };

  const handleSavePassword = async (event: FormEvent) => {
    event.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    const validation = validatePassword(newPassword);
    if (!validation.valid) {
      setPasswordError(validation.error ?? 'Informe uma senha válida.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError('As senhas digitadas não coincidem.');
      return;
    }

    setPasswordSaving(true);
    try {
      await updatePassword(newPassword);
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSuccess('Senha atualizada com sucesso.');
    } catch (error) {
      setPasswordError(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar a senha.',
      );
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleSignOut = async () => {
    setIsLoggingOut(true);
    setLogoutError(null);
    try {
      await signOut();
    } catch (error) {
      setLogoutError(
        error instanceof Error
          ? error.message
          : 'Não foi possível sair da conta.',
      );
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="flex min-h-[44px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Voltar</span>
            </button>
          )}
          <h1 className="text-xl font-bold text-slate-900">Meu Perfil</h1>
        </div>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <label
              htmlFor="profile-email-readonly"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-500"
            >
              Email da conta
            </label>
            <input
              id="profile-email-readonly"
              type="email"
              readOnly
              value={currentProfile.email}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700 focus:outline-none"
            />
          </div>

          <div className="shrink-0">
            <span className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Papel
            </span>
            <span
              className={`mt-1 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-bold ${
                currentProfile.role === 'admin'
                  ? 'bg-teal-700 text-white'
                  : 'bg-slate-100 text-slate-800'
              }`}
            >
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{roleLabel}</span>
            </span>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <h2 className="mb-3 text-base font-bold text-slate-900">
          Nome de exibição
        </h2>
        <form onSubmit={handleSaveName} noValidate className="space-y-3">
          <div>
            <label
              htmlFor="profile-name-input"
              className="mb-1 block text-sm font-medium text-slate-700"
            >
              Como seu nome aparece no app e relatórios
            </label>
            <input
              id="profile-name-input"
              data-testid="profile-name-input"
              type="text"
              maxLength={40}
              value={displayName}
              disabled={nameSaving}
              onChange={(event) => {
                setDisplayName(event.target.value);
                setNameError(null);
                setNameSuccess(null);
              }}
              placeholder="Seu nome"
              className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
            />
          </div>

          {nameError && (
            <p
              data-testid="profile-name-error"
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700"
            >
              {nameError}
            </p>
          )}

          {nameSuccess && (
            <p
              data-testid="profile-name-success"
              role="status"
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800"
            >
              {nameSuccess}
            </p>
          )}

          <button
            type="submit"
            data-testid="profile-save-name-btn"
            disabled={nameSaving}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-60"
          >
            <Save className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{nameSaving ? 'Salvando...' : 'Salvar nome'}</span>
          </button>
        </form>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <h2 className="mb-1 text-base font-bold text-slate-900">
          Configurar ou alterar senha
        </h2>
        <p className="mb-3 text-xs text-slate-500">
          Permite entrar com email e senha além do login com Google.
        </p>

        <form onSubmit={handleSavePassword} noValidate className="space-y-3">
          <div>
            <label
              htmlFor="profile-password-input"
              className="mb-1 block text-sm font-medium text-slate-700"
            >
              Nova senha (mínimo 6 caracteres)
            </label>
            <input
              id="profile-password-input"
              data-testid="profile-password-input"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              disabled={passwordSaving}
              onChange={(event) => {
                setNewPassword(event.target.value);
                setPasswordError(null);
                setPasswordSuccess(null);
              }}
              placeholder="••••••"
              className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="profile-password-confirm-input"
              className="mb-1 block text-sm font-medium text-slate-700"
            >
              Confirmar nova senha
            </label>
            <input
              id="profile-password-confirm-input"
              data-testid="profile-password-confirm-input"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              disabled={passwordSaving}
              onChange={(event) => {
                setConfirmPassword(event.target.value);
                setPasswordError(null);
                setPasswordSuccess(null);
              }}
              placeholder="••••••"
              className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
            />
          </div>

          {passwordError && (
            <p
              data-testid="profile-password-error"
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700"
            >
              {passwordError}
            </p>
          )}

          {passwordSuccess && (
            <p
              data-testid="profile-password-success"
              role="status"
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800"
            >
              {passwordSuccess}
            </p>
          )}

          <button
            type="submit"
            data-testid="profile-save-password-btn"
            disabled={passwordSaving}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
          >
            <KeyRound className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{passwordSaving ? 'Salvando...' : 'Salvar senha'}</span>
          </button>
        </form>
      </section>

      {logoutError && (
        <p
          data-testid="profile-logout-error"
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700"
        >
          {logoutError}
        </p>
      )}

      <button
        type="button"
        data-testid="profile-logout-btn"
        disabled={isLoggingOut}
        onClick={() => void handleSignOut()}
        className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700 transition-colors hover:bg-red-100 disabled:opacity-60"
      >
        <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Sair da conta</span>
      </button>
    </div>
  );
}
