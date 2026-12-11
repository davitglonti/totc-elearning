import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(() => api.auth.getCurrentUser());
  const [loading, setLoading] = useState(true);

  // Sync session on mount, silently refresh profile if token exists, and listen to auth/storage events
  useEffect(() => {
    let mounted = true;
    const user = api.auth.getCurrentUser();
    setCurrentUser(user);
    setLoading(false);

    if (api.auth.getToken()) {
      api.users.getProfile()
        .then((profile) => {
          if (!mounted || !profile) return;
          setCurrentUser(profile);
          localStorage.setItem('totc_user', JSON.stringify(profile));
        })
        .catch(() => {
          // Handle 401 or network errors silently on mount sync
        });
    }

    const handleStorageChange = (e) => {
      if (e.key === 'totc_user') {
        try {
          setCurrentUser(e.newValue ? JSON.parse(e.newValue) : null);
        } catch {
          setCurrentUser(null);
        }
      } else if (e.key === 'totc_token' && !e.newValue) {
        setCurrentUser(null);
      }
    };

    const handleAuthChanged = () => {
      setCurrentUser(api.auth.getCurrentUser());
    };

    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('totc-auth-changed', handleAuthChanged);
    return () => {
      mounted = false;
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('totc-auth-changed', handleAuthChanged);
    };
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!api.auth.getToken()) return null;
    const profile = await api.users.getProfile();
    if (profile) {
      setCurrentUser(profile);
      localStorage.setItem('totc_user', JSON.stringify(profile));
    }
    return profile;
  }, []);

  const login = useCallback(async (email, password, extra = {}) => {
    const result = await api.auth.login(email, password, extra);
    if (result?.user) {
      setCurrentUser(result.user);
    }
    return result;
  }, []);

  const register = useCallback(async (fullName, email, password, role = 'Student', extra = {}) => {
    const result = await api.auth.register(fullName, email, password, role, extra);
    if (result?.token && result?.user && !result?.requiresEmailVerification) {
      setCurrentUser(result.user);
    }
    return result;
  }, []);

  const googleLogin = useCallback(async (params) => {
    const result = await api.auth.googleLogin(params);
    if (result?.user) {
      setCurrentUser(result.user);
    }
    return result;
  }, []);

  const logout = useCallback(() => {
    api.auth.logout();
    setCurrentUser(null);
  }, []);

  const updateUser = useCallback((updatedUser) => {
    setCurrentUser(updatedUser);
    if (updatedUser) {
      localStorage.setItem('totc_user', JSON.stringify(updatedUser));
    } else {
      localStorage.removeItem('totc_user');
    }
  }, []);

  const value = {
    currentUser,
    setCurrentUser: updateUser,
    refreshProfile,
    isAuthenticated: Boolean(currentUser),
    role: currentUser?.role || 'Guest',
    isStudent: currentUser?.role === 'Student',
    isInstructor: currentUser?.role === 'Instructor' || currentUser?.role === 'Admin',
    isAdmin: currentUser?.role === 'Admin',
    isSubscribed: Boolean(currentUser?.isSubscribed),
    isOrgAdmin: Boolean(currentUser?.isOrgAdmin),
    managedOrganizations: currentUser?.managedOrganizations || [],
    hasActiveOrganizationAccess: Boolean(currentUser?.hasActiveOrganizationAccess),
    login,
    register,
    googleLogin,
    logout,
    loading
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
