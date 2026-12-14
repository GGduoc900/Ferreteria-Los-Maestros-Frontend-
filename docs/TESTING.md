# Documento de testing – EP2 DSY1104

## Configuración del entorno
- **Ejecutor:** Vitest 5 (`vite.config.ts` → bloque `test`), entorno **jsdom** (navegador simulado), `globals: true`.
- **Librerías:** React Testing Library + `@testing-library/user-event` (simula al usuario) + `@testing-library/jest-dom` (cargado en `src/test/setup.ts`).
- **Cobertura:** `@vitest/coverage-v8`.
- **Requisito:** Node.js 22.22 o superior (jsdom 30 lo exige).
- Vitest usa la misma sintaxis que Jasmine (`describe`, `it`, `expect`, `beforeEach`, `afterEach`) y cumple el rol de Karma como ejecutor de pruebas.

## Cómo reproducir
```bash
npm install
npm run test      # ejecuta las pruebas (modo observación; q para salir)
npm run coverage  # pruebas + cobertura (coverage/index.html)
npm run report    # pruebas + cobertura + reports/test-results.json
```

## Resultados (última ejecución)
- **17 archivos de prueba, 177 pruebas, 177 aprobadas, 0 fallidas.**
- Cobertura: sentencias 87,25 %, ramas 77,14 %, funciones 85,4 %, líneas 90,25 %.
  (Bajó respecto de la versión sin compras porque se agregaron muchas pantallas y ramas de error; ver "Límites".)

## Las 15 pruebas documentadas (`src/tests/rubrica.test.tsx`)
Escritas con el estilo visto en clases (`test`, `expect`, `render`, `screen`, `fireEvent`, `vi`).

| # | Categoría | Prueba |
|---|---|---|
| 1 | Props | El botón muestra la etiqueta que recibe por props |
| 2 | Props + eventos | El botón ejecuta la función onClick al hacer clic (`vi.fn`) |
| 3 | Renderizado de listas | La tabla muestra una fila por cada producto |
| 4 | Renderizado de listas | Cada tarjeta tiene un enlace al detalle |
| 5 | Renderizado condicional | La insignia de stock cambia según la cantidad |
| 6 | Renderizado condicional | El mensaje de error solo aparece cuando hay error |
| 7 | Condicional + eventos | El formulario vacío muestra errores y no se envía |
| 8 | Estado | El estado del formulario cambia cuando el usuario escribe |
| 9 | Eventos | El contacto avisa que el nombre es obligatorio |
| 10 | Responsivo | Contacto usa columnas `col-12` / `col-lg-5` / `col-lg-7` |
| 11 | Responsivo | La grilla usa `row-cols-1` / `row-cols-sm-2` / `row-cols-lg-4` |
| 12 | Lógica | El filtro por categoría devuelve solo esa categoría |
| 13 | Lógica (CRUD) | El repositorio crea un producto y luego se puede leer |
| 14 | Lógica (validación) | Se rechaza precio de venta menor al de compra |
| 15 | Mock | El catálogo muestra los datos del repositorio simulado (`vi.spyOn`) |

## Pruebas por archivo (complementarias, para cobertura)
| Archivo | N° | Qué verifica |
|---|---|---|
| `productRepository.test.ts` | 7 | CRUD completo: leer todos, leer por código, crear, crear duplicado (error), actualizar, actualizar inexistente (error), eliminar |
| `filters.test.ts` | 5 | Sin filtros, texto (sin distinguir mayúsculas/tildes), categoría, stock bajo, combinación sin resultados |
| `validation.test.ts` | 7 | Formulario válido, obligatorios, formato de código, duplicado, precio venta < compra, precio 0/negativo/no numérico, stock negativo/decimal |
| `atoms.test.tsx` | 5 | `Button` (texto, onClick, deshabilitado), `Alert`, `StockBadge` (3 estados), `FormField` (error condicional) |
| `ProductForm.test.tsx` | 6 | Sin errores al cargar, errores al enviar vacío, error al salir del campo, duplicado, envío válido, cancelar |
| `ProductTable.test.tsx` | 4 | Una fila por producto, `onDelete` con el código, lista vacía, tarjetas con enlace |
| `image.test.tsx` | 6 | Foto por convención, imagen de relleno al fallar, texto alternativo, validación del campo imagen |
| `pages.test.tsx` | 12 | Catálogo, filtros, detalle por parámetro, 404, menú hamburguesa, CREATE/UPDATE/DELETE en la interfaz |
| `contacto.test.tsx` | 10 | Formulario de contacto: correo obligatorio (la tienda responde por correo), teléfono opcional, asunto, envío exitoso y limpieza, error del backend, validación de largos |
| `navegacion.test.tsx` | 8 | Enlaces del menú, enlace activo, cierre del menú al navegar, Nosotros, Ubicación, 404, **clases responsivas de Bootstrap** |
| `autenticacion.test.tsx` | 21 | **JWT y sesión** (decodificar, vencido, persistencia al recargar, rol leído del token, login/logout, cierre automático al vencer), **rutas protegidas** (sin sesión → login, volver a la página pedida, CLIENTE → acceso denegado, menú y botones por rol) y **cliente HTTP** (Bearer solo en rutas protegidas, 401 cierra sesión, mensaje `{error}` del backend, servidor apagado) |
| `carrito.test.tsx` | 12 | Lógica del carrito (stock máximo, totales, datos corruptos), validación de tarjeta (Luhn, vencimiento, CVV) y flujo: agregar → carrito → pago con transferencia → comprobante |
| `pedidos.test.tsx` | 22 | **Reglas de compra** (precio del inventario, reserva y devolución de stock, despacho y comunas, tarjeta rechazada y reintento, transferencia pendiente, doble pago, monto, efectivo solo tienda, privacidad entre clientes, solo últimos 4 dígitos) y **flujos**: Comprar ahora, pago con tarjeta, rechazo + reintento sobre el mismo pedido, despacho, Mis pedidos + pagar pendiente, anular, carrito que avisa productos agotados |
| `admin.test.tsx` | 11 | **Pedidos (ADMIN)**: lista con pagos por confirmar, confirmar transferencia y avanzar hasta entregado, rechazo con motivo, anulación con devolución de stock, CLIENTE sin acceso. **Mensajes**: bandeja, filtros y búsqueda, abrir = leído, responder con plantilla (correo simulado), respuesta vacía, archivar, contador del menú |
| `api.test.ts` | 13 | **Contrato con los microservicios** (`fetch` simulado): rutas, métodos, `Authorization: Bearer`, cuerpos JSON de ventas, pagos y notificaciones; sin precios ni número de tarjeta en lo enviado; 404 → "no existe"; mensajes de error 409/503 del backend |
| `estado-mocks.test.tsx` | 12 | Estado del formulario al escribir, props en modo edición, eventos de `SearchFilters` y `ConfirmBox`, `Badge`, `formatCLP`, **mocks con `vi.spyOn`** del repositorio (datos simulados y error simulado) |

## Clasificación según la propuesta del docente
| Categoría | Ejemplos |
|---|---|
| Renderizado correcto (listas) | ProductTable filas, ProductGrid tarjetas, catálogo con 85 productos, equipo en Nosotros |
| Renderizado condicional | FormField error, StockBadge, "Producto no encontrado", errores del contacto, lista vacía |
| Propiedades (props) | Button etiqueta + onClick, Button disabled, Badge variante, ProductForm en modo edición |
| Estado (state) | Campo refleja lo escrito, filtros actualizan el contador, menú abre/cierra, contacto se limpia al enviar |
| Eventos | onDelete, onSubmit, onCancel, SearchFilters onChange/onClear, ConfirmBox, navegación por el menú |

## Mocks y espías
- `vi.fn()`: funciones simuladas para verificar callbacks (`onSubmit`, `onCancel`, `onDelete`, `onClick`, `onChange`, `onConfirm`) y sus argumentos.
- `vi.spyOn(productRepository, ...)`: reemplaza el repositorio para (1) entregar datos simulados al catálogo y (2) simular un error al crear y comprobar que la página lo muestra. Se restaura con `vi.restoreAllMocks()` en `afterEach`.
- `MemoryRouter`: simula la navegación sin navegador real. `productRepository.reset()` deja los datos iniciales antes de cada prueba.
- En pruebas el repositorio usa su implementación **en memoria** (misma interfaz async que la API REST), así no se necesita el backend. Para las rutas de administración se guarda una sesión ADMIN de prueba con `iniciarSesionDePrueba()` (`src/tests/sesionPrueba.ts`), y `fetch` se reemplaza con `vi.stubGlobal` donde se prueba la capa HTTP.

## Análisis de resultados
- Las pruebas detectaron un error real: el regex del correo había perdido la barra (`.` en vez de `\.`) y aceptaba `juan@correo`. Dos pruebas de `contacto.test.tsx` fallaron hasta corregirlo.
- También detectaron que el menú no enlazaba Nosotros, Contacto y Ubicación (prueba "el menú enlaza todas las vistas del sitio").

## Archivos incluidos / excluidos de la cobertura
- **Excluidos:** `src/main.tsx` (solo monta la app), `src/vite-env.d.ts`, `src/types/**` (solo tipos), `src/data/seedProducts.ts` (datos), `src/test/**` y `src/tests/**` (las propias pruebas).
- **Incluidos:** todo el resto de `src/`.

## Límites
- Lo menos cubierto son ramas de error poco probables (servicio caído al confirmar un pago, error al archivar un mensaje) y la persistencia del modo demo en `localStorage`.
- Las pruebas de interfaz usan los repositorios en memoria, que replican las reglas de los microservicios. La conexión real se cubre con `api.test.ts` (contrato) y con `solicitudes.http` del backend; no hay pruebas automáticas contra los microservicios encendidos.
- Una cobertura alta no garantiza calidad: cada prueba comprueba un resultado explícito (`expect`), no solo ejecuta el código.
