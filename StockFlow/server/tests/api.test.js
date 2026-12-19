const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_key_for_logistra_integration_suite';

const app = require('../app');

let mongoServer;
let adminToken;
let staffToken;
let staffUserId;
let adminUserId;
let categoryId;
let unusedCategoryId;
let supplierId;
let productId;
let transactionId;

before(async () => {
  mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();
  await mongoose.connect(uri);
});

after(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

describe('Logistra WMS Full-Stack API Integration Tests', () => {
  describe('1. Authentication & Role-Based Authorization', () => {
    it('registers the first user as admin', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Warehouse Admin',
          email: 'admin@logistra.test',
          password: 'Password123!',
        });

      assert.equal(res.status, 201);
      assert.equal(res.body.success, true);
      assert.equal(res.body.user.role, 'admin');
      assert.ok(res.body.token);
      adminToken = res.body.token;
      adminUserId = res.body.user._id;
    });

    it('registers subsequent public users as security', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Warehouse Security',
          email: 'staff@logistra.test',
          password: 'Password123!',
          role: 'admin', // Should be ignored to prevent privilege escalation
        });

      assert.equal(res.status, 201);
      assert.equal(res.body.user.role, 'security');
      staffToken = res.body.token;
      staffUserId = res.body.user._id;
    });

    it('rejects duplicate email registration with 409', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Duplicate User',
          email: 'admin@logistra.test',
          password: 'Password123!',
        });

      assert.equal(res.status, 409);
      assert.equal(res.body.success, false);
    });

    it('authenticates valid credentials and rejects invalid password', async () => {
      const good = await request(app)
        .post('/api/auth/login')
        .send({ email: 'admin@logistra.test', password: 'Password123!' });
      assert.equal(good.status, 200);
      assert.ok(good.body.token);

      const bad = await request(app)
        .post('/api/auth/login')
        .send({ email: 'admin@logistra.test', password: 'WrongPassword' });
      assert.equal(bad.status, 401);
    });

    it('protects private routes and returns current user on /api/auth/me', async () => {
      const unauth = await request(app).get('/api/auth/me');
      assert.equal(unauth.status, 401);

      const me = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${staffToken}`);
      assert.equal(me.status, 200);
      assert.equal(me.body.user.email, 'staff@logistra.test');
    });
  });

  describe('2. Categories & Suppliers CRUD + Safe Relationships', () => {
    it('forbids security from creating categories, allows admin and manager', async () => {
      const forbidden = await request(app)
        .post('/api/categories')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ name: 'Packaging' });
      assert.equal(forbidden.status, 403);

      const created = await request(app)
        .post('/api/categories')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Electronics', description: 'Scanners and terminals' });
      assert.equal(created.status, 201);
      categoryId = created.body.data._id;

      const created2 = await request(app)
        .post('/api/categories')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Temporary Category', description: 'To be deleted' });
      assert.equal(created2.status, 201);
      unusedCategoryId = created2.body.data._id;
    });

    it('deletes unused category and rejects duplicate category names', async () => {
      const dup = await request(app)
        .post('/api/categories')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'electronics' });
      assert.equal(dup.status, 409);

      const del = await request(app)
        .delete(`/api/categories/${unusedCategoryId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      assert.equal(del.status, 200);
    });

    it('creates and fetches suppliers', async () => {
      const res = await request(app)
        .post('/api/suppliers')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          supplierName: 'Elena Rostova',
          companyName: 'NovaTech Distributors',
          email: 'sales@novatech.test',
          phone: '+1 555 010 9988',
          address: '100 Tech Way',
          contactPerson: 'Elena Rostova',
        });

      assert.equal(res.status, 201);
      supplierId = res.body.data._id;

      const list = await request(app)
        .get('/api/suppliers?search=NovaTech')
        .set('Authorization', `Bearer ${staffToken}`);
      assert.equal(list.status, 200);
      assert.equal(list.body.data.length, 1);
    });
  });

  describe('3. Product CRUD, Validation & Relationship Integrity', () => {
    it('validates negative quantities/prices and duplicate SKUs', async () => {
      const negQty = await request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Barcode Scanner',
          sku: 'SCN-001',
          categoryId,
          supplierId,
          quantity: -5,
          minStockLevel: 10,
          purchasePrice: 50,
          sellingPrice: 90,
        });
      assert.equal(negQty.status, 400);

      const created = await request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Barcode Scanner',
          sku: 'scn-001',
          description: 'Handheld 2D scanner',
          categoryId,
          supplierId,
          unit: 'pcs',
          quantity: 100,
          minStockLevel: 25,
          purchasePrice: 50,
          sellingPrice: 95,
          location: 'Aisle 1 - Bin A',
        });

      assert.equal(created.status, 201);
      assert.equal(created.body.data.sku, 'SCN-001');
      assert.equal(created.body.data.stockStatus, 'In Stock');
      productId = created.body.data._id;

      const dupSku = await request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Another Scanner',
          sku: 'SCN-001',
          categoryId,
          supplierId,
          quantity: 10,
          minStockLevel: 5,
          purchasePrice: 20,
          sellingPrice: 40,
        });
      assert.equal(dupSku.status, 409);
    });

    it('prevents deleting a category or supplier that still has products', async () => {
      const catDel = await request(app)
        .delete(`/api/categories/${categoryId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      assert.equal(catDel.status, 409);

      const supDel = await request(app)
        .delete(`/api/suppliers/${supplierId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      assert.equal(supDel.status, 409);
    });
  });

  describe('4. Stock-In, Stock-Out, Insufficient Stock & Concurrency Protection', () => {
    it('processes stock-in and records accurate previous/updated quantities', async () => {
      const res = await request(app)
        .post('/api/stock/in')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          productId,
          quantity: 50,
          supplierId,
          referenceNumber: 'PO-1001',
          notes: 'Dock 2 delivery',
        });

      assert.equal(res.status, 201);
      assert.equal(res.body.data.product.quantity, 150);
      assert.equal(res.body.data.transaction.previousQuantity, 100);
      assert.equal(res.body.data.transaction.updatedQuantity, 150);
      assert.equal(res.body.data.transaction.transactionType, 'stock_in');
    });

    it('processes valid stock-out and records audit transaction', async () => {
      const res = await request(app)
        .post('/api/stock/out')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          productId,
          quantity: 30,
          reason: 'Order Fulfillment',
          referenceNumber: 'ORD-2001',
        });

      assert.equal(res.status, 201);
      assert.equal(res.body.data.product.quantity, 120);
      assert.equal(res.body.data.transaction.previousQuantity, 150);
      assert.equal(res.body.data.transaction.updatedQuantity, 120);
      transactionId = res.body.data.transaction._id;
    });

    it('rejects stock-out exceeding available stock without altering quantity', async () => {
      const res = await request(app)
        .post('/api/stock/out')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          productId,
          quantity: 121,
          reason: 'Oversized order',
        });

      assert.equal(res.status, 400);
      assert.match(res.body.message, /Insufficient stock/i);

      const prod = await request(app)
        .get(`/api/products/${productId}`)
        .set('Authorization', `Bearer ${staffToken}`);
      assert.equal(prod.body.data.quantity, 120);
    });

    it('prevents negative inventory under concurrent stock-out requests', async () => {
      // Available is 120; two parallel requests for 80 each (total 160)
      const [r1, r2] = await Promise.all([
        request(app)
          .post('/api/stock/out')
          .set('Authorization', `Bearer ${staffToken}`)
          .send({ productId, quantity: 80, reason: 'Concurrent Dispatch A' }),
        request(app)
          .post('/api/stock/out')
          .set('Authorization', `Bearer ${staffToken}`)
          .send({ productId, quantity: 80, reason: 'Concurrent Dispatch B' }),
      ]);

      const statuses = [r1.status, r2.status].sort();
      assert.deepEqual(statuses, [201, 400]);

      const prod = await request(app)
        .get(`/api/products/${productId}`)
        .set('Authorization', `Bearer ${staffToken}`);
      assert.equal(prod.body.data.quantity, 40);
    });
  });

  describe('5. Dashboard, Reports, Transactions & Users', () => {
    it('calculates real dashboard KPIs and low-stock/recent transactions', async () => {
      const stats = await request(app)
        .get('/api/dashboard/stats')
        .set('Authorization', `Bearer ${staffToken}`);
      assert.equal(stats.status, 200);
      assert.equal(stats.body.data.kpis.totalProducts, 1);
      assert.equal(stats.body.data.kpis.totalStockUnits, 40);
      assert.equal(stats.body.data.kpis.totalInventoryValue, 2000); // 40 * $50

      const recent = await request(app)
        .get('/api/dashboard/recent-transactions')
        .set('Authorization', `Bearer ${staffToken}`);
      assert.equal(recent.status, 200);
      assert.equal(recent.body.data.length, 3);
    });

    it('restricts reports and user management to admin', async () => {
      const staffReport = await request(app)
        .get('/api/reports/inventory')
        .set('Authorization', `Bearer ${staffToken}`);
      assert.equal(staffReport.status, 403);

      const adminReport = await request(app)
        .get('/api/reports/inventory')
        .set('Authorization', `Bearer ${adminToken}`);
      assert.equal(adminReport.status, 200);
      assert.equal(adminReport.body.data.summary.totalQuantity, 40);
      assert.equal(adminReport.body.data.summary.totalPurchaseValue, 2000);

      const movReport = await request(app)
        .get('/api/reports/stock-movement')
        .set('Authorization', `Bearer ${adminToken}`);
      assert.equal(movReport.status, 200);
      assert.equal(movReport.body.data.summary.stockInUnits, 50);
      assert.equal(movReport.body.data.summary.stockOutUnits, 110); // 30 + 80

      const catSummary = await request(app)
        .get('/api/reports/category-summary')
        .set('Authorization', `Bearer ${adminToken}`);
      assert.equal(catSummary.status, 200);
      assert.equal(catSummary.body.data[0].categoryName, 'Electronics');
    });

    it('allows admin to manage user roles (admin/manager/security) and prevents self-downgrade', async () => {
      const selfDowngrade = await request(app)
        .put(`/api/users/${adminUserId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ role: 'security' });
      assert.equal(selfDowngrade.status, 400);

      const promoteManager = await request(app)
        .put(`/api/users/${staffUserId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ role: 'manager' });
      assert.equal(promoteManager.status, 200);
      assert.equal(promoteManager.body.data.role, 'manager');

      const managerCannotDeleteProduct = await request(app)
        .delete(`/api/products/${productId}`)
        .set('Authorization', `Bearer ${staffToken}`);
      assert.equal(managerCannotDeleteProduct.status, 403);

      const managerCanViewReport = await request(app)
        .get('/api/reports/inventory')
        .set('Authorization', `Bearer ${staffToken}`);
      assert.equal(managerCanViewReport.status, 200);

      const managerCannotListUsers = await request(app)
        .get('/api/users')
        .set('Authorization', `Bearer ${staffToken}`);
      assert.equal(managerCannotListUsers.status, 403);

      const promoteAdmin = await request(app)
        .put(`/api/users/${staffUserId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ role: 'admin' });
      assert.equal(promoteAdmin.status, 200);
      assert.equal(promoteAdmin.body.data.role, 'admin');
    });

    it('preserves transaction audit records when product is deleted', async () => {
      const del = await request(app)
        .delete(`/api/products/${productId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      assert.equal(del.status, 200);

      const tx = await request(app)
        .get(`/api/transactions/${transactionId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      assert.equal(tx.status, 200);
      assert.equal(tx.body.data.productName, 'Barcode Scanner');
      assert.equal(tx.body.data.productSku, 'SCN-001');
    });
  });

  describe('6. Inbound & Outbound Two-Step Handoff Workflow', () => {
    let secToken;
    let mgrToken;
    let handoffProductId;
    let inboundId;
    let outboundId;

    before(async () => {
      const secRes = await request(app).post('/api/auth/register').send({
        name: 'Gate Security',
        email: 'gate.security@logistra.test',
        password: 'Password123!',
      });
      secToken = secRes.body.token;

      const mgrRes = await request(app).post('/api/auth/register').send({
        name: 'Floor Manager',
        email: 'floor.manager@logistra.test',
        password: 'Password123!',
      });
      mgrToken = mgrRes.body.token;

      await request(app)
        .put(`/api/users/${mgrRes.body.user._id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ role: 'manager' });

      const prodRes = await request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${mgrToken}`)
        .send({
          name: 'Pallet Wrap Film',
          sku: 'PKG-WRP-001',
          categoryId,
          supplierId,
          unit: 'roll',
          quantity: 10,
          minStockLevel: 5,
          purchasePrice: 12,
          sellingPrice: 22,
        });
      assert.equal(prodRes.status, 201);
      handoffProductId = prodRes.body.data._id;
    });

    it('enforces Inbound flow: Security logs vehicle -> Enters Dock -> Manager verifies & allocates location', async () => {
      // Create a warehouse storage location
      const locRes = await request(app)
        .post('/api/locations')
        .set('Authorization', `Bearer ${mgrToken}`)
        .send({ code: 'Z-01-R1-B1', name: 'Test Rack', zone: 'Z', capacity: 200 });
      assert.equal(locRes.status, 201);
      const testLocationId = locRes.body.data._id;

      // Manager cannot log arriving vehicle
      const mgrVehicleAttempt = await request(app)
        .post('/api/shipments/inbound/vehicle')
        .set('Authorization', `Bearer ${mgrToken}`)
        .send({ vehicleNumber: 'KA-01-XX-0001', driverName: 'Test' });
      assert.equal(mgrVehicleAttempt.status, 403);

      // Security logs arriving vehicle -> status: at_gate
      const vehicleRes = await request(app)
        .post('/api/shipments/inbound/vehicle')
        .set('Authorization', `Bearer ${secToken}`)
        .send({
          vehicleNumber: 'KA-01-AB-1234',
          driverName: 'Ravi Kumar',
          driverPhone: '9876543210',
          gateNumber: 'Gate 1',
          referenceNumber: 'PO-9001',
        });
      assert.equal(vehicleRes.status, 201);
      assert.equal(vehicleRes.body.data.status, 'at_gate');
      inboundId = vehicleRes.body.data._id;

      // Manager cannot Stock In before vehicle enters dock
      const earlyStockIn = await request(app)
        .post(`/api/shipments/inbound/${inboundId}/stock-in`)
        .set('Authorization', `Bearer ${mgrToken}`)
        .send({ productId: handoffProductId, quantity: 25, locationId: testLocationId });
      assert.equal(earlyStockIn.status, 400);

      // Security moves vehicle into dock -> status: at_dock
      const dockRes = await request(app)
        .post(`/api/shipments/inbound/${inboundId}/dock`)
        .set('Authorization', `Bearer ${secToken}`)
        .send({ dockNumber: 'Dock 2' });
      assert.equal(dockRes.status, 200);
      assert.equal(dockRes.body.data.status, 'at_dock');
      assert.equal(dockRes.body.data.dockNumber, 'Dock 2');

      // Security cannot perform Stock In
      const secStockInAttempt = await request(app)
        .post(`/api/shipments/inbound/${inboundId}/stock-in`)
        .set('Authorization', `Bearer ${secToken}`)
        .send({ productId: handoffProductId, quantity: 25, locationId: testLocationId });
      assert.equal(secStockInAttempt.status, 403);

      // Manager verifies & completes Stock In with location allocation
      const stockInRes = await request(app)
        .post(`/api/shipments/inbound/${inboundId}/stock-in`)
        .set('Authorization', `Bearer ${mgrToken}`)
        .send({
          productId: handoffProductId,
          quantity: 25,
          supplierId,
          purchasePrice: 12,
          locationId: testLocationId,
          invoiceValidated: true,
        });
      assert.equal(stockInRes.status, 200);
      assert.equal(stockInRes.body.data.status, 'completed');
      assert.equal(stockInRes.body.data.locationCode, 'Z-01-R1-B1');
      assert.equal(stockInRes.body.data.productId.quantity, 35); // 10 + 25
    });

    it('enforces Outbound flow: Manager reviews Stock Out -> Security checks vehicle & completes', async () => {
      // Security cannot initiate Stock Out
      const secStockOutAttempt = await request(app)
        .post('/api/shipments/outbound/stock-out')
        .set('Authorization', `Bearer ${secToken}`)
        .send({ productId: handoffProductId, quantity: 5, reason: 'Unauthorized' });
      assert.equal(secStockOutAttempt.status, 403);

      // Manager reviews Stock Out
      const stockOutRes = await request(app)
        .post('/api/shipments/outbound/stock-out')
        .set('Authorization', `Bearer ${mgrToken}`)
        .send({
          productId: handoffProductId,
          quantity: 15,
          reason: 'Customer Dispatch',
          referenceNumber: 'ORD-7001',
        });
      assert.equal(stockOutRes.status, 201);
      assert.equal(stockOutRes.body.data.status, 'awaiting_security_check');
      assert.equal(stockOutRes.body.data.productId.quantity, 20); // 35 - 15
      outboundId = stockOutRes.body.data._id;

      // Manager cannot complete Security vehicle check
      const mgrCheckAttempt = await request(app)
        .post(`/api/shipments/outbound/${outboundId}/complete`)
        .set('Authorization', `Bearer ${mgrToken}`)
        .send({ vehicleNumber: 'KA-01-XY-9999', driverName: 'Fake' });
      assert.equal(mgrCheckAttempt.status, 403);

      // Security checks vehicle & completes Outbound
      const completeRes = await request(app)
        .post(`/api/shipments/outbound/${outboundId}/complete`)
        .set('Authorization', `Bearer ${secToken}`)
        .send({
          vehicleNumber: 'KA-01-XY-9988',
          driverName: 'Suresh Nair',
          gateNumber: 'Gate 2',
          securityNotes: 'Seal verified OK',
        });
      assert.equal(completeRes.status, 200);
      assert.equal(completeRes.body.data.status, 'completed');
      assert.equal(completeRes.body.data.vehicleNumber, 'KA-01-XY-9988');
    });
  });
});
