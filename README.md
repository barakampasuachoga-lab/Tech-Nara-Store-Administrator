# Tech-Nara — Electronics & Technology E-Commerce Platform

**Slogan:** *Technology Made Accessible.*  
**Primary Currency:** KES

## Architecture Overview
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Axios, React Hook Form + Zod, TanStack Query, Recharts, Lucide React.
- **Backend (`server.ts` + `server/`):** Express REST API (`/api/v1/*`) with `better-sqlite3` relational schema, atomic stock-reserving checkout transactions, Safaricom Daraja M-Pesa STK Push & callback verification, `scrypt` password hashing, HMAC JWT access tokens + rotating HttpOnly refresh cookies, RBAC enforcement (`requireAuth`, `requireAdmin`), rate limiting, and audit logs.

## Running Locally
1. Install dependencies: `npm install`
2. Configure `.env` from `.env.example` (optional Daraja M-Pesa sandbox keys & `ADMIN_INITIAL_PASSWORD`)
3. Start development server: `npm run dev` (port `3000`)
4. Build production bundle: `npm run build`
5. Start production server: `npm run start`

## Initial Admin Setup
Visit `/admin/login`. If `ADMIN_INITIAL_PASSWORD` is not configured in environment variables, the first-run setup form allows claiming the initial administrator account securely and locks once created.
