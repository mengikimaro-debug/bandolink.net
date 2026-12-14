const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const { isAuthorized, isLoopback } = require('./admin-auth');
const { sessionTimeout, startRadiusServers } = require('./radius');
const { plans } = require('./plans');
const { PaymentStore } = require('./payment-store');
const { PaymentError, createPaymentService, createSelcomGateway } = require('./payments');
const { identifyMikrotik, inspectRouterOsCertificate } = require('./routeros-api');

const sessions = new Map();
let voucherSequence = 1000;
const vouchers = new Map();
const leads = [];

function parseRadiusClients(value) {
  const parsed = JSON.parse(value);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('BANDOLINK_RADIUS_CLIENTS must be a JSON object of client IPs and secrets.');
  }
  const clients = new Map();
  for (const [address, secret] of Object.entries(parsed)) {
    if (net.isIP(address) !== 4 || typeof secret !== 'string' || secret.length < 16) {
      throw new Error('Each RADIUS client needs an IPv4 address and a secret of at least 16 characters.');
    }
    clients.set(address, secret);
  }
  return clients;
}

function isValidVoucherCode(value) {
  return typeof value === 'string' && /^[A-Z0-9][A-Z0-9-]{2,22}[A-Z0-9]$/.test(value);
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let body = '';
    request.on('data', (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) request.destroy();
    });
    request.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
  });
}

function sendJson(response, status, value) {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store'
  });
  response.end(JSON.stringify(value));
}

function isSameOrigin(request) {
  if (typeof request.headers.origin !== 'string' || typeof request.headers.host !== 'string') {
    return false;
  }
  try {
    const origin = new URL(request.headers.origin);
    return ['http:', 'https:'].includes(origin.protocol) && origin.host === request.headers.host;
  } catch {
    return false;
  }
}

function createServer({
  adminPassword = process.env.BANDOLINK_ADMIN_PASSWORD,
  radiusClientAddresses = [],
  voucherStore = vouchers,
  paymentService = null,
  routerOsConnect
} = {}) {
  return http.createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');

    if (url.pathname === '/admin'
      || url.pathname === '/admin/onboarding'
      || url.pathname === '/onboarding.html'
      || url.pathname.startsWith('/api/admin/')) {
      if (!adminPassword) {
        return sendJson(response, 503, {
          message: 'Set BANDOLINK_ADMIN_PASSWORD before opening the admin dashboard.'
        });
      }
      if (!isLoopback(request.socket.remoteAddress)) {
        return sendJson(response, 403, { message: 'Admin access is limited to this computer.' });
      }
      if (!isAuthorized(request.headers.authorization, adminPassword)) {
        response.writeHead(401, {
          'www-authenticate': 'Basic realm="BandoLink Admin", charset="UTF-8"',
          'content-type': 'text/plain; charset=utf-8'
        });
        response.end('Admin sign-in required.');
        return;
      }
    }

    if (request.method === 'GET' && url.pathname === '/api/plans') {
      return sendJson(response, 200, plans.map((plan) => ({
        ...plan,
        priceTzs: paymentService?.getPrice(plan.id) ?? plan.priceTzs,
        purchaseEnabled: Boolean(paymentService?.isConfigured && paymentService.getPrice(plan.id))
      })));
    }

    if (request.method === 'POST' && url.pathname === '/api/payment/orders') {
      if (!paymentService) {
        return sendJson(response, 503, { success: false, message: 'Malipo ya simu hayajasanidiwa bado.' });
      }
      try {
        const body = await readJson(request);
        const order = await paymentService.createOrder({
          planId: body.planId,
          phone: body.phone
        });
        return sendJson(response, 202, { success: true, order });
      } catch (error) {
        if (error instanceof PaymentError) {
          return sendJson(response, error.statusCode, {
            success: false,
            message: error.message,
            orderId: error.orderId
          });
        }
        console.error('Could not create payment order:', error);
        return sendJson(response, 502, {
          success: false,
          message: 'Ombi la malipo halijakamilika. Hakikisha haujalipa mara mbili; subiri au wasiliana na msimamizi.'
        });
      }
    }

    if (request.method === 'POST' && url.pathname === '/api/portal/login') {
      try {
        const body = await readJson(request);
        const voucherCode = String(body.voucher || '').trim().toUpperCase();
        const voucher = voucherStore.get(voucherCode);
        const routerLoginUrl = paymentService?.getSetupStatus().routerConfigured
          ? paymentService.getRouterLoginUrl()
          : null;
        if (!isValidVoucherCode(voucherCode) || !voucher || voucher.status !== 'Active') {
          return sendJson(response, 401, { success: false, message: 'Voucher si sahihi au tayari imetumika.' });
        }
        if (!routerLoginUrl) {
          return sendJson(response, 503, { success: false, message: 'Msimamizi hajasanidi anwani ya captive login ya router.' });
        }
        return sendJson(response, 200, { success: true, routerLoginUrl, voucher: voucherCode });
      } catch {
        return sendJson(response, 400, { success: false, message: 'Ombi si sahihi.' });
      }
    }

    if (request.method === 'GET' && url.pathname.startsWith('/api/payment/orders/')) {
      if (!paymentService) {
        return sendJson(response, 503, { success: false, message: 'Malipo ya simu hayajasanidiwa bado.' });
      }
      const orderId = url.pathname.slice('/api/payment/orders/'.length);
      if (!/^BL[A-F0-9]{18}$/.test(orderId)) {
        return sendJson(response, 404, { success: false, message: 'Ombi la malipo halijapatikana.' });
      }
      const order = paymentService.getStatus(orderId);
      return order
        ? sendJson(response, 200, { success: true, order })
        : sendJson(response, 404, { success: false, message: 'Ombi la malipo halijapatikana.' });
    }

    if (url.pathname.startsWith('/api/payments/selcom/')) {
      if (!paymentService) {
        return sendJson(response, 503, { success: false, message: 'Selcom haijasanidiwa.' });
      }
      if (!paymentService.isAuthorizedCallback(request.headers.authorization)) {
        return sendJson(response, 401, { success: false, message: 'Callback authentication failed.' });
      }
      if (request.method !== 'POST') return sendJson(response, 405, { message: 'Method not allowed' });
      try {
        const body = await readJson(request);
        const callbackPath = url.pathname.slice('/api/payments/selcom/'.length);
        const handlers = {
          lookup: paymentService.lookup,
          validation: paymentService.validate,
          notification: paymentService.notify
        };
        const handler = handlers[callbackPath];
        if (!handler) return sendJson(response, 404, { message: 'Unknown Selcom callback.' });
        return sendJson(response, 200, handler(body));
      } catch (error) {
        console.error('Selcom callback failed:', error);
        return sendJson(response, 400, { resultcode: '400', result: 'FAILED', message: 'Invalid callback request.' });
      }
    }

    if (request.method === 'GET' && url.pathname === '/api/status') {
      const sessionId = url.searchParams.get('session');
      const session = sessionId ? sessions.get(sessionId) : null;
      return sendJson(response, 200, {
        connected: Boolean(session),
        session: session || null
      });
    }

    if (request.method === 'GET' && url.pathname === '/api/admin/overview') {
      const devices = radiusClientAddresses.map((address) => ({
        name: 'RADIUS client',
        location: address,
        status: 'Configured',
        users: 0
      }));
      return sendJson(response, 200, {
        connectedUsers: sessions.size,
        activeVouchers: Array.from(voucherStore.values()).filter((voucher) => voucher.status === 'Active').length,
        traffic: 'Not tracked',
        uptime: 'Not measured',
        devices,
        vouchers: Array.from(voucherStore.values())
      });
    }

    if (request.method === 'GET' && url.pathname === '/api/admin/reports') {
      if (!paymentService) {
        return sendJson(response, 503, { message: 'Payment reporting is not configured.' });
      }
      try {
        return sendJson(response, 200, paymentService.getSalesReport());
      } catch (error) {
        console.error('Could not generate sales report:', error);
        return sendJson(response, 500, { message: 'Sales report could not be generated.' });
      }
    }

    if (request.method === 'GET' && url.pathname === '/api/admin/prices') {
      return sendJson(response, 200, {
        prices: paymentService?.getPrices() || {},
        paymentsConfigured: Boolean(paymentService?.isConfigured),
        setup: paymentService?.getSetupStatus() || {
          gatewayConfigured: false,
          callbackConfigured: false,
          routerConfigured: false
        }
      });
    }

    if (request.method === 'POST'
      && ['/api/admin/devices/certificate', '/api/admin/devices/identify'].includes(url.pathname)) {
      if (!isSameOrigin(request)) {
        return sendJson(response, 403, { success: false, message: 'Ombi la admin lazima litoke kwenye tovuti hii.' });
      }
      try {
        const body = await readJson(request);
        const options = routerOsConnect ? { connect: routerOsConnect } : {};
        if (url.pathname === '/api/admin/devices/certificate') {
          const result = await inspectRouterOsCertificate({
            address: body.address,
            ...options
          });
          return sendJson(response, 200, { success: true, ...result });
        }
        const device = await identifyMikrotik({
          address: body.address,
          username: body.username,
          password: body.password,
          expectedSerial: body.expectedSerial,
          fingerprint: body.fingerprint,
          ...options
        });
        return sendJson(response, 200, { success: true, device });
      } catch (error) {
        return sendJson(response, 400, { success: false, message: error.message });
      }
    }

    if (request.method === 'POST' && url.pathname === '/api/admin/prices') {
      if (!paymentService) {
        return sendJson(response, 503, { success: false, message: 'Payment storage is not configured.' });
      }
      try {
        const body = await readJson(request);
        const prices = body.prices;
        if (!prices || typeof prices !== 'object' || Array.isArray(prices)
          || Object.keys(prices).length !== plans.length
          || plans.some((plan) => !Number.isSafeInteger(prices[plan.id]) || prices[plan.id] <= 0)) {
          return sendJson(response, 400, {
            success: false,
            message: 'Weka bei chanya ya TZS kwa kila kifurushi.'
          });
        }
        paymentService.setPrices(prices);
        return sendJson(response, 200, { success: true, prices: paymentService.getPrices() });
      } catch (error) {
        console.error('Could not save package prices:', error);
        return sendJson(response, 500, { success: false, message: 'Bei hazijahifadhiwa.' });
      }
    }

    if (request.method === 'POST' && url.pathname === '/api/admin/vouchers') {
      try {
        const body = await readJson(request);
        const code = String(body.code || '').trim().toUpperCase();
        if (!isValidVoucherCode(code)) {
          return sendJson(response, 400, { success: false, message: 'Use 4-24 letters, numbers or internal hyphens for the voucher code.' });
        }
        if (voucherStore.has(code)) return sendJson(response, 409, { success: false, message: 'That voucher code already exists.' });
        const selectedPlan = plans.find((plan) => plan.id === body.plan);
        if (!selectedPlan) return sendJson(response, 400, { success: false, message: 'Choose a valid package duration.' });
        const voucher = {
          code,
          planId: selectedPlan.id,
          plan: selectedPlan.name,
          status: 'Active',
          expires: 'On first login'
        };
        voucherStore.set(code, voucher);
        return sendJson(response, 201, { success: true, voucher });
      } catch {
        return sendJson(response, 400, { success: false, message: 'Invalid request.' });
      }
    }

    if (request.method === 'POST' && url.pathname === '/api/leads') {
      try {
        const body = await readJson(request);
        const name = String(body.name || '').trim();
        const business = String(body.business || '').trim();
        const email = String(body.email || '').trim();
        if (!name || !business || !email) {
          return sendJson(response, 400, { success: false, message: 'Fill in all fields.' });
        }
        leads.push({ name, business, email, createdAt: new Date().toISOString() });
        return sendJson(response, 201, { success: true, message: 'Your demo request has been sent.' });
      } catch {
        return sendJson(response, 400, { success: false, message: 'Invalid request.' });
      }
    }

    if (request.method === 'POST' && url.pathname === '/api/login') {
      try {
        const body = await readJson(request);
        const voucher = String(body.voucher || '').trim().toUpperCase();
        if (!voucher) return sendJson(response, 400, { success: false, message: 'Weka namba ya voucher.' });

        if (!isValidVoucherCode(voucher)) {
          return sendJson(response, 401, { success: false, message: 'Voucher si sahihi au tayari imetumika.' });
        }
        const issuedVoucher = voucherStore.get(voucher);
        if (!issuedVoucher || issuedVoucher.status !== 'Active') {
          return sendJson(response, 401, { success: false, message: 'Voucher si sahihi au tayari imetumika.' });
        }
        const selectedPlan = plans.find((plan) => plan.id === issuedVoucher.planId);
        if (!selectedPlan) return sendJson(response, 400, { success: false, message: 'Kifurushi cha voucher hakipo.' });
        const sessionId = `HW-${++voucherSequence}`;
        const session = {
          id: sessionId,
          voucher,
          plan: selectedPlan,
          connectedAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + sessionTimeout(selectedPlan.duration) * 1000).toISOString()
        };
        issuedVoucher.status = 'Used';
        issuedVoucher.expires = session.expiresAt;
        sessions.set(sessionId, session);
        return sendJson(response, 200, { success: true, session });
      } catch {
        return sendJson(response, 400, { success: false, message: 'Ombi si sahihi.' });
      }
    }

    if (request.method === 'POST' && url.pathname === '/api/logout') {
      try {
        const body = await readJson(request);
        if (body.session) sessions.delete(body.session);
        return sendJson(response, 200, { success: true });
      } catch {
        return sendJson(response, 400, { success: false, message: 'Ombi si sahihi.' });
      }
    }

    if (request.method === 'GET') {
      let filePath = path.join(__dirname,
        url.pathname === '/' ? 'index.html'
          : url.pathname === '/portal' ? 'portal.html'
            : url.pathname === '/admin' ? 'admin.html'
              : url.pathname === '/admin/onboarding' ? 'onboarding.html'
            : url.pathname.slice(1));
      if (!filePath.startsWith(__dirname)) return sendJson(response, 403, { message: 'Forbidden' });
      fs.readFile(filePath, (error, content) => {
        if (error) return sendJson(response, 404, { message: 'Not found' });
        const types = {
          '.html': 'text/html',
          '.css': 'text/css',
          '.js': 'text/javascript',
          '.webp': 'image/webp',
          '.jpg': 'image/jpeg',
          '.jpeg': 'image/jpeg',
          '.png': 'image/png',
          '.svg': 'image/svg+xml'
        };
        response.writeHead(200, { 'content-type': types[path.extname(filePath)] || 'application/octet-stream' });
        response.end(content);
      });
      return;
    }

    sendJson(response, 405, { message: 'Method not allowed' });
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.BANDOLINK_HTTP_HOST || '127.0.0.1';
  const databasePath = path.resolve(process.env.BANDOLINK_DATA_PATH || path.join(__dirname, 'data', 'bandolink.sqlite'));
  fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  const defaultPrices = Object.fromEntries(plans.map(({ id, priceTzs }) => [id, priceTzs]));
  const paymentStore = new PaymentStore(databasePath, defaultPrices);
  const radiusClients = process.env.BANDOLINK_RADIUS_CLIENTS
    ? parseRadiusClients(process.env.BANDOLINK_RADIUS_CLIENTS)
    : new Map();
  const paymentGateway = createSelcomGateway({
    apiKey: process.env.BANDOLINK_SELCOM_API_KEY,
    apiSecret: process.env.BANDOLINK_SELCOM_API_SECRET,
    vendor: process.env.BANDOLINK_SELCOM_VENDOR,
    baseUrl: process.env.BANDOLINK_SELCOM_BASE_URL
  });
  const paymentService = createPaymentService({
    store: paymentStore,
    gateway: paymentGateway,
    callbackToken: process.env.BANDOLINK_SELCOM_CALLBACK_TOKEN,
    routerLoginUrl: process.env.BANDOLINK_ROUTER_LOGIN_URL,
    radiusConfigured: radiusClients.size > 0,
    plans
  });
  const server = createServer({
    radiusClientAddresses: Array.from(radiusClients.keys()),
    voucherStore: paymentStore.vouchers,
    paymentService
  });
  server.listen(port, host, () => console.log(`BandoLink running at http://${host}:${port}`));

  if (radiusClients.size > 0) {
    startRadiusServers({
      clients: radiusClients,
      vouchers: paymentStore.vouchers,
      host: process.env.BANDOLINK_RADIUS_HOST || '0.0.0.0',
      authPort: Number(process.env.BANDOLINK_RADIUS_AUTH_PORT || 1812),
      accountingPort: Number(process.env.BANDOLINK_RADIUS_ACCOUNTING_PORT || 1813)
    });
    console.log(`BandoLink RADIUS enabled for ${radiusClients.size} configured client(s).`);
  } else {
    console.log('RADIUS disabled: configure BANDOLINK_RADIUS_CLIENTS to enable router authentication.');
  }
}

module.exports = { createServer, isValidVoucherCode, parseRadiusClients, plans };
