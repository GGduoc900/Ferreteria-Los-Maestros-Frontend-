import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';
import { CLAVE_CARRITO } from '../context/CartContext';
import { seedProducts } from '../data/seedProducts';
import { ApiError } from '../services/http';
import { cuerpoPago, pedidoService } from '../services/pedidoService';
import { productRepository } from '../services/productRepository';
import { CLAVE_SESION } from '../services/sesion';
import type { CartItem } from '../types/cart';
import { sincronizarConCatalogo } from '../utils/cart';
import { crearTokenDePrueba } from '../utils/jwt';
import { costoDespacho, desglosarIva, siguientesEstados } from '../utils/pedido';
import { iniciarSesionDePrueba } from './sesionPrueba';

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );

const barato = seedProducts.find((p) => p.stock > 5 && p.precioVenta < 20000)!;
const caro = seedProducts.find((p) => p.stock > 5 && p.precioVenta >= 60000) ?? { ...barato, precioVenta: 65000 };

const item = (p = barato, cantidad = 1): CartItem => ({ product: p, cantidad });
const retiro = { nombre: 'Ana Pérez', telefono: '+56 9 1234 5678', entrega: { tipo: 'RETIRO' as const } };
const despacho = { ...retiro, entrega: { tipo: 'DESPACHO' as const, direccion: 'Av. del Mar 1234', comuna: 'la serena' } };
const tarjeta = (numero: string) => ({ metodo: 'TARJETA_CREDITO' as const, tarjeta: { numero, marca: 'Visa', cuotas: 3 } });

/** Deja productos en el carrito guardado (como si el cliente los hubiera agregado antes). */
const llenarCarrito = (items: CartItem[]) => localStorage.setItem(CLAVE_CARRITO, JSON.stringify(items));

const stockDe = async (codigo: string) => (await productRepository.getById(codigo))!.stock;

beforeEach(() => {
  productRepository.reset();
  pedidoService.reset();
  sessionStorage.clear();
});

// ------------------------------------------------------------------------------------------------
describe('Reglas de pedidos y pagos (servicio en memoria = mismas reglas que ventas y pagos)', () => {
  beforeEach(() => iniciarSesionDePrueba('CLIENTE'));

  it('crear: usa el precio del inventario, reserva el stock y queda PENDIENTE_PAGO con folio B-000001', async () => {
    const antes = await stockDe(barato.codigo);
    // Aunque el carrito traiga un precio falso, manda el de inventario
    const p = await pedidoService.crear([item({ ...barato, precioVenta: 1 }, 2)], retiro);
    expect(p.folio).toBe('B-000001');
    expect(p.estado).toBe('PENDIENTE_PAGO');
    expect(p.subtotal).toBe(barato.precioVenta * 2);
    expect(p.costoDespacho).toBe(0);
    expect(p.neto + p.iva).toBe(p.total);
    expect(await stockDe(barato.codigo)).toBe(antes - 2);
    expect(p.historial?.[0]).toMatchObject({ estado: 'PENDIENTE_PAGO', motivo: 'Pedido creado' });
  });

  it('despacho: cobra $4.990 bajo $60.000, es gratis desde $60.000 y normaliza la comuna', async () => {
    const p1 = await pedidoService.crear([item()], despacho);
    expect(p1.costoDespacho).toBe(4990);
    expect(p1.total).toBe(p1.subtotal + 4990);
    expect(p1.comuna).toBe('La Serena');
    const p2 = await pedidoService.crear([item(caro, 1)], despacho);
    expect(p2.costoDespacho).toBe(0);
  });

  it('despacho: exige dirección y una comuna con cobertura', async () => {
    await expect(pedidoService.crear([item()], { ...despacho, entrega: { tipo: 'DESPACHO', direccion: '', comuna: 'Coquimbo' } }))
      .rejects.toThrow(/dirección/);
    await expect(pedidoService.crear([item()], { ...despacho, entrega: { tipo: 'DESPACHO', direccion: 'Calle 1 #23', comuna: 'Ovalle' } }))
      .rejects.toThrow(/La Serena, Coquimbo/);
  });

  it('no permite comprar más que el stock (409) y no descuenta nada', async () => {
    const antes = await stockDe(barato.codigo);
    await expect(pedidoService.crear([item(barato, antes + 1)], retiro)).rejects.toMatchObject({ estado: 409 });
    expect(await stockDe(barato.codigo)).toBe(antes);
  });

  it('tarjeta terminada en 0002: RECHAZADO y se puede reintentar; luego APROBADO marca el pedido PAGADA', async () => {
    const p = await pedidoService.crear([item()], retiro);
    const r1 = await pedidoService.pagar(p.id, tarjeta('4000 0000 0000 0002'));
    expect(r1.estado).toBe('RECHAZADO');
    expect(r1.motivo).toMatch(/rechazó/);
    expect((await pedidoService.obtener(p.id))!.estado).toBe('PENDIENTE_PAGO');

    const r2 = await pedidoService.pagar(p.id, tarjeta('4242 4242 4242 4242'));
    expect(r2).toMatchObject({ estado: 'APROBADO', tarjetaUltimos4: '4242', cuotas: 3, monto: p.total });
    expect(r2.codigoAutorizacion).toMatch(/^\d{6}$/);
    expect((await pedidoService.obtener(p.id))!.estado).toBe('PAGADA');
    // No se puede cobrar dos veces
    await expect(pedidoService.pagar(p.id, tarjeta('4242 4242 4242 4242'))).rejects.toMatchObject({ estado: 409 });
  });

  it('transferencia queda PENDIENTE y bloquea un segundo pago; el pago en tienda no aplica a despacho', async () => {
    const p = await pedidoService.crear([item()], retiro);
    expect((await pedidoService.pagar(p.id, { metodo: 'TRANSFERENCIA' })).estado).toBe('PENDIENTE');
    await expect(pedidoService.pagar(p.id, tarjeta('4242424242424242'))).rejects.toThrow(/en espera de confirmación/);

    const d = await pedidoService.crear([item()], despacho);
    await expect(pedidoService.pagar(d.id, { metodo: 'EN_TIENDA' })).rejects.toThrow(/solo está disponible/);
  });

  it('el monto debe ser el total y el EFECTIVO solo lo registra la tienda', async () => {
    const p = await pedidoService.crear([item()], retiro);
    await expect(pedidoService.pagar(p.id, { ...tarjeta('4242424242424242'), monto: 1 })).rejects.toThrow(/total del pedido/);
    await expect(pedidoService.pagar(p.id, { metodo: 'EFECTIVO' })).rejects.toMatchObject({ estado: 403 });
  });

  it('anular devuelve el stock; un cliente no puede anular un pedido ya pagado', async () => {
    const antes = await stockDe(barato.codigo);
    const p = await pedidoService.crear([item(barato, 3)], retiro);
    const a = await pedidoService.anular(p.id);
    expect(a.estado).toBe('ANULADA');
    expect(await stockDe(barato.codigo)).toBe(antes);

    const q = await pedidoService.crear([item()], retiro);
    await pedidoService.pagar(q.id, tarjeta('4242424242424242'));
    await expect(pedidoService.anular(q.id)).rejects.toMatchObject({ estado: 403 });
  });

  it('un cliente no ve los pedidos de otro', async () => {
    const p = await pedidoService.crear([item()], retiro);
    const token = crearTokenDePrueba({ sub: 'otro@correo.cl', rol: 'CLIENTE', id: 9, nombre: 'Otro' });
    localStorage.setItem(CLAVE_SESION, JSON.stringify({ token }));
    expect(await pedidoService.obtener(p.id)).toBeUndefined();
    expect(await pedidoService.listar()).toHaveLength(0);
  });

  it('SEGURIDAD: al backend solo viajan los últimos 4 dígitos de la tarjeta', () => {
    const cuerpo = cuerpoPago(7, tarjeta('4242 4242 4242 4242'));
    expect(cuerpo.tarjeta).toEqual({ ultimos4: '4242', marca: 'Visa', cuotas: 3 });
    expect(JSON.stringify(cuerpo)).not.toContain('42424242');
  });

  it('sin sesión no se puede crear un pedido (401)', async () => {
    localStorage.clear();
    await expect(pedidoService.crear([item()], retiro)).rejects.toBeInstanceOf(ApiError);
  });
});

// ------------------------------------------------------------------------------------------------
describe('Utilidades de pedidos', () => {
  it('desglosa el IVA igual que ventas (total / 1,19)', () => {
    expect(desglosarIva(11900)).toEqual({ neto: 10000, iva: 1900 });
  });

  it('costo de despacho según tipo y monto', () => {
    const o = { costoDespacho: 4990, despachoGratisDesde: 60000, comunasDespacho: ['La Serena'] };
    expect(costoDespacho('RETIRO', 1000, o)).toBe(0);
    expect(costoDespacho('DESPACHO', 59999, o)).toBe(4990);
    expect(costoDespacho('DESPACHO', 60000, o)).toBe(0);
  });

  it('el ADMIN solo avanza el pedido hacia adelante según el tipo de entrega', () => {
    expect(siguientesEstados({ estado: 'PENDIENTE_PAGO', tipoEntrega: 'RETIRO' })).toEqual(['ANULADA']);
    expect(siguientesEstados({ estado: 'PAGADA', tipoEntrega: 'RETIRO' }))
      .toEqual(['EN_PREPARACION', 'LISTA_PARA_RETIRO', 'ENTREGADA', 'ANULADA']);
    expect(siguientesEstados({ estado: 'EN_PREPARACION', tipoEntrega: 'DESPACHO' })).toEqual(['EN_CAMINO', 'ENTREGADA', 'ANULADA']);
    expect(siguientesEstados({ estado: 'ENTREGADA', tipoEntrega: 'DESPACHO' })).toEqual([]);
  });

  it('el carrito se actualiza con el precio y el stock vigentes del catálogo', () => {
    const [a, b, c] = seedProducts;
    const { items, cambios } = sincronizarConCatalogo(
      [item({ ...a, precioVenta: 1 }, 1), item(b, 10), item(c, 1)],
      [{ ...a }, { ...b, stock: 4 }, { ...c, stock: 0 }],
    );
    expect(items.map((i) => [i.product.codigo, i.cantidad, i.product.precioVenta])).toEqual([
      [a.codigo, 1, a.precioVenta],
      [b.codigo, 4, b.precioVenta],
    ]);
    expect(cambios.map((x) => x.tipo)).toEqual(['precio', 'stock', 'agotado']);
  });
});

// ------------------------------------------------------------------------------------------------
describe('Compra en la interfaz', () => {
  const pagarConTarjeta = async (numero: string) => {
    await userEvent.click(await screen.findByRole('radio', { name: /Tarjeta de crédito/ }));
    const campoNumero = screen.getByLabelText(/Número de tarjeta/);
    await userEvent.clear(campoNumero);
    await userEvent.type(campoNumero, numero);
    if (!(screen.getByLabelText('Nombre del titular') as HTMLInputElement).value) {
      await userEvent.type(screen.getByLabelText('Nombre del titular'), 'ANA PEREZ');
      await userEvent.type(screen.getByLabelText('Vencimiento'), '1230');
      await userEvent.type(screen.getByLabelText('Código de seguridad (CVV)'), '123');
    }
    await userEvent.click(screen.getByRole('button', { name: /^Pagar / }));
  };

  it('"Comprar ahora" desde el catálogo lleva directo al pago con el producto', async () => {
    iniciarSesionDePrueba('CLIENTE');
    renderAt('/');
    const botones = await screen.findAllByRole('button', { name: /^Comprar ahora / });
    await userEvent.click(botones[0]);
    expect(await screen.findByRole('heading', { name: 'Pago' })).toBeInTheDocument();
    expect(within(screen.getByRole('complementary', { name: 'Resumen del pedido' })).getByText(/^1 × /)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Carrito, 1 producto' })).toBeInTheDocument();
  });

  it('paga con tarjeta: pago aprobado, pedido Pagado y carrito vacío', async () => {
    iniciarSesionDePrueba('CLIENTE');
    llenarCarrito([item(barato, 2)]);
    renderAt('/pago');
    await userEvent.type(await screen.findByLabelText('Teléfono'), '+56 9 1234 5678');
    await pagarConTarjeta('4242 4242 4242 4242');

    expect(await screen.findByRole('heading', { name: '¡Pago realizado!' })).toBeInTheDocument();
    expect(screen.getByTestId('numero-pedido')).toHaveTextContent('B-000001');
    expect(screen.getByText('Pagado', { selector: '.badge' })).toBeInTheDocument();
    expect(screen.getByTestId('pago-vigente')).toHaveTextContent('terminada en 4242');
    expect(screen.getByRole('link', { name: 'Carrito' })).toBeInTheDocument();
  });

  it('tarjeta rechazada: avisa, conserva el carrito y al reintentar reutiliza el mismo pedido', async () => {
    iniciarSesionDePrueba('CLIENTE');
    llenarCarrito([item(barato, 1)]);
    renderAt('/pago');
    await userEvent.type(await screen.findByLabelText('Teléfono'), '+56 9 1234 5678');
    await pagarConTarjeta('4000 0000 0000 0002');

    expect(await screen.findByText(/rechazó la transacción.*B-000001 sigue reservado/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Carrito, 1 producto' })).toBeInTheDocument();

    await pagarConTarjeta('4242 4242 4242 4242');
    expect(await screen.findByRole('heading', { name: '¡Pago realizado!' })).toBeInTheDocument();
    // Un solo pedido: no se reservó el stock dos veces
    expect(await pedidoService.listar()).toHaveLength(1);
    expect(screen.getByTestId('numero-pedido')).toHaveTextContent('B-000001');
  });

  it('despacho a domicilio: suma el costo, pide dirección y desactiva el pago en tienda', async () => {
    iniciarSesionDePrueba('CLIENTE');
    llenarCarrito([item(barato, 1)]);
    renderAt('/pago');
    await userEvent.type(await screen.findByLabelText('Teléfono'), '+56 9 1234 5678');
    expect(screen.getByTestId('costo-despacho')).toHaveTextContent('Gratis');

    await userEvent.click(screen.getByRole('radio', { name: /Despacho a domicilio/ }));
    expect(screen.getByTestId('costo-despacho')).toHaveTextContent('$4.990');
    expect(screen.getByRole('radio', { name: /Pago en tienda/ })).toBeDisabled();

    await userEvent.click(screen.getByRole('radio', { name: /Transferencia bancaria/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar pedido' }));
    expect(screen.getByText(/Ingresa la dirección/)).toBeInTheDocument();
    expect(screen.getByText('Elige la comuna.')).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Dirección'), 'Av. del Mar 1234');
    await userEvent.selectOptions(screen.getByLabelText('Comuna'), 'Coquimbo');
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar pedido' }));
    expect(await screen.findByRole('heading', { name: 'Pedido recibido' })).toBeInTheDocument();
    expect(screen.getByText(/Despacho a Av. del Mar 1234, Coquimbo/)).toBeInTheDocument();
    expect(screen.getByTestId('total-pedido')).toHaveTextContent(String(barato.precioVenta + 4990).replace(/\B(?=(\d{3})+(?!\d))/g, '.'));
  });

  it('Mis pedidos: lista el pedido y desde el detalle se puede pagar uno pendiente', async () => {
    iniciarSesionDePrueba('CLIENTE');
    const p = await pedidoService.crear([item()], retiro);
    await pedidoService.pagar(p.id, tarjeta('4000000000000002')); // rechazado
    renderAt('/mis-pedidos');

    expect(await screen.findByText('B-000001')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Ver pedido B-000001' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Pagar ahora' }));
    await userEvent.click(screen.getByRole('radio', { name: /Tarjeta de débito/ }));
    await userEvent.type(screen.getByLabelText(/Número de tarjeta/), '5555 5555 5555 4444');
    await userEvent.type(screen.getByLabelText('Nombre del titular'), 'ANA PEREZ');
    await userEvent.type(screen.getByLabelText('Vencimiento'), '1230');
    await userEvent.type(screen.getByLabelText('Código de seguridad (CVV)'), '123');
    await userEvent.click(screen.getByRole('button', { name: /^Pagar / }));

    expect(await screen.findByText('¡Pago aprobado!')).toBeInTheDocument();
    expect(screen.getByText('Pagado', { selector: '.badge' })).toBeInTheDocument();
  });

  it('el cliente puede anular un pedido pendiente y el stock vuelve', async () => {
    iniciarSesionDePrueba('CLIENTE');
    const antes = await stockDe(barato.codigo);
    const p = await pedidoService.crear([item(barato, 2)], retiro);
    renderAt(`/pedido/${p.id}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Anular pedido' }));
    await userEvent.click(screen.getByRole('button', { name: 'Sí, anular' }));
    expect(await screen.findByText(/Anulamos tu pedido/)).toBeInTheDocument();
    expect(screen.getByText('Anulado', { selector: '.badge' })).toBeInTheDocument();
    expect(await stockDe(barato.codigo)).toBe(antes);
  });

  it('el carrito avisa si un producto se agotó desde la última visita', async () => {
    llenarCarrito([item({ ...barato }, 1)]);
    await productRepository.update(barato.codigo, { stock: 0 });
    renderAt('/carrito');
    expect(await screen.findByText(/se agotó y lo quitamos del carrito/)).toBeInTheDocument();
    expect(screen.getByText('Tu carrito está vacío')).toBeInTheDocument();
  });
});
