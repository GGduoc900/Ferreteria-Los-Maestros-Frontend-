# Ferretería Los Maestros – Evaluación Parcial 2 (DSY1104)

Frontend con **React + Vite + TypeScript**, Bootstrap, React Router y pruebas con Vitest + React Testing Library.
Se conecta a los **7 microservicios Spring Boot** (`microservicios-ferreteria`) mediante su API REST, con inicio de sesión JWT y rutas protegidas por rol.

## Cómo ejecutarlo en Visual Studio Code

Requisito: **Node.js 22.22 o superior (recomendado Node 24 LTS)**. Con versiones anteriores las pruebas fallan con `Cannot read properties of undefined (reading 'bind')` porque jsdom 30 lo exige (`node -v`).

Antes de `npm run dev`, enciende los microservicios **usuarios (3005), inventario (3001), catálogo (3002), ventas (3003), pagos (3004) y notificaciones (3006)** (ver README del backend).

```bash
npm install        # instala dependencias
npm run dev        # abre la app en http://localhost:5173 (proxy /api → microservicios)
npm test           # ejecuta las pruebas
npm run report     # pruebas + cobertura + reporte JSON (carpetas coverage/ y reports/)
npm run build      # revisa tipos y genera la versión de producción
```

**Modo demo sin backend:** crea un archivo `.env.local` con `VITE_FUENTE_DATOS=memoria` y la app usará los 85 productos de ejemplo, las cuentas de prueba, pedidos/pagos en memoria y una bandeja de mensajes de ejemplo, sin llamar a la API (los pedidos y mensajes del demo se guardan en `localStorage`).

### Conexión con los microservicios

El navegador solo habla con Vite (`/api/<servicio>/...`) y Vite reenvía cada ruta al puerto de su microservicio quitando el prefijo (ver `vite.config.ts`):

| Prefijo | Microservicio | Se usa para |
|---|---|---|
| `/api/catalogo` → 3002 | catálogo | Catálogo y detalle públicos |
| `/api/inventario` → 3001 | inventario | CRUD de administración (JWT ADMIN) |
| `/api/usuarios` → 3005 | usuarios | Login, registro, perfil |
| `/api/notificaciones` → 3006 | notificaciones | Formulario de contacto y bandeja de mensajes del ADMIN (respuestas por correo) |
| `/api/ventas` → 3003 | ventas | Pedidos: crear, Mis pedidos, seguimiento, anular; gestión del ADMIN |
| `/api/pagos` → 3004 | pagos | Pagar (tarjeta, transferencia, en tienda) y confirmación de pagos del ADMIN |
| `/api/proveedores` → 3007 | proveedores | Disponible para futuras vistas |

### Sesión y roles

| Cuenta de prueba | Contraseña | Rol |
|---|---|---|
| `admin@ferreteria.cl` | `Admin123!` | ADMIN |
| `cliente@ferreteria.cl` | `Cliente123!` | CLIENTE |

- `AuthContext` guarda el JWT en `localStorage` → la sesión sigue activa al recargar. Al cargar se descarta si venció, y se cierra sola cuando llega su `exp`.
- `services/http.ts` agrega `Authorization: Bearer <token>` en las rutas protegidas y, ante un `401`, cierra la sesión.
- `RutaProtegida` bloquea `/admin/**` (solo ADMIN) y `/mi-cuenta` (cualquier sesión). El menú y el botón "Editar producto" se muestran solo al ADMIN (`SoloRol`).

## Rutas

| Ruta | Vista |
|---|---|
| `/` | Catálogo con filtros (texto, categoría, solo stock bajo) |
| `/producto/:codigo` | Detalle del producto (parámetro de ruta) |
| `/nosotros` | Sobre nosotros |
| `/contacto` | Formulario de contacto con validación |
| `/ubicacion` | Dirección, horarios y mapa |
| `/admin` | Tabla de administración (leer, eliminar con confirmación) |
| `/admin/nuevo` | Crear producto |
| `/admin/editar/:codigo` | Editar producto |
| `/admin/pedidos` · `/admin/pedidos/:id` | Pedidos de todos los clientes: confirmar pagos, avanzar estado, anular, registrar efectivo |
| `/admin/mensajes` · `/admin/mensajes/:id` | Bandeja de mensajes del formulario de contacto y respuesta por correo |
| `/carrito` | Carrito (público): cantidades, total con IVA, avance hacia despacho gratis |
| `/pago` | Checkout (requiere sesión): datos, entrega (retiro/despacho), método de pago |
| `/pedido/:id` | Comprobante y seguimiento del pedido; reintentar pago o anular si está pendiente |
| `/mis-pedidos` | Historial de compras del cliente |
| `/login` · `/registro` | Inicio de sesión y registro (públicos) |
| `/mi-cuenta` | Perfil (requiere sesión) |
| `/acceso-denegado` | Se muestra si el rol no tiene permiso |

Las rutas `/admin/**` requieren rol **ADMIN**; `/pago`, `/pedido/:id`, `/mis-pedidos` y `/mi-cuenta` requieren sesión.

## Compra (carrito → pedido → pago)

1. **Agregar al carrito** o **⚡ Comprar ahora** (tarjetas del catálogo y detalle). El carrito se guarda en `localStorage` y, al abrirlo, se compara con el catálogo: si cambió un precio o se agotó un producto, se actualiza y se avisa.
2. **Pago** (`/pago`, con sesión), en tres pasos como el prototipo: *Tus datos* → *Entrega* (retiro gratis o despacho con costo; las reglas vienen de `GET /ventas/opciones-entrega`) → *Método de pago*.
3. Al confirmar: `POST /ventas` (reserva el stock; nunca se envían precios) y luego `POST /pagos`.
   - Tarjeta: se valida en el navegador (Luhn, vencimiento, CVV) y al backend **solo viajan los últimos 4 dígitos**. Prueba: `4242 4242 4242 4242` aprobada, `4000 0000 0000 0002` rechazada.
   - Si el banco rechaza, el pedido queda reservado y el siguiente intento **reutiliza el mismo pedido** (no reserva el stock dos veces).
   - Transferencia y pago en tienda quedan *por confirmar* hasta que el ADMIN los confirme.
4. **Comprobante y seguimiento** (`/pedido/:id`): estado, línea de tiempo, totales con IVA, pago, instrucciones; reintentar pago o anular si está pendiente. El cliente recibe un correo en cada cambio.

## Administración: pedidos y mensajes

- **Pestañas** Productos · Pedidos · Mensajes, con contadores (pagos por confirmar, pedidos por atender, mensajes sin leer). El enlace *Administración* del menú muestra el total de pendientes (se actualiza cada minuto).
- **Pedidos**: filtros y búsqueda; en el detalle, confirmar o rechazar (con motivo) una transferencia o pago en tienda, avanzar el pedido (en preparación → listo para retiro / en camino → entregado) con una nota para el cliente, anular (devuelve stock) o registrar un pago en efectivo.
- **Mensajes**: bandeja (sin leer, respondidos, archivados, todos) con búsqueda. Al abrir un mensaje se marca como leído; se responde **por correo** a quien escribió, con asunto `Re: …`, plantillas (cotización, stock, estado del pedido, despacho) y opción de citar el mensaje original. Cada respuesta queda en el hilo con su estado de envío (enviado, simulado o fallido). Si el SMTP no está configurado, la bandeja lo avisa (ver *Activar el envío real de correos* en el README del backend).

## Arquitectura

```
src/
  components/
    atoms/       Button, Badge, Alert, TextInput, SelectInput, Cargando, SoloRol, ProductImage
    molecules/   FormField, SearchFilters, ProductCard, StockBadge, ConfirmBox, AddToCartButton,
                 ComprarAhoraButton, ResumenPedido, EstadoPedidoBadge, SeguimientoPedido,
                 EstadoConsultaBadge, AdminTabs
    organisms/   AppNavbar, ProductGrid, ProductTable, ProductForm, FormularioPago, DetallePedido
    templates/   MainLayout
  pages/         CatalogPage, ProductDetailPage, CarritoPage, CheckoutPage, PedidoPage, MisPedidosPage,
                 AdminPage, ProductFormPage, NotFoundPage, SobreNosotros, Contacto, DondeEstamos, ...
    admin/       AdminPedidosPage, AdminPedidoDetallePage, AdminMensajesPage, AdminMensajeDetallePage
  context/       AuthContext.tsx        ← sesión (JWT) persistente, roles, cierre automático
                 CartContext.tsx        ← carrito persistente, sincronizado con el catálogo
                 AvisosAdminContext.tsx ← contadores del ADMIN (mensajes, pagos, pedidos)
  services/      productRepository.ts   ← patrón Repository: API REST (real) o memoria (pruebas/demo)
                 pedidoService.ts       ← pedidos y pagos (ventas + pagos), mismo patrón
                 mensajeService.ts      ← bandeja del ADMIN (notificaciones), mismo patrón
                 http.ts · config.ts    ← cliente HTTP con JWT y rutas de cada microservicio
                 authService.ts · sesion.ts · contactoService.ts
  hooks/         useProducts.ts · usePedidos.ts · useOpcionesEntrega.ts
  utils/         validation, Contactos, filters, format, image, cart, pago, pedido
  data/          seedProducts.ts        ← 85 productos del Excel del caso
  tests/         pruebas unitarias y de integración
```

- **Atomic Design**: átomos → moléculas → organismos → plantilla → páginas. Ej.: `FormField` (molécula) compone `TextInput`/`SelectInput` (átomos) y `ProductForm` (organismo) compone varios `FormField`.
- **Patrón de diseño: Repository** (`productRepository.ts`). La interfaz solo llama a `getCatalogo`, `getDetalle`, `getAll`, `getById`, `create`, `update`, `remove`. Hay dos implementaciones con la misma interfaz: `repositorioApi` (microservicios) y `repositorioMemoria` (pruebas y modo demo).
- **Estado**: `useState` (hook `useProducts`, filtros, formularios controlados).
- **Responsividad**: grilla y navbar de Bootstrap (menú hamburguesa bajo 768 px, tabla con scroll horizontal).

## Fotos de productos
Incluye las 6 fotos de la Evaluación 1 (MC001–MC006). Guarda las fotos en `public/productos/` con el código como nombre (`MC001.jpg`). Se muestran solas en el catálogo, el detalle y la tabla de administración. Si falta una, aparece una imagen "Sin foto". También se puede indicar una URL o ruta en el campo *Foto del producto* del formulario.

## Pruebas

Ver `docs/TESTING.md`.
