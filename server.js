const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DEFAULT_ADMIN_PIN = process.env.ADMIN_PIN || '8384';
const RECOVERY_PHONE = process.env.RECOVERY_PHONE || '6304590801';

const DATA_DIR = path.join(__dirname, 'data');
const UPLOAD_DIR = path.join(__dirname, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'db.json');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const defaultDB = {
  adminPin: DEFAULT_ADMIN_PIN,
  pricing: {
    bwSingle: 2,
    bwDouble: 3,
    colorSingle: 10,
    colorDouble: 16,
    a3Multiplier: 2,
    photoMultiplier: 3,
    tapeBinding: 25,
    spiralBinding: 30,
    hardBinding: 120,
    laminationPerPage: 20,
    deliveryFee: 0,
    freeDeliveryThreshold: 300,
    servicesEnabled: {
      bw: true,
      color: true,
      binding: true,
      lamination: true,
      cod: true
    }
  },
  nextOrderNumber: 1004,
  orders: [
    {
      id: 'TPS-1001',
      customerName: 'Rahul Sharma',
      phone: '9876543210',
      fileName: 'BTech_IT_Lab_Record.pdf',
      storedFile: null,
      proofFile: null,
      pages: 42,
      copies: 1,
      colorMode: 'bw',
      sides: 'double',
      paperSize: 'A4',
      finishing: 'spiral',
      deliveryMode: 'pickup',
      address: 'IT Block, 1st Year',
      paymentMethod: 'ONLINE',
      paymentStatus: 'PAID',
      transactionId: '435019283746',
      locked: false,
      status: 'READY',
      totalAmount: 93,
      createdAt: new Date(Date.now() - 3600 * 1000 * 3).toISOString()
    },
    {
      id: 'TPS-1002',
      customerName: 'Ananya Reddy',
      phone: '9123456780',
      fileName: 'Project_Poster_Final.pdf',
      storedFile: null,
      proofFile: null,
      pages: 4,
      copies: 2,
      colorMode: 'color',
      sides: 'single',
      paperSize: 'A3',
      finishing: 'lamination',
      deliveryMode: 'pickup',
      address: 'IT Block, 1st Year Classroom',
      paymentMethod: 'COD',
      paymentStatus: 'COD_PENDING',
      transactionId: null,
      locked: false,
      status: 'PRINTING',
      totalAmount: 320,
      createdAt: new Date(Date.now() - 3600 * 1000 * 1.5).toISOString()
    },
    {
      id: 'TPS-1003',
      customerName: 'Karthik Varma',
      phone: '9988776655',
      fileName: 'Resume_2026_Print.pdf',
      storedFile: null,
      proofFile: null,
      pages: 2,
      copies: 5,
      colorMode: 'color',
      sides: 'single',
      paperSize: 'A4',
      finishing: 'none',
      deliveryMode: 'pickup',
      address: '',
      paymentMethod: 'ONLINE',
      paymentStatus: 'UNPAID',
      transactionId: null,
      locked: true,
      status: 'AWAITING_PAYMENT',
      totalAmount: 100,
      createdAt: new Date(Date.now() - 1800 * 1000).toISOString()
    }
  ]
};

function readDB() {
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(defaultDB, null, 2));
    return JSON.parse(JSON.stringify(defaultDB));
  }
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}

function getAdminPin(db) {
  return db.adminPin || DEFAULT_ADMIN_PIN;
}

function writeDB(db) {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

function calculatePrice(spec, pricing) {
  const pages = Math.max(1, Number(spec.pages) || 1);
  const copies = Math.max(1, Number(spec.copies) || 1);

  let sizeMult = 1;
  if (spec.paperSize === 'A3') sizeMult = pricing.a3Multiplier;
  if (spec.paperSize === 'Photo') sizeMult = pricing.photoMultiplier;

  let printCost = 0;
  if (spec.colorMode === 'color') {
    printCost = Math.round(pages * copies * pricing.colorSingle * sizeMult);
  } else if (spec.sides === 'double') {
    const sheets = Math.ceil(pages / 2);
    printCost = Math.round(sheets * copies * pricing.bwDouble * sizeMult);
  } else {
    printCost = Math.round(pages * copies * pricing.bwSingle * sizeMult);
  }

  let finishingCost = 0;
  if (spec.finishing === 'tape') finishingCost = (pricing.tapeBinding || 25) * copies;
  if (spec.finishing === 'spiral') finishingCost = pricing.spiralBinding * copies;
  if (spec.finishing === 'hard') finishingCost = pricing.hardBinding * copies;
  if (spec.finishing === 'lamination') finishingCost = pricing.laminationPerPage * pages * copies;

  return { printCost, finishingCost, deliveryCost: 0, totalAmount: printCost + finishingCost };
}

const storage = multer.diskStorage({
  destination: (_, __, cb) => cb(null, UPLOAD_DIR),
  filename: (_, file, cb) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}_${safeName}`);
  }
});
const upload = multer({ storage, limits: { fileSize: 50 * 1024 * 1024 } });

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});


app.post('/api/admin/verify-pin', (req, res) => {
  const db = readDB();
  const pin = String((req.body && req.body.pin) || '').trim();
  if (pin === getAdminPin(db)) {
    return res.json({ ok: true });
  }
  return res.status(401).json({ error: 'Incorrect Admin PIN.' });
});

app.post('/api/admin/reset-pin', (req, res) => {
  const phone = String((req.body && req.body.phone) || '').trim();
  const newPin = String((req.body && req.body.newPin) || '').trim();
  if (phone !== RECOVERY_PHONE) {
    return res.status(403).json({ error: 'Registered mobile number does not match.' });
  }
  if (newPin.length < 3) {
    return res.status(400).json({ error: 'New PIN must be at least 3 characters.' });
  }
  const db = readDB();
  db.adminPin = newPin;
  writeDB(db);
  return res.json({ ok: true });
});

app.get('/api/pricing', (req, res) => {
  const db = readDB();
  res.json(db.pricing);
});

app.put('/api/pricing', (req, res) => {
  if (req.headers['x-admin-pin'] !== getAdminPin(readDB())) {
    return res.status(401).json({ error: 'Invalid Admin PIN' });
  }
  const db = readDB();
  db.pricing = {
    ...db.pricing,
    ...req.body,
    servicesEnabled: {
      ...db.pricing.servicesEnabled,
      ...(req.body.servicesEnabled || {})
    }
  };
  writeDB(db);
  res.json(db.pricing);
});

app.get('/api/orders', (req, res) => {
  const db = readDB();
  const { q } = req.query;
  let orders = db.orders;
  if (q) {
    const term = String(q).toLowerCase();
    orders = orders.filter(
      (o) =>
        o.id.toLowerCase().includes(term) ||
        o.phone.toLowerCase().includes(term) ||
        o.customerName.toLowerCase().includes(term)
    );
  }
  res.json(orders);
});

app.post('/api/orders', upload.single('file'), (req, res) => {
  const db = readDB();
  const body = req.body;

  if (!body.customerName || !body.phone) {
    return res.status(400).json({ error: 'Customer name and phone number are required.' });
  }

  const paymentMethod = body.paymentMethod === 'COD' ? 'COD' : 'ONLINE';
  if (paymentMethod === 'COD' && !db.pricing.servicesEnabled.cod) {
    return res.status(400).json({ error: 'Cash on Delivery is currently disabled.' });
  }

  const price = calculatePrice(
    {
      pages: body.pages,
      copies: body.copies,
      colorMode: body.colorMode,
      sides: body.sides,
      paperSize: body.paperSize,
      finishing: body.finishing
    },
    db.pricing
  );

  const id = `TPS-${db.nextOrderNumber++}`;
  const isCOD = paymentMethod === 'COD';

  const order = {
    id,
    customerName: String(body.customerName).trim(),
    phone: String(body.phone).trim(),
    fileName: req.file ? req.file.originalname : body.fileName || 'Document.pdf',
    storedFile: req.file ? req.file.filename : null,
    proofFile: null,
    pages: Math.max(1, Number(body.pages) || 1),
    copies: Math.max(1, Number(body.copies) || 1),
    colorMode: body.colorMode === 'color' ? 'color' : 'bw',
    sides: body.sides === 'double' ? 'double' : 'single',
    paperSize: body.paperSize || 'A4',
    finishing: body.finishing || 'none',
    deliveryMode: 'pickup',
    address: String(body.address || '').trim(),
    paymentMethod,
    paymentStatus: isCOD ? 'COD_PENDING' : 'UNPAID',
    transactionId: null,
    locked: !isCOD,
    status: isCOD ? 'QUEUED_FOR_PRINT' : 'AWAITING_PAYMENT',
    totalAmount: price.totalAmount,
    createdAt: new Date().toISOString()
  };

  db.orders.unshift(order);
  writeDB(db);
  res.status(201).json(order);
});

// Verify 12-digit UPI UTR + optional payment screenshot & unlock print job
app.post('/api/orders/:id/pay', upload.single('proof'), (req, res) => {
  const db = readDB();
  const order = db.orders.find((o) => o.id === req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });

  const utr = String(req.body.transactionId || '').trim();
  if (!/^\d{12}$/.test(utr)) {
    return res.status(400).json({ error: 'Please enter a valid 12-digit UPI Ref / UTR number.' });
  }

  const duplicate = db.orders.find((o) => o.id !== order.id && o.transactionId === utr);
  if (duplicate) {
    return res.status(409).json({ error: 'This 12-digit UTR was already used for another order.' });
  }

  order.paymentStatus = 'PAID';
  order.locked = false;
  order.transactionId = utr;
  if (req.file) order.proofFile = req.file.filename;
  if (order.status === 'AWAITING_PAYMENT') {
    order.status = 'QUEUED_FOR_PRINT';
  }
  writeDB(db);
  res.json(order);
});

// Protected print file access (refuses if locked)
app.get('/api/orders/:id/file', (req, res) => {
  const db = readDB();
  const order = db.orders.find((o) => o.id === req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });

  if (order.locked) {
    return res.status(402).json({
      error: 'Print job is LOCKED. Submit valid 12-digit UPI UTR before opening this file.'
    });
  }
  if (!order.storedFile) {
    return res.status(404).json({ error: 'Sample order has no uploaded file.' });
  }
  const filePath = path.join(UPLOAD_DIR, order.storedFile);
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Uploaded file missing.' });
  res.download(filePath, order.fileName);
});

// View uploaded payment screenshot proof
app.get('/api/orders/:id/proof', (req, res) => {
  const db = readDB();
  const order = db.orders.find((o) => o.id === req.params.id);
  if (!order || !order.proofFile) return res.status(404).json({ error: 'No payment screenshot uploaded.' });
  const filePath = path.join(UPLOAD_DIR, order.proofFile);
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Proof file missing.' });
  res.sendFile(filePath);
});

app.patch('/api/orders/:id/status', (req, res) => {
  if (req.headers['x-admin-pin'] !== getAdminPin(readDB())) {
    return res.status(401).json({ error: 'Invalid Admin PIN' });
  }
  const db = readDB();
  const order = db.orders.find((o) => o.id === req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });

  if (typeof req.body.locked === 'boolean') {
    order.locked = req.body.locked;
  }
  if (order.locked && req.body.status && req.body.status !== 'AWAITING_PAYMENT' && req.body.status !== 'CANCELLED') {
    return res.status(402).json({ error: 'Cannot start printing while payment is LOCKED.' });
  }
  if (req.body.status) order.status = req.body.status;
  if (req.body.paymentStatus) {
    order.paymentStatus = req.body.paymentStatus;
    if (req.body.paymentStatus === 'PAID') order.locked = false;
  }
  writeDB(db);
  res.json(order);
});

app.listen(PORT, () => {
  console.log(`Teja Printing Service server running at http://localhost:${PORT}`);
  console.log(`Admin Panel: http://localhost:${PORT}/admin`);
});
