import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { WearableProvider } from './context/WearableContext';
import { LanguageProvider } from './utils/i18n';
import { Navbar } from './components/Navbar';
import { Sidebar } from './components/Sidebar';

import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { Dashboard } from './pages/Dashboard';
import { Workouts } from './pages/Workouts';
import { WorkoutDetail } from './pages/WorkoutDetail';
import { AICameraWorkout } from './pages/AICameraWorkout';
import { Diet } from './pages/Diet';
import { Progress } from './pages/Progress';
import { WaterTracker } from './pages/WaterTracker';
import { SleepTracker } from './pages/SleepTracker';
import { CalorieTracker } from './pages/CalorieTracker';
import { Achievements } from './pages/Achievements';
import { Profile } from './pages/Profile';
import { Settings } from './pages/Settings';
import { WearableDashboard } from './components/wearables/WearableDashboard';
import { StormCall3Diagnostic } from './components/wearables/StormCall3Diagnostic';
import { HealthConnectDiagnostic } from './components/wearables/HealthConnectDiagnostic';

const ProtectedRoute = ({ children }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return children;
};

const Layout = ({ children }) => {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <Navbar />
      <div className="flex flex-1">
        <Sidebar />
        <main className="flex-1 p-4 md:p-8 max-w-7xl mx-auto w-full overflow-x-hidden">
          {children}
        </main>
      </div>
    </div>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <LanguageProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Auth Routes */}
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />

            {/* Protected Routes */}
            <Route
              path="/*"
              element={
                <ProtectedRoute>
                  <WearableProvider>
                    <Layout>
                      <Routes>
                        <Route path="/dashboard" element={<Dashboard />} />
                        <Route path="/workouts" element={<Workouts />} />
                        <Route path="/workouts/:id" element={<WorkoutDetail />} />
                        <Route path="/ai-trainer" element={<AICameraWorkout />} />
                        <Route path="/diet" element={<Diet />} />
                        <Route path="/progress" element={<Progress />} />
                        <Route path="/water" element={<WaterTracker />} />
                        <Route path="/sleep" element={<SleepTracker />} />
                        <Route path="/calories" element={<CalorieTracker />} />
                        <Route path="/wearables" element={<WearableDashboard />} />
                        <Route path="/wearables/diagnostic/storm-call-3" element={<StormCall3Diagnostic />} />
                        <Route path="/wearables/diagnostic/health-connect" element={<HealthConnectDiagnostic />} />
                        <Route path="/achievements" element={<Achievements />} />
                        <Route path="/profile" element={<Profile />} />
                        <Route path="/settings" element={<Settings />} />
                        <Route path="*" element={<Navigate to="/dashboard" replace />} />
                      </Routes>
                    </Layout>
                  </WearableProvider>
                </ProtectedRoute>
              }
            />
          </Routes>
        </BrowserRouter>
      </LanguageProvider>
    </AuthProvider>
  );
}
