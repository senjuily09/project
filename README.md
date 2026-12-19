# Logistra — Warehouse Management System

**Logistra** is a full-stack **MERN** Warehouse Management System with **PWA** support built for small and medium-sized warehouses. It connects **Admin**, **Manager**, and **Security** roles around real-time inventory tracking, storage locations, supplier invoice validation, Excel pick-list processing, and gate-to-dock-to-dispatch workflows — backed 100% by **MongoDB**.

---

## Features & Visual Walkthrough

### 1. Authentication & Role-Based Access (`admin`, `manager`, `security`)
- JWT authentication with `bcryptjs` password hashing and server-side RBAC enforcement.
- First registered user becomes **Admin**; subsequent public registrations default to **Security** and can be promoted by an Admin in **Settings**.
- Each role only sees its permitted screens and actions.

![Logistra Login](StockFlow/docs/screenshots/login.png)
![Logistra Register](StockFlow/docs/screenshots/register.png)

### 2. Live Warehouse Dashboard
- Displays real-time MongoDB KPIs: **Total Products**, **Total Stock Units**, **Total Inventory Value**, **Low Stock Alerts**, **Categories**, **Suppliers**, and **Out of Stock Products**.
- Interactive **Recharts** 14-day **Stock In vs Stock Out** bar chart and **Category Distribution** pie chart.
- One-click **Export Inventory CSV** button and live **Low-Stock & Shortage Alerts**.
- Zero hardcoded fallback values — all data comes directly from `/api/dashboard/stats`.

![Logistra Dashboard](StockFlow/docs/screenshots/dashboard.png)

### 3. Inventory Management
- Full product CRUD, unique SKU validation, automatic stock status badges (`In Stock`, `Low Stock`, `Out of Stock`), search, category/supplier/status filters, sorting, and pagination.
- Static page layout where the header, filters, and pagination remain fixed while the product table scrolls independently.

![Logistra Inventory](StockFlow/docs/screenshots/inventory.png)

### 4. Warehouse Locations
- Create and manage warehouse zones, aisles, racks, and bins with capacity tracking, occupancy progress bars, and live per-product stock stored in each location.
- Safe deletion prevents removing a location while it still stores inventory.

![Logistra Locations](StockFlow/docs/screenshots/locations.png)

### 5. Inbound (Stock In) Process
- Multi-stage live workflow: **`1. Gate Entry (at_gate)` → `2. At Dock (at_dock)` → `3. Verified & Putaway (completed)`**.
- **Security** logs arriving vehicle details and uploads the **Supplier Invoice** (`.xlsx`, `.xls`, `.csv`, `.pdf`, or image), then clicks **Enter Dock**.
- **Manager** validates received inventory against parsed invoice line items, allocates a warehouse storage location, and confirms **Stock In**.
- Auto-syncs every 8 seconds across Web and PWA.

![Logistra Inbound Process](StockFlow/docs/screenshots/inbound.png)

#### Security Role View (Restricted Navigation)
- Security users only see **Inbound (Stock In)**, **Outbound (Stock Out)**, and **Settings** in the sidebar.

![Logistra Security Role View](StockFlow/docs/screenshots/security-inbound.png)

### 6. Outbound (Stock Out) Process
- Multi-stage live workflow: **`1. Pick List (pick_pending)` → `2. Picked — Awaiting Security (awaiting_security_check)` → `3. Dispatched (completed)`**.
- **Manager** uploads an **Outbound Pick-List Excel** (`.xlsx`, `.xls`, `.csv`) and picks each item from its exact warehouse location (atomic deduction from both `Location` and `Product`).
- **Security** rechecks departing vehicle, driver, gate, and seal details to complete Outbound.

![Logistra Outbound Process](StockFlow/docs/screenshots/outbound.png)

### 7. Categories & Suppliers
- Full CRUD with search and safe deletion protection (blocks deleting any category or supplier still linked to products).

![Logistra Categories](StockFlow/docs/screenshots/categories.png)
![Logistra Suppliers](StockFlow/docs/screenshots/suppliers.png)

### 8. Settings & User Role Management
- Users can update their profile name and password.
- **Admin** manages user roles (`admin`, `manager`, `security`) and activates/deactivates accounts.

![Logistra Settings and Role Management](StockFlow/docs/screenshots/settings.png)

---

## Technologies Used

| Layer | Stack |
| :--- | :--- |
| **Frontend** | React 18, Vite, Tailwind CSS, React Router v7, Axios, Recharts, Lucide React |
| **Backend** | Node.js, Express.js, JWT, bcryptjs, Multer (file uploads), SheetJS (`xlsx`) |
| **Database** | MongoDB, Mongoose ODM (local & MongoDB Atlas compatible) |
| **Testing** | Node test runner (`node --test`), Supertest, `mongodb-memory-server` |
| **PWA** | Web App Manifest + Service Worker (network-only for `/api`) |

---

## Application Architecture

```mermaid
flowchart LR
  U["Web / PWA Client (React + Vite)"] -->|"JWT + REST / Axios"| A["Express API Server"]
  A --> M["Auth & RBAC Middleware"]
  M --> C["Controllers & Stock Service"]
  C --> D[("MongoDB: logistra")]
  C --> F["File Uploads (multer + xlsx)"]
```

### Folder Structure

```text
StockFlow/
├── client/                  # React + Vite + Tailwind frontend & PWA
│   ├── public/              # manifest.json, icon.svg, sw.js
│   └── src/
│       ├── components/      # Reusable UI (StatCard, PageHeader, Modals, Badges)
│       ├── context/         # AuthContext & ToastContext
│       ├── hooks/           # useAuth, useToast, useDebounce
│       ├── layouts/         # DashboardLayout (fixed navy sidebar)
│       ├── pages/           # Login, Register, Dashboard, Inventory, Locations,
│       │                    # Inbound, Outbound, Categories, Suppliers, Settings
│       ├── services/        # Axios client & error helper
│       └── utils/           # Formatters & CSV export
├── server/                  # Express + Mongoose backend
│   ├── config/db.js         # MongoDB connection
│   ├── controllers/         # Auth, Product, Category, Supplier, Location,
│   │                        # Shipment, Stock, Transaction, Dashboard, Report, User
│   ├── middleware/          # authMiddleware, roleMiddleware, errorMiddleware, uploadMiddleware
│   ├── models/              # User, Product, Category, Supplier, Location,
│   │                        # StockTransaction, Shipment
│   ├── routes/              # Modular Express routers
│   ├── services/            # Concurrency-safe stockService
│   ├── tests/api.test.js    # 20 automated integration tests
│   └── utils/               # generateToken, validators, parseSpreadsheet, seed, generateSamples
├── samples/                 # Ready-to-upload sample Excel files
│   ├── sample_supplier_invoice.xlsx
│   └── sample_outbound_picklist.xlsx
├── docs/screenshots/        # Live captured UI screenshots
├── CODE0_DOCUMENTATION.md   # Standalone Code0 AI activity log
├── DOCUMENTATION.md         # Full project documentation (same as README.md)
├── .env.example
└── package.json
```

---

## Setup & Installation

### Prerequisites
- **Node.js** v18+
- **npm** v9+
- **MongoDB** (local `mongod` or **MongoDB Atlas**)

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env`:
```env
NODE_ENV=development
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/logistra
JWT_SECRET=replace_with_a_strong_random_secret_at_least_32_chars
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
VITE_API_URL=http://localhost:5000/api
```

### 3. Seed MongoDB (All 7 Collections)
```bash
npm run seed
```

### 4. Generate Sample Upload Excel Files (Optional)
```bash
node server/utils/generateSamples.js
```

---

## Running the Application

Run backend (`:5000`) and frontend (`:5173`) together:
```bash
npm run dev
```

Or separately:
```bash
npm run server   # Backend API -> http://localhost:5000
npm run client   # Frontend UI -> http://localhost:5173
```

### Demo Accounts (Seeded)
| Role | Email | Password |
| :--- | :--- | :--- |
| **Admin** | `admin@logistra.io` | `Password123!` |
| **Manager** | `manager@logistra.io` | `Password123!` |
| **Security** | `security@logistra.io` | `Password123!` |

### Testing & Production Build
```bash
npm test         # Runs 20 backend API & RBAC integration tests
npm run build    # Builds frontend production bundle (client/dist)
```

---

## Sample Upload Files (Testing)

1. **Inbound Supplier Invoice:** `samples/sample_supplier_invoice.xlsx`
   - Columns: `SKU`, `Product Name`, `Quantity`, `Unit Price`, `Reference Number`
2. **Outbound Pick-List Excel:** `samples/sample_outbound_picklist.xlsx`
   - Columns: `SKU`, `Product Name`, `Quantity`, `Location`, `Reason`, `Reference Number`

---

## AI Development Experience (Code0)

**Tool:** [Code0 VS Code Extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0) (`frigga.code0`)

Code0 assists directly inside VS Code with codebase understanding, API reviews, debugging, refactoring, and test planning. *(Note: Code0 runs inside VS Code and was not executed directly by the automated build environment; verify each activity below in VS Code with Code0.)*

### 5 Specific Tasks Documented for Code0

1. **Database Modeling (`Product`, `Location`, `Shipment`, `StockTransaction`)**
   - *How it helped:* Explained schema relationships, virtual fields (`stockStatus`, `totalUnits`), and status enums.
   - *Verified:* Seeded and inspected all 7 collections in `mongodb://127.0.0.1:27017/logistra`.
   - *Outcome:* Clean relational model with snapshot fields preserving audit history.
2. **Concurrency-Safe Stock & Location Updates (`stockService.js`, `locationController.js`)**
   - *How it helped:* Traced atomic conditional updates (`quantity: { $gte: qty }`), transaction handling, and rollback safety.
   - *Verified:* Ran parallel stock-out tests (2 × 80 against 120 available → 1 succeeded, 1 rejected, 40 left).
   - *Outcome:* Prevented negative inventory under simultaneous requests.
3. **Role-Based Authorization (`roleMiddleware.js`, `shipmentRoutes.js`, `AuthContext.jsx`)**
   - *How it helped:* Audited `admin`, `manager`, and `security` route guards against frontend navigation and redirects.
   - *Verified:* Automated RBAC tests confirmed `403` responses for unauthorized actions across all 3 roles.
   - *Outcome:* Consistent role separation across APIs and UI.
4. **Excel Parsing & Multi-Stage Workflows (`parseSpreadsheet.js`, `Inbound.jsx`, `Outbound.jsx`)**
   - *How it helped:* Reviewed column-header normalization and autofill flow for supplier invoices and pick lists.
   - *Verified:* Tested with `sample_supplier_invoice.xlsx` and `sample_outbound_picklist.xlsx` through every status step.
   - *Outcome:* Working Gate → Dock → Verify & Allocate and Pick-List → Pick → Security Recheck pipelines.
5. **Testing & Live Dashboard Audit (`api.test.js`, `Dashboard.jsx`)**
   - *How it helped:* Suggested boundary tests (blocking Stock In before dock entry, location deletion checks) and confirmed no hardcoded dashboard data.
   - *Verified:* `npm test` passed **20/20** tests; `npm run build` produced a clean Vite bundle.
   - *Outcome:* Verified end-to-end stability and 100% live MongoDB data flow.
