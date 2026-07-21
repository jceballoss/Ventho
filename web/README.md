# Ventho — Sitio público de licitaciones

Sitio SEO-friendly en Astro (SSR) para mostrar licitaciones publicadas y captar postulaciones de proveedores.

## Requisitos

- Node.js 20+
- Deployment de Convex del proyecto principal (misma instancia que la app React)

## Variables de entorno

Copiá `.env.example` a `.env`:

```bash
cp .env.example .env
```

| Variable | Descripción |
|----------|-------------|
| `PUBLIC_CONVEX_URL` | URL del deployment Convex (ej. `https://happy-animal-123.convex.cloud`) |
| `PUBLIC_SITE_URL` | URL canónica del sitio (ej. `https://ventho.com`) |

## Desarrollo local

```bash
cd web
npm install
npm run dev
```

El sitio corre en `http://localhost:4321`.

## Build

```bash
npm run build
npm run preview
```

## Deploy en Vercel

1. Creá un proyecto en Vercel apuntando al repo.
2. Configurá **Root Directory** = `web`.
3. Agregá las variables `PUBLIC_CONVEX_URL` y `PUBLIC_SITE_URL`.
4. Deploy.

## Migración de slugs (one-time)

Si hay licitaciones publicadas antes de este feature:

```bash
npx convex run migrateLicitacionSlugs:run '{}'
```

## Convención de seguridad

Este sitio **solo** consume las funciones públicas de Convex:

- `licitaciones.listPublic`
- `licitaciones.getPublicBySlug`
- `licitaciones.applyPublic`

Nunca importar lógica autenticada del dashboard.
