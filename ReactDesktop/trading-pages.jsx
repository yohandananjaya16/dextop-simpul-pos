import React, {useState} from 'react';
import {Panel,Table,Form} from './office-additions.jsx';

const money=value=>'Rs. '+(value/100).toLocaleString('en-LK',{minimumFractionDigits:2,maximumFractionDigits:2});
const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Colombo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const localInstant=()=>new Date(Date.now()+330*60000).toISOString().slice(0,16);
const price=value=>(value/100).toFixed(2);

function Outlet({data,save,busy}) {
  const profile=data.outlet??{};
  return <Panel title="Outlet and printed invoice details"><Form busy={busy} onSubmit={values=>save('save-outlet',values)}><div className="compact-fields">{[['name','Outlet name'],['phone','Contact number'],['email','Email'],['address','Address'],['registrationNumber','Registration / printed number'],['invoicePrefix','Invoice prefix'],['footer','Receipt footer']].map(([name,label])=><label key={name}>{label}<input name={name} defaultValue={profile[name]??''} required={name==='name'} type={name==='email'?'email':'text'}/></label>)}</div></Form></Panel>;
}

function PriceChanges({data,save,busy}) {
  const [lines,setLines]=useState([]),[code,setCode]=useState(''),[value,setValue]=useState(''),[search,setSearch]=useState(''),[error,setError]=useState('');
  const items=data.items.filter(i=>[i.code,i.name,i.barcode].some(v=>String(v??'').toLowerCase().includes(search.toLowerCase())));
  function add() {
    const item=data.items.find(i=>i.code===code);
    if(!item||!/^\d{1,8}(?:\.\d{1,2})?$/.test(value)){setError('Select an item and enter a valid price.');return;}
    setLines([...lines.filter(l=>l.code!==code),{code,name:item.name,old:item.price,price:value}]);setValue('');setCode('');setError('');
  }
  return <div className="erp-stack"><Panel title="Single or multiple price changes"><Form busy={busy||!lines.length} label="Save price changes" onSubmit={values=>save('price-change',{...values,lines},()=>setLines([]))}>
    <label>Effective date and time<input name="effective_at" type="datetime-local" defaultValue={localInstant()} required/></label>
    <div className="item-entry"><label>Search item<input value={search} onChange={e=>setSearch(e.target.value)}/></label><label>Item<select value={code} onChange={e=>{setCode(e.target.value);setValue(price(data.items.find(i=>i.code===e.target.value)?.price??0));}}><option value="">Select item</option>{items.map(i=><option key={i.code} value={i.code}>{i.code} · {i.name}</option>)}</select></label><label>New price (LKR)<input value={value} inputMode="decimal" onChange={e=>setValue(e.target.value)}/></label><button type="button" onClick={add}>＋ Add price change</button></div>
    {error&&<p role="alert">{error}</p>}<Table headers={['Code','Item','Current price','New price','Action']} rows={lines.map(l=>[l.code,l.name,money(l.old),money(Number(l.price)*100),<button type="button" onClick={()=>setLines(lines.filter(x=>x.code!==l.code))}>Remove</button>])}/>
  </Form></Panel><Panel title="Price change history"><Table headers={['Effective time','Code','Item','Price','Origin POS']} rows={data.priceEvents.map(p=>[new Date(p.effective_at).toLocaleString('en-LK'),p.code,p.name??'Item not registered on this POS',money(p.price),p.device])}/></Panel></div>;
}

function Promotions({scope,data,save,busy}) {
  const [version,setVersion]=useState(0);
  const labels={item:'Item',category:'Category',bill:'Bill value'};
  return <div className="erp-stack"><Panel title={labels[scope]+' promotion'}><Form key={version} busy={busy} onSubmit={values=>save('promotion',{...values,scope},()=>setVersion(v=>v+1))}>
    <div className="compact-fields"><label>Promotion name<input name="name" required/></label>
    {scope!=='bill'&&<label>{labels[scope]}<select name="target" required><option value="">Select {scope}</option>{(scope==='item'?data.items:data.categories).map(i=><option key={i.code??i.id} value={scope==='item'?i.code:i.name}>{scope==='item'?i.code+' · ':''}{i.name}</option>)}</select></label>}
    <label>Discount type<select name="discount_type"><option value="percent">Percent (%)</option><option value="amount">Amount (LKR)</option></select></label><label>Discount value<input name="value" inputMode="decimal" required/></label>
    {scope==='bill'&&<label>Minimum bill value (LKR)<input name="minimum" inputMode="decimal" required/></label>}
    <label>Starts<input type="datetime-local" name="starts_at" defaultValue={localInstant()} required/></label><label>Ends<input type="datetime-local" name="ends_at" required/></label></div>
    <small>{scope==='bill'?'The best qualifying bill discount is applied after item promotions.':'The best matching item or category discount is applied per unit.'}</small>
  </Form></Panel><Panel title="Promotion history"><Table headers={['Promotion','Target','Discount','Minimum bill','Start','End','Status','Action']} rows={data.promotions.filter(p=>p.scope===scope).map(p=>[p.name,p.target||'All bills',p.discount_type==='percent'?(p.value/100)+'%':money(p.value),money(p.minimum),new Date(p.starts_at).toLocaleString('en-LK'),new Date(p.ends_at).toLocaleString('en-LK'),p.active?'Enabled':'Disabled',<button disabled={busy} onClick={()=>save('promotion-status',{id:p.id,active:!p.active})}>{p.active?'Disable':'Enable'}</button>])}/></Panel></div>;
}

function SupplierPayments({data,save,busy}) {
  const [supplier,setSupplier]=useState(''),[version,setVersion]=useState(0);
  const receipts=data.supplierGrns.filter(g=>String(g.supplier_id)===supplier),payments=data.supplierGrnPayments.filter(p=>String(p.supplier_id)===supplier);
  const outstanding=receipts.reduce((n,g)=>n+g.total-g.paid-g.distributor_paid,0);
  return <div className="erp-stack"><Panel title="Supplier GRN payments"><label>Supplier<select value={supplier} onChange={e=>setSupplier(e.target.value)}><option value="">Select supplier</option>{data.suppliers.map(s=><option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}</select></label><p>Outstanding · {money(outstanding)}</p><Table headers={['Date','GRN','Invoice','Value','Supplier paid','Distributor paid','Outstanding']} rows={receipts.map(g=>[g.date,g.number,g.reference,money(g.total),money(g.paid),money(g.distributor_paid),money(g.total-g.paid-g.distributor_paid)])}/></Panel>
    <Panel title="Settle supplier GRN"><Form key={supplier+':'+version} busy={busy||!supplier} onSubmit={values=>save('supplier-grn-payment',values,()=>setVersion(v=>v+1))}>
      <div className="compact-fields"><label>Outstanding GRN<select name="grn_id" required><option value="">Select GRN</option>{receipts.filter(g=>g.total>g.paid+g.distributor_paid).map(g=><option key={g.id} value={g.id}>{g.number} · {g.reference} · {money(g.total-g.paid-g.distributor_paid)}</option>)}</select></label><label>Date<input type="date" name="date" defaultValue={day()} required/></label><label>Amount (LKR)<input name="amount" required/></label><label>Method<select name="method">{['Cash','Card','Bank transfer','Cheque','Other'].map(m=><option key={m}>{m}</option>)}</select></label><label>Reference<input name="reference"/></label></div>
    </Form></Panel><Panel title="Payment history"><Table headers={['Date','GRN','Invoice','Method','Reference','Amount']} rows={payments.map(p=>[p.date,p.number,p.invoice,p.method,p.reference,money(p.amount)])}/></Panel>
    {supplier&&<Panel title="Earlier manual supplier bills"><Table headers={['Date','Invoice','Amount','Balance']} rows={data.bills.filter(b=>String(b.supplier_id)===supplier).map(b=>[b.date,b.reference,money(b.amount),money(b.balance)])}/></Panel>}
  </div>;
}

function Settlements({data,save,busy}) {
  const [customer,setCustomer]=useState(''),[version,setVersion]=useState(0);
  const selected=data.creditCustomers.find(c=>c.code===customer);
  return <div className="erp-stack"><Panel title="Credit customer settlement"><label>Customer<select value={customer} onChange={e=>setCustomer(e.target.value)}><option value="">Select customer</option>{data.creditCustomers.map(c=><option key={c.code} value={c.code}>{c.code} · {c.name} · {c.phone}</option>)}</select></label><p>Outstanding · {money(selected?.balance??0)}</p><Form key={customer+version} busy={busy||!customer} onSubmit={values=>save('credit-settlement',{...values,code:customer},()=>setVersion(v=>v+1))}><div className="compact-fields"><label>Date<input name="date" type="date" defaultValue={day()} required/></label><label>Amount (LKR)<input name="amount" required/></label><label>Method<select name="method">{['Cash','Card','Bank transfer','Cheque','Other'].map(m=><option key={m}>{m}</option>)}</select></label><label>Reference<input name="reference"/></label></div></Form></Panel><Panel title="Settlement history"><Table headers={['Date','Customer','Method','Reference','Amount']} rows={data.creditSettlements.filter(p=>p.customer_code===customer).map(p=>[p.date,p.customer,p.method,p.reference,money(p.amount)])}/></Panel></div>;
}

function SaleModes({data}) {
  const [mode,setMode]=useState('');
  const sales=data.report.sales.filter(s=>!mode||s.payments.some(p=>p.method===mode));
  const modes=[...new Set(data.report.sales.flatMap(s=>s.payments.map(p=>p.method)))];
  return <Panel title="Sales by payment mode"><label>Payment mode<select value={mode} onChange={e=>setMode(e.target.value)}><option value="">All modes</option>{modes.map(m=><option key={m}>{m}</option>)}</select></label><Table headers={['Invoice','Date','Sale total','Cash','Card','Other payment modes']} rows={sales.map(s=>[String(s.number),new Date(s.at).toLocaleString('en-LK'),money(s.amount),money(s.payments.filter(p=>p.method==='Cash').reduce((n,p)=>n+p.amount,0)),money(s.payments.filter(p=>p.method==='Card').reduce((n,p)=>n+p.amount,0)),s.payments.filter(p=>!['Cash','Card'].includes(p.method)).map(p=>p.method+' '+money(p.amount)).join(' · ')])}/></Panel>;
}

export function TradingPages({tab,...props}) {
  if(tab==='Outlet details')return <Outlet {...props}/>;
  if(tab==='Price changes')return <PriceChanges {...props}/>;
  if(tab==='Supplier payments')return <SupplierPayments {...props}/>;
  if(tab==='Customer settlements')return <Settlements {...props}/>;
  if(tab==='Sale modes')return <SaleModes {...props}/>;
  return <Promotions key={tab} scope={{'Item promotions':'item','Category promotions':'category','Bill promotions':'bill'}[tab]} {...props}/>;
}
