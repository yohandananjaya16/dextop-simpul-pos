const {installCommerce,createCommerce}=require('./commerce.cjs');
const { DatabaseSync } = require('node:sqlite');
const { fifo, take, prorate } = require('./inventory.cjs');
const path = require('node:path');
const { existsSync, renameSync, rmSync } = require('node:fs');
const { randomUUID, randomBytes, scryptSync, timingSafeEqual } = require('node:crypto');

const seed = [
  ['1001','White rice · 1 kg','4791000000012',32000],
  ['1002','Red lentils · 500 g','4791000000029',24000],
  ['2001','Ceylon tea · 100 g','4791000000036',58000],
  ['2002','Bottled water · 500 ml','4791000000043',10000],
  ['2003','Fresh milk · 1 L','4791000000050',52000],
  ['3001','Cream crackers · 190 g','4791000000067',29000]
];
const legacy = Object.fromEntries(seed.map(([code,name,,price]) => [code,{name,price}]));
const dates = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Colombo',year:'numeric',month:'2-digit',day:'2-digit'});
function day(value = new Date()) { return dates.format(new Date(value)); }
function required(value, name, length = 100) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > length) throw Error('Enter a valid ' + name + '.');
  return value.trim();
}
function optional(value, length = 200) {
  if (value == null || value === '') return '';
  if (typeof value !== 'string' || value.trim().length > length) throw Error('Text is too long.');
  return value.trim();
}
function cents(value, allowZero = false) {
  if (typeof value !== 'string' || !/^\d{1,8}(?:\.\d{1,2})?$/.test(value.trim())) throw Error('Enter an amount with up to two decimal places.');
  const result = Math.round(Number(value) * 100);
  if (!allowZero && result <= 0) throw Error('Enter a positive amount.');
  return result;
}
function date(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0,10) !== value)
    throw Error('Enter a valid date.');
  return value;
}
function id(value) {
  const result = Number(value);
  if (!Number.isSafeInteger(result) || result < 1) throw Error('Select a valid record.');
  return result;
}
function optionalId(value) { return value == null || value === '' ? null : id(value); }
function units(value, allowZero = false) {
  if (typeof value !== 'string' || !/^\d{1,8}$/.test(value.trim()) || (!allowZero && Number(value) === 0))
    throw Error('Enter a valid whole-number quantity.');
  return Number(value);
}

function openErp(folder) {
  const db = new DatabaseSync(path.join(folder,'erp.sqlite3'));
  db.exec(`
    PRAGMA foreign_keys=ON;
    PRAGMA busy_timeout=4000;
    CREATE TABLE IF NOT EXISTS categories (id INTEGER PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE);
    CREATE TABLE IF NOT EXISTS suppliers (id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT NOT NULL, address TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS items (code TEXT PRIMARY KEY, name TEXT NOT NULL, barcode TEXT UNIQUE, price INTEGER NOT NULL CHECK(price>=0),
      cost INTEGER CHECK(cost>=0), category_id INTEGER REFERENCES categories(id), supplier_id INTEGER REFERENCES suppliers(id), active INTEGER NOT NULL CHECK(active IN (0,1)));
    CREATE TABLE IF NOT EXISTS supplier_bills (id INTEGER PRIMARY KEY, supplier_id INTEGER NOT NULL REFERENCES suppliers(id), reference TEXT NOT NULL,
      date TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>0), UNIQUE(supplier_id,reference));
    CREATE TABLE IF NOT EXISTS supplier_payments (id INTEGER PRIMARY KEY, bill_id INTEGER NOT NULL REFERENCES supplier_bills(id), date TEXT NOT NULL,
      amount INTEGER NOT NULL CHECK(amount>0), method TEXT NOT NULL, reference TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS expenses (id INTEGER PRIMARY KEY, date TEXT NOT NULL, description TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>0));
    CREATE TABLE IF NOT EXISTS erp_meta (key TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS subcategories (id INTEGER PRIMARY KEY, category_id INTEGER NOT NULL REFERENCES categories(id),
      name TEXT NOT NULL COLLATE NOCASE, UNIQUE(category_id,name));
    CREATE TABLE IF NOT EXISTS credit_customers (code TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT NOT NULL, address TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS credit_settlements (id INTEGER PRIMARY KEY, customer_code TEXT NOT NULL REFERENCES credit_customers(code),
      date TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>0), method TEXT NOT NULL, reference TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS goods_receipts (id INTEGER PRIMARY KEY, supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
      date TEXT NOT NULL, reference TEXT NOT NULL, UNIQUE(supplier_id,reference));
    CREATE TABLE IF NOT EXISTS goods_receipt_lines (grn_id INTEGER NOT NULL REFERENCES goods_receipts(id), code TEXT NOT NULL REFERENCES items(code),
      quantity INTEGER NOT NULL CHECK(quantity>0), unit_cost INTEGER NOT NULL CHECK(unit_cost>=0), PRIMARY KEY(grn_id,code));
    CREATE TABLE IF NOT EXISTS purchase_orders (id INTEGER PRIMARY KEY, supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
      date TEXT NOT NULL, reference TEXT NOT NULL, UNIQUE(supplier_id,reference));
    CREATE TABLE IF NOT EXISTS purchase_order_lines (order_id INTEGER NOT NULL REFERENCES purchase_orders(id), code TEXT NOT NULL REFERENCES items(code),
      quantity INTEGER NOT NULL CHECK(quantity>0), unit_cost INTEGER NOT NULL CHECK(unit_cost>=0), discount INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(order_id,code));
    CREATE TABLE IF NOT EXISTS stock_counts (id INTEGER PRIMARY KEY, code TEXT NOT NULL REFERENCES items(code), date TEXT NOT NULL,
      previous INTEGER NOT NULL, quantity INTEGER NOT NULL CHECK(quantity>=0), adjustment INTEGER NOT NULL, note TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS wastage (id INTEGER PRIMARY KEY, code TEXT NOT NULL REFERENCES items(code), date TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK(quantity>0), cost INTEGER, reason TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS gift_vouchers (code TEXT PRIMARY KEY, amount INTEGER NOT NULL CHECK(amount>0));
    CREATE TABLE IF NOT EXISTS users (username TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','cashier')), salt TEXT NOT NULL, hash TEXT NOT NULL);
    INSERT OR IGNORE INTO credit_customers(code,name,phone,email,address) VALUES ('CR-0042','Lanka Traders','','',''),('CR-0051','City Stores','','','');
    CREATE TABLE IF NOT EXISTS credit_documents (id INTEGER PRIMARY KEY, code TEXT NOT NULL REFERENCES credit_customers(code), name TEXT NOT NULL, mime TEXT NOT NULL, content BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS stock_adjustments (id INTEGER PRIMARY KEY, code TEXT NOT NULL REFERENCES items(code), at TEXT NOT NULL, quantity INTEGER NOT NULL, cost INTEGER, reason TEXT NOT NULL);
  `);
  installCommerce(db);
  const columns = db.prepare('PRAGMA table_info(items)').all().map(column=>column.name);
  if (!columns.includes('subcategory_id')) db.exec('ALTER TABLE items ADD COLUMN subcategory_id INTEGER REFERENCES subcategories(id)');
  if (!columns.includes('deleted')) db.exec('ALTER TABLE items ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0 CHECK(deleted IN (0,1))');
  function addColumns(table,definitions) {
    const present=new Set(db.prepare('PRAGMA table_info('+table+')').all().map(column=>column.name));
    for(const [name,type] of definitions)if(!present.has(name))db.exec('ALTER TABLE '+table+' ADD COLUMN '+name+' '+type);
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS units (id INTEGER PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE);
    CREATE TABLE IF NOT EXISTS distributors (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT UNIQUE, name TEXT NOT NULL, nic TEXT NOT NULL, phone TEXT NOT NULL, email TEXT NOT NULL, account TEXT NOT NULL, address TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS distributor_payments (id INTEGER PRIMARY KEY, grn_id INTEGER NOT NULL REFERENCES goods_receipts(id), date TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>0), method TEXT NOT NULL, reference TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS peer_snapshots (device TEXT PRIMARY KEY, revision INTEGER NOT NULL, received_at TEXT NOT NULL, document TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS document_sequences (kind TEXT PRIMARY KEY, value INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS branch_settings (id INTEGER PRIMARY KEY CHECK(id=1), code TEXT NOT NULL);
    INSERT OR IGNORE INTO branch_settings VALUES(1,'MAIN');
  `);
  addColumns('suppliers',[['code','TEXT'],['br',"TEXT NOT NULL DEFAULT ''"]]);
  db.exec("UPDATE suppliers SET code='S'||printf('%06d',id) WHERE code IS NULL; CREATE UNIQUE INDEX IF NOT EXISTS supplier_code ON suppliers(code)");
  addColumns('items',[['unit_id','INTEGER REFERENCES units(id)'],['distributor_id','INTEGER REFERENCES distributors(id)']]);
  addColumns('goods_receipts',[['number','TEXT'],['distributor_id','INTEGER REFERENCES distributors(id)']]);
  addColumns('goods_receipt_lines',[['free_quantity','INTEGER NOT NULL DEFAULT 0']]);
  db.exec("UPDATE goods_receipts SET number='GRN/'||(SELECT code FROM branch_settings WHERE id=1)||'/'||printf('%07d',id) WHERE number IS NULL; CREATE UNIQUE INDEX IF NOT EXISTS grn_number ON goods_receipts(number)");
  function nextDocument(kind, prefix, consume=false) {
    const table={supplier:'suppliers',distributor:'distributors',grn:'goods_receipts',po:'purchase_orders'}[kind];
    const floor=db.prepare('SELECT COALESCE(MAX(id),0) AS n FROM '+table).get().n;
    const number=Math.max(floor,db.prepare('SELECT value FROM document_sequences WHERE kind=?').get(kind)?.value??0)+1;
    if(number>(['grn','po'].includes(kind)?9999999:999999))throw Error('Document sequence is full.');
    if(consume)db.prepare('INSERT INTO document_sequences VALUES(?,?) ON CONFLICT(kind) DO UPDATE SET value=excluded.value').run(kind,number);
    return prefix+String(number).padStart(['grn','po'].includes(kind)?7:6,'0');
  }
  addColumns('purchase_orders',[['number','TEXT'],['distributor_id','INTEGER REFERENCES distributors(id)'],['discount','INTEGER NOT NULL DEFAULT 0'],['delivery','INTEGER NOT NULL DEFAULT 0']]);
  addColumns('purchase_order_lines',[['free_quantity','INTEGER NOT NULL DEFAULT 0']]);
  db.exec("UPDATE purchase_orders SET number='PO/'||(SELECT code FROM branch_settings WHERE id=1)||'/'||printf('%07d',id) WHERE number IS NULL; CREATE UNIQUE INDEX IF NOT EXISTS po_number ON purchase_orders(number)");
  const branch=()=>db.prepare('SELECT code FROM branch_settings WHERE id=1').get().code;
  addColumns('credit_customers',[['nic','TEXT COLLATE NOCASE'],['additional_phone',"TEXT NOT NULL DEFAULT ''"]]);
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS credit_nic ON credit_customers(nic) WHERE nic IS NOT NULL');
  addColumns('goods_receipts',[['discount','INTEGER NOT NULL DEFAULT 0'],['delivery','INTEGER NOT NULL DEFAULT 0'],['posted_at','TEXT']]);
  addColumns('goods_receipts',[['purchase_order_id','INTEGER REFERENCES purchase_orders(id)']]);
  addColumns('goods_receipt_lines',[['discount','INTEGER NOT NULL DEFAULT 0'],['landed_total','INTEGER']]);
  addColumns('stock_counts',[['posted_at','TEXT'],['opening_cost','INTEGER']]);
  addColumns('wastage',[['posted_at','TEXT'],['total_cost','INTEGER'],['unknown_cost','INTEGER NOT NULL DEFAULT 0']]);
  if (!db.prepare("SELECT 1 FROM erp_meta WHERE key='catalog-seeded'").get()) {
    db.exec('BEGIN');
    try {
      const insert = db.prepare('INSERT OR IGNORE INTO items(code,name,barcode,price,active) VALUES(?,?,?,?,1)');
      for (const row of seed) insert.run(...row);
      db.exec("INSERT INTO erp_meta VALUES('catalog-seeded'); COMMIT");
    } catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  const register = new DatabaseSync(path.join(folder,'register.sqlite3'),{readOnly:true});
  register.exec('PRAGMA busy_timeout=3000');
  const registerDocument = () => JSON.parse(register.prepare('SELECT document FROM register WHERE id=1').get().document);
  const registerSales = () => [...(registerDocument().state?.sales ?? []),...db.prepare('SELECT device,document FROM peer_snapshots').all().flatMap(peer=>(JSON.parse(peer.document).state?.sales??[]).map(sale=>({...sale,number:peer.device+'/'+sale.number})))];
  let backupState = 'Backup location not set', backupDestination = '', generation = 0, copied = -1;
  let scheduled;
  function mirror() {
    let temporary;
    try {
      const folder = register.prepare("SELECT value FROM settings WHERE name='backupFolder'").get()?.value;
      if (!folder) { backupState = 'Backup location not set'; backupDestination = ''; return; }
      const device = registerDocument().deviceId.replace(/[^a-z0-9_-]/gi,'_');
      const destination = path.join(folder,'Counter-ERP-'+device+'.sqlite3');
      if (backupDestination === destination && copied === generation && existsSync(destination)) return;
      temporary = destination+'.'+randomUUID()+'.tmp';
      db.prepare('VACUUM INTO ?').run(temporary);
      renameSync(temporary,destination);
      backupDestination = destination; copied = generation; backupState = 'Back office backup up to date';
    } catch { backupState = 'Back office backup pending · Check backup drive'; }
    finally { if (temporary) { try { rmSync(temporary,{force:true}); } catch {} } }
  }
  const mirrorTimer = setInterval(mirror,2500);
  mirrorTimer.unref();
  const methods = ['Cash','Card','Bank transfer','Cheque','Other'];
  const list = (sql, ...params) => db.prepare(sql).all(...params);
  const purchaseOrderLines = () => list(`SELECT l.*,i.name AS item,l.quantity-COALESCE(r.received,0) AS remaining,l.free_quantity-COALESCE(r.free_received,0) AS free_remaining,MAX(0,l.discount-COALESCE(r.discount_received,0)) AS discount_remaining
    FROM purchase_order_lines l JOIN items i ON i.code=l.code LEFT JOIN (
      SELECT g.purchase_order_id,rl.code,SUM(rl.quantity-rl.free_quantity) AS received,SUM(rl.free_quantity) AS free_received,SUM(rl.discount) AS discount_received
      FROM goods_receipts g JOIN goods_receipt_lines rl ON rl.grn_id=g.id
      WHERE g.purchase_order_id IS NOT NULL GROUP BY g.purchase_order_id,rl.code
    ) r ON r.purchase_order_id=l.order_id AND r.code=l.code ORDER BY l.code`);
  function nextItemCode() {
    const {last}=db.prepare("SELECT MAX(CAST(code AS INTEGER)) AS last FROM items WHERE length(code)=6 AND code NOT GLOB '*[^0-9]*'").get();
    const exists=db.prepare('SELECT 1 FROM items WHERE barcode=?');
    for(let number=(last??0)+1;number<=999999;number++) {
      const code=String(number).padStart(6,'0');
      if(!exists.get(code))return code;
    }
    return null;
  }
  function generateCode() {
    const code=nextItemCode();
    if(!code)throw Error('All six-digit item codes have been used.');
    return code;
  }
  function loadDemoItems() {
    transaction(()=>{
      if(!db.prepare('SELECT 1 FROM categories LIMIT 1').get()) {
        const create=db.prepare('INSERT INTO categories(name) VALUES(?)');
        for(const name of ['Groceries','Beverages','Household'])create.run(name);
      }
      const categories=list('SELECT id,name FROM categories ORDER BY id');
      const supplier=db.prepare("SELECT id FROM suppliers WHERE name='Demo Supplier' ORDER BY id LIMIT 1").get()?.id ??
        db.prepare("INSERT INTO suppliers(name,phone,email,address) VALUES('Demo Supplier','','','')").run().lastInsertRowid;
      const insert=db.prepare('INSERT INTO items(code,name,price,cost,category_id,supplier_id,active,subcategory_id) VALUES(?,?,?,?,?,?,1,?)');
      const mark=db.prepare('INSERT OR IGNORE INTO erp_meta(key) VALUES(?)');
      for(const category of categories) {
        const children=list('SELECT id,name FROM subcategories WHERE category_id=? ORDER BY id',category.id);
        const entries=[{id:null,name:category.name},...children];
        for(const entry of entries) {
          if(!mark.run('demo-item:'+category.id+':'+(entry.id??'category')).changes)continue;
          insert.run(generateCode(),('Demo · '+entry.name).slice(0,100),25000,15000,category.id,supplier,entry.id);
        }
      }
    });
  }
  const catalog = () => list('SELECT i.code,i.name,i.barcode,i.price,i.cost,i.active,c.name AS category FROM items i LEFT JOIN categories c ON c.id=i.category_id WHERE i.deleted=0 ORDER BY i.name').map(i=>({...i,price:commerce.priceFor(i)}));
  const creditCustomers = () => list('SELECT * FROM credit_customers ORDER BY name,code');
  const recordedTime=date=>date+'T00:00:00.000+05:30';
  const timestamp=(value,date)=>new Date(value??recordedTime(date)).toISOString();
  function inventory(sales) {
    const events=[];
    for(const r of list('SELECT l.*,g.date,g.posted_at FROM goods_receipt_lines l JOIN goods_receipts g ON g.id=l.grn_id ORDER BY g.id,l.code'))
      events.push({code:r.code,at:timestamp(r.posted_at,r.date),receivedAt:timestamp(null,r.date),receivedOrder:timestamp(r.posted_at,r.date)+'|'+String(r.grn_id).padStart(12,'0'),priority:0,quantity:r.quantity,cost:r.landed_total??r.quantity*r.unit_cost});
    for(const r of list('SELECT * FROM stock_counts ORDER BY id'))
      events.push({code:r.code,at:timestamp(r.posted_at,r.date),priority:1,quantity:r.adjustment,cost:r.opening_cost});
    for(const r of list('SELECT * FROM stock_adjustments ORDER BY id'))
      events.push({code:r.code,at:timestamp(r.at),priority:1,quantity:r.quantity,cost:r.cost});
    for(const r of list('SELECT * FROM wastage ORDER BY id'))
      events.push({code:r.code,at:timestamp(r.posted_at,r.date),priority:2,quantity:-r.quantity});
    for(const sale of sales) {
      const at=timestamp(sale.at);
      for(const [code,quantity] of sale.lines??[]) {
        const detail=sale.lineDetails?.find(line=>line.code===code);
        if(detail?.voucher)continue;
        const allocation=detail?.fifo??(detail?.cost==null?null:[{quantity,cost:detail.cost*quantity}]);
        events.push({code,at,priority:3,kind:'sale',quantity,invoice:sale.number,allocation});
        const returns=(sale.returnEvents??[]).filter(r=>r.code===code);
        const legacyReturned=(sale.returns?.[code]??0)-returns.reduce((sum,r)=>sum+r.quantity,0);
        if(legacyReturned>0)events.push({code,at,priority:4,kind:'return',quantity:legacyReturned,invoice:sale.number});
        for(const r of returns)events.push({code,at:timestamp(r.at),priority:4,kind:'return',quantity:r.quantity,invoice:sale.number});
      }
    }
    return fifo(events);
  }
  function transaction(work) {
    db.exec('BEGIN IMMEDIATE');
    try { const result = work(); db.exec('COMMIT'); return result; }
    catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  function creditBalances(sales) {
    const sold = new Map();
    for (const sale of sales) for (const payment of sale.payments ?? []) {
      if (payment.method === 'Credit customer' && payment.reference)
        sold.set(payment.reference,(sold.get(payment.reference) ?? 0)+payment.amount);
    }
    const settlements = list('SELECT customer_code,SUM(amount) AS paid FROM credit_settlements GROUP BY customer_code');
    const paid = new Map(settlements.map(x=>[x.customer_code,x.paid]));
    return creditCustomers().map(c=>({...c,creditSales:sold.get(c.code)??0,settled:paid.get(c.code)??0,balance:(sold.get(c.code)??0)-(paid.get(c.code)??0)}));
  }
  function stockBalances(sales) {
    const movement = new Map();
    for (const sale of sales) for (const [code,quantity] of sale.lines ?? []) {
      const row = movement.get(code) ?? {sold:0,returned:0};
      row.sold += quantity; row.returned += Math.min(quantity,Math.max(0,sale.returns?.[code] ?? 0)); movement.set(code,row);
    }
    return list(`SELECT i.code,i.name,i.active,i.deleted,
      COALESCE(g.received,0) AS received,COALESCE(c.adjustments,0)+COALESCE(a.adjustments,0) AS adjustments,COALESCE(c.counts,0) AS counts,COALESCE(w.wasted,0) AS wasted
      FROM items i LEFT JOIN (SELECT code,SUM(quantity) AS received FROM goods_receipt_lines GROUP BY code) g ON g.code=i.code
      LEFT JOIN (SELECT code,SUM(adjustment) AS adjustments,COUNT(*) AS counts FROM stock_counts GROUP BY code) c ON c.code=i.code
      LEFT JOIN (SELECT code,SUM(quantity) AS adjustments FROM stock_adjustments GROUP BY code) a ON a.code=i.code
      LEFT JOIN (SELECT code,SUM(quantity) AS wasted FROM wastage GROUP BY code) w ON w.code=i.code ORDER BY i.name`)
      .map(i=>{const {sold,returned}=movement.get(i.code)??{sold:0,returned:0};
        return {...i,sold,returned,balance:i.received+i.adjustments-i.wasted-sold+returned};});
  }
  function vouchers(sales) {
    const issued = new Set(), redeemed = new Map();
    for (const sale of sales) {
      for (const line of sale.lineDetails ?? []) if (line.voucher) issued.add(line.voucher);
      for (const payment of sale.payments ?? []) if (payment.method === 'Gift voucher' && payment.voucherValidated)
        redeemed.set(payment.reference,(redeemed.get(payment.reference)??0)+payment.amount);
    }
    return list('SELECT * FROM gift_vouchers ORDER BY code').map(v=>({...v,active:issued.has(v.code),balance:issued.has(v.code)?v.amount-(redeemed.get(v.code)??0):0}));
  }
  function username(value) {
    const key=required(value,'username',40).toLowerCase();
    if (!/^[a-z0-9_.-]+$/.test(key)) throw Error('Use letters, numbers, dots, underscores or hyphens for usernames.');
    return key;
  }
  function authenticate(credentials) {
    const key=username(credentials.username), password=credentials.password;
    if (typeof password!=='string' || password.length>128) return null;
    const user=db.prepare('SELECT * FROM users WHERE username=?').get(key);
    if (!user) return key==='admin' && password==='admin' ? {username:key,name:'Administrator',role:'admin'} : null;
    return timingSafeEqual(scryptSync(password,user.salt,32),Buffer.from(user.hash,'hex')) ?
      {username:key,name:user.name,role:user.role}:null;
  }
  function bills() {
    const records=list(`SELECT b.*,s.name AS supplier,b.amount-COALESCE(SUM(p.amount),0) AS balance
      FROM supplier_bills b JOIN suppliers s ON s.id=b.supplier_id LEFT JOIN supplier_payments p ON p.bill_id=b.id GROUP BY b.id ORDER BY b.date DESC,b.id DESC`);
    return records.map(bill=>{
      const grn=db.prepare('SELECT id FROM goods_receipts WHERE supplier_id=? AND reference=?').get(bill.supplier_id,bill.reference);
      if(!grn)return bill;
      const settled=db.prepare('SELECT COALESCE(SUM(amount),0) AS paid FROM (SELECT amount FROM grn_supplier_payments WHERE grn_id=? UNION ALL SELECT amount FROM distributor_payments WHERE grn_id=?)').get(grn.id,grn.id).paid;
      return {...bill,balance:Math.max(0,bill.balance-settled)};
    });
  }
  const commerce=createCommerce({db,document:registerDocument,transaction,cents,date,id,required,optional});
  function report(from, to, sales) {
    const included = value => (!from || value >= from) && (!to || value <= to);
    const periodSales = sales.filter(sale => included(day(sale.at)));
    const items = new Map(), tenders = new Map(), categories = new Map();
    const categoryByCode = new Map(list('SELECT i.code,c.name FROM items i LEFT JOIN categories c ON c.id=i.category_id').map(i=>[i.code,i.name]));
    const totals = {sales:0,gross:0,returns:0,net:0,cost:0,knownRevenue:0,unknownUnits:0,unknownReturns:0,unallocatedRevenue:0};
    const rows = periodSales.map(sale => {
      totals.sales++;
      const voucherValue=(sale.lineDetails??[]).filter(line=>line.voucher).reduce((sum,line)=>sum+line.price,0);
      totals.gross += sale.amount-voucherValue;
      let refunded = 0, cost = 0, known = 0, unknownUnits = 0, unknownReturns = 0, allocated = 0;
      const snapshots = new Map((sale.lineDetails ?? []).map(line => [line.code,line]));
      const legacyMatches = sale.lines.every(([code])=>legacy[code]) &&
        sale.lines.reduce((sum,[code,quantity])=>sum+(legacy[code]?.price ?? 0)*quantity,0) === sale.amount;
      for (const [code,quantity] of sale.lines) {
        const info = snapshots.get(code) ?? (legacyMatches ? legacy[code] : null);
        if (info?.voucher) { allocated += Number.isSafeInteger(info.total)?info.total:quantity*info.price; continue; }
        const returned = Math.min(quantity, Math.max(0,sale.returns?.[code] ?? 0)), netUnits = quantity-returned;
        const row = items.get(code) ?? {code,name:info?.name ?? code,units:0,returned:0,revenue:0,cost:0,knownRevenue:0,unknownUnits:0,unknownReturns:0,unpricedUnits:0};
        row.units += netUnits;
        row.returned += returned;
        if (Number.isSafeInteger(info?.price)) {
          const lineTotal=Number.isSafeInteger(info.total)?info.total:quantity*info.price;
          const returnValue=prorate(lineTotal,returned,quantity);
          const net=lineTotal-returnValue;
          row.revenue += net;
          const category=(Object.hasOwn(info,'category')?info.category:categoryByCode.get(code)) ?? 'Uncategorized';
          categories.set(category,(categories.get(category)??0)+net);
          allocated += Number.isSafeInteger(info.total)?info.total:quantity*info.price;
          refunded += returnValue;
          const lots=info.fifo?.map(lot=>({...lot})).reverse();
          if(lots)take(lots,returned);
          const covered=lots?lots.filter(lot=>lot.cost!=null).reduce((sum,lot)=>sum+lot.quantity,0):Number.isSafeInteger(info.cost)?netUnits:0;
          const itemCost=lots?lots.reduce((sum,lot)=>sum+(lot.cost??0),0):covered*(info.cost??0);
          row.cost+=itemCost; const coveredRevenue=netUnits?prorate(net,covered,netUnits):0;
          row.knownRevenue+=coveredRevenue; cost+=itemCost; known+=coveredRevenue;
          row.unknownUnits+=netUnits-covered;unknownUnits+=netUnits-covered;
        } else {
          row.unpricedUnits += netUnits; row.unknownReturns += returned; unknownReturns += returned;
          row.unknownUnits+=netUnits;unknownUnits+=netUnits;
        }
        items.set(code,row);
      }
      for (const payment of sale.payments ?? []) tenders.set(payment.method,(tenders.get(payment.method) ?? 0)+payment.amount);
      totals.returns += refunded; totals.cost += cost; totals.knownRevenue += known;
      totals.unknownUnits += unknownUnits; totals.unknownReturns += unknownReturns; totals.unallocatedRevenue += sale.amount-allocated;
      return {number:sale.number,at:sale.at,amount:sale.amount,refunded,unknownReturns,unknownUnits,profit:known-cost,
        lines:(sale.lines ?? []).map(([code,quantity])=>({code,quantity,name:snapshots.get(code)?.name ?? legacy[code]?.name ?? code,returned:sale.returns?.[code] ?? 0})),payments:sale.payments ?? []};
    });
    const expenses = list('SELECT * FROM expenses ORDER BY date DESC,id DESC');
    totals.net = totals.gross-totals.returns;
    totals.knownProfit = totals.knownRevenue-totals.cost;
    totals.expenses = expenses.filter(x=>included(x.date)).reduce((sum,x)=>sum+x.amount,0);
    const discarded=list('SELECT * FROM wastage ORDER BY date DESC,id DESC').filter(x=>included(x.date));
    totals.wastedUnits=discarded.reduce((sum,x)=>sum+x.quantity,0);
    totals.wastage=discarded.reduce((sum,x)=>sum+(x.total_cost??(x.cost??0)*x.quantity),0);
    totals.unknownWastage=discarded.some(x=>x.unknown_cost || (x.total_cost==null&&x.cost==null));
    totals.profit = !totals.unknownUnits && !totals.unknownReturns && !totals.unallocatedRevenue ? totals.knownProfit : null;
    totals.afterExpenses = totals.profit == null || totals.unknownWastage ? null : totals.profit-totals.expenses-totals.wastage;
    return {totals,sales:rows.reverse(),items:[...items.values()].sort((a,b)=>b.revenue-a.revenue),categories:[...categories].map(([name,amount])=>({name,amount})),tenders:[...tenders].map(([method,amount])=>({method,amount})),expenses};
  }
  function query(action, payload = {}) {
    const extra=commerce.query(action,payload);
    if(extra){if(extra.changed){generation++;if(!scheduled)scheduled=setImmediate(()=>{scheduled=null;mirror();});}return extra.value;}
    if(action==='network-state')return {document:registerDocument(),peers:list('SELECT device,revision,received_at FROM peer_snapshots')};
    if(action==='network-documents')return [registerDocument(),...list('SELECT document FROM peer_snapshots').map(p=>JSON.parse(p.document))].map(document=>({...document,state:{...document.state,sales:document.state?.sales??[]}}));
    if(action==='network-receive') {
      const documents=payload.documents;
      if(!Array.isArray(documents)||documents.length>100)throw Error('Invalid POS snapshots.');
      transaction(()=>{
        commerce.receive(payload.changes);
        for(const document of documents) {
          const device=required(document.deviceId,'device ID',100);
          if(device===registerDocument().deviceId)continue;
          if(!Number.isSafeInteger(document.revision)||document.revision<0||!Array.isArray(document.state?.sales))throw Error('Invalid register revision or sales.');
          for(const sale of document.state.sales) {
            if(!Number.isSafeInteger(sale.amount)||sale.amount<0||!Number.isFinite(Date.parse(sale.at))||!Array.isArray(sale.lines))throw Error('Invalid sale snapshot.');
            for(const [code,quantity] of sale.lines)if(typeof code!=='string'||!Number.isSafeInteger(quantity)||quantity<1)throw Error('Invalid sale lines.');
          }
          db.prepare('INSERT INTO peer_snapshots VALUES(?,?,?,?) ON CONFLICT(device) DO UPDATE SET revision=excluded.revision,received_at=excluded.received_at,document=excluded.document WHERE excluded.revision>peer_snapshots.revision')
            .run(device,document.revision,new Date().toISOString(),JSON.stringify(document));
        }
      });
      generation++;
      return true;
    }
    if (action === 'catalog') return catalog();
    if (action === 'fifo-cost') {
      if(!Array.isArray(payload.lines))throw Error('Enter sale lines.');
      const allocate=inventory(registerSales());
      return payload.lines.map(([code,quantity])=>[required(code,'item code',50),allocate(code,units(String(quantity)))]);
    }
    if(action==='customer-history') {
      const code=required(payload.code,'customer account',40);
      return registerSales().filter(s=>s.creditAccount===code||(s.payments??[]).some(p=>p.method==='Credit customer'&&p.reference===code)).map(s=>({
        number:s.number,at:s.at,amount:s.amount,credit:s.payments.filter(p=>p.method==='Credit customer'&&p.reference===code).reduce((sum,p)=>sum+p.amount,0),
        lines:s.lines.map(([code,quantity])=>({code,quantity,returned:s.returns?.[code]??0,name:s.lineDetails?.find(l=>l.code===code)?.name??legacy[code]?.name??code}))
      })).reverse();
    }
    if(action==='credit-document') {
      const doc=db.prepare('SELECT name,content FROM credit_documents WHERE id=?').get(id(payload.id));
      if(!doc)throw Error('Document not found.');
      return doc;
    }
    if (action === 'voucher-lookup') return vouchers(registerSales()).find(v=>v.code===String(payload.code).trim().toUpperCase()) ?? null;
    if (action === 'credit-accounts') return creditCustomers().map(({code,name})=>({code,name}));
    if (action === 'load') {
      const from = payload.from ? date(payload.from) : '', to = payload.to ? date(payload.to) : '';
      if (from && to && from > to) throw Error('The start date must come before the end date.');
      const sales = registerSales();
      return {...commerce.extras(),nextPoNumber:nextDocument('po','PO/'+branch()+'/'),nextSupplierCode:nextDocument('supplier','S'),nextDistributorCode:nextDocument('distributor','D'),nextGrnNumber:nextDocument('grn','GRN/'+branch()+'/'),branch:branch(),units:list('SELECT * FROM units ORDER BY name'),distributors:list('SELECT * FROM distributors ORDER BY name'),distributorPayments:list('SELECT p.*,g.distributor_id,d.name AS distributor,g.number FROM distributor_payments p JOIN goods_receipts g ON g.id=p.grn_id JOIN distributors d ON d.id=g.distributor_id ORDER BY p.id DESC'),nextItemCode:nextItemCode(),categories:list('SELECT * FROM categories ORDER BY name'),suppliers:list('SELECT * FROM suppliers ORDER BY name'),users:list('SELECT username,name,role FROM users ORDER BY username'),
        vouchers:vouchers(sales),wastage:list('SELECT w.*,i.name FROM wastage w JOIN items i ON i.code=w.code ORDER BY w.id DESC'),
        subcategories:list('SELECT sc.*,c.name AS category FROM subcategories sc JOIN categories c ON c.id=sc.category_id ORDER BY c.name,sc.name'),
        items:list('SELECT i.*,c.name AS category,sc.name AS subcategory,s.name AS supplier FROM items i LEFT JOIN categories c ON c.id=i.category_id LEFT JOIN subcategories sc ON sc.id=i.subcategory_id LEFT JOIN suppliers s ON s.id=i.supplier_id WHERE i.deleted=0 ORDER BY i.name').map(i=>({...i,base_price:i.price,price:commerce.priceFor(i)})),
        creditCustomers:creditBalances(sales),creditSettlements:list('SELECT p.*,c.name AS customer FROM credit_settlements p JOIN credit_customers c ON c.code=p.customer_code ORDER BY p.date DESC,p.id DESC'),
        stock:stockBalances(sales),stockCounts:list('SELECT c.*,i.name AS item FROM stock_counts c JOIN items i ON i.code=c.code ORDER BY c.id DESC'),
        adjustments:list('SELECT a.*,i.name FROM stock_adjustments a JOIN items i ON i.code=a.code ORDER BY a.id DESC'),
        documents:list('SELECT id,code,name FROM credit_documents ORDER BY id'),
        purchaseOrders:list('SELECT p.*,s.name AS supplier FROM purchase_orders p JOIN suppliers s ON s.id=p.supplier_id ORDER BY p.id DESC'),
        purchaseOrderLines:purchaseOrderLines(),
        grns:list(`SELECT g.*,s.name AS supplier,p.reference AS order_reference,SUM(l.quantity) AS units,SUM(COALESCE(l.landed_total,l.quantity*l.unit_cost)) AS total FROM goods_receipts g JOIN suppliers s ON s.id=g.supplier_id JOIN goods_receipt_lines l ON l.grn_id=g.id LEFT JOIN purchase_orders p ON p.id=g.purchase_order_id GROUP BY g.id ORDER BY g.id DESC`),
        grnLines:list('SELECT l.*,i.name AS item FROM goods_receipt_lines l JOIN items i ON i.code=l.code ORDER BY l.code'),
        bills:bills(),backupState,payments:list(`SELECT p.*,b.reference AS bill,s.name AS supplier FROM supplier_payments p
          JOIN supplier_bills b ON b.id=p.bill_id JOIN suppliers s ON s.id=b.supplier_id ORDER BY p.date DESC,p.id DESC`),report:report(from,to,sales)};
    }
    if (action === 'user') {
      const key=username(payload.username),name=required(payload.name,'display name'),password=payload.password;
      if (!['admin','cashier'].includes(payload.role) || (key==='admin'&&payload.role!=='admin')) throw Error('Select a valid role.');
      if (typeof password!=='string' || password.length<8 || password.length>128) throw Error('Password must contain 8 to 128 characters.');
      const salt=randomBytes(16).toString('hex'),hash=scryptSync(password,salt,32).toString('hex');
      if (key==='admin') db.prepare('INSERT OR REPLACE INTO users VALUES(?,?,?,?,?)').run(key,name,payload.role,salt,hash);
      else db.prepare('INSERT INTO users VALUES(?,?,?,?,?)').run(key,name,payload.role,salt,hash);
    } else if (action === 'voucher') {
      const code=required(payload.code,'voucher code',40).toUpperCase();
      if (!/^[A-Z0-9_.-]+$/.test(code)) throw Error('Use letters, numbers, dots, underscores or hyphens for voucher codes.');
      db.prepare('INSERT INTO gift_vouchers VALUES(?,?)').run(code,cents(payload.amount));
    } else if (['wastage','stock-adjustment','stock-count'].includes(action)) {
      const when=date(payload.date), posted=new Date().toISOString();
      if(when>day()||(action!=='wastage'&&when!==day()))throw Error('Use today’s date for stock counts and adjustments.');
      const records=payload.lines??[payload], sales=registerSales();
      if(!Array.isArray(records)||!records.length||records.length>100)throw Error('Add between 1 and 100 items.');
      if(new Set(records.map(line=>line.code)).size!==records.length)throw Error('Add each item once.');
      const stock=stockBalances(sales), allocate=inventory(sales);
      transaction(()=>{
        for(const line of records) {
          const code=required(line.code,'item code',40), item=stock.find(i=>i.code===code&&!i.deleted);
          if(!item)throw Error('Select an existing item.');
          const count=units(line.quantity,action==='stock-count');
          const cost=db.prepare('SELECT cost FROM items WHERE code=?').get(code).cost;
          if(action==='wastage') {
            if(count>item.balance)throw Error('Wastage exceeds available stock for '+code+'.');
            const lots=allocate(code,count);
            db.prepare('INSERT INTO wastage(code,date,quantity,cost,reason,posted_at,total_cost,unknown_cost) VALUES(?,?,?,?,?,?,?,?)')
              .run(code,when,count,null,required(line.reason,'reason'),posted,lots.reduce((sum,l)=>sum+(l.cost??0),0),Number(lots.some(l=>l.cost==null)));
          } else if(action==='stock-adjustment') {
            if(!['add','remove'].includes(line.direction))throw Error('Select an adjustment direction.');
            const delta=line.direction==='remove'?-count:count;
            if(delta<0&&count>item.balance)throw Error('Adjustment exceeds available stock for '+code+'.');
            db.prepare('INSERT INTO stock_adjustments(code,at,quantity,cost,reason) VALUES(?,?,?,?,?)')
              .run(code,posted,delta,delta>0&&cost!=null?cost*delta:null,required(line.reason,'reason'));
          } else {
            const delta=count-item.balance;
            db.prepare('INSERT INTO stock_counts(code,date,previous,quantity,adjustment,note,posted_at,opening_cost) VALUES(?,?,?,?,?,?,?,?)')
              .run(code,when,item.balance,count,delta,optional(line.reason??line.note,200),posted,delta>0&&cost!=null?cost*delta:null);
          }
        }
      });
    } else if (action === 'demo-items') {
      loadDemoItems();
    } else if (action === 'item') {
      const code = !payload.editing&&!payload.code?generateCode():required(payload.code,'item code',40).toUpperCase();
      const name = required(payload.name,'item name');
      if (!/^[A-Z0-9_.-]+$/.test(code)) throw Error('Use letters, numbers, dots, underscores or hyphens for the item code.');
      const barcode = optional(payload.barcode,64) || null;
      const collision = db.prepare('SELECT 1 FROM items WHERE (code=? OR barcode=?) AND code<>?').get(barcode,code,code);
      if (collision) throw Error('The barcode or item code is already used by another item.');
      if (!payload.editing && db.prepare('SELECT 1 FROM items WHERE code=?').get(code)) throw Error('An item with this code already exists.');
      const category = optionalId(payload.category_id), subcategory = optionalId(payload.subcategory_id);
      if (subcategory && !db.prepare('SELECT 1 FROM subcategories WHERE id=? AND category_id=?').get(subcategory,category))
        throw Error('Select a subcategory linked to this category.');
      const values = [name,barcode,cents(payload.price),payload.cost == null || payload.cost === '' ? null : cents(payload.cost,true),category,optionalId(payload.supplier_id),payload.active === false ? 0 : 1,subcategory,optionalId(payload.unit_id),optionalId(payload.distributor_id)];
      const previous=db.prepare('SELECT * FROM items WHERE code=?').get(code);
      transaction(()=>{
      if (payload.editing) {
        if (!db.prepare('UPDATE items SET name=?,barcode=?,price=?,cost=?,category_id=?,supplier_id=?,active=?,subcategory_id=?,unit_id=?,distributor_id=? WHERE code=? AND deleted=0').run(...values,code).changes)
          throw Error('The item could not be found.');
      } else db.prepare('INSERT INTO items(code,name,barcode,price,cost,category_id,supplier_id,active,subcategory_id,unit_id,distributor_id) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(code,...values);
        if(payload.editing&&previous&&commerce.priceFor(previous)!==cents(payload.price)) {
          const at=new Date().toISOString();
          commerce.receive({prices:[{id:randomUUID(),code,price:cents(payload.price),effective_at:at,created_at:at,device:registerDocument().deviceId}]});
        }
      });
    } else if (action === 'delete-item') {
      const code = required(payload.code,'item code',40);
      const item = stockBalances(registerSales()).find(i=>i.code===code&&!i.deleted);
      if (!item) throw Error('The item could not be found.');
      if (item.balance > 0) throw Error('Count or reconcile the remaining stock before deleting this item.');
      db.prepare('UPDATE items SET active=0,deleted=1 WHERE code=?').run(code);
    } else if (action === 'category') {
      const name = required(payload.name,'category name');
      if (payload.id) db.prepare('UPDATE categories SET name=? WHERE id=?').run(name,id(payload.id));
      else db.prepare('INSERT INTO categories(name) VALUES(?)').run(name);
    } else if (action === 'subcategory') {
      const category = id(payload.category_id), name = required(payload.name,'subcategory name');
      if (payload.id) {
        const key = id(payload.id);
        if (db.prepare('SELECT 1 FROM items WHERE subcategory_id=? AND category_id<>? LIMIT 1').get(key,category))
          throw Error('Move the linked items before changing this subcategory’s parent.');
        db.prepare('UPDATE subcategories SET category_id=?,name=? WHERE id=?').run(category,name,key);
      } else db.prepare('INSERT INTO subcategories(category_id,name) VALUES(?,?)').run(category,name);
    } else if (action === 'supplier') {
      const values = [required(payload.name,'supplier name'),optional(payload.phone,35),optional(payload.email,100),optional(payload.address,250),optional(payload.br,100)];
      transaction(()=>{
        if (payload.id) db.prepare('UPDATE suppliers SET name=?,phone=?,email=?,address=?,br=? WHERE id=?').run(...values,id(payload.id));
        else db.prepare('INSERT INTO suppliers(name,phone,email,address,br,code) VALUES(?,?,?,?,?,?)').run(...values,nextDocument('supplier','S',true));
      });
    } else if(action==='unit') {
      db.prepare('INSERT INTO units(name) VALUES(?)').run(required(payload.name,'unit of measure'));
    } else if(action==='branch') {
      const code=required(payload.code,'branch code',20).toUpperCase();
      if(!/^[A-Z0-9_-]+$/.test(code))throw Error('Use letters, numbers, hyphens or underscores.');
      db.prepare('UPDATE branch_settings SET code=? WHERE id=1').run(code);
    } else if(action==='distributor') {
      const values=[required(payload.name,'distributor name'),optional(payload.nic,20),optional(payload.phone,35),optional(payload.email,100),optional(payload.account,300),optional(payload.address,250)];
      transaction(()=>{
        if(payload.id)db.prepare('UPDATE distributors SET name=?,nic=?,phone=?,email=?,account=?,address=? WHERE id=?').run(...values,id(payload.id));
        else db.prepare('INSERT INTO distributors(name,nic,phone,email,account,address,code) VALUES(?,?,?,?,?,?,?)').run(...values,nextDocument('distributor','D',true));
      });
    } else if(action==='distributor-payment') {
      if(!methods.includes(payload.method))throw Error('Select a payment method.');
      transaction(()=>{
        const grn=id(payload.grn_id), amount=cents(payload.amount);
        const receipt=db.prepare('SELECT * FROM goods_receipts WHERE id=?').get(grn);
        const total=db.prepare('SELECT SUM(landed_total) AS total FROM goods_receipt_lines WHERE grn_id=?').get(grn).total??0;
        const paid=db.prepare('SELECT COALESCE(SUM(amount),0) AS paid FROM distributor_payments WHERE grn_id=?').get(grn).paid;
        const supplierPaid=db.prepare('SELECT COALESCE(SUM(amount),0) AS paid FROM grn_supplier_payments WHERE grn_id=?').get(grn).paid;
        const legacyPaid=receipt?db.prepare('SELECT COALESCE(SUM(p.amount),0) AS paid FROM supplier_payments p JOIN supplier_bills b ON b.id=p.bill_id WHERE b.supplier_id=? AND b.reference=?').get(receipt.supplier_id,receipt.reference).paid:0;
        if(!receipt?.distributor_id||amount>total-paid-supplierPaid-legacyPaid)throw Error('Payment exceeds distributor outstanding.');
        db.prepare('INSERT INTO distributor_payments(grn_id,date,amount,method,reference) VALUES(?,?,?,?,?)').run(grn,date(payload.date),amount,payload.method,optional(payload.reference,100));
      });
    } else if(action==='delete-grn') {
      transaction(()=>{
        const grn=id(payload.id);
        const receipt=db.prepare('SELECT * FROM goods_receipts WHERE id=?').get(grn);
        if(!receipt)throw Error('GRN not found.');
        const posted=timestamp(receipt.posted_at,receipt.date);
        const codes=new Set(list('SELECT code FROM goods_receipt_lines WHERE grn_id=?',grn).map(l=>l.code));
        if(registerSales().some(s=>(s.lines??[]).some(([code])=>codes.has(code))&&(!s.at||timestamp(s.at)>=posted)))throw Error('Items have sales history. Correct this receipt through stock adjustment.');
        for(const table of ['wastage','stock_counts','stock_adjustments'])
          if(list('SELECT * FROM '+table).some(r=>codes.has(r.code)&&timestamp(r.at??r.posted_at,r.date)>=posted))throw Error('Items have stock movements. Correct this receipt through stock adjustment.');
        if(db.prepare('SELECT 1 FROM supplier_payments p JOIN supplier_bills b ON b.id=p.bill_id WHERE b.supplier_id=? AND b.reference=?').get(receipt.supplier_id,receipt.reference)||db.prepare('SELECT 1 FROM grn_supplier_payments WHERE grn_id=?').get(grn)||db.prepare('SELECT 1 FROM distributor_payments WHERE grn_id=?').get(grn))throw Error('This GRN has settlements.');
        db.prepare('DELETE FROM goods_receipt_lines WHERE grn_id=?').run(grn);
        db.prepare('DELETE FROM goods_receipts WHERE id=?').run(grn);
        for(const code of codes) {
          const last=db.prepare('SELECT l.unit_cost FROM goods_receipt_lines l JOIN goods_receipts g ON g.id=l.grn_id WHERE l.code=? ORDER BY g.id DESC LIMIT 1').get(code);
          db.prepare('UPDATE items SET cost=? WHERE code=?').run(last?.unit_cost??null,code);
        }
      });
    } else if (action === 'credit-customer') {
      const code = required(payload.code,'account code',40).toUpperCase();
      if (!/^[A-Z0-9_.-]+$/.test(code)) throw Error('Use letters, numbers, dots, underscores or hyphens for the account code.');
      const previous=db.prepare('SELECT nic,additional_phone FROM credit_customers WHERE code=?').get(code);
      const nic=optional(payload.nic??previous?.nic,12).toUpperCase();
      if(nic&&!/^(?:\d{9}[VX]|\d{12})$/.test(nic))throw Error('Enter a valid Sri Lankan NIC number.');
      const values=[required(payload.name,'customer name'),optional(payload.phone,35),optional(payload.email,100),optional(payload.address,250),nic||null,optional(payload.additional_phone??previous?.additional_phone,35)];
      const documents=payload.documents??[];
      if(!Array.isArray(documents)||documents.length>5)throw Error('Attach up to five documents.');
      transaction(()=>{
        if(payload.editing) {
          if(!db.prepare('UPDATE credit_customers SET name=?,phone=?,email=?,address=?,nic=?,additional_phone=? WHERE code=?').run(...values,code).changes)throw Error('Customer not found.');
        } else db.prepare('INSERT INTO credit_customers(code,name,phone,email,address,nic,additional_phone) VALUES(?,?,?,?,?,?,?)').run(code,...values);
        for(const document of documents) {
          const name=required(document.name,'document filename',120);
          if(name!==path.win32.basename(name)||/[<>:"|?*]/.test(name)||typeof document.content!=='string'||document.content.length>7_000_000)throw Error('Choose a valid document up to 5 MB.');
          const bytes=Buffer.from(document.content,'base64');
          const valid=/\.pdf$/i.test(name)&&bytes.subarray(0,5).toString()==='%PDF-' ||
            /\.png$/i.test(name)&&bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a' ||
            /\.jpe?g$/i.test(name)&&bytes.subarray(0,3).toString('hex')==='ffd8ff';
          if(!valid||bytes.length>5*1024*1024)throw Error('Attach a PDF, PNG or JPEG up to 5 MB.');
          db.prepare('INSERT INTO credit_documents(code,name,mime,content) VALUES(?,?,?,?)').run(code,name,path.extname(name).toLowerCase(),bytes);
        }
      });
    } else if (action === 'credit-settlement') {
      const code = required(payload.code,'customer account',40), amount = cents(payload.amount);
      if (!methods.includes(payload.method)) throw Error('Select a payment method.');
      transaction(()=>{
        const customer = creditBalances(registerSales()).find(c=>c.code===code);
        if (!customer || amount > customer.balance) throw Error('Settlement exceeds the customer’s outstanding balance.');
        db.prepare('INSERT INTO credit_settlements(customer_code,date,amount,method,reference) VALUES(?,?,?,?,?)')
          .run(code,date(payload.date),amount,payload.method,optional(payload.reference,60));
      });
    } else if (action === 'grn' || action === 'purchase-order') {
      const ordering=action==='purchase-order';
      const supplier = id(payload.supplier_id), reference = ordering?optional(payload.reference,60):required(payload.reference,'GRN reference',60), received = date(payload.date);
      if (!Array.isArray(payload.lines) || !payload.lines.length || payload.lines.length>100) throw Error('Add between 1 and 100 received items.');
      if(!ordering&&received>day())throw Error('Received date cannot be in the future.');
      const discount=cents(payload.discount||'0',true),delivery=cents(payload.delivery||'0',true);
      const lines = payload.lines.map(line=>({code:required(line.code,'item',40),quantity:units(line.quantity,!ordering&&Number(line.free)>0),free:units(line.free||'0',true),cost:cents(line.cost,true),discount:line.discount_type==='percent'?Math.round(units(line.quantity,true)*cents(line.cost,true)*Number(line.discount||0)/100):cents(line.discount||'0',true)}));
      if (new Set(lines.map(line=>line.code)).size!==lines.length) throw Error('Enter each received item once.');
      for(const line of lines) {
        if(!Number.isSafeInteger(line.discount)||line.discount<0)throw Error('Enter a valid line discount.');
        line.net=line.quantity*line.cost-line.discount;
        if(!Number.isSafeInteger(line.net)||line.net<0)throw Error('Line discount exceeds the line cost, or the amount is too large.');
      }
      const subtotal=lines.reduce((sum,line)=>sum+line.net,0);
      if(!Number.isSafeInteger(subtotal+delivery)||discount>subtotal)throw Error('Check the total discount and delivery charges.');
      transaction(()=>{
        if(ordering) {
          const number=nextDocument('po','PO/'+branch()+'/',true);
          const order=db.prepare('INSERT INTO purchase_orders(supplier_id,date,reference,number,distributor_id,discount,delivery) VALUES(?,?,?,?,?,?,?)').run(supplier,received,reference||number,number,optionalId(payload.distributor_id),discount,delivery).lastInsertRowid;
          const allocated=db.prepare('SELECT 1 FROM items WHERE code=? AND supplier_id=? AND deleted=0');
          const insert=db.prepare('INSERT INTO purchase_order_lines(order_id,code,quantity,unit_cost,discount,free_quantity) VALUES(?,?,?,?,?,?)');
          for(const line of lines) {
            if(!payload.include_unallocated&&!allocated.get(line.code,supplier))throw Error('Allocate item '+line.code+' to the selected supplier first.');
            if(!db.prepare('SELECT 1 FROM items WHERE code=? AND deleted=0').get(line.code))throw Error('Select an existing item.');
            insert.run(order,line.code,line.quantity,line.cost,line.discount,line.free);
          }
          return;
        }
        const order=optionalId(payload.purchase_order_id);
        if(order) {
          if(!db.prepare('SELECT 1 FROM purchase_orders WHERE id=? AND supplier_id=?').get(order,supplier))throw Error('Select a purchase order for this supplier.');
          const remaining=new Map(purchaseOrderLines().filter(line=>line.order_id===order).map(line=>[line.code,line]));
          for(const line of lines)if(!remaining.has(line.code)||line.quantity>remaining.get(line.code).remaining||line.free>remaining.get(line.code).free_remaining)throw Error('Received quantity exceeds the order balance for '+line.code+'.');
        }
        const grn = db.prepare('INSERT INTO goods_receipts(supplier_id,date,reference,discount,delivery,posted_at,purchase_order_id,number,distributor_id) VALUES(?,?,?,?,?,?,?,?,?)').run(supplier,received,reference,discount,delivery,new Date().toISOString(),order,nextDocument('grn','GRN/'+branch()+'/',true),optionalId(payload.distributor_id)).lastInsertRowid;
        let cumulative=0,allocated=0;
        for (const line of lines) {
          cumulative+=line.net;
          const weight=subtotal?cumulative:lines.slice(0,lines.indexOf(line)+1).reduce((n,l)=>n+l.quantity+l.free,0);
          const denominator=subtotal||lines.reduce((n,l)=>n+l.quantity+l.free,0);
          const share=prorate(subtotal-discount+delivery,weight,denominator);
          const landed=share-allocated;allocated=share;
          if(!order&&!payload.include_unallocated&&!db.prepare('SELECT 1 FROM items WHERE code=? AND supplier_id=?').get(line.code,supplier))throw Error('Allocate item '+line.code+' to the selected supplier first.');
          if (!db.prepare('UPDATE items SET cost=? WHERE code=? AND deleted=0').run(line.cost,line.code).changes)throw Error('Select an existing item.');
          db.prepare('INSERT INTO goods_receipt_lines(grn_id,code,quantity,unit_cost,discount,landed_total,free_quantity) VALUES(?,?,?,?,?,?,?)').run(grn,line.code,line.quantity+line.free,line.cost,line.discount,landed,line.free);
        }
      });
    } else if (action === 'bill') {
      db.prepare('INSERT INTO supplier_bills(supplier_id,reference,date,amount) VALUES(?,?,?,?)')
        .run(id(payload.supplier_id),required(payload.reference,'invoice reference',60),date(payload.date),cents(payload.amount));
    } else if (action === 'payment') {
      const bill = id(payload.bill_id), amount = cents(payload.amount);
      if (!methods.includes(payload.method)) throw Error('Select a payment method.');
      db.exec('BEGIN IMMEDIATE');
      try {
        const balance = db.prepare(`SELECT b.amount-COALESCE(SUM(p.amount),0) AS due FROM supplier_bills b
          LEFT JOIN supplier_payments p ON p.bill_id=b.id WHERE b.id=? GROUP BY b.id`).get(bill)?.due;
        const linked=bills().find(b=>b.id===bill);
        if (balance == null || amount > (linked?.balance??balance)) throw Error('Payment exceeds the bill balance.');
        db.prepare('INSERT INTO supplier_payments(bill_id,date,amount,method,reference) VALUES(?,?,?,?,?)')
          .run(bill,date(payload.date),amount,payload.method,optional(payload.reference,60));
        db.exec('COMMIT');
      } catch (error) { db.exec('ROLLBACK'); throw error; }
    } else if (action === 'expense') {
      db.prepare('INSERT INTO expenses(date,description,amount) VALUES(?,?,?)').run(date(payload.date),required(payload.description,'expense description',180),cents(payload.amount));
    } else throw Error('Unsupported back office action.');
    generation++;
    if (!scheduled) scheduled = setImmediate(()=>{scheduled=null;mirror();});
    return true;
  }
  return {query,authenticate,close(){clearInterval(mirrorTimer);clearImmediate(scheduled);register.close();db.close();}};
}

module.exports = {openErp};
