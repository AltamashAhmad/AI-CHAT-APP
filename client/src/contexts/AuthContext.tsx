import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  type AuthError,
} from 'firebase/auth';
import type { User, UserCredential } from 'firebase/auth';
import { auth } from '../config/firebase';

interface AuthContextType {
  currentUser: User | null;
  loading: boolean;
  signup: (email: string, password: string) => Promise<UserCredential>;
  login: (email: string, password: string) => Promise<UserCredential>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export { useAuth };

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [authInitialized, setAuthInitialized] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(
      auth,
      (user) => {
        setCurrentUser(user);
        setLoading(false);
        setAuthInitialized(true);
      },
      (error) => {
        console.error('Auth state change error:', error);
        setLoading(false);
        setAuthInitialized(true);
      }
    );

    return () => unsubscribe();
  }, []);

  const signup = async (email: string, password: string) => {
    if (!authInitialized) {
      throw new Error('Authentication is not initialized yet');
    }
    try {
      return await createUserWithEmailAndPassword(auth, email, password);
    } catch (error) {
      const authError = error as AuthError;
      if (authError.code === 'auth/email-already-in-use') {
        throw new Error('This email is already registered');
      } else if (authError.code === 'auth/invalid-email') {
        throw new Error('Invalid email address');
      } else if (authError.code === 'auth/operation-not-allowed') {
        throw new Error('Email/password sign up is not enabled. Please contact support.');
      } else if (authError.code === 'auth/weak-password') {
        throw new Error('Password is too weak. It should be at least 6 characters long.');
      }
      throw error;
    }
  };

  const login = async (email: string, password: string) => {
    if (!authInitialized) {
      throw new Error('Authentication is not initialized yet');
    }
    try {
      return await signInWithEmailAndPassword(auth, email, password);
    } catch (error) {
      const authError = error as AuthError;
      if (authError.code === 'auth/user-not-found') {
        throw new Error('No account found with this email');
      } else if (authError.code === 'auth/wrong-password') {
        throw new Error('Incorrect password');
      } else if (authError.code === 'auth/invalid-email') {
        throw new Error('Invalid email address');
      } else if (authError.code === 'auth/user-disabled') {
        throw new Error('This account has been disabled');
      } else if (authError.code === 'auth/too-many-requests') {
        throw new Error('Too many failed attempts. Please try again later.');
      } else if (authError.code === 'auth/operation-not-allowed') {
        throw new Error('Email/password sign in is not enabled. Please contact support.');
      }
      throw error;
    }
  };

  const logout = async () => {
    if (!authInitialized) {
      throw new Error('Authentication is not initialized yet');
    }
    return signOut(auth);
  };

  const value = {
    currentUser,
    loading,
    signup,
    login,
    logout,
  };

  // Don't render children until auth is initialized
  if (!authInitialized) {
    return null;
  }

  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  );
}; 