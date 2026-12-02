import {TradingPages} from './trading-pages.jsx';
import {ReportButtons} from './report-ui.jsx';
import React, { useCallback, useEffect, useState } from 'react';

import { DistributorPage, GrnSummary, WastageReport, Connections } from './office-additions.jsx';

const money = value => value == null ? '—' : 'Rs. ' + (value / 100).toLocaleString('en-LK',{minimumFractionDigits:2,maximumFractionDigits:2});
const today = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Colombo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const amount = value => value == null ? '' : (value / 100).toFixed(2);
const dateTime = value => new Date(value).toLocaleString('en-LK',{timeZone:'Asia/Colombo',dateStyle:'medium',timeStyle:'short'});
const sections={
  Performance:['Overview','Sales','Sale modes','Profit'],
  Catalog:['POS items','Item registration','Categories','Units of measure'],
  Purchasing:['Supplier overview','Supplier registration','Distributor registration','Distributor details','Distributor settlements','Purchase Order','PO-based GRN','GRN','GRN summary','Supplier payments','Payments'],
  Inventory:['Stock balance','Stock count','Stock adjustment','Wastage','Wastage report'],
  Customers:['Credit customers','Credit customer registration','Customer settlements'],
  Pricing:['Price changes','Item promotions','Category promotions','Bill promotions'],
  Administration:['Outlet details','Gift vouchers','Users','Connections and sync']
};

async function call(action, payload) {
  const response = await window.posWindow.erp(action,payload);
  if (response.error) throw Error(response.error);
  return response.value;
}

function Grid({columns,rows,empty='No records to show.'}) {
  return <div className="erp-table"><table><thead><tr>{columns.map(name=><th key={name}>{name}</th>)}</tr></thead>
    <tbody>{rows.length ? rows.map(({key,values})=><tr key={key}>{values.map((value,index)=><td key={index}>{value ?? '—'}</td>)}</tr>)
      : <tr><td colSpan={columns.length} className="muted">{empty}</td></tr>}</tbody></table></div>;
}
const row = (key,...values) => ({key,values});
function Field({label,name,type='text',value='',required=false,readOnly=false,onChange}) {
  return <label>{label}<input name={name} type={type} defaultValue={value} required={required} readOnly={readOnly} onChange={onChange} inputMode={type==='text'&&/amount|price|cost/.test(name)?'decimal':undefined}/></label>;
}
function Choice({label,name,options,value='',required=false,onChange}) {
  return <label>{label}<select name={name} defaultValue={value} required={required} onChange={onChange}><option value="">Select {label.toLowerCase()}</option>
    {options.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>;
}
function EditForm({children,submit,label='Save',busy,cancel}) {
  return <form className="erp-form" onSubmit={e=>{e.preventDefault();submit(Object.fromEntries(new FormData(e.currentTarget)));}}>
    {children}<div className="erp-buttons"><button className="primary" disabled={busy}>{label}</button>{cancel&&<button type="button" onClick={cancel}>Cancel</button>}</div>
  </form>;
}
function Panel({title,children}) { return <section className="panel erp-panel"><h2>{title}</h2>{children}</section>; }

function ItemPage({data,save,busy,registration,edit,setEdit}) {
  const [detail,setDetail] = useState(null);
  const [category,setCategory] = useState(String(edit?.category_id??''));
  const [version,setVersion] = useState(0);
  const [search,setSearch] = useState('');
  const [categoryFilter,setCategoryFilter]=useState('');
  const [subcategoryFilter,setSubcategoryFilter]=useState('');
  const selected = data.items.find(i=>i.code===detail);
  const items = data.items.filter(i=>(!categoryFilter||String(i.category_id)===categoryFilter) &&
    (!subcategoryFilter||String(i.subcategory_id)===subcategoryFilter) &&
    [i.code,i.name,i.barcode,i.category,i.subcategory].some(value=>value?.toLowerCase().includes(search.trim().toLowerCase())));
  function startEdit(item) {setEdit(item);}
  function reset() {setEdit(null);setCategory('');setVersion(v=>v+1);}
  return registration ? <Panel title={edit?'Edit '+edit.name:'Create item'}>
    <EditForm key={version} busy={busy||(!edit&&!data.nextItemCode)} submit={values=>save('item',{...values,code:edit?.code,editing:!!edit,active:values.active==='yes'},reset)} cancel={edit?reset:null}>
      <div className="compact-fields">
      <Choice label="Category" name="category_id" value={edit?.category_id??''} options={data.categories.map(c=>[c.id,c.name])} onChange={event=>setCategory(event.target.value)}/>
      <Choice key={category} label="Subcategory" name="subcategory_id" value={String(edit?.category_id??'')===category?edit?.subcategory_id??'':''} options={data.subcategories.filter(s=>String(s.category_id)===category).map(s=>[s.id,s.name])}/>
      <label>Item code<input readOnly value={edit?.code??data.nextItemCode??''} /></label>
      <Field label="Item name" name="name" value={edit?.name} required/>
      <Field label="Barcode" name="barcode" value={edit?.barcode??''}/>
      <Choice label="Unit of measure" name="unit_id" value={edit?.unit_id??''} options={data.units.map(u=>[u.id,u.name])}/><Choice label="Distributor" name="distributor_id" value={edit?.distributor_id??''} options={data.distributors.map(d=>[d.id,d.name])}/><Field label="MRP / Selling price (LKR)" name="price" value={amount(edit?.price)} required/>
      <Field label="Unit cost (LKR, optional)" name="cost" value={amount(edit?.cost)}/>
      <Choice label="Supplier" name="supplier_id" value={edit?.supplier_id??''} options={data.suppliers.map(s=>[s.id,s.name])}/>
      <Choice label="Available on POS" name="active" value={edit?.active===0?'no':'yes'} options={ [['yes','Active'],['no','Inactive']] } required/>
      </div>
      {!edit&&<small>{data.nextItemCode?'Item code is assigned when saved.':'No six-digit item codes are available.'}</small>}
    </EditForm>
    {!edit&&<div><button type="button" disabled={busy} onClick={()=>{
      if(confirm('Add demo items to the catalog for each category and subcategory?'))save('demo-items',{});
    }}>Load demo items</button></div>}
  </Panel> : <div className="erp-stack"><Panel title="Item catalog">
    <div className="compact-fields">
      <label>Item name, code or barcode<input type="search" value={search} onChange={e=>setSearch(e.target.value)}/></label>
      <label>Category<select value={categoryFilter} onChange={e=>{setCategoryFilter(e.target.value);setSubcategoryFilter('');}}><option value="">All categories</option>{data.categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label>Subcategory<select value={subcategoryFilter} onChange={e=>setSubcategoryFilter(e.target.value)}><option value="">All subcategories</option>{data.subcategories.filter(s=>!categoryFilter||String(s.category_id)===categoryFilter).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
    </div>
    <Grid columns={['Code','Item','Category','Price','Status','Action']} rows={items.map(i=>row(i.code,i.code,i.name,[i.category,i.subcategory].filter(Boolean).join(' / '),money(i.price),i.active?'Active':'Inactive',<button onClick={()=>setDetail(i.code)}>View details</button>))}/>
  </Panel>{selected&&<Panel title={selected.name+' · '+selected.code}>
    <p>Barcode {selected.barcode||'—'} · Supplier {selected.supplier||'—'}</p>
    <p>Category {[selected.category,selected.subcategory].filter(Boolean).join(' / ')||'—'}</p>
    <p>Selling price {money(selected.price)} · Unit cost {money(selected.cost)} · Stock {data.stock.find(i=>i.code===selected.code)?.balance??0}</p>
    <div className="erp-buttons"><button onClick={()=>startEdit(selected)}>✎ Edit item</button><button className="danger" disabled={busy} onClick={()=>{
      if (confirm('Remove '+selected.name+' from the item register? Its invoice history will be retained.'))
        save('delete-item',{code:selected.code},()=>{setDetail(null);reset();});
    }}>Delete item</button></div>
  </Panel>}</div>;
}
function Directory({type,records,save,busy,mode,selected,onEdit,nextCode}) {
  const [localEdit,setLocalEdit] = useState(null);
  const [version,setVersion] = useState(0);
  const edit=mode?selected:localEdit;
  const setEdit=onEdit??setLocalEdit;
  const supplier = type==='supplier';
  return <div className="erp-columns"><Panel title={(edit?'Edit ':'Create ')+type}>
    <EditForm key={version+':'+(edit?.id??type)} busy={busy} submit={values=>save(type,{...values,id:edit?.id},()=>{setEdit(null);setVersion(n=>n+1);})} cancel={edit?()=>setEdit(null):null}>
      {supplier&&<label>Supplier code<input value={edit?.code??nextCode??''} readOnly/></label>}<Field label="Name" name="name" value={edit?.name} required/>
      {supplier&&<><Field label="BR number" name="br" value={edit?.br}/><Field label="Phone" name="phone" type="tel" value={edit?.phone}/><Field label="Email" name="email" type="email" value={edit?.email}/><Field label="Address" name="address" value={edit?.address}/></>}
    </EditForm>
  </Panel>{!mode&&<Panel title={supplier?'Suppliers':'Categories'}>
    <Grid columns={supplier?['Name','Phone','Email','Address','Action']:['Name','Action']} rows={records.map(x=>row(x.id,x.name,...(supplier?[x.phone,x.email,x.address]:[]),<button onClick={()=>setEdit(x)}>Edit</button>))}/>
  </Panel>}</div>;
}

function Categories({data,save,busy}) {
  const [edit,setEdit] = useState(null), [version,setVersion] = useState(0);
  return <div className="erp-stack">
    <Directory type="category" records={data.categories} save={save} busy={busy}/>
    <div className="erp-columns"><Panel title={edit?'Edit subcategory':'Create subcategory'}>
      <EditForm key={version} busy={busy} submit={values=>save('subcategory',{...values,id:edit?.id},()=>{setEdit(null);setVersion(v=>v+1);})}>
        <Choice label="Parent category" name="category_id" value={edit?.category_id??''} options={data.categories.map(c=>[c.id,c.name])} required/>
        <Field label="Subcategory name" name="name" value={edit?.name} required/>
      </EditForm>
    </Panel><Panel title="Linked subcategories"><Grid columns={['Parent category','Subcategory','Action']} rows={data.subcategories.map(s=>row(s.id,s.category,s.name,
      <button onClick={()=>{setEdit(s);setVersion(v=>v+1);}}>Edit</button>))}/></Panel></div>
  </div>;
}

function CreditCustomers({data,save,busy,registration,edit,setEdit}) {
  const [version,setVersion] = useState(0), [settle,setSettle] = useState('');
  const [search,setSearch]=useState(''), [history,setHistory]=useState(null), [invoice,setInvoice]=useState(null), [problem,setProblem]=useState('');
  const [files,setFiles]=useState([]), [reading,setReading]=useState(false);
  const methods = ['Cash','Card','Bank transfer','Cheque','Other'];
  const customers=data.creditCustomers.filter(c=>[c.nic,c.code,c.name,c.phone].some(value=>value?.toLowerCase().includes(search.trim().toLowerCase())));
  async function saveCustomer(values) {
    setReading(true);setProblem('');
    try {
      if(files.length>5 || files.some(file=>file.size>5*1024*1024))throw Error('Attach up to five documents, each up to 5 MB.');
      const documents=await Promise.all(files.map(file=>new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve({name:file.name,content:String(reader.result).split(',')[1]});
        reader.onerror=()=>reject(Error('Could not read '+file.name+'.'));
        reader.readAsDataURL(file);
      })));
      await save('credit-customer',{...values,editing:!!edit,documents},()=>{setEdit(null);setFiles([]);setVersion(v=>v+1);});
    } catch(error) {setProblem(error.message);}
    finally {setReading(false);}
  }
  async function viewHistory(customer) {
    setProblem('');setInvoice(null);
    try {setHistory({customer,sales:await call('customer-history',{code:customer.code})});}
    catch(error){setProblem(error.message);}
  }
  async function saveDocument(document) {
    try {await window.posWindow.saveCustomerDocument(document.id);}
    catch(error){setProblem(error.message);}
  }
  return registration ? (
    <Panel title={edit?'Edit credit customer':'Register credit customer'}>
      <EditForm key={version} busy={busy||reading} submit={saveCustomer} cancel={edit?()=>{setEdit(null);setFiles([]);setVersion(v=>v+1);}:null}>
        <Field label="Account code" name="code" value={edit?.code} required readOnly={!!edit}/>
        <Field label="NIC number" name="nic" value={edit?.nic??''} required={!edit}/>
        <Field label="Customer name" name="name" value={edit?.name} required/>
        <Field label="Phone" name="phone" type="tel" value={edit?.phone} required={!edit}/>
        <Field label="Additional contact number" name="additional_phone" type="tel" value={edit?.additional_phone}/>
        <Field label="Email" name="email" type="email" value={edit?.email}/>
        <Field label="Address" name="address" value={edit?.address}/>
        <label>Attach documents<input type="file" multiple accept=".pdf,.png,.jpg,.jpeg" onChange={event=>setFiles([...event.target.files])}/></label>
        <small>PDF, PNG or JPEG. Up to five files per save, 5 MB each.</small>
      </EditForm>
      {edit&&data.documents.filter(d=>d.code===edit.code).map(d=><button key={d.id} onClick={()=>saveDocument(d)}>Save copy · {d.name}</button>)}
      {problem&&<p role="alert">{problem}</p>}
    </Panel>) : <div className="erp-columns"><div className="erp-stack">
    <Panel title="Credit customer settlement">
      <EditForm key={'settle-'+settle+version} busy={busy} label="Record settlement" submit={values=>save('credit-settlement',values,()=>{setSettle('');setVersion(v=>v+1);})}>
        <Choice label="Customer account" name="code" value={settle} options={data.creditCustomers.filter(c=>c.balance>0).map(c=>[c.code,c.name+' · '+money(c.balance)])} required/>
        <Field label="Date" name="date" type="date" value={today()} required/>
        <Field label="Amount (LKR)" name="amount" required/>
        <Choice label="Payment method" name="method" options={methods.map(m=>[m,m])} required/>
        <Field label="Reference" name="reference"/>
      </EditForm>
    </Panel>
  </div><div className="erp-stack">
    <Panel title="Credit accounts">
      <input type="search" aria-label="Search credit customers" placeholder="Search NIC, name, phone or account code" value={search} onChange={event=>setSearch(event.target.value)}/>
      <Grid columns={['Code','Customer','NIC','Phone','Outstanding','Actions']} rows={customers.map(c=>row(c.code,c.code,c.name,c.nic,c.phone,money(c.balance),
      <div className="erp-buttons"><button onClick={()=>setEdit(c)}>Edit</button><button onClick={()=>viewHistory(c)}>History</button><button disabled={c.balance<=0} onClick={()=>setSettle(c.code)}>Settle</button></div>))}/>
      <small>Settlements reduce the account balance. Credit returns require a separate adjustment and are not automatically offset here.</small>
    </Panel>
    {problem&&<p role="alert">{problem}</p>}
    {history&&<Panel title={history.customer.name+' · Purchase history'}>
      <p>{history.sales.length} invoices · {money(history.sales.reduce((sum,sale)=>sum+sale.amount,0))} in purchases · {money(history.sales.reduce((sum,sale)=>sum+sale.credit,0))} on credit</p>
      <Grid columns={['Invoice','Date','Purchase amount','Credit amount','Items']} rows={history.sales.map(s=>row(s.number,s.number,dateTime(s.at),money(s.amount),money(s.credit),<button onClick={()=>setInvoice(s)}>View items</button>))}/>
      {invoice&&<Grid columns={['Code','Item','Purchased','Returned']} rows={invoice.lines.map(i=>row(i.code,i.code,i.name,i.quantity,i.returned))}/>}
      {data.documents.filter(d=>d.code===history.customer.code).map(d=><button key={d.id} onClick={()=>saveDocument(d)}>Save copy · {d.name}</button>)}
    </Panel>}
    <Panel title="Settlement history"><Grid columns={['Date','Customer','Method','Reference','Amount']} rows={data.creditSettlements.map(s=>row(s.id,s.date,s.customer,s.method,s.reference,money(s.amount)))}/></Panel>
  </div></div>;
}


function ItemQueue({items,lines,setLines,mode}) {
  const [code,setCode]=useState(''),[quantity,setQuantity]=useState(''),[cost,setCost]=useState('');
  const [discount,setDiscount]=useState(''),[direction,setDirection]=useState('add'),[reason,setReason]=useState('');
  const [search,setSearch]=useState('');
  const [error,setError]=useState('');
  const [free,setFree]=useState(''),[discountType,setDiscountType]=useState('amount'),[discountManual,setDiscountManual]=useState(false);
  const selected=items.find(item=>item.code===code);
  function choose(value) {
    setCode(value);
    const item=items.find(item=>item.code===value);
    setCost(amount(item?.cost));
    setDiscountManual(false);
    if(item?.remaining!=null){setQuantity(String(item.remaining));setFree(String(item.free_remaining??0));setDiscountType('amount');setDiscount(amount(item.discount_remaining??0));}
  }
  function add() {
    const valid=/^\d+$/.test(quantity.trim())&&(mode==='stock-count'||Number(quantity)>0||mode==='grn'&&Number(free)>0);
    if(!selected||!valid) {setError('Select an item and enter a whole-number quantity.');return;}
    if(selected.remaining!=null&&(Number(quantity)>selected.remaining||Number(free)>selected.free_remaining)) {setError('Only '+selected.remaining+' units remain on the purchase order.');return;}
    if(mode==='grn'&&(!/^\d*$/.test(free)||Number(discount)<0||discountType==='percent'&&Number(discount)>100)){setError('Check free quantity and discount.');return;}
    if(mode==='grn'&&(!/^\d+(?:\.\d{1,2})?$/.test(cost)|| (discount&&!/^\d+(?:\.\d{1,2})?$/.test(discount)) || discountType==='amount'&&Number(discount)>Number(quantity)*Number(cost))) {
      setError('Enter a valid unit cost and line discount.');return;
    }
    if(mode!=='grn'&&mode!=='stock-count'&&!reason.trim()) {setError('Enter a reason.');return;}
    if(lines.some(line=>line.code===code)||lines.length>=100) {setError('Each item can be added once. Remove its previous line to make changes.');return;}
    setLines([...lines,{code,quantity:quantity.trim(),cost,discount:discountType==='percent'?(Math.round(Number(quantity)*Number(cost)*Number(discount||0))/100).toFixed(2):discount,free:free||'0',direction,reason,name:selected.name}]);
    setCode('');setQuantity('');setCost('');setDiscount('');setFree('');setReason('');setError('');
  }
  const receiving=mode==='grn',adjusting=mode==='stock-adjustment';
  return <section className="item-queue" aria-label="Add items" onKeyDown={event=>{
    if(event.key==='Enter'&&event.target instanceof HTMLInputElement) {event.preventDefault();add();}
  }}>
    <div className="item-queue-heading"><h3>Add item</h3><label className="item-search">Search<input type="search" placeholder="Item name, code or barcode" value={search} onChange={e=>setSearch(e.target.value)}/></label></div>
    <div className="item-entry">
      <label>Item<select value={code} onChange={e=>choose(e.target.value)}><option value="">{items.length?'Select an item':'No items available'}</option>
        {items.filter(item=>!search||[item.code,item.name,item.barcode].some(v=>String(v??'').toLowerCase().includes(search.toLowerCase()))).map(item=><option key={item.code} value={item.code}>{item.code} · {item.name}{item.remaining!=null?' · Remaining '+item.remaining+' + '+item.free_remaining+' free':''}</option>)}</select></label>
      <label>{mode==='stock-count'?'Counted units':'Quantity'}<input inputMode="numeric" value={quantity} onChange={e=>{setQuantity(e.target.value);if(selected?.remaining!=null&&!discountManual)setDiscount(amount(selected.remaining?Math.round(selected.discount_remaining*Number(e.target.value)/selected.remaining):0));}}/></label>
      {receiving?<><label>Free quantity<input inputMode="numeric" value={free} onChange={e=>setFree(e.target.value)}/></label><label>Discount type<select value={discountType} onChange={e=>{setDiscountType(e.target.value);setDiscountManual(true);}}><option value="amount">Amount (LKR)</option><option value="percent">Percent (%)</option></select></label><label>Unit cost (LKR)<input inputMode="decimal" value={cost} onChange={e=>setCost(e.target.value)}/></label><label>Line discount<input inputMode="decimal" value={discount} onChange={e=>{setDiscount(e.target.value);setDiscountManual(true);}}/></label></>:<>
        {adjusting&&<label>Adjustment<select value={direction} onChange={e=>setDirection(e.target.value)}><option value="add">Add stock</option><option value="remove">Remove stock</option></select></label>}
        <label>Reason<input value={reason} onChange={e=>setReason(e.target.value)}/></label>
      </>}
      <button type="button" onClick={add}>＋ Add item</button>
    </div>
    {error&&<p role="alert" className="erp-note">{error}</p>}
    <Grid columns={receiving?['Code','Item','Quantity','Free','Unit cost','Discount','Line total','']:['Code','Item','Quantity',...(adjusting?['Adjustment']:[]),'Reason','']}
      rows={lines.map(line=>row(line.code,line.code,line.name,line.quantity,...(receiving?[line.free,money(Math.round(Number(line.cost)*100)),money(Math.round(Number(line.discount)*100)),money(Number(line.quantity)*Math.round(Number(line.cost)*100)-Math.round(Number(line.discount)*100))]:[...(adjusting?[line.direction]:[]),line.reason]),
      <button type="button" onClick={()=>setLines(lines.filter(entry=>entry.code!==line.code))}>Remove</button>))} empty="Added items appear here."/>
  </section>;
}

function TransactionForm({details,children,summary}) {
  return <div className="transaction-form">
    <section className="transaction-details" aria-label="Transaction details"><h3>Details</h3>{details}</section>
    <div className="transaction-items">{children}{summary}</div>
  </div>;
}

function GoodsReceipts({data,save,busy,ordering=false,poBased=false}) {
  const [version,setVersion]=useState(0),[supplier,setSupplier]=useState(''),[distributor,setDistributor]=useState(''),[selected,setSelected]=useState(null);
  const [lines,setLines]=useState([]),[discount,setDiscount]=useState(''),[delivery,setDelivery]=useState('');
  const [order,setOrder]=useState(''),[expanded,setExpanded]=useState(false),[allItems,setAllItems]=useState(false);
  const subtotal=lines.reduce((sum,line)=>sum+Number(line.quantity)*Math.round(Number(line.cost)*100)-Math.round(Number(line.discount)*100),0);
  const grand=subtotal-Math.round((Number(discount)||0)*100)+Math.round((Number(delivery)||0)*100);
  const remaining=data.purchaseOrderLines.filter(l=>String(l.order_id)===order&&(l.remaining>0||l.free_remaining>0));
  const openOrders=data.purchaseOrders.filter(p=>String(p.supplier_id)===supplier&&data.purchaseOrderLines.some(l=>l.order_id===p.id&&(l.remaining>0||l.free_remaining>0)));
  const chosenOrder=data.purchaseOrders.find(p=>String(p.id)===order);
  const items=data.items.filter(i=>supplier&&(allItems||String(i.supplier_id)===supplier||!!order)&&(!!order||!distributor||!i.distributor_id||String(i.distributor_id)===distributor)).flatMap(item=>{
    if(!order)return [item];
    const line=remaining.find(l=>l.code===item.code);
    return line?[{...item,cost:line.unit_cost,remaining:line.remaining,free_remaining:line.free_remaining,discount_remaining:line.discount_remaining}]:[];
  });
  function reset(){setSupplier('');setDistributor('');setOrder('');setLines([]);setDiscount('');setDelivery('');setVersion(v=>v+1);}
  function changeSupplier(event) {
    if(lines.length&&!confirm('Change supplier and clear this draft?')){event.target.value=supplier;return;}
    setSupplier(event.target.value);setDistributor('');setOrder('');setLines([]);
  }
  async function report(format,record) {
    try{await window.posWindow.report({format,kind:ordering?'po':'grn',id:record.id});}catch(error){alert(error.message);}
  }
  const history=ordering?data.purchaseOrders:data.grns;
  return <div className={'erp-stack purchasing-form'+(expanded?' purchasing-expanded':'')}>
    <Panel title={ordering?'Create purchase order':poBased?'PO-based goods received note':'Create goods received note'}>
      <div className="purchasing-tools"><button type="button" onClick={()=>setExpanded(v=>!v)}>{expanded?'Show history':'Expand items'}</button></div>
      <EditForm key={version} busy={busy||!lines.length} label={ordering?'Save purchase order':'Post GRN'} submit={values=>save(ordering?'purchase-order':'grn',{...values,include_unallocated:allItems,lines},reset)}>
        <TransactionForm details={<>
          <label>{ordering?'PO number':'GRN number'}<input value={ordering?data.nextPoNumber:data.nextGrnNumber} readOnly/></label>
          <div className="supplier-picker"><Choice label="Supplier" name="supplier_id" options={data.suppliers.map(s=>[s.id,s.code+' · '+s.name])} onChange={changeSupplier} required/><label className="checkbox-field"><input type="checkbox" checked={allItems} disabled={!!order} onChange={e=>{setAllItems(e.target.checked);setLines([]);}}/>Search all items</label></div>
          <label>Distributor<select name="distributor_id" value={distributor} required={ordering} onChange={e=>{setDistributor(e.target.value);setLines([]);}}><option value="">Select distributor</option>{data.distributors.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
          <Field label={ordering?'Order date':'Received date'} name="date" type="date" value={today()} required/>
          {!ordering&&<label>Purchase order{poBased?'':' (optional)'}<select name="purchase_order_id" value={order} required={poBased} onChange={e=>{
            const po=data.purchaseOrders.find(p=>String(p.id)===e.target.value);setOrder(e.target.value);setDistributor(String(po?.distributor_id??''));setLines([]);
          }}><option value="">Select purchase order</option>{openOrders.map(p=><option key={p.id} value={p.id}>{p.number??p.reference} · {p.reference}</option>)}</select></label>}
          <Field label={ordering?'Supplier reference (optional)':'Supplier invoice number'} name="reference" required={!ordering}/>
          {chosenOrder&&<small>PO · {chosenOrder.number??chosenOrder.reference}. Enter only the quantities received.</small>}
        </>} summary={<div className="item-entry receipt-totals">
          <Field label="Bill discount (LKR)" name="discount" onChange={e=>setDiscount(e.target.value)}/>
          <Field label="Other expenses (LKR)" name="delivery" onChange={e=>setDelivery(e.target.value)}/>
          <div><small>After line discounts · {money(subtotal)}</small><p><strong>{ordering?'Order total':'GRN total'} · {money(grand)}</strong></p></div>
        </div>}>
          <ItemQueue key={supplier+':'+order+':'+distributor+':'+allItems} mode="grn" items={items} lines={lines} setLines={setLines}/>
        </TransactionForm>
      </EditForm>
    </Panel>
    {!expanded&&<Panel title={ordering?'Purchase orders':'GRN history'}>
      <Grid columns={['Date','Document number','Supplier','Reference','Actions']} rows={history.map(record=>row(record.id,record.date,record.number??record.reference,record.supplier,record.reference,
        <div className="erp-buttons"><button onClick={()=>{setSelected(record.id);report('preview',record);}}>View PDF</button><button onClick={()=>report('pdf',record)}>PDF</button><button onClick={()=>report('excel',record)}>Excel</button></div>))}/>
      {selected&&<small>Selected document · {history.find(p=>p.id===selected)?.number}</small>}
    </Panel>}
  </div>;
}

function StockBalance({data}) {
  const [search,setSearch] = useState('');
  return <Panel title="Current stock by item">
    <input type="search" placeholder="Search item code or name" aria-label="Search stock" value={search} onChange={e=>setSearch(e.target.value)}/>
    <small>Balance uses goods received, sales, returns and count adjustments. Enter a stock count to establish opening quantities.</small>
    <Grid columns={['Code','Item','Received','Sold','Returned','Count adjustment','Balance','Status']} rows={data.stock.filter(i=>!i.deleted&&[i.code,i.name].some(x=>x.toLowerCase().includes(search.toLowerCase())))
      .map(i=>row(i.code,i.code,i.name,i.received,i.sold,i.returned,i.adjustments,i.balance,i.balance<0?'Below zero':!i.counts?'Not counted':'Counted'))}/>
  </Panel>;
}


function StockMovement({data,save,busy,mode}) {
  const [version,setVersion]=useState(0),[lines,setLines]=useState([]);
  const count=mode==='stock-count',wastage=mode==='wastage';
  const title=count?'Physical stock count':wastage?'Record wastage':'Stock adjustment';
  return <div className="erp-stack"><Panel title={title}>
    <EditForm key={version} busy={busy||!lines.length} label={'Post '+title.toLowerCase()} submit={values=>{
      if(lines.length)save(mode,{...values,lines},()=>{setLines([]);setVersion(v=>v+1);});
    }}>
      <TransactionForm details={<Field label="Date" name="date" type="date" value={today()} required readOnly={!wastage}/>}>
        <ItemQueue mode={mode} items={data.items.map(item=>({...item,name:item.name+' · stock '+(data.stock.find(s=>s.code===item.code)?.balance??0)}))} lines={lines} setLines={setLines}/>
      </TransactionForm>
    </EditForm>
  </Panel><Panel title="History">
    {count?<Grid columns={['Date','Code','Item','Previous','Counted','Adjustment','Note']} rows={data.stockCounts.map(c=>row(c.id,c.date,c.code,c.item,c.previous,c.quantity,c.adjustment,c.note))}/>
      :wastage?<Grid columns={['Date','Item','Quantity','Known cost','Reason']} rows={data.wastage.map(w=>row(w.id,w.date,w.name,w.quantity,w.total_cost!=null?money(w.total_cost):w.cost!=null?money(w.cost*w.quantity):null,w.reason))}/>
      :<Grid columns={['Date','Code','Item','Quantity change','Reason']} rows={data.adjustments.map(a=>row(a.id,dateTime(a.at),a.code,a.name,a.quantity,a.reason))}/>}
  </Panel></div>;
}

function Payments({data,save,busy}) {
  const [kind,setKind] = useState('bill');
  const [version,setVersion] = useState(0);
  const [supplier,setSupplier] = useState('');
  const filtered=data.bills.filter(b=>!supplier||String(b.supplier_id)===supplier);
  const labels = {bill:'Supplier bill',payment:'Supplier payment',expense:'Operating expense'};
  return <div className="erp-columns"><Panel title="Record transaction">
    <div className="erp-buttons">{Object.entries(labels).map(([key,label])=><button key={key} className={kind===key?'active':''} onClick={()=>setKind(key)}>{label}</button>)}</div>
    <EditForm key={kind+version} busy={busy} submit={values=>save(kind,values,()=>setVersion(n=>n+1))} label={'Record '+labels[kind].toLowerCase()}>
      {kind==='bill'&&<><Choice label="Supplier" name="supplier_id" options={data.suppliers.map(s=>[s.id,s.name])} required/><Field label="Supplier invoice reference" name="reference" required/></>}
      {kind==='payment'&&<><Choice label="Open supplier bill" name="bill_id" options={data.bills.filter(b=>b.balance>0).map(b=>[b.id,b.supplier+' · '+b.reference+' · '+money(b.balance)])} required/>
        <Choice label="Payment method" name="method" options={['Cash','Card','Bank transfer','Cheque','Other'].map(x=>[x,x])} required/><Field label="Payment reference" name="reference"/></>}
      {kind==='expense'&&<Field label="Expense description" name="description" required/>}
      <Field label="Date" name="date" type="date" value={today()} required/>
      <Field label="Amount (LKR)" name="amount" required/>
    </EditForm>
  </Panel><div className="erp-stack">
    <Panel title={'All suppliers outstanding · '+money(data.bills.reduce((n,b)=>n+b.balance,0))}>
      <Choice label="Supplier filter" name="supplier-filter" options={data.suppliers.map(s=>[s.id,s.name])} onChange={e=>setSupplier(e.target.value)}/>
      <p>{supplier?'Selected supplier outstanding':'Displayed outstanding'} · {money(filtered.reduce((n,b)=>n+b.balance,0))}</p>
      <Grid columns={['Date','Supplier','Invoice','Amount','Balance']} rows={filtered.map(b=>row(b.id,b.date,b.supplier,b.reference,money(b.amount),money(b.balance)))}/></Panel>
    <Panel title="Supplier payment history"><Grid columns={['Date','Supplier','Bill','Method','Reference','Amount']} rows={data.payments.filter(p=>!supplier||filtered.some(b=>b.id===p.bill_id)).map(p=>row(p.id,p.date,p.supplier,p.bill,p.method,p.reference,money(p.amount)))}/></Panel>
    <Panel title="Operating expenses"><Grid columns={['Date','Description','Amount']} rows={data.report.expenses.map(e=>row(e.id,e.date,e.description,money(e.amount)))}/></Panel>
  </div></div>;
}

function Overview({report,profitOnly=false}) {
  const t = report.totals;
  const metrics = [['Recorded sales',t.sales],['Gross sales',money(t.gross)],['Known returns',money(t.returns)],['Net sales',money(t.net)],['Cost of goods sold',money(t.cost)],
    ['Gross profit',money(t.profit)],['Operating expenses',money(t.expenses)],['Wastage',t.wastedUnits+' units · '+money(t.wastage)],['Profit after expenses and wastage',money(t.afterExpenses)]];
  return <>
    <div className="erp-metrics">{metrics.map(([name,value])=><article className="panel" key={name}><small>{name}</small><strong>{value}</strong></article>)}</div>
    {(t.unknownUnits>0||t.unknownReturns>0||t.unallocatedRevenue!==0)&&<p className="erp-note">Profit on lines with recorded cost is {money(t.knownProfit)}. Full profit is unavailable while {t.unknownUnits} sold units have missing price or cost data
      {t.unknownReturns>0?' and '+t.unknownReturns+' returned units have no historical price':''}{t.unallocatedRevenue!==0?' or some invoice revenue cannot be assigned to items':''}. Cost of goods sold above includes recorded costs only.</p>}
    <Panel title="Item performance">
      <Grid columns={['Code','Item','Net units','Returned','Net sales','Known cost','Gross profit']} rows={report.items.map(i=>row(i.code,i.code,i.name,i.units,i.returned,
        i.unpricedUnits||i.unknownReturns?'Partial · '+money(i.revenue):money(i.revenue),money(i.cost),
        i.unknownUnits||i.unknownReturns?'Incomplete · '+money(i.knownRevenue-i.cost):money(i.knownRevenue-i.cost)))}/>
    </Panel>
    {t.unknownWastage&&<p className="erp-note">Some wastage has no recorded unit cost. Its value and final profit are incomplete.</p>}
    {!profitOnly&&<Panel title="Recorded POS tenders"><Grid columns={['Method','Recorded amount']} rows={report.tenders.map(tender=>row(tender.method,tender.method,money(tender.amount)))}/></Panel>}
    <p className="muted">Returns are valued at the recorded selling price and shown against the original invoice date. Supplier payments are tracked separately from operating expenses.</p>
  </>;
}

function Sales({report}) {
  const [selected,setSelected] = useState(null);
  const [code,setCode] = useState('');
  const sale = report.sales.find(s=>s.number===selected);
  const item = report.items.find(i=>i.code===code);
  const sales = report.sales.filter(s=>!code||s.lines.some(i=>i.code===code));
  return <><Panel title="Sales by category"><Grid columns={['Category','Net sales']} rows={report.categories.map(c=>row(c.name,c.name,money(c.amount)))}/></Panel><Panel title="POS sales history">
  <Choice label="Filter by item" name="sales-item" options={report.items.map(i=>[i.code,i.code+' · '+i.name])} onChange={e=>{setCode(e.target.value);setSelected(null);}}/>
  {item&&<p>{item.name} · {item.units} net units · {item.returned} returned · {item.unpricedUnits||item.unknownReturns?'Known sales ':'Net sales '}{money(item.revenue)}</p>}
  <Grid columns={['Invoice','Date','Sale total','Return value','Action']} rows={sales.map(s=>row(s.number,'#'+String(s.number).padStart(6,'0'),dateTime(s.at),money(s.amount),
    s.unknownReturns?'Partial · '+money(s.refunded):money(s.refunded),<button onClick={()=>setSelected(s.number)}>View invoice</button>))}/></Panel>
  {sale&&<Panel title={'Invoice #'+String(sale.number).padStart(6,'0')}>
    <Grid columns={['Code','Item','Sold quantity','Returned quantity']} rows={sale.lines.map(i=>row(i.code,i.code,i.name,i.quantity,i.returned))}/>
    <p>{sale.payments.map(p=>p.method+' '+money(p.amount)).join(' · ')}</p>
  </Panel>}</>;
}

function ExtraPage({tab,data,save,busy}) {
  const [version,setVersion]=useState(0);
  const action={Users:'user','Gift vouchers':'voucher'}[tab];
  return <div className="erp-columns"><Panel title={{Users:'Create user or set admin password','Gift vouchers':'Create gift voucher'}[tab]}>
    <EditForm key={version} submit={values=>save(action,values,()=>setVersion(n=>n+1))} busy={busy}>
      {tab==='Users'&&<><Field label="Username" name="username" required/><Field label="Display name" name="name" required/><Field label="Password (8–128 characters)" name="password" type="password" required/><Choice label="Role" name="role" options={[['admin','Administrator'],['cashier','Cashier']]} required/></>}
      {tab==='Gift vouchers'&&<><Field label="Voucher number" name="code" required/><Field label="Face value (LKR)" name="amount" required/><small>Bill this voucher at the register to activate it.</small></>}
    </EditForm>
  </Panel><Panel title={tab}>
    {tab==='Users'&&<Grid columns={['Username','Name','Role']} rows={data.users.map(u=>row(u.username,u.username,u.name,u.role))}/>}
    {tab==='Gift vouchers'&&<Grid columns={['Number','Face value','State','Balance']} rows={data.vouchers.map(v=>row(v.code,v.code,money(v.amount),v.active?'Activated':'Awaiting sale',money(v.balance)))}/>}
  </Panel></div>;
}

export function BackOffice({onClose}) {
  const [tab,setTab] = useState('Overview');
  const [sidebar,setSidebar]=useState(true);
  const [pinned,setPinned]=useState(false);
  const [expanded,setExpanded]=useState('Performance');
  const [edit,setEdit] = useState(null);
  const [range,setRange] = useState({from:'',to:''});
  const [data,setData] = useState(null);
  const [message,setMessage] = useState('');
  const [busy,setBusy] = useState(false);
  const from=tab==='Overview'?today():range.from, to=tab==='Overview'?today():range.to;
  const load = useCallback(async ()=>{setData(await call('load',{from,to}));},[from,to]);
  useEffect(()=>{let current=true;call('load',{from,to}).then(value=>{if(current)setData(value);}).catch(error=>{if(current)setMessage(error.message);});return()=>{current=false;};},[from,to]);
  const section=Object.keys(sections).find(group=>sections[group].includes(tab));
  function navigate(name,record=null) {
    setTab(name);setEdit(record);setMessage('');
    setExpanded(Object.keys(sections).find(group=>sections[group].includes(name)));
    document.getElementById('erp-workspace').scrollTop=0;
  }
  function closeSidebar(event) {
    if(event.key==='Escape'&&!pinned&&sidebar) {
      event.preventDefault();
      setSidebar(false);
      document.getElementById('erp-menu-toggle').focus();
    }
  }
  async function save(action,payload,done) {
    setBusy(true);setMessage('');
    try {await call(action,payload);done?.();await load();setMessage('Saved.');}
    catch(error){setMessage(error.message);}
    finally{setBusy(false);}
  }
  return <main className="erp-shell" onKeyDown={closeSidebar}>
    <header className="erp-header">
      <div className="brand"><button id="erp-menu-toggle" aria-expanded={sidebar} aria-controls="erp-sidebar" disabled={pinned} onClick={()=>setSidebar(open=>!open)}>{sidebar?'Hide menu':'☰ Menu'}</button><span className="logo">C</span><div>Counter POS<small>BACK OFFICE</small></div></div>
      <button onClick={onClose}>← Back to register</button>
    </header>
    <div className="erp-layout" data-sidebar={sidebar?'open':'closed'}>
      <aside id="erp-sidebar" className="erp-sidebar" hidden={!sidebar}>
        <div className="erp-sidebar-controls"><strong>Navigation</strong><button type="button" aria-pressed={pinned} onClick={()=>setPinned(value=>!value)}>{pinned?'Unpin':'Pin open'}</button></div>
        <nav aria-label="Back office sections">{Object.entries(sections).map(([group,pages])=><div key={group} className="erp-nav-group">
          <button className="erp-group-toggle" aria-expanded={expanded===group} onClick={()=>setExpanded(expanded===group?null:group)}>
            <span>{group}</span><span aria-hidden="true">{expanded===group?'−':'＋'}</span>
          </button>
          {expanded===group&&<div className="erp-nav-pages">{pages.map(name=><button key={name} aria-current={tab===name?'page':undefined} onClick={()=>navigate(name)}>{name}</button>)}</div>}
        </div>)}</nav>
      </aside>
    <div id="erp-workspace" className="erp-content">
      <div className="row erp-heading"><div><small>{section}</small><h1>{tab}</h1></div><div className="erp-buttons"><small>{data?.backupState}</small>{data&&<ReportButtons title={tab}/>}<button onClick={()=>load().catch(error=>setMessage(error.message))}>Refresh</button></div></div>
      {tab==='Overview'&&<p className="muted">Today · {today()}</p>}
      {(['Sales','Profit','Sale modes'].includes(tab))&&<form className="erp-period" onSubmit={e=>{e.preventDefault();setMessage('');setRange(Object.fromEntries(new FormData(e.currentTarget)));}}>
        <Field label="From" name="from" type="date" value={range.from}/><Field label="To" name="to" type="date" value={range.to}/>
        <button className="primary">Apply dates</button><small>Leave dates empty to show all records.</small>
      </form>}
      {message&&<p className="erp-note" role="status">{message}</p>}
      {!data?<p className="muted">Loading register data…</p>:<>
        {tab==='Overview'&&<Overview report={data.report}/>}
        {tab==='POS items'&&<ItemPage key={tab} data={data} busy={busy} save={save} setEdit={item=>{if(item)navigate('Item registration',item);}}/>}
        {tab==='Item registration'&&<ItemPage key={tab} data={data} busy={busy} save={save} registration edit={edit} setEdit={setEdit}/>}
        {tab==='Units of measure'&&<Panel title="Units of measure"><EditForm busy={busy} submit={values=>save('unit',values)}><Field label="Unit name" name="name" required/></EditForm><Grid columns={['Unit']} rows={data.units.map(u=>row(u.id,u.name))}/></Panel>}
        {tab.startsWith('Distributor')&&<DistributorPage key={tab} tab={tab} data={data} save={save} busy={busy}/>}
        {tab==='GRN summary'&&<GrnSummary data={data} save={save} busy={busy}/>}
        {tab==='Wastage report'&&<WastageReport data={data}/>}
        {tab==='Connections and sync'&&<Connections data={data} save={save} busy={busy}/>}
        {tab==='Categories'&&<Categories data={data} busy={busy} save={save}/>}
        {tab==='Supplier overview'&&<Panel title="Suppliers"><Grid columns={['Code','Name','BR','Phone','Email','Address','Action']} rows={data.suppliers.map(s=>row(s.id,s.code,s.name,s.br,s.phone,s.email,s.address,<button onClick={()=>navigate('Supplier registration',s)}>✎ Edit</button>))}/></Panel>}
        {tab==='Supplier registration'&&<Directory nextCode={data.nextSupplierCode} key={tab} type="supplier" mode="registration" selected={edit} onEdit={setEdit} records={[]} busy={busy} save={save}/>}
        {tab==='Credit customers'&&<CreditCustomers key={tab} data={data} busy={busy} save={save} setEdit={item=>navigate('Credit customer registration',item)}/>}
        {tab==='Credit customer registration'&&<CreditCustomers key={tab} data={data} busy={busy} save={save} registration edit={edit} setEdit={setEdit}/>}
        {['Outlet details','Price changes','Item promotions','Category promotions','Bill promotions','Supplier payments','Customer settlements','Sale modes'].includes(tab)&&<TradingPages key={tab} tab={tab} data={data} save={save} busy={busy}/>}
        {tab==='Payments'&&<Payments data={data} busy={busy} save={save}/>}
        {tab==='Sales'&&<Sales report={data.report}/>}
        {['GRN','PO-based GRN','Purchase Order'].includes(tab)&&<GoodsReceipts key={tab} data={data} busy={busy} save={save} ordering={tab==='Purchase Order'} poBased={tab==='PO-based GRN'}/>}
        {tab==='Stock balance'&&<StockBalance data={data}/>}
        {['Stock count','Stock adjustment','Wastage'].includes(tab)&&<StockMovement key={tab} data={data} busy={busy} save={save} mode={{'Stock count':'stock-count','Stock adjustment':'stock-adjustment',Wastage:'wastage'}[tab]}/>}
        {tab==='Profit'&&<Overview report={data.report} profitOnly/>}
        {['Users','Gift vouchers'].includes(tab)&&<ExtraPage key={tab} tab={tab} data={data} save={save} busy={busy}/>}
      </>}
    </div>
    </div>
  </main>;
}
