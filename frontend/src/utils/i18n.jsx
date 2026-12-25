import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  EXERCISE_NAMES_I18N,
  VIEW_LABEL_KEYS,
  TRANSLATIONS,
  translate,
  getLocalizedExerciseName,
  getLocalizedViewLabel,
  getLocalizedViewGuidance,
} from './translations.js';
import { COMMON_TEXT, makeT } from './locales/common.js';

export {
  EXERCISE_NAMES_I18N,
  VIEW_LABEL_KEYS,
  TRANSLATIONS,
  translate,
  getLocalizedExerciseName,
  getLocalizedViewLabel,
  getLocalizedViewGuidance,
  makeT,
};

const LanguageContext = createContext(null);

export const LanguageProvider = ({ children }) => {
  const [language, setLanguage] = useState(() => {
    return localStorage.getItem('fittrack_lang') || 'en';
  });

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language;
    }
  }, [language]);

  const changeLanguage = (lang) => {
    if (TRANSLATIONS[lang]) {
      setLanguage(lang);
      localStorage.setItem('fittrack_lang', lang);
    }
  };

  const t = (key, vars) => translate(language, key, vars);
  const tc = (key, vars) => makeT(COMMON_TEXT, language)(key, vars);

  return (
    <LanguageContext.Provider value={{ language, changeLanguage, t, tc }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
};
