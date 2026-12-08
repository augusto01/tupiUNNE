import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mail, ArrowLeft, Copy, Check, Send } from 'lucide-react';
import './olvidoCredenciales.css';

const SOPORTE_EMAIL = 'augusto.almiron@unne.edu.ar';

const OlvidoCredenciales = () => {
  const navigate = useNavigate();
  const [copiado, setCopiado] = useState(false);

  const handleCopiarCorreo = async () => {
    try {
      await navigator.clipboard.writeText(SOPORTE_EMAIL);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      setCopiado(false);
    }
  };

  const asunto = encodeURIComponent('Solicitud de recuperación de credenciales - Sistema TUPI');
  const cuerpo = encodeURIComponent(
    'Hola equipo de soporte,\n\nOlvidé mis credenciales de acceso al sistema TUPI. Mis datos son:\n- Nombre y apellido:\n- DNI / Legajo:\n- Dependencia / Área:\n\nGracias.'
  );
  const mailtoHref = `mailto:${SOPORTE_EMAIL}?subject=${asunto}&body=${cuerpo}`;

  return (
    <div className="login-split-container recupero-override">
      {/* SECCIÓN IZQUIERDA: PANEL OPERATIVO */}
      <section className="login-form-side recupero-form-col">
        <div className="login-inner-box recupero-inner-col">
          <header className="login-header-minimal">
            <div className="login-brand-group">
              <img src="/logo-unne.png" alt="Logo UNNE" className="login-inline-logo" />
              <div className="tupi-badge-logo">TUPI<span>.</span></div>
            </div>

            <h1 className="login-title-modern">Recuperar Credenciales</h1>
            <p className="login-subtitle-modern">Plan de Compras y Correlatos</p>
          </header>

          <div className="recupero-box-clean">
            <div className="recupero-icon-top">
              <Mail size={18} />
            </div>

            <h2 className="recupero-heading">¿Olvidaste tus credenciales?</h2>
            <p className="recupero-copy">
              Si olvidaste tu usuario o contraseña para ingresar al sistema, comunicate a este correo
              indicando tu <strong>nombre completo</strong>, <strong>DNI o legajo</strong> y{' '}
              <strong>área o dependencia</strong>:
            </p>

            <div className="correo-row-box">
              <a href={mailtoHref} className="correo-link-clean">
                {SOPORTE_EMAIL}
              </a>

              <button
                type="button"
                onClick={handleCopiarCorreo}
                className="btn-copiar-clean"
                title="Copiar correo"
              >
                {copiado ? (
                  <>
                    <Check size={14} />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy size={14} />
                    <span>Copiar</span>
                  </>
                )}
              </button>
            </div>

             <p className="recupero-copy">
              Nos contactaremos al instante para solucionar tu problema. 
            </p>

            <a href={mailtoHref} className="btn-submit-modern recupero-btn-link">
              <Send size={15} />
              <span>Abrir correo de soporte</span>
            </a>
          </div>

          <button
            type="button"
            onClick={() => navigate('/login')}
            className="btn-volver-clean"
          >
            <ArrowLeft size={15} />
            <span>Volver al inicio de sesión</span>
          </button>

          <footer className="login-footer-minimal">
            &copy; {new Date().getFullYear()} TUPI &mdash; Rectorado UNNE
          </footer>
        </div>
      </section>

      {/* SECCIÓN DERECHA: PANEL VISUAL */}
      <section className="login-visual-side recupero-visual-col">
        <div className="visual-center-content">
          <h2 className="visual-hero-text">
            Soporte y Acceso <br />
            al Sistema <span>TUPI.</span>
          </h2>
          <p className="visual-description-text">
            Asistencia para usuarios del Sistema de Planificación Operativa de Compras Centralizadas.
          </p>
        </div>

        <div className="visual-footer-metadata">
          <span>Rectorado de la UNNE</span>
          <span>v1.0 Beta</span>
        </div>
      </section>
    </div>
  );
};

export default OlvidoCredenciales;