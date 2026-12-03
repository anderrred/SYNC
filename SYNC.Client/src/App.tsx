
import {
  BrowserRouter,
  Routes,
  Route,
} from 'react-router-dom';

import { NotificationProvider } from './context/NotificationContext';
import { AuthProvider } from './context/AuthContext';
import { MarketplaceProvider } from './context/MarketplaceContext';

import ProtectedRoute from './components/auth/ProtectedRoute';
import AppLayout from './components/layout/AppLayout';
import Coordinator from './pages/Coordinator';
import LoginPage from './pages/auth/LoginPage';
import DashboardPage from './pages/dashboard/DashboardPage';
import ShiftsPage from './pages/shifts/ShiftsPage';
import EmployeesPage from './pages/employees/EmployeesPage';
import EmployeeProfilePage from './pages/employees/EmployeeProfilePage';
import NotFoundPage from './pages/NotFoundPage';
import ProfilePage from './pages/profile/ProfilePage';
import MarketplacePage from './pages/marketplace/MarketplacePage';

function App() {
  return (
    <AuthProvider>
      <MarketplaceProvider>
        <NotificationProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />

              <Route element={<ProtectedRoute />}>
                <Route element={<AppLayout />}>
                  <Route path="/" element={<DashboardPage />} />

                  <Route path="/shifts" element={<ShiftsPage />} />
                  <Route path="/marketplace" element={<MarketplacePage />} />
                  <Route path="/profile" element={<ProfilePage />} />

                  <Route
                    element={
                      <ProtectedRoute allowedRoles={['Admin']} />
                    }
                  >
                    <Route
                      path="/employees"
                      element={<EmployeesPage />}
                    />
                    <Route
                      path="/employees/:id"
                      element={<EmployeeProfilePage />}
                    />
                    <Route
                      path="/command-center"
                      element={<Coordinator />}
                    />
                  </Route>
                </Route>
              </Route>

              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </BrowserRouter>
        </NotificationProvider>
      </MarketplaceProvider>
    </AuthProvider>
  );
}

export default App;
