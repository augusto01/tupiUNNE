import React from 'react';
import { Mail, ShieldCheck, ExternalLink, Code2 } from 'lucide-react';
import './Footer.css';

const Footer = () => {
  const anioActual = new Date().getFullYear();

  return (
    <footer className="tupi-footer">
      <div className="tupi-footer-container">
        {/* Columna Izquierda: Logo UNNE, Sistema y Versión */}
        <div className="tupi-footer-brand">
          <img
            src="/logo-unne.png"
            alt="Logo Universidad Nacional del Nordeste"
            className="tupi-unne-logo"
          />
          <div className="tupi-footer-brand-text">
            <div className="tupi-footer-title-row">
              <span className="tupi-footer-system">TUPI UNNE</span>
              <span className="tupi-footer-version-badge">v1.0 Beta</span>
            </div>
            <p className="tupi-footer-subtitle">
              Sistema de Planificación y Gestión de Compras — Rectorado UNNE
            </p>
            <span className="tupi-footer-copy">
              © {anioActual} Universidad Nacional del Nordeste. Todos los derechos reservados.
            </span>
          </div>
        </div>

        {/* Columna Central: Soporte Técnico amigable */}
        <div className="tupi-footer-support">
          <span className="tupi-footer-section-label">
            <ShieldCheck size={14} /> Soporte y Feedback (Versión Beta)
          </span>
          <p className="tupi-footer-helper-text">
            ¿Algún problema o sugerencia? Escribime a este correo para solucionar tus dudas. Recordá que es una versión beta, por lo que es normal que pueda presentar algún error.
          </p>
          <a
            href="mailto:augusto.almiron@unne.edu.ar?subject=Consulta%20o%20Sugerencia%20-%20TUPI%20UNNE%20(v1.0%20Beta)"
            className="tupi-footer-mail-link"
            title="Enviar correo de soporte o sugerencias"
          >
            <Mail size={15} />
            <span>augusto.almiron@unne.edu.ar</span>
          </a>
        </div>

        {/* Columna Derecha: Desarrollador y LinkedIn */}
        <div className="tupi-footer-dev">
          <div className="tupi-dev-top-row">
            <div className="tupi-dev-card">
              <div className="tupi-dev-icon-box">
                <Code2 size={18} />
              </div>
              <div className="tupi-dev-info">
                <span className="tupi-dev-role">Desarrollado por</span>
                <span className="tupi-dev-name">Augusto Almirón</span>
              </div>
            </div>

            <a
              href="https://www.linkedin.com/in/augustoalmiron1"
              target="_blank"
              rel="noopener noreferrer"
              className="tupi-linkedin-btn"
              title="Ver perfil profesional y actividades en LinkedIn"
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
              </svg>
              <span>LinkedIn</span>
              <ExternalLink size={12} className="tupi-external-icon" />
            </a>
          </div>
          <p className="tupi-dev-caption">
            ¿Querés saber más sobre mí y mis proyectos? Mirá mi LinkedIn donde comparto mis últimas actividades.
          </p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;