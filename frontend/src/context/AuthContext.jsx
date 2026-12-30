import React, { createContext, useContext, useState, useEffect } from 'react';
import axios from 'axios';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('fittrack_token') || null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  // Set default authorization header whenever token changes
  useEffect(() => {
    if (token) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      fetchCurrentUser();
    } else {
      delete axios.defaults.headers.common['Authorization'];
      setUser(null);
      setLoading(false);
    }
  }, [token]);

  const fetchCurrentUser = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await axios.get('/api/auth/me');
      setUser(res.data);
      setAuthError(null);
    } catch (err) {
      console.error('Failed to fetch authenticated user profile', err);
      if (!silent) logout();
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const register = async (formData) => {
    try {
      setAuthError(null);
      const res = await axios.post('/api/auth/register', formData);
      const newToken = res.data.access_token;
      localStorage.setItem('fittrack_token', newToken);
      setToken(newToken);
      return { success: true };
    } catch (err) {
      const msg = err.response?.data?.detail || 'Registration failed. Please check your information.';
      setAuthError(msg);
      return { success: false, error: msg };
    }
  };

  const login = async (email, password) => {
    try {
      setAuthError(null);
      const res = await axios.post('/api/auth/login', { email, password });
      const newToken = res.data.access_token;
      localStorage.setItem('fittrack_token', newToken);
      setToken(newToken);
      return { success: true };
    } catch (err) {
      const msg = err.response?.data?.detail || 'Invalid email or password.';
      setAuthError(msg);
      return { success: false, error: msg };
    }
  };

  const logout = () => {
    localStorage.removeItem('fittrack_token');
    delete axios.defaults.headers.common['Authorization'];
    setToken(null);
    setUser(null);
  };

  const updateUserProfile = async (updateData) => {
    try {
      const res = await axios.put('/api/user/profile', updateData);
      setUser(res.data);
      return { success: true };
    } catch (err) {
      return { success: false, error: err.response?.data?.detail || 'Profile update failed' };
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        authError,
        register,
        login,
        logout,
        updateUserProfile,
        refreshUser: () => fetchCurrentUser(true)
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
