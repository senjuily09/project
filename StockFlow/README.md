# StockFlow — Warehouse Management System

StockFlow is a full-stack MERN (MongoDB, Express.js, React, Node.js) Warehouse Management System designed for small and medium-sized warehouses to track inventory, manage categories and suppliers, execute concurrency-safe stock-in/stock-out operations, maintain an immutable transaction audit trail, and generate operational analytics.

---

## Architecture & Tech Stack

### Frontend (`/client`)
- **React 18** + **Vite**
- **Tailwind CSS** (Enterprise SaaS layout with dark navy sidebar & neutral cards)
- **React Router DOM v7** (Protected & role-based routes)
- **Axios** (Token injection & centralized error handling)
- **Recharts** (Stock In vs. Stock Out charts, Category Distribution, Valuation Analytics)
- **Lucide React**

### Backend (`/server`)
- **Node.js** + **Express.js**
- **MongoDB** + **Mongoose ODM** (Compatible with local MongoDB & MongoDB Atlas)
- **JWT (`jsonwebtoken`)** + **bcryptjs** password hashing
- **Role-Based Access Control** (`admin`, `staff`)

---

## Project Structure

```text
StockFlow/
├── client/                  # React + Vite frontend
│   ├── src/
│   │   ├── components/      # Reusable UI components, modals, forms, badges
│   │   ├── context/         # AuthContext and ToastContext
│   │   ├── hooks/           # useAuth, useToast, useDebounce
│   │   ├── layouts/         # DashboardLayout with responsive navy sidebar
│   │   ├── pages/           # All 17+ application pages
│   │   ├── services/        # Axios instance and error helpers
│   │   └── utils/           # Formatters and CSV export utility
│   └── vite.config.js       # Dev proxy for /api -> http://localhost:5000
├── server/                  # Express + Mongoose backend
│   ├── config/db.js         # MongoDB connection setup
│   ├── controllers/         # Route handlers per resource
│   ├── middleware/          # JWT auth, role authorization, error handling
│   ├── models/              # User, Product, Category, Supplier, StockTransaction
│   ├── routes/              # Modular Express routers
│   ├── services/            # Atomic & transaction-safe stockService
│   ├── tests/               # Integration tests (node:test + supertest + mongodb-memory-server)
│   ├── utils/               # Token generator, validators, demo seed script
│   ├── app.js               # Express app configuration
│   └── server.js            # HTTP server entrypoint
├── .env.example             # Environment variable template
├── .gitignore
└── package.json             # Root scripts to run client & server together
```

---

## Prerequisites

- **Node.js** v18+ (tested with v22.x)
- **npm** v9+
- **MongoDB** (local `mongod` instance or a **MongoDB Atlas** cluster URI)

---

## Setup & Installation

### 1. Install Dependencies

From the `StockFlow/` root directory:

```bash
npm run install:all
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` in the `StockFlow/` root directory (or `StockFlow/server/.env`):

```bash
cp .env.example .env
```

Update the variables in `.env`:

```env
NODE_ENV=development
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/stockflow
JWT_SECRET=replace_with_a_strong_random_secret_at_least_32_chars
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
VITE_API_URL=http://localhost:5000/api
```

> **MongoDB Transactions Note:** `server/services/stockService.js` executes stock-in and stock-out operations inside MongoDB multi-document transactions (`session.withTransaction`) when connected to a replica set or MongoDB Atlas. When running against a standalone local `mongod` (which does not support multi-document transactions), it automatically falls back to atomic conditional document updates (`findOneAndUpdate` with `quantity: { $gte: qty }`) and compensating rollback so stock levels remain concurrency-safe.

### 3. (Optional) Seed Sample Warehouse Data

To populate sample admin/staff users, categories, suppliers, products, and transactions:

```bash
npm run seed
```

Demo accounts created by `npm run seed`:
- **Admin:** `admin@stockflow.io` / `Password123!`
- **Warehouse Staff:** `staff@stockflow.io` / `Password123!`

> **Fresh Database Registration Rule:** If you start with an empty database without seeding, the **first user** registered via `/register` (`POST /api/auth/register`) automatically receives the `admin` role. Subsequent public registrations default to `staff` and can be promoted by an Admin in **Settings → User & Role Management**.

### 4. Run the Application

Run both backend (port `5000`) and frontend (port `5173`) concurrently from `StockFlow/`:

```bash
npm run dev
```

Or run separately:
```bash
npm run server   # Backend API on http://localhost:5000
npm run client   # Frontend UI on http://localhost:5173
```

---

## Running Automated Tests

The backend integration test suite uses `node --test`, `supertest`, and `mongodb-memory-server` to test authentication, role-based access control, CRUD validation, safe category/supplier deletion, stock-in/out calculations, insufficient-stock rejection, concurrent stock-out race conditions, dashboard metrics, and reports:

```bash
npm test
```

To build the production frontend bundle:

```bash
npm run build
```

---

## Role-Based Permissions

| Capability | Admin | Warehouse Staff |
| :--- | :---: | :---: |
| View Dashboard & Alerts | Yes | Yes |
| View Inventory, Categories, Suppliers | Yes | Yes |
| Create / Edit / Delete Products, Categories, Suppliers | Yes | No |
| Record Stock In & Stock Out | Yes | Yes |
| View Transaction History & Details | Yes | Yes |
| View Reports & Analytics + CSV Export | Yes | No |
| Manage Users & Roles (Settings) | Yes | No |

---

## Key API Endpoints

- **Auth:** `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `PUT /api/auth/profile`
- **Products:** `GET /api/products`, `GET /api/products/:id`, `POST /api/products`, `PUT /api/products/:id`, `DELETE /api/products/:id`
- **Categories:** `GET /api/categories`, `POST /api/categories`, `PUT /api/categories/:id`, `DELETE /api/categories/:id`
- **Suppliers:** `GET /api/suppliers`, `GET /api/suppliers/:id`, `POST /api/suppliers`, `PUT /api/suppliers/:id`, `DELETE /api/suppliers/:id`
- **Stock:** `POST /api/stock/in`, `POST /api/stock/out`
- **Transactions:** `GET /api/transactions`, `GET /api/transactions/:id`
- **Dashboard:** `GET /api/dashboard/stats`, `GET /api/dashboard/recent-transactions`, `GET /api/dashboard/low-stock`
- **Reports:** `GET /api/reports/inventory`, `GET /api/reports/stock-movement`, `GET /api/reports/category-summary`
- **Users:** `GET /api/users`, `PUT /api/users/:id`
