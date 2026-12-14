import { Link, useLocation } from 'react-router-dom';
import { useAvisosAdmin } from '../../context/AvisosAdminContext';

/** Pestañas del panel de administración: Productos · Pedidos · Mensajes, con contadores. */
export function AdminTabs() {
  const { pathname } = useLocation();
  const { pedidosPorAtender, pagosPorConfirmar, mensajesSinLeer } = useAvisosAdmin();

  const tabs = [
    { to: '/admin', texto: 'Productos', activa: pathname === '/admin' || pathname.startsWith('/admin/nuevo') || pathname.startsWith('/admin/editar'), badge: 0, titulo: '' },
    {
      to: '/admin/pedidos', texto: 'Pedidos', activa: pathname.startsWith('/admin/pedidos'),
      badge: pedidosPorAtender + pagosPorConfirmar,
      titulo: `${pagosPorConfirmar} pagos por confirmar, ${pedidosPorAtender} pedidos por atender`,
    },
    { to: '/admin/mensajes', texto: 'Mensajes', activa: pathname.startsWith('/admin/mensajes'), badge: mensajesSinLeer, titulo: `${mensajesSinLeer} sin leer` },
  ];

  return (
    <nav aria-label="Secciones de administración" className="mb-3">
      <ul className="nav nav-pills lm-admin-tabs">
        {tabs.map((t) => (
          <li className="nav-item" key={t.to}>
            <Link to={t.to} className={`nav-link${t.activa ? ' active' : ''}`} aria-current={t.activa ? 'page' : undefined}>
              {t.texto}
              {t.badge > 0 && (
                <span className="badge rounded-pill lm-cart-badge ms-2" title={t.titulo} data-testid={`aviso-${t.texto.toLowerCase()}`}>
                  {t.badge}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
