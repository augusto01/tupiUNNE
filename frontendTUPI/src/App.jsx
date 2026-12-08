import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import Login from './components/Login/Login';
import Dashboard from './components/Dashboard/Dashboard';
import PlanComprasABM from './components/PAC/PlanComprasABM';
import ActivarCuenta from './pages/ActivarCuenta';
import RutaProtegida from './components/RutaProtegida';
import OlvidoCredenciales from './components/Login/olvidoCredenciales';

function App() {
  return (
    <AuthProvider>
      <Router>
        <Routes>
          {/* Rutas Públicas */}
          <Route path="/" element={<Login />} />
          <Route path="/olvido-credenciales" element={<OlvidoCredenciales />} />
          <Route path="/activar-cuenta" element={<ActivarCuenta />} />

          {/* Ruta Protegida: Dashboard (Maneja internamente la pantalla principal y los módulos) */}
          <Route 
            path="/dashboard" 
            element={
              <RutaProtegida>
                <Dashboard />
              </RutaProtegida>
            } 
          />

          {/* Ruta Protegida: Plan Anual de Compras (Acceso directo opcional) */}
          <Route 
            path="/plan-compras" 
            element={
              <RutaProtegida>
                <PlanComprasABM />
              </RutaProtegida>
            } 
          />

          {/* Redirección por defecto */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Router>
    </AuthProvider>
  );
}

export default App;