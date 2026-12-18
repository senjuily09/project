import { createContext, useCallback, useEffect, useState } from 'react';
import api from '../services/api';

export const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('stockflow_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem('stockflow_token'));
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('stockflow_token')));

  const clearSession = useCallback(() => {
    localStorage.removeItem('stockflow_token');
    localStorage.removeItem('stockflow_user');
    setToken(null);
    setUser(null);
  }, []);

  const persistSession = useCallback((nextToken, nextUser) => {
    localStorage.setItem('stockflow_token', nextToken);
    localStorage.setItem('stockflow_user', JSON.stringify(nextUser));
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const refreshUser = useCallback(async () => {
    const storedToken = localStorage.getItem('stockflow_token');
    if (!storedToken) {
      setLoading(false);
      return null;
    }

    try {
      const { data } = await api.get('/auth/me');
      if (data?.user) {
        localStorage.setItem('stockflow_user', JSON.stringify(data.user));
        setUser(data.user);
        return data.user;
      }
      clearSession();
      return null;
    } catch {
      clearSession();
      return null;
    } finally {
      setLoading(false);
    }
  }, [clearSession]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    const handleUnauthorized = () => {
      clearSession();
    };
    window.addEventListener('stockflow:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('stockflow:unauthorized', handleUnauthorized);
  }, [clearSession]);

  const login = async (credentials) => {
    const { data } = await api.post('/auth/login', credentials);
    persistSession(data.token, data.user);
    return data.user;
  };

  const register = async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    persistSession(data.token, data.user);
    return data.user;
  };

  const updateUserLocal = (updatedUser) => {
    localStorage.setItem('stockflow_user', JSON.stringify(updatedUser));
    setUser(updatedUser);
  };

  const logout = () => {
    clearSession();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(user && token),
        isAdmin: user?.role === 'admin',
        isManager: user?.role === 'manager',
        isSecurity: user?.role === 'security',
        canManage: ['admin', 'manager'].includes(user?.role),
        login,
        register,
        logout,
        refreshUser,
        updateUserLocal,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
