const {randomUUID} = require('node:crypto');

function installCommerce(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS outlet_profile (id INTEGER PRIMARY KEY CHECK(id=1), document TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS price_events (id TEXT PRIMARY KEY, code TEXT NOT NULL, price INTEGER NOT NULL CHECK(price>=0), effective_at TEXT NOT NULL, created_at TEXT NOT NULL, device TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS effective_item_prices ON price_events(code,effective_at DESC,created_at DESC,id DESC);
    CREATE TABLE IF NOT EXISTS promotions (id TEXT PRIMARY KEY, name TEXT NOT NULL, scope TEXT NOT NULL, target TEXT NOT NULL, discount_type TEXT NOT NULL, value INTEGER NOT NULL, minimum INTEGER NOT NULL, starts_at TEXT NOT NULL, ends_at TEXT NOT NULL, active INTEGER NOT NULL, updated_at TEXT NOT NULL, device TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS grn_supplier_payments (id INTEGER PRIMARY KEY, grn_id INTEGER NOT NULL REFERENCES goods_receipts(id), date TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>0), method TEXT NOT NULL, reference TEXT NOT NULL);
  `);
}

function createCommerce({db,document,transaction,cents,date,id,required,optional}) {
  const list=(sql,...args)=>db.prepare(sql).all(...args);
  const device=()=>document().deviceId;
  function instant(value) {
    const text=required(value,'date and time',40);
    const parsed=new Date(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(text)?text+':00+05:30':text);
    if(!Number.isFinite(parsed.getTime()))throw Error('Enter a valid date and time.');
    return parsed.toISOString();
  }
  function validatePrice(event) {
    required(event.id,'price event ID',100);required(event.code,'item code',40);required(event.device,'device ID',100);
    if(!Number.isSafeInteger(event.price)||event.price<0||event.price>9999999999)throw Error('Invalid selling price.');
    instant(event.effective_at);instant(event.created_at);
  }
  function validatePromotion(p) {
    required(p.id,'promotion ID',100);required(p.name,'promotion name');required(p.device,'device ID',100);
    if(!['item','category','bill'].includes(p.scope)||!['amount','percent'].includes(p.discount_type))throw Error('Choose a promotion scope and discount type.');
    optional(p.target,100);
    if(p.scope!=='bill'&&!p.target)throw Error('Select a promotion item or category.');
    if(!Number.isSafeInteger(p.value)||p.value<=0||p.value>(p.discount_type==='percent'?10000:9999999999)||!Number.isSafeInteger(p.minimum)||p.minimum<0)throw Error('Enter a valid discount and minimum bill value.');
    if(instant(p.ends_at)<=instant(p.starts_at))throw Error('Promotion end must be after its start.');
    instant(p.updated_at);
    if(![0,1].includes(p.active))throw Error('Invalid promotion status.');
  }
  function receive(changes={}) {
    const prices=changes.prices??[],promotions=changes.promotions??[];
    if(!Array.isArray(prices)||!Array.isArray(promotions)||prices.length>100000||promotions.length>10000)throw Error('Invalid pricing sync.');
    for(const event of prices) {
      validatePrice(event);
      db.prepare('INSERT OR IGNORE INTO price_events(id,code,price,effective_at,created_at,device) VALUES(?,?,?,?,?,?)').run(event.id,event.code,event.price,event.effective_at,event.created_at,event.device);
    }
    for(const p of promotions) {
      validatePromotion(p);
      db.prepare(`INSERT INTO promotions VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
        name=excluded.name,scope=excluded.scope,target=excluded.target,discount_type=excluded.discount_type,value=excluded.value,minimum=excluded.minimum,starts_at=excluded.starts_at,ends_at=excluded.ends_at,active=excluded.active,updated_at=excluded.updated_at,device=excluded.device
        WHERE excluded.updated_at>promotions.updated_at OR (excluded.updated_at=promotions.updated_at AND excluded.device>promotions.device)`)
        .run(p.id,p.name,p.scope,p.target,p.discount_type,p.value,p.minimum,p.starts_at,p.ends_at,p.active,p.updated_at,p.device);
    }
  }
  const priceQuery=db.prepare('SELECT price FROM price_events WHERE code=? AND effective_at<=? ORDER BY effective_at DESC,created_at DESC,id DESC LIMIT 1');
  const priceFor=(item,at=new Date().toISOString())=>priceQuery.get(item.code,at)?.price??item.price;
  const outlet=()=>{const saved=db.prepare('SELECT document FROM outlet_profile WHERE id=1').get();return saved?JSON.parse(saved.document):null;};
  function extras() {
    return {outlet:outlet(),priceEvents:list('SELECT p.*,i.name FROM price_events p LEFT JOIN items i ON i.code=p.code ORDER BY effective_at DESC,created_at DESC'),promotions:list('SELECT * FROM promotions ORDER BY starts_at DESC'),
      supplierGrns:list(`SELECT g.*,s.name AS supplier,SUM(COALESCE(l.landed_total,l.quantity*l.unit_cost)) AS total,COALESCE((SELECT SUM(p.amount) FROM grn_supplier_payments p WHERE p.grn_id=g.id),0)+COALESCE((SELECT SUM(p.amount) FROM supplier_payments p JOIN supplier_bills b ON b.id=p.bill_id WHERE b.supplier_id=g.supplier_id AND b.reference=g.reference),0) AS paid,
        COALESCE((SELECT SUM(p.amount) FROM distributor_payments p WHERE p.grn_id=g.id),0) AS distributor_paid
        FROM goods_receipts g JOIN suppliers s ON s.id=g.supplier_id JOIN goods_receipt_lines l ON l.grn_id=g.id GROUP BY g.id ORDER BY g.date DESC,g.id DESC`),
      supplierGrnPayments:list('SELECT p.*,g.supplier_id,g.number,g.reference AS invoice,s.name AS supplier FROM grn_supplier_payments p JOIN goods_receipts g ON g.id=p.grn_id JOIN suppliers s ON s.id=g.supplier_id ORDER BY p.date DESC,p.id DESC')};
  }
  function query(action,payload={}) {
    if(action==='pricing')return {value:list('SELECT * FROM promotions WHERE active=1')};
    if(action==='outlet')return {value:outlet()};
    if(action==='network-changes')return {value:{prices:list('SELECT * FROM price_events'),promotions:list('SELECT * FROM promotions')}};
    if(action==='save-outlet') {
      const profile={name:required(payload.name,'outlet name'),phone:optional(payload.phone,35),email:optional(payload.email,100),address:optional(payload.address,250),registrationNumber:optional(payload.registrationNumber,60),invoicePrefix:optional(payload.invoicePrefix,20),footer:optional(payload.footer,250)};
      db.prepare('INSERT INTO outlet_profile VALUES(1,?) ON CONFLICT(id) DO UPDATE SET document=excluded.document').run(JSON.stringify(profile));
    } else if(action==='price-change') {
      if(!Array.isArray(payload.lines)||!payload.lines.length||payload.lines.length>1000)throw Error('Add between 1 and 1000 price changes.');
      if(new Set(payload.lines.map(l=>l.code)).size!==payload.lines.length)throw Error('Add each item once.');
      const effective=instant(payload.effective_at),created=new Date().toISOString();
      transaction(()=>{
        for(const line of payload.lines) {
          const code=required(line.code,'item code',40);
          if(!db.prepare('SELECT 1 FROM items WHERE code=? AND deleted=0').get(code))throw Error('Select an existing item.');
          receive({prices:[{id:randomUUID(),code,price:cents(line.price,true),effective_at:effective,created_at:created,device:device()}]});
        }
      });
    } else if(action==='promotion') {
      const p={id:payload.id||randomUUID(),name:required(payload.name,'promotion name'),scope:payload.scope,target:String(payload.target??''),discount_type:payload.discount_type,value:cents(payload.value),minimum:cents(payload.minimum||'0',true),starts_at:instant(payload.starts_at),ends_at:instant(payload.ends_at),active:payload.active===false?0:1,updated_at:new Date().toISOString(),device:device()};
      if(p.scope==='item'&&!db.prepare('SELECT 1 FROM items WHERE code=? AND deleted=0').get(p.target))throw Error('Select an item.');
      if(p.scope==='category'&&!db.prepare('SELECT 1 FROM categories WHERE name=?').get(p.target))throw Error('Select a category.');
      receive({promotions:[p]});
    } else if(action==='promotion-status') {
      const p=db.prepare('SELECT * FROM promotions WHERE id=?').get(required(payload.id,'promotion ID',100));
      if(!p)throw Error('Promotion not found.');
      receive({promotions:[{...p,active:payload.active?1:0,updated_at:new Date().toISOString(),device:device()}]});
    } else if(action==='supplier-grn-payment') {
      const methods=['Cash','Card','Bank transfer','Cheque','Other'];
      if(!methods.includes(payload.method))throw Error('Select a payment method.');
      transaction(()=>{
        const grn=id(payload.grn_id),amount=cents(payload.amount);
        const receipt=extras().supplierGrns.find(g=>g.id===grn);
        if(!receipt||amount>receipt.total-receipt.paid-receipt.distributor_paid)throw Error('Payment exceeds the outstanding GRN balance.');
        db.prepare('INSERT INTO grn_supplier_payments(grn_id,date,amount,method,reference) VALUES(?,?,?,?,?)').run(grn,date(payload.date),amount,payload.method,optional(payload.reference,100));
      });
    } else return null;
    return {value:true,changed:true};
  }
  return {query,receive,priceFor,extras,outlet};
}
module.exports={installCommerce,createCommerce};
