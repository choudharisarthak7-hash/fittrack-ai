import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { AlarmProvider } from './context/AlarmContext';
import { WearableProviderWrapper } from './context/WearableContext';
import { LanguageProvider } from './utils/i18n';
import { Navbar } from './components/Navbar';
import { Sidebar } from './components/Sidebar';
import { FuturisticBackground } from './components/FuturisticBackground';

import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { WelcomeIntro } from './pages/WelcomeIntro';
import { Dashboard } from './pages/Dashboard';
import { Workouts } from './pages/Workouts';
import { WeeklySchedule } from './pages/WeeklySchedule';
import { WorkoutDetail } from './pages/WorkoutDetail';
import { Exercise3DLibrary } from './pages/Exercise3DLibrary';
import { AICameraWorkout } from './pages/AICameraWorkout';
import { Diet } from './pages/Diet';
import { FoodCamera } from './pages/FoodCamera';
import { NutritionCalculator } from './pages/NutritionCalculator';
import { Progress } from './pages/Progress';
import { RepReplayPage } from './pages/RepReplayPage';
import { Smartwatches } from './pages/Smartwatches';
import { BleDiagnostic } from './pages/BleDiagnostic';
import { WatchCompanion } from './pages/WatchCompanion';
import { DigitalTwin } from './pages/DigitalTwin';
import { Profile } from './pages/Profile';
import { Settings } from './pages/Settings';
import { Reminders } from './pages/Reminders';

const ProtectedRoute = ({ children }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-ft-bg flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-teal-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return children;
};

const Layout = ({ children }) => {
  const { user } = useAuth();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    try {
      const saved = localStorage.getItem('fittrack_sidebar_open');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const toggleSidebar = () => {
    setSidebarOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('fittrack_sidebar_open', String(next));
      } catch {}
      return next;
    });
  };

  // Close mobile menu on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  // Greet first-time users once after login if they have never completed or skipped the AI presenter intro
  const justLoggedIn = sessionStorage.getItem('fittrack_just_logged_in') === '1';
  const visitedIntro = sessionStorage.getItem('fittrack_visited_intro') === '1';
  const localSeen =
    visitedIntro || (user?.id && localStorage.getItem(`fittrack_intro_seen_${user.id}`) === 'true');
  if (
    location.pathname === '/dashboard' &&
    justLoggedIn &&
    user &&
    user.intro_completed === false &&
    !localSeen
  ) {
    return <Navigate to="/welcome" replace />;
  }

  return (
    <div className="ft-app-shell relative z-10 min-h-screen bg-ft-bg dark:bg-transparent text-ft-text flex flex-col transition-colors">
      <Navbar
        mobileMenuOpen={mobileMenuOpen}
        onToggleMobileMenu={() => setMobileMenuOpen((v) => !v)}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={toggleSidebar}
      />
      <div className="flex flex-1 min-w-0">
        <Sidebar
          desktopOpen={sidebarOpen}
          onToggleDesktop={toggleSidebar}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />
        <main className="flex-1 p-4 md:p-6 lg:p-8 max-w-7xl mx-auto w-full min-w-0 overflow-x-hidden">
          {children}
        </main>
      </div>
    </div>
  );
};

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <LanguageProvider>
          <BrowserRouter>
            <WearableProviderWrapper>
              <AlarmProvider>
                <FuturisticBackground />
                <div className="ft-app-shell relative z-10 min-h-screen bg-ft-bg dark:bg-transparent text-ft-text">
                  <Routes>
                    {/* Public Landing / AI Introduction & Auth Routes */}
                    <Route path="/" element={<Navigate to="/welcome" replace />} />
                    <Route path="/welcome" element={<WelcomeIntro />} />
                    <Route path="/login" element={<Login />} />
                    <Route path="/register" element={<Register />} />
                    <Route path="/watch-companion" element={<WatchCompanion />} />

                    {/* Protected Routes */}
                    <Route
                      path="/*"
                      element={
                        <ProtectedRoute>
                          <Layout>
                            <Routes>
                              <Route path="/dashboard" element={<Dashboard />} />
                              <Route path="/workouts" element={<Workouts />} />
                              <Route path="/weekly-schedule" element={<WeeklySchedule />} />
                              <Route path="/workouts/:id" element={<WorkoutDetail />} />
                              <Route path="/exercise-3d" element={<Exercise3DLibrary />} />
                              <Route path="/ai-trainer" element={<AICameraWorkout />} />
                              <Route path="/reminders" element={<Reminders />} />
                              <Route path="/diet" element={<Diet />} />
                              <Route path="/food-camera" element={<FoodCamera />} />
                              <Route path="/nutrition-calculator" element={<NutritionCalculator />} />
                              <Route path="/progress" element={<Progress />} />
                              <Route path="/rep-replay" element={<RepReplayPage />} />
                              <Route path="/rep-replay/:workoutId" element={<RepReplayPage />} />
                              <Route path="/smartwatches" element={<Smartwatches />} />
                              <Route path="/ble-diagnostic" element={<BleDiagnostic />} />
                              <Route path="/digital-twin" element={<DigitalTwin />} />
                              <Route path="/profile" element={<Profile />} />
                              <Route path="/settings" element={<Settings />} />
                              <Route path="*" element={<Navigate to="/dashboard" replace />} />
                            </Routes>
                          </Layout>
                        </ProtectedRoute>
                      }
                    />
                  </Routes>
                </div>
              </AlarmProvider>
            </WearableProviderWrapper>
          </BrowserRouter>
        </LanguageProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
