# Ventho — Detalle del proyecto (visión de negocio)

## Qué es Ventho

Ventho es una **plataforma para comercios gastronómicos y para el ecosistema de eventos**. No es una sola app, sino un sistema que sirve a distintos tipos de negocio bajo un mismo techo, con cada uno viendo solo lo que le sirve. La interfaz está pensada en español (Rioplatense).

La idea de fondo: digitalizar la operación de un comercio de comida (carta, pedidos, cobros, stock) **y** conectar a las **productoras de eventos** con los **proveedores gastronómicos** que trabajan en esos eventos.

---

## A quién le sirve (los 3 perfiles)

Ventho se adapta automáticamente según el tipo de negocio que se registra:

| Perfil | Qué es | Para qué usa Ventho |
|---|---|---|
| **Local** | Comercio gastronómico (food truck, kiosco, barra, etc.) | Carta digital, recibir pedidos, cobrar, controlar stock |
| **Restaurante** | Como el local, pero con salón | Todo lo del local **+ gestión de mesas y reservas** |
| **Productora** | Organiza eventos (festivales, ferias, eventos corporativos) | Gestiona eventos, sus proveedores y publica licitaciones |

Una **productora puede crear comercios "hijos"** (sus proveedores) e invitarlos por email, lo que arma una red entre quien organiza el evento y quienes venden comida ahí.

---

## Las dos grandes patas del negocio

### 1) Operación gastronómica (locales y restaurantes)

Todo lo que necesita un comercio de comida para vender:

- **Carta digital** que el cliente abre desde el celular (vía QR), con categorías, productos, fotos y descripciones.
- **Pedidos online**: el cliente arma su carrito y pide. El comercio ve los pedidos en un tablero y los va moviendo por estados (creado → en preparación → listo → retirado).
- **Cobros con Mercado Pago**: integración para cobrar antes o después según prefiera el comercio. Cada negocio conecta su propia cuenta.
- **Promociones**: descuentos por tiempo limitado (porcentaje o monto fijo) sobre productos o categorías enteras, que se reflejan solos en la carta y en el precio final.
- **Control de stock / inventario**: gestión de productos y categorías, búsqueda, exportación a CSV, carga de imágenes.
- **Gestión de mesas (solo restaurantes)**: plano del salón editable, estados de mesa (libre, ocupada, reservada), sesiones de mesa y reservas.
- **Notificaciones** y seguimiento del pedido para el cliente.

### 2) Vertical "Productora" (eventos, proveedores y licitaciones)

Esta es la pata más nueva y diferenciadora:

- **Eventos**: la productora carga sus eventos (fecha, dirección, asistentes esperados). Preparado para sumar autocompletado de direcciones con Google Maps más adelante.
- **Proveedores**: vincula a los comercios gastronómicos que trabajan en cada evento.
- **Licitaciones (el corazón del vertical)**: la productora publica una "oportunidad" para un evento. Los proveedores pueden postularse. La productora revisa, acepta o rechaza postulaciones (con motivo), o las carga manualmente.
  - Las licitaciones tienen **fecha límite** y **cierre automático**: un proceso programado las cierra solas cuando vence el plazo.
  - Estados claros: borrador → publicada → cerrada.

---

## El sitio web público (lo más reciente)

Se está construyendo un **sitio web externo, orientado a SEO** (hecho en Astro), separado de la app de gestión. Su propósito de negocio:

- Funcionar como **marketplace público de licitaciones**: cualquiera puede explorar las oportunidades abiertas (con fecha, ubicación y plazo).
- Permitir que un **proveedor se postule sin necesidad de crear una cuenta** (postulación pública, solo deja sus datos de contacto y propuesta).
- Captar tráfico orgánico y derivar a las productoras hacia la app (`Soy productora` → registro).

El mensaje central del sitio es: *"Conectamos productoras de eventos con proveedores gastronómicos"*.

Esto cierra el círculo: la productora publica desde la app → la licitación aparece en el sitio público → un proveedor la encuentra y se postula → la productora gestiona esa postulación desde la app.

---

## Cómo se gana la confianza del negocio (acceso y permisos)

- Es una plataforma **multi-negocio (multi-tenant)**: muchos comercios distintos conviven aislados entre sí.
- Tiene **roles y equipos** (RBAC): cada negocio tiene un dueño y puede invitar staff con distintos permisos. No es "un solo dueño hace todo", sino equipos con roles.
- Login y registro con **Clerk** (manejo de cuentas/usuarios), y al entrar sin negocio se guía al usuario a crear el primero (onboarding).

---

## Estado actual y qué falta

**Funcionando hoy:**

- Operación gastronómica completa (carta, pedidos, cobros, stock, promociones, mesas/reservas).
- Vertical productora: eventos, proveedores, licitaciones con cierre automático y gestión de postulaciones.
- Multi-negocio con roles y equipos.
- Sitio público de licitaciones en construcción.

**Pendiente (próximos pasos identificados):**

- UI del lado del proveedor **dentro de la app** para postularse a licitaciones (hoy la postulación propia se completa por el sitio público o la carga manual la productora).
- Terminar de conectar el sitio SEO con los datos reales en vivo.
- Autocompletado de direcciones con Google Maps en eventos.
- **Selector de negocio**: hoy un usuario con varios negocios usa el primero por defecto; falta poder cambiar entre ellos.

---

## En una frase

> **Ventho** le da a cada comercio gastronómico las herramientas para vender (carta, pedidos, cobros, stock, mesas) y, al mismo tiempo, conecta a las **productoras de eventos** con **proveedores** a través de un **marketplace de licitaciones** con sitio público propio.
