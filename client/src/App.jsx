import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import NavBar from './components/NavBar.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import LoginPage from './pages/LoginPage.jsx';
import ReadingsPage from './pages/ReadingsPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';
import ReportsPage from './pages/ReportsPage.jsx';
import DoctorPatientsPage from './pages/DoctorPatientsPage.jsx';
import DoctorPatientPage from './pages/DoctorPatientPage.jsx';
import HomeRedirect from './components/HomeRedirect.jsx';

export default function App() {
  return (
    // AuthProvider is outside the router's children so every page can ask "who is logged in?".
    <AuthProvider>
      <BrowserRouter>
        <NavBar />
        <main className="page">
          <Routes>
            <Route path="/" element={<HomeRedirect />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            {/* Everything inside needs a login; ProtectedRoute redirects visitors to /login. */}
            <Route element={<ProtectedRoute />}>
              <Route path="/readings" element={<ReadingsPage />} />
              <Route path="/reports" element={<ReportsPage />} />
              <Route path="/profile" element={<ProfilePage />} />
            </Route>

            {/* Doctor-only pages. The server enforces this too; this only hides pages from patients. */}
            <Route element={<ProtectedRoute role="doctor" />}>
              <Route path="/doctor" element={<DoctorPatientsPage />} />
              <Route path="/doctor/patients/:patientId" element={<DoctorPatientPage />} />
            </Route>

            {/* Any unknown address goes home. */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </BrowserRouter>
    </AuthProvider>
  );
}
