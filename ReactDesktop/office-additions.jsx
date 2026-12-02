import {ReportButtons} from './report-ui.jsx';
import React, {useEffect, useState} from 'react';

const money = value => 'Rs. '+(value/100).toLocaleString('en-LK',{minimumFractionDigits:2,maximumFractionDigits:2});
const today = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Colombo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export function Table({headers,rows}) {
  return <div className="erp-table"><table><thead><tr>{headers.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((cells,i)=><tr key={i}>{cells.map((cell,j)=><td key={j}>{cell??'—'}</td>)}</tr>)}{!rows.length&&<tr><td colSpan={headers.length}>No records to show.</td></tr>}</tbody></table></div>;
}
export function Panel({title,children}) {return <section className="panel erp-panel"><h2>{title}</h2>{children}</section>;}
export function Form({children,onSubmit,busy,label='Save'}) {
  return <form className="erp-form" onSubmit={e=>{e.preventDefault();onSubmit(Object.fromEntries(new FormData(e.currentTarget)));}}>{children}<button className="primary" disabled={busy}>{label}</button></form>;
}
function Filter({data,children,onChange}) {
  return <div className="compact-fields"><label>From<input type="date" onChange={e=>onChange('from',e.target.value)}/></label><label>To<input type="date" onChange={e=>onChange('to',e.target.value)}/></label>{data&&<label>Supplier<select onChange={e=>onChange('supplier',e.target.value)}><option value="">All suppliers</option>{data.suppliers.map(s=><option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}</select></label>}{children}</div>;
}
const inRange=(record,filter)=>(!filter.from||record.date>=filter.from)&&(!filter.to||record.date<=filter.to)&&(!filter.supplier||String(record.supplier_id)===filter.supplier);

export function DistributorPage({tab,data,save,busy}) {
  const [edit,setEdit]=useState(null),[version,setVersion]=useState(0),[selected,setSelected]=useState('');
  const receipts=data.grns.filter(g=>g.distributor_id).map(g=>({...g,paid:(data.supplierGrns.find(r=>r.id===g.id)?.paid??0)+data.distributorPayments.filter(p=>p.grn_id===g.id).reduce((n,p)=>n+p.amount,0)}));
  const filtered=receipts.filter(g=>!selected||String(g.distributor_id)===selected);
  if(tab==='Distributor settlements')return <div className="erp-stack"><Panel title={'Distributor outstanding · '+money(filtered.reduce((n,g)=>n+g.total-g.paid,0))}>
    <label>Distributor<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">All distributors</option>{data.distributors.map(d=><option key={d.id} value={d.id}>{d.code} · {d.name}</option>)}</select></label>
    <Table headers={['GRN','Date','Distributor','Value','Paid','Outstanding']} rows={filtered.map(g=>[g.number??g.reference,g.date,data.distributors.find(d=>d.id===g.distributor_id)?.name,money(g.total),money(g.paid),money(g.total-g.paid)])}/>
  </Panel><Panel title="Record distributor settlement"><Form key={version} busy={busy} onSubmit={values=>save('distributor-payment',values,()=>setVersion(v=>v+1))}>
    <label>GRN<select name="grn_id" required><option value="">Select outstanding GRN</option>{filtered.filter(g=>g.total>g.paid).map(g=><option key={g.id} value={g.id}>{g.number??g.reference} · {money(g.total-g.paid)}</option>)}</select></label>
    <label>Date<input name="date" type="date" defaultValue={today()} required/></label><label>Amount (LKR)<input name="amount" inputMode="decimal" required/></label>
    <label>Method<select name="method">{['Cash','Card','Bank transfer','Cheque','Other'].map(m=><option key={m}>{m}</option>)}</select></label><label>Reference<input name="reference"/></label>
  </Form></Panel><Panel title="Settlement history"><Table headers={['Date','Distributor','GRN','Method','Reference','Amount']} rows={data.distributorPayments.filter(p=>!selected||String(p.distributor_id)===selected).map(p=>[p.date,p.distributor,p.number,p.method,p.reference,money(p.amount)])}/></Panel></div>;
  return <div className="erp-stack">{(tab==='Distributor registration'||edit)&&<Panel title={edit?'Edit distributor':'Register distributor'}><Form key={version+':'+(edit?.id??'new')} busy={busy} onSubmit={values=>save('distributor',{...values,id:edit?.id},()=>{setEdit(null);setVersion(v=>v+1);})}>
    <div className="compact-fields"><label>Distributor code<input value={edit?.code??data.nextDistributorCode} readOnly/></label>{[['name','Distributor name'],['nic','NIC'],['phone','Contact number'],['email','Email'],['account','Account details'],['address','Address']].map(([name,label])=><label key={name}>{label}<input name={name} type={name==='email'?'email':'text'} defaultValue={edit?.[name]??''} required={name==='name'}/></label>)}</div>
  </Form>{edit&&<button onClick={()=>setEdit(null)}>Cancel</button>}</Panel>}{tab==='Distributor details'&&<Panel title="Distributor details"><Table headers={['Code','Name','NIC','Contact','Email','Account','Address','Action']} rows={data.distributors.map(d=>[d.code,d.name,d.nic,d.phone,d.email,d.account,d.address,<button onClick={()=>setEdit(d)}>Edit</button>])}/></Panel>}</div>;
}

export function GrnSummary({data,save,busy}) {
  const [filter,setFilter]=useState({}),[selected,setSelected]=useState(null);
  const rows=data.grns.filter(g=>inRange(g,filter));
  return <div className="erp-stack"><Panel title={'GRN summary · '+money(rows.reduce((n,g)=>n+g.total,0))}><Filter data={data} onChange={(key,value)=>setFilter({...filter,[key]:value})}/>
    <Table headers={['Date','Transaction code','Supplier','Supplier invoice','Value','Actions']} rows={rows.map(g=>[g.date,g.number??'GRN #'+g.id,g.supplier,g.reference,money(g.total),<div className="erp-buttons"><ReportButtons title={g.number??g.reference} kind="grn" id={g.id}/><button onClick={()=>setSelected(g)}>View lines</button><button className="danger" disabled={busy} aria-label={'Delete '+g.reference} onClick={()=>{if(confirm('Delete this GRN and reverse its received stock?'))save('delete-grn',{id:g.id},()=>setSelected(null));}}>🗑 Delete</button></div>])}/>
  </Panel>{selected&&data.grns.some(g=>g.id===selected.id)&&<Panel title={selected.number??selected.reference}><p>Invoice discount {money(selected.discount)} · Other expenses {money(selected.delivery)}</p><Table headers={['Code','Item','Paid units','Free units','Cost','Discount','Landed total']} rows={data.grnLines.filter(l=>l.grn_id===selected.id).map(l=>[l.code,l.item,l.quantity-l.free_quantity,l.free_quantity,money(l.unit_cost),money(l.discount),money(l.landed_total??l.quantity*l.unit_cost)])}/></Panel>}</div>;
}

export function WastageReport({data}) {
  const [filter,setFilter]=useState({});
  const rows=data.wastage.filter(w=>inRange(w,filter));
  return <Panel title="Wastage report"><Filter onChange={(key,value)=>setFilter({...filter,[key]:value})}/><p>{rows.reduce((n,w)=>n+w.quantity,0)} units · Known cost {money(rows.reduce((n,w)=>n+(w.total_cost??(w.cost??0)*w.quantity),0))}</p><Table headers={['Date','Code','Item','Quantity','Cost','Reason']} rows={rows.map(w=>[w.date,w.code,w.name,w.quantity,w.total_cost==null&&w.cost==null?'Unknown':money(w.total_cost??w.cost*w.quantity),w.reason])}/></Panel>;
}

export function Connections({data,save,busy}) {
  const [config,setConfig]=useState(null),[message,setMessage]=useState(''),[showKey,setShowKey]=useState(false);
  async function refresh() {
    try {setConfig(await window.posWindow.sync('read'));} catch(error){setMessage(error.message);}
  }
  useEffect(()=>{refresh();const timer=setInterval(refresh,10000);return()=>clearInterval(timer);},[]);
  return <div className="erp-stack"><Panel title="Branch and POS identity"><Form busy={busy} onSubmit={values=>save('branch',values)}><label>Branch code<input name="code" defaultValue={data.branch} required/></label></Form><p>Device {config?.deviceId??'Loading…'}</p><p>{config?.status} · Revision {config?.revision??'—'}</p><p>Local IP addresses · {config?.addresses.join(', ')||'No network address detected'}</p><button onClick={refresh}>Check connection status</button></Panel>
    <Panel title="POS to POS sync over local IP">{config&&<Form busy={busy} onSubmit={async values=>{try{setConfig(await window.posWindow.sync('save',values));setMessage('Network settings saved.');}catch(error){setMessage(error.message);}}}>
      <label>Mode<select name="mode" defaultValue={config.mode}><option value="off">Off</option><option value="host">Host POS · Receive other POS sales</option><option value="terminal">Terminal POS · Connect to host</option></select></label>
      <label>Host IP address<input name="host" defaultValue={config.host} placeholder="192.168.1.10"/></label><label>Port<input name="port" type="number" min="1024" max="65535" defaultValue={config.port} required/></label>
      <label>Shared connection key<input name="token" type={showKey?'text':'password'} defaultValue={config.token} required minLength={16}/></label><button type="button" onClick={()=>setShowKey(value=>!value)}>{showKey?'Hide connection key':'Show connection key'}</button>
      <p>Set one POS to Host. On each other POS, enter the host IP, port and the same connection key. Use matching item codes on every POS. Sales, price changes and promotions sync every 10 seconds. Price changes apply to new invoice lines.</p>
      <p>Last successful sync · {config.lastSync?new Date(config.lastSync).toLocaleString():'Waiting for a connection'}</p>
    </Form>}<button onClick={async()=>{try{setConfig(await window.posWindow.sync('sync'));}catch(error){setMessage(error.message);}}}>Sync now</button>{message&&<p role="status">{message}</p>}</Panel>
    <Panel title="Connected POS records"><Table headers={['Device','Revision','Last received']} rows={(config?.peers??[]).map(p=>[p.device,p.revision,new Date(p.received_at).toLocaleString()])}/></Panel>
    <Panel title="Linked records"><Table headers={['Link','Linked','Needs allocation']} rows={[
      ['Items → Category',data.items.filter(i=>i.category_id).length,data.items.filter(i=>!i.category_id).length],
      ['Items → Subcategory',data.items.filter(i=>i.subcategory_id).length,data.items.filter(i=>!i.subcategory_id).length],
      ['Items → Supplier',data.items.filter(i=>i.supplier_id).length,data.items.filter(i=>!i.supplier_id).length],
      ['Items → Distributor',data.items.filter(i=>i.distributor_id).length,data.items.filter(i=>!i.distributor_id).length],
      ['Items → Unit of measure',data.items.filter(i=>i.unit_id).length,data.items.filter(i=>!i.unit_id).length]
    ]}/><Table headers={['Item code','Item','Category','Subcategory','Supplier','Distributor','Unit']} rows={data.items.map(i=>[i.code,i.name,i.category,i.subcategory,i.supplier,data.distributors.find(d=>d.id===i.distributor_id)?.name,data.units.find(u=>u.id===i.unit_id)?.name])}/></Panel>
  </div>;
}
