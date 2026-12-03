import {
  EmailAuthProvider,
  GoogleAuthProvider,
  onAuthStateChanged as firebaseOnAuthStateChanged,
  signOut as firebaseSignOut,
  linkWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  updatePassword,
  type User,
  type UserCredential,
} from 'firebase/auth';
import {
  UNAUTHORIZED_EMAIL_ERROR,
  getEmailVariants,
  isAuthorizedEmail,
  normalizeEmail,
  validatePassword,
} from '../domain/auth';
import type { AuthAdapter, SessionUser } from './contracts';
import { getFirebaseAuth } from './firebaseClient';

function toSessionUser(
  user: Pick<User, 'uid' | 'email'> | null | undefined,
): SessionUser | null {
  if (!user || !user.email || !isAuthorizedEmail(user.email)) {
    return null;
  }

  return {
    uid: user.uid,
    email: normalizeEmail(user.email),
  };
}

function mapAuthErrorMessage(error: unknown): string {
  if (error instanceof Error && 'code' in error) {
    const code = String((error as { code?: unknown }).code);
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found'
    ) {
      return 'Email ou senha inválidos.';
    }
    if (code === 'auth/too-many-requests') {
      return 'Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.';
    }
    if (code === 'auth/popup-closed-by-user') {
      return 'Login com Google cancelado antes da conclusão.';
    }
    if (code === 'auth/requires-recent-login') {
      return 'Por segurança, saia e entre novamente antes de alterar sua senha.';
    }
    if (code === 'auth/weak-password') {
      return 'A senha deve ter pelo menos 6 caracteres.';
    }
    if (code === 'auth/network-request-failed') {
      return 'Sem conexão com a internet para autenticar agora.';
    }
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return 'Não foi possível concluir a autenticação.';
}

export class FirebaseAuthAdapter implements AuthAdapter {
  onAuthStateChanged(callback: (user: SessionUser | null) => void): () => void {
    const auth = getFirebaseAuth();

    return firebaseOnAuthStateChanged(auth, (firebaseUser) => {
      const sessionUser = toSessionUser(firebaseUser);
      if (!sessionUser) {
        if (firebaseUser) {
          void firebaseSignOut(auth);
        }
        callback(null);
        return;
      }

      callback(sessionUser);
    });
  }

  async signInWithGoogle(_mockEmail?: string): Promise<SessionUser> {
    const auth = getFirebaseAuth();
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    try {
      const credential = await signInWithPopup(auth, provider);
      const sessionUser = toSessionUser(credential.user);
      if (!sessionUser) {
        await firebaseSignOut(auth);
        throw new Error(UNAUTHORIZED_EMAIL_ERROR);
      }

      return sessionUser;
    } catch (error) {
      throw new Error(mapAuthErrorMessage(error));
    }
  }

  async signInWithEmail(email: string, password: string): Promise<SessionUser> {
    if (!isAuthorizedEmail(email)) {
      throw new Error(UNAUTHORIZED_EMAIL_ERROR);
    }

    const auth = getFirebaseAuth();
    const candidates = getEmailVariants(email);
    let credential: UserCredential | null = null;
    let lastError: unknown = null;

    for (const candidate of candidates) {
      try {
        credential = await signInWithEmailAndPassword(auth, candidate, password);
        break;
      } catch (error) {
        lastError = error;
        const code =
          error instanceof Error && 'code' in error
            ? String((error as { code?: unknown }).code)
            : '';
        if (
          code !== 'auth/user-not-found' &&
          code !== 'auth/invalid-credential'
        ) {
          throw new Error(mapAuthErrorMessage(error));
        }
      }
    }

    if (!credential) {
      throw new Error(mapAuthErrorMessage(lastError));
    }

    const sessionUser = toSessionUser(credential.user);
    if (!sessionUser) {
      await firebaseSignOut(auth);
      throw new Error(UNAUTHORIZED_EMAIL_ERROR);
    }

    return sessionUser;
  }

  async updateUserPassword(newPassword: string): Promise<void> {
    const validation = validatePassword(newPassword);
    if (!validation.valid) {
      throw new Error(validation.error);
    }

    const auth = getFirebaseAuth();
    const currentUser = auth.currentUser;
    if (!currentUser || !currentUser.email) {
      throw new Error('Sessão expirada. Entre novamente para alterar a senha.');
    }

    const hasPasswordProvider = currentUser.providerData.some(
      (item) => item.providerId === 'password',
    );

    try {
      if (hasPasswordProvider) {
        await updatePassword(currentUser, newPassword);
        return;
      }

      const credential = EmailAuthProvider.credential(
        currentUser.email,
        newPassword,
      );
      await linkWithCredential(currentUser, credential);
    } catch (error) {
      if (
        error instanceof Error &&
        'code' in error &&
        (error as { code?: unknown }).code === 'auth/provider-already-linked'
      ) {
        await updatePassword(currentUser, newPassword);
        return;
      }
      throw new Error(mapAuthErrorMessage(error));
    }
  }

  async signOut(): Promise<void> {
    await firebaseSignOut(getFirebaseAuth());
  }
}
