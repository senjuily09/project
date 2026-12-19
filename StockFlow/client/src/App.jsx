import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { GuestRoute, ProtectedRoute } from './components/ProtectedRoute';
import { useAuth } from './hooks/useAuth';
import DashboardLayout from './layouts/DashboardLayout';

import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import Inventory from './pages/Inventory';
import AddProduct from './pages/AddProduct';
import EditProduct from './pages/EditProduct';
import Locations from './pages/Locations';
import Inbound from './pages/Inbound';
import Outbound from './pages/Outbound';
import Categories from './pages/Categories';
import Suppliers from './pages/Suppliers';
import AddSupplier from './pages/AddSupplier';
import EditSupplier from './pages/EditSupplier';
import SupplierDetails from './pages/SupplierDetails';
import Settings from './pages/Settings';
import NotFound from './pages/NotFound';

const RoleHomeRedirect = () => {
  const { isSecurity } = useAuth();
  return <Navigate to={isSecurity ? '/inbound' : '/dashboard'} replace />;
};

const App = () => {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <Routes>
            {/* Public / Guest Routes */}
            <Route element={<GuestRoute />}>
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
            </Route>

            {/* Authenticated Warehouse Routes */}
            <Route element={<ProtectedRoute />}>
              <Route element={<DashboardLayout />}>
                <Route path="/" element={<RoleHomeRedirect />} />

                {/* Shared operational screens (UI strictly adapts by role) */}
                <Route path="/inbound" element={<Inbound />} />
                <Route path="/outbound" element={<Outbound />} />
                <Route path="/settings" element={<Settings />} />

                {/* Admin & Manager ONLY screens (hidden & blocked for Security) */}
                <Route element={<ProtectedRoute allowedRoles={['admin', 'manager']} />}>
                  <Route path="/dashboard" element={<Dashboard />} />
                  <Route path="/inventory" element={<Inventory />} />
                  <Route path="/inventory/add" element={<AddProduct />} />
                  <Route path="/inventory/edit/:id" element={<EditProduct />} />
                  <Route path="/locations" element={<Locations />} />
                  <Route path="/categories" element={<Categories />} />
                  <Route path="/suppliers" element={<Suppliers />} />
                  <Route path="/suppliers/:id" element={<SupplierDetails />} />
                  <Route path="/suppliers/add" element={<AddSupplier />} />
                  <Route path="/suppliers/edit/:id" element={<EditSupplier />} />
                </Route>

                <Route path="*" element={<NotFound />} />
              </Route>
            </Route>
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
};

export default App;
