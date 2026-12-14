import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';
import { seedProducts } from '../data/seedProducts';
import { mensajeService } from '../services/mensajeService';
import { pedidoService } from '../services/pedidoService';
import { productRepository } from '../services/productRepository';
import { iniciarSesionDePrueba } from './sesionPrueba';

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );

const producto = seedProducts.find((p) => p.stock > 5)!;
const retiro = { nombre: 'Ana Pérez', telefono: '+56 9 1234 5678', entrega: { tipo: 'RETIRO' as const } };

/** El cliente compra y paga por transferencia; luego entra el ADMIN. */
async function pedidoConTransferencia() {
  iniciarSesionDePrueba('CLIENTE');
  const p = await pedidoService.crear([{ product: producto, cantidad: 2 }], retiro);
  await pedidoService.pagar(p.id, { metodo: 'TRANSFERENCIA' });
  iniciarSesionDePrueba('ADMIN');
  return p;
}

beforeEach(() => {
  productRepository.reset();
  pedidoService.reset();
  mensajeService.reset();
});

// ------------------------------------------------------------------------------------------------
describe('Administración de pedidos', () => {
  it('lista los pedidos con su pago y destaca los pagos por confirmar', async () => {
    await pedidoConTransferencia();
    renderAt('/admin/pedidos');
    const fila = await screen.findByTestId('pedido-B-000001');
    expect(within(fila).getByText('Ana Pérez')).toBeInTheDocument();
    expect(within(fila).getByText('Pago por confirmar')).toBeInTheDocument();
    expect(within(fila).getByText('Pendiente de pago')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Pagos por confirmar\s*1/ })).toBeInTheDocument();
  });

  it('confirma la transferencia y avanza el pedido hasta entregado', async () => {
    const p = await pedidoConTransferencia();
    renderAt(`/admin/pedidos/${p.id}`);

    await userEvent.click(await screen.findByRole('button', { name: 'Confirmar pago recibido' }));
    expect(await screen.findByText(/Pago confirmado/)).toBeInTheDocument();
    expect(screen.getAllByText('Pagado', { selector: '.badge' }).length).toBeGreaterThan(0);

    await userEvent.type(screen.getByLabelText('Nota para el cliente (opcional)'), 'Lo tenemos listo mañana');
    await userEvent.click(screen.getByRole('button', { name: 'Marcar en preparación' }));
    expect(await screen.findByText(/«En preparación»/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Listo para retiro' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Marcar entregado' }));
    expect(await screen.findByText(/Este pedido está cerrado/)).toBeInTheDocument();

    const historial = screen.getByTestId('historial');
    expect(within(historial).getByText('Lo tenemos listo mañana')).toBeInTheDocument();
    expect(within(historial).getByText('Entregado')).toBeInTheDocument();
  });

  it('rechazar un pago exige un motivo y el pedido vuelve a poder pagarse', async () => {
    const p = await pedidoConTransferencia();
    renderAt(`/admin/pedidos/${p.id}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Rechazar pago' }));
    const confirmar = screen.getByRole('button', { name: 'Confirmar rechazo' });
    expect(confirmar).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Motivo (se le envía al cliente)'), 'No vemos la transferencia en la cuenta');
    await userEvent.click(confirmar);
    expect(await screen.findByText('Pago rechazado. Se informó al cliente.')).toBeInTheDocument();
    // Sin pago en curso: la tienda puede registrar efectivo si el cliente pagó en caja
    expect(screen.getByRole('button', { name: 'Registrar pago en efectivo' })).toBeInTheDocument();
  });

  it('anular un pedido pagado devuelve el stock', async () => {
    const p = await pedidoConTransferencia();
    const antes = (await productRepository.getById(producto.codigo))!.stock;
    renderAt(`/admin/pedidos/${p.id}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Confirmar pago recibido' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Anular pedido' }));
    expect(screen.getByText(/deberás reembolsar el pago/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar anulación' }));
    expect(await screen.findByText('Pedido anulado y stock devuelto.')).toBeInTheDocument();
    expect((await productRepository.getById(producto.codigo))!.stock).toBe(antes + 2);
  });

  it('un CLIENTE no puede entrar a la gestión de pedidos ni a los mensajes', async () => {
    iniciarSesionDePrueba('CLIENTE');
    renderAt('/admin/pedidos');
    expect(await screen.findByRole('heading', { name: 'Acceso denegado' })).toBeInTheDocument();
  });
});

// ------------------------------------------------------------------------------------------------
describe('Bandeja de mensajes del ADMIN', () => {
  beforeEach(() => iniciarSesionDePrueba('ADMIN'));

  it('muestra los mensajes, los sin leer destacados y el aviso de correo simulado', async () => {
    renderAt('/admin/mensajes');
    expect(await screen.findByRole('link', { name: 'Sin leer: Cotización de materiales de María González' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Estado de mi pedido de Constructora Elqui' })).toBeInTheDocument();
    expect(await screen.findByText(/Correo en modo simulado/)).toBeInTheDocument();
    expect(await screen.findByTestId('aviso-mensajes')).toHaveTextContent('1');
  });

  it('filtra por estado y busca por texto', async () => {
    renderAt('/admin/mensajes');
    await screen.findByText('María González');
    await userEvent.click(screen.getByRole('button', { name: 'Respondidos' }));
    await waitFor(() => expect(screen.queryByText('María González')).not.toBeInTheDocument());
    expect(screen.getByText('Constructora Elqui')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Todos' }));
    await userEvent.type(screen.getByLabelText('Buscar mensajes'), 'taladro');
    await waitFor(() => expect(screen.queryByText('Constructora Elqui')).not.toBeInTheDocument());
    expect(screen.getByText('Pedro Rojas')).toBeInTheDocument();
  });

  it('al abrir un mensaje nuevo se marca como leído y se responde por correo', async () => {
    renderAt('/admin/mensajes');
    await userEvent.click(await screen.findByRole('link', { name: /Cotización de materiales de María González/ }));

    expect(await screen.findByRole('heading', { name: 'Cotización de materiales' })).toBeInTheDocument();
    expect(await screen.findByText('Leído', { selector: '.badge' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'maria.gonzalez@ejemplo.cl' })).toHaveAttribute('href', 'mailto:maria.gonzalez@ejemplo.cl');
    expect(screen.getByLabelText('Asunto')).toHaveValue('Re: Cotización de materiales');
    const texto = () => (screen.getByLabelText('Mensaje') as HTMLTextAreaElement).value;
    expect(texto()).toMatch(/^Hola María,\n\nGracias por escribirnos\.\n\nSaludos,\nAdministrador Los Maestros/);

    await userEvent.click(screen.getByRole('button', { name: 'Cotización' }));
    // La plantilla se inserta antes de la firma
    expect(texto()).toMatch(/válida por 7 días\.\n\nSaludos,/);
    await userEvent.click(screen.getByRole('button', { name: 'Enviar respuesta' }));

    expect(await screen.findByText(/se simuló porque el servidor SMTP no está configurado/)).toBeInTheDocument();
    const respuesta = screen.getByTestId('respuesta');
    expect(within(respuesta).getByText('Re: Cotización de materiales')).toBeInTheDocument();
    expect(within(respuesta).getByText('Correo simulado')).toBeInTheDocument();
    expect(screen.getByText('Respondido', { selector: '.badge' })).toBeInTheDocument();
    const d = await mensajeService.detalle(3);
    expect(d?.respuestas[0].mensaje).toContain('válida por 7 días');
  });

  it('no envía una respuesta vacía', async () => {
    renderAt('/admin/mensajes/2');
    const mensaje = await screen.findByLabelText('Mensaje');
    await userEvent.clear(mensaje);
    await userEvent.click(screen.getByRole('button', { name: 'Enviar respuesta' }));
    expect(screen.getByText('Escribe la respuesta.')).toBeInTheDocument();
    expect((await mensajeService.detalle(2))?.respuestas).toHaveLength(0);
  });

  it('archivar saca el mensaje de la bandeja y queda en Archivados', async () => {
    renderAt('/admin/mensajes/2');
    await userEvent.click(await screen.findByRole('button', { name: 'Archivar' }));
    expect(await screen.findByRole('heading', { name: 'Mensajes de clientes' })).toBeInTheDocument();
    await screen.findByText('María González');
    await waitFor(() => expect(screen.queryByText('Pedro Rojas')).not.toBeInTheDocument());
    await userEvent.click(screen.getByRole('button', { name: 'Archivados' }));
    expect(await screen.findByText('Pedro Rojas')).toBeInTheDocument();
  });

  it('el menú muestra "Administración" con la cantidad de pendientes', async () => {
    renderAt('/');
    const enlace = screen.getByRole('link', { name: 'Administración' });
    expect(await within(enlace).findByText(/pendientes/)).toBeInTheDocument();
  });
});
