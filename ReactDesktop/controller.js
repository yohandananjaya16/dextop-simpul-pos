import {promotionalPrice,billPricing} from './pricing.js';
import {businessDay,pendingDay,activeShift,shiftSummary,billingIssue,recordCash,closeShift,closeDay} from './shifts.js';
export function bindRegister({renderLines, renderTiles, openBackOffice}) {
const el = id => document.getElementById(id);
const money = cents => 'Rs. ' + (cents / 100).toLocaleString('en-LK', {minimumFractionDigits:2, maximumFractionDigits:2});
const escapeHTML = value => String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const catalog = new Map([
 ['1001',{name:'White rice · 1 kg',price:32000,barcode:'4791000000012'}],
 ['1002',{name:'Red lentils · 500 g',price:24000,barcode:'4791000000029'}],
 ['2001',{name:'Ceylon tea · 100 g',price:58000,barcode:'4791000000036'}],
 ['2002',{name:'Bottled water · 500 ml',price:10000,barcode:'4791000000043'}],
 ['2003',{name:'Fresh milk · 1 L',price:52000,barcode:'4791000000050'}],
 ['3001',{name:'Cream crackers · 190 g',price:29000,barcode:'4791000000067'}]
]);
const legacyCatalog = new Map(catalog);
let saleProducts = new Map();
let catalogLoad = 0;
let promotions=[],outletProfile=null;
const lineProduct = code => {const item=saleProducts.get(code)??catalog.get(code);return item?{...item,price:promotionalPrice(item,code,promotions)}:item;};
const invoicePricing=()=>billPricing([...cart].map(([code,quantity])=>({...lineProduct(code),code,quantity})),promotions);
function lineDetails() {
 return [...cart.keys()].map(code => {
  const {name,price,cost,category,voucher} = lineProduct(code);
  return {code,name,price,cost:cost ?? null,category:category??null,voucher,total:invoicePricing().lines.find(l=>l.code===code).total};
 });
}
async function refreshCatalog() {
 if (!window.posWindow?.erp) return;
 const request = ++catalogLoad;
 try {
  const [response,customers,pricing,outlet] = await Promise.all([window.posWindow.erp('catalog'),window.posWindow.erp('credit-accounts'),window.posWindow.erp('pricing'),window.posWindow.erp('outlet')]);
  if (request !== catalogLoad) return;
  if (response.error || customers.error) throw Error(response.error || customers.error);
  if(pricing.error||outlet.error)throw Error(pricing.error||outlet.error);
  promotions=pricing.value;outletProfile=outlet.value;
  catalog.clear();
  for (const {code,...product} of response.value) catalog.set(code,product);
  accounts = Object.fromEntries(customers.value.map(customer=>[customer.code,customer.name]));
  refreshSuggestions();
  lookup();
 } catch { if (request === catalogLoad) status('Could not load the back office catalog.'); }
}
const storeKey = 'counter-pos-register-v2';
const demoState = {next:128,sales:[],held:[],cash:[],closes:[],theme:'ocean',customers:{'0771234567':{name:'N. Perera',points:500}}};
let state;
let currentOperator='Cashier';
const desktop = window.counterDesktop;
let backupFolder = desktop?.backupFolder ?? '';
let revision = desktop?.revision ?? 0;
if (desktop) state = desktop.state ?? demoState;
else {
 try { state = JSON.parse(localStorage.getItem(storeKey)) ?? demoState; } catch { state = demoState; }
}
function persist(next) {
 try {
  if (desktop) {
   const request = new XMLHttpRequest();
   request.open('POST','/state',false);
   request.setRequestHeader('Content-Type','application/json');
   request.setRequestHeader('X-Counter-Key',desktop.key);
   request.send(JSON.stringify({revision,state:next}));
   if (request.status !== 200) return false;
   revision = JSON.parse(request.responseText).revision;
   refreshSync();
  } else localStorage.setItem(storeKey, JSON.stringify(next));
  state = next;
  return true;
 }
 catch { return false; }
}
async function refreshSync() {
 if (!desktop) return;
 try {
  const response = await fetch('/sync',{headers:{'X-Counter-Key':desktop.key},cache:'no-store'});
  if (!response.ok) throw Error();
  const sync = await response.json();
  el('sync-state').textContent = sync.label;
  el('backup-state').textContent = sync.backupLabel;
  el('backup-state').hidden = false;
  if (el('backup-result') && el('backup-folder').value === backupFolder) el('backup-result').textContent = sync.backupLabel;
 } catch { el('sync-state').textContent = 'Local service unavailable'; }
}
if (desktop) { refreshSync(); setInterval(refreshSync,3000); }
let cart = new Map();
let recalledNumber = null;
let autoQty = true;
let customerNumber = '';
let creditAccount = '';
let focusBeforeModal;
let inputTarget;
const canType = element => (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) && !element.readOnly;
let shiftKeys = false;
let tenders = [];
let method = 'Cash';
const methods = ['Cash','Card','Gift voucher','Coupon','Loyalty','Credit customer'];
let accounts = {'CR-0042':'Lanka Traders','CR-0051':'City Stores'};
const receiptNo = number => '#' + String(number).padStart(6,'0');
const invoiceNumber = () => recalledNumber ?? state.next;
const localDate = date => date.toLocaleDateString('en-GB', {day:'2-digit',month:'short',year:'numeric'});
const localTime = date => date.toLocaleTimeString('en-GB', {hour:'2-digit',minute:'2-digit',hour12:false});
const total = () => invoicePricing().total;
const paid = () => tenders.reduce((sum,tender) => sum + tender.amount,0);
const remaining = () => total() - paid();
const status = message => { el('status').textContent = message; };
const currentCustomer = () => state.customers[customerNumber];
const defaultBusiness = {name:'Counter POS', phone:'', email:'', address:''};
const businessDetails = () => ({...defaultBusiness,...state.business,...outletProfile});
function applySettings() {
 const root = document.documentElement;
 root.dataset.theme = state.theme || 'ocean';
 root.style.setProperty('--custom-accent', /^#[0-9a-f]{6}$/i.test(state.accent ?? '') ? state.accent : '#2254cb');
 if (state.theme === 'custom') {
  const rgb = root.style.getPropertyValue('--custom-accent').slice(1).match(/../g).map(channel => {
   const value = parseInt(channel, 16) / 255;
   return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
  });
  const luminance = .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2];
  root.style.setProperty('--custom-accent-text', luminance > .179 ? '#000' : '#fff');
 }
 el('register-name').textContent = businessDetails().name;
}
applySettings();
function renderSale() {
 el('invoice').textContent = 'Invoice '+(businessDetails().invoicePrefix??'')+receiptNo(invoiceNumber());
 el('credit-name').textContent = creditAccount ? accounts[creditAccount] : '';
 el('credit-name').hidden = !creditAccount;
 const end = new Date();
 end.setHours(22,0,0,0);
 el('shift-end').dateTime = end.toISOString();
 el('shift-end').textContent = localDate(end) + ' · ' + localTime(end);
 el('line-count').textContent = cart.size + (cart.size === 1 ? ' line' : ' lines');
 el('total').textContent = money(total());
 el('checkout').disabled = !cart.size;
 renderLines([...cart].map(([code,qty]) => {
  const {name,price} = lineProduct(code);
  return {code,name,quantity:qty,price:money(price),amount:money(invoicePricing().lines.find(l=>l.code===code).total)};
 }));
}
function showModal(title,body,focusId) {
 if (!el('modal').open) {
  focusBeforeModal = document.activeElement;
  el('stage').inert = true;
  el('shade').hidden = false;
  el('modal').show();
 }
 el('modal-title').textContent = title;
 el('modal-content').innerHTML = body;
 const target = (focusId && el(focusId)) || el('modal-content').querySelector('input,select,button') || el('modal-close');
 target.focus();
}
function dismiss() {
 if (!el('modal').open) return;
 if (el('modal-title').textContent === 'Checkout') tenders = [];
 el('modal').close();
 el('shade').hidden = true;
 el('stage').inert = false;
 if (focusBeforeModal?.isConnected && !focusBeforeModal.disabled) focusBeforeModal.focus();
}
function confirmAction(title,description,action) {
 showModal(title,'<p>'+escapeHTML(description)+'</p><button id="confirm-action" class="danger">Confirm</button>');
 el('confirm-action').onclick = action;
}
function message(text) { el('dialog-error').textContent = text; }
el('modal-close').onclick = dismiss;
document.addEventListener('keydown', event => {
 if (event.key !== 'Escape') return;
 if (!el('keyboard').hidden) toggleKeyboard(false);
 else dismiss();
});
el('launch').onclick = () => {
 showModal('Cashier sign-in','<form id="login-form"><label>Username<input id="username" autocomplete="username" required></label><div class="fields"><label for="password">Password</label><div class="password-row"><input type="password" id="password" autocomplete="current-password" required><button type="button" id="show-password" aria-label="Show password" aria-pressed="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/><path id="eye-slash" d="M4 4l16 16" hidden/></svg></button></div></div><p class="muted">Demo sign-in · admin / admin</p><p id="dialog-error" class="message" role="alert"></p><button class="primary">Sign in</button><button type="button" data-keyboard>⌨ On-screen keyboard</button></form>','username');
 el('show-password').onclick = event => {
  const password = el('password');
  const visible = password.type === 'password';
  password.type = visible ? 'text' : 'password';
  event.currentTarget.setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
  event.currentTarget.setAttribute('aria-pressed', visible);
  if (visible) el('eye-slash').removeAttribute('hidden');
  else el('eye-slash').setAttribute('hidden','');
  password.focus();
 };
 el('login-form').onsubmit = async event => {
  event.preventDefault();
  const form=event.currentTarget;
  const username=el('username').value.trim(),password=el('password').value;
  let user;
  try {user=window.posWindow ? await window.posWindow.signIn(username,password) : (username==='admin'&&password==='admin'?{role:'admin'}:null);}
  catch { if(form.isConnected)message('Could not sign in.'); return; }
  if (!form.isConnected || !el('modal').open) return;
  if (!user) { message('Check the username and password.'); return; }
  currentOperator=user.name??username;
  el('open-back-office').hidden=user.role!=='admin';
  const settingsTile=el('tiles').querySelector('[data-tile="11"]');
  if (settingsTile) settingsTile.hidden=user.role!=='admin';
  dismiss();
  toggleKeyboard(false);
  await refreshCatalog();
  el('launcher').hidden = true;
  el('sales').hidden = false;
  el('item-code').focus();
  pollNetwork();
  const issue=billingIssue(state);
  if(issue) {status(issue);if(pendingDay(state))actions['Day end']();else if(!activeShift(state))actions['Cash in']();}
 };
};
function setQty(automatic) {
 autoQty = automatic;
 el('qty').readOnly = automatic;
 el('qty').value = automatic ? '1' : '';
 for (const [id,on] of [['auto',automatic],['manual',!automatic]]) {
  el(id).classList.toggle('active',on);
  el(id).setAttribute('aria-pressed',on);
 }
}
el('auto').onclick = () => setQty(true);
el('manual').onclick = () => { setQty(false); el('qty').focus(); };
function refreshSuggestions() {
 const list = el('item-codes');
 list.replaceChildren();
 for (const [code,item] of catalog) {
  if (item.active === 0) continue;
  const option = document.createElement('option');
  option.value = code; option.label = item.name; list.append(option);
 }
}
refreshSuggestions();
el('open-back-office').onclick = () => {
 if (el('sales').hidden || !window.posWindow?.erp) return;
 toggleKeyboard(false);
 openBackOffice(async () => { await refreshCatalog(); el('item-code').focus(); });
};
function lookup() {
 const query = el('item-code').value.trim();
 const candidate = query.toUpperCase();
 const code = query && (catalog.has(candidate) && catalog.get(candidate).active !== 0 ? candidate : [...catalog].find(([,item]) => item.active !== 0 && item.barcode === query)?.[0]);
 el('item-name').value = code ? catalog.get(code).name : '';
 return code;
}
el('item-code').oninput = lookup;
el('item-code').onkeydown = event => {
 if (event.key !== 'Enter' || autoQty) return;
 event.preventDefault();
 if (lookup()) el('qty').focus();
 else status('Item code or barcode was not found.');
};
el('entry').onsubmit = event => {
 event.preventDefault();
 if(!canBill())return;
 const code = lookup(), quantity = autoQty ? 1 : Number(el('qty').value);
 if (!code) { status('Item code or barcode was not found.'); el('item-code').focus(); return; }
 if (!Number.isInteger(quantity) || quantity < 1 || quantity + (cart.get(code) ?? 0) > 999) { status('Enter a quantity between 1 and 999 per item.'); el('qty').focus(); return; }
 if (!cart.has(code)) saleProducts.set(code,{...catalog.get(code)});
 cart.set(code,(cart.get(code) ?? 0) + quantity);
 el('entry').reset(); el('item-name').value = ''; setQty(autoQty);
 status(''); renderSale(); el('item-code').focus();
};
el('lines').onclick = event => {
 const code = event.target.closest('[data-void]')?.dataset.void;
 if (!code) return;
 confirmAction('Void item',lineProduct(code).name + ' · Quantity ' + cart.get(code),() => {
  cart.delete(code); saleProducts.delete(code); dismiss(); renderSale(); status('Item voided.'); el('item-code').focus();
 });
};
function refreshCustomer() { el('loyalty-name').textContent = currentCustomer()?.name ?? ''; }
const normalizeMobile = value => value.replace(/\D/g,'');
el('loyalty-number').oninput = () => { customerNumber = ''; refreshCustomer(); };
el('loyalty-number').onkeydown = event => {
 if (event.key !== 'Enter') return;
 event.preventDefault();
 customerNumber = normalizeMobile(event.currentTarget.value);
 refreshCustomer();
 status(currentCustomer() ? '' : 'Loyalty customer was not found.');
};
function toggleKeyboard(open) {
 el('keyboard').hidden = !open;
 el('app').classList.toggle('keyboard-open',open);
 if (open) {
  if (!inputTarget?.isConnected || (el('modal').open && !el('modal').contains(inputTarget))) {
   inputTarget = el('modal').open ? el('modal-content').querySelector('input:not([readonly]),textarea:not([readonly])') : el('item-code');
  }
  inputTarget?.focus();
 }
}
new ResizeObserver(() => el('app').style.setProperty('--keyboard-height',el('keyboard').offsetHeight+'px')).observe(el('keyboard'));
document.addEventListener('focusin', event => {
 if (canType(event.target)) inputTarget = event.target;
});
document.addEventListener('click',event => {
 if (event.target.closest('[data-keyboard]')) toggleKeyboard(el('keyboard').hidden);
});
el('keyboard-close').onclick = () => toggleKeyboard(false);
function drawKeys() {
 el('keys').innerHTML = [[...'1234567890','.'],'QWERTYUIOP'.split(''),'ASDFGHJKL'.split(''),['Shift',...'ZXCVBNM','Backspace'],['Space','Tab','Enter']].map(row =>
  '<div class="keys">'+row.map(key => '<button type="button" data-key="'+key+'" class="'+(key==='Space'?'space':key.length>1?'wide':'')+'">'+(key.length===1&&!shiftKeys?key.toLowerCase():key)+'</button>').join('')+'</div>'
 ).join('');
}
el('keys').onpointerdown = event => { if (event.target.closest('button')) event.preventDefault(); };
el('keys').onclick = event => {
 const key = event.target.closest('button')?.dataset.key;
 if (!key) return;
 if (key === 'Shift') { shiftKeys = !shiftKeys; drawKeys(); return; }
 const focused = document.activeElement;
 const target = canType(focused) ? focused : inputTarget;
 if (!target?.isConnected || target.closest('[hidden]') || (el('modal').open && !el('modal').contains(target))) return;
 if (key === 'Tab') {
  const fields = [...(el('modal').open ? el('modal') : el('sales')).querySelectorAll('input:not([readonly]),textarea:not([readonly]),select')].filter(node => !node.disabled && !node.closest('[hidden]'));
  const index = fields.indexOf(target);
  fields[(index+(shiftKeys ? -1 : 1)+fields.length)%fields.length]?.focus();
  return;
 }
 if (key === 'Enter') {
  if (target instanceof HTMLTextAreaElement) { target.setRangeText('\n', target.selectionStart, target.selectionEnd, 'end'); return; }
  const signal = new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true});
  if (target.dispatchEvent(signal)) target.form?.requestSubmit();
  return;
 }
 const from = target.selectionStart ?? target.value.length, to = target.selectionEnd ?? from;
 const value = key === 'Space' ? ' ' : key === 'Backspace' ? '' : shiftKeys ? key : key.toLowerCase();
 const start = key === 'Backspace' && from === to ? Math.max(0,from-1) : from;
 target.value = target.value.slice(0,start) + value + target.value.slice(to);
 target.focus();
 if (target.selectionStart !== null) target.setSelectionRange(start+value.length,start+value.length);
 target.dispatchEvent(new Event('input',{bubbles:true}));
};
el('window-mode').onclick = async () => {
 if (window.posWindow) { window.posWindow.minimize(); return; }
 try {
  if (document.fullscreenElement) await document.exitFullscreen();
  else await document.documentElement.requestFullscreen();
 } catch { status('Full-screen mode is unavailable in this browser.'); }
};
document.addEventListener('fullscreenchange',() => { el('window-mode').textContent = document.fullscreenElement ? 'Minimize' : 'Full screen'; });
el('close-register').onclick = () => confirmAction('Close register','End this demo cashier session?',() => {
 if (cart.size) { dismiss(); status('Complete or hold the current sale before closing.'); return; }
 if (window.posWindow) { window.posWindow.close(); return; }
 dismiss(); toggleKeyboard(false); el('sales').hidden = true; el('launcher').hidden = false;
});
function parseAmount(value) {
 if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(value.trim())) return 0;
 return Math.round(Number(value) * 100);
}
function paymentLimit() {
 if ([...saleProducts.values()].some(product=>product.voucher) && !['Cash','Card'].includes(method)) return 0;
 if (method === 'Loyalty') return Math.min(remaining(),Math.max(0,(currentCustomer()?.points ?? 0) * 100 - tenders.filter(t => t.method === method).reduce((sum,t) => sum+t.amount,0)));
 if (method === 'Credit customer' && !creditAccount) return 0;
 return remaining();
}
function drawCheckout(focusId) {
 const available = paymentLimit();
 const methodHint = method === 'Loyalty' ? (currentCustomer() ? escapeHTML(currentCustomer().name)+' · Available '+money(available)+' · 1 point = Rs. 1' : 'Look up a loyalty customer on the register first.')
   : method === 'Credit customer' ? (creditAccount ? escapeHTML(accounts[creditAccount])+' · '+creditAccount : 'Select a credit customer on the register first.')
   : method === 'Card' ? 'Enter the amount approved by the card terminal (demo).' : 'Enter the amount to apply to this invoice.';
 const heading = '<div class="balance"><div><span>Total</span><strong>'+money(total())+'</strong></div><div><span>Applied</span><strong>'+money(paid())+'</strong></div><div><span>Remaining</span><strong>'+money(remaining())+'</strong></div></div>';
 const options = '<div class="methods" aria-label="Payment methods">'+methods.map((name,i) => '<button data-method="'+i+'" aria-pressed="'+(method===name)+'" class="'+(method===name?'active':'')+'">'+name+'</button>').join('')+'</div>';
 const applied = '<div class="tenders">'+tenders.map((t,i) => '<div class="row"><span>'+t.method+' · '+money(t.amount)+'</span><button data-remove-tender="'+i+'">Remove</button></div>').join('')+'</div>';
 const label = method === 'Loyalty' ? 'Points to redeem' : 'Amount (LKR)';
 const referenceLabel = method === 'Gift voucher' || method === 'Coupon' ? '<label>'+method+' code<input id="tender-code" required></label>' : '';
 const defaultAmount = method === 'Loyalty' ? Math.floor(available/100) : (available/100).toFixed(2);
 showModal('Checkout',heading+options+applied+'<p class="muted">'+methodHint+'</p><form id="payment-form">'+referenceLabel+'<label>'+label+'<input id="payment-amount" inputmode="decimal" value="'+defaultAmount+'" required></label><button id="add-payment" '+(available<=0?'disabled':'')+'>Apply '+method+'</button></form><p id="dialog-error" class="message" role="alert"></p><button id="complete" class="primary" '+(remaining()!==0?'disabled':'')+'>Complete sale</button>',focusId);
 el('payment-form').onsubmit = async event => {
  event.preventDefault();
  const form=event.currentTarget, selectedMethod=method;
  const value = el('payment-amount').value.trim();
  const amount = method === 'Loyalty' ? (/^\d{1,7}$/.test(value) ? Number(value)*100 : 0) : parseAmount(value);
  if (amount <= 0 || amount > paymentLimit()) { message('Enter a positive amount within the available balance.'); return; }
  const code = el('tender-code')?.value.trim().toUpperCase();
  if (el('tender-code') && (!code || tenders.some(t => t.reference === code))) { message('Enter a code that has not already been applied.'); return; }
  if (selectedMethod==='Gift voucher') {
   try {
    const voucher=await lookupVoucher(code);
    if (!form.isConnected || !el('modal').open) return;
    if (!voucher?.active || amount>voucher.balance) {message('Voucher is inactive or has insufficient balance.');return;}
   } catch {if(form.isConnected)message('Could not validate this voucher.');return;}
  }
  if (!form.isConnected || !el('modal').open || selectedMethod!==method || amount>paymentLimit()) return;
  tenders.push({method,amount,reference:code || (method==='Credit customer' ? creditAccount : undefined),voucherValidated:method==='Gift voucher'||undefined});
  drawCheckout(remaining() ? 'payment-amount' : 'complete');
 };
 el('complete').onclick = completeSale;
}
let completing=false;
async function lookupVoucher(code) {
 const result=await window.posWindow.erp('voucher-lookup',{code});
 if(result.error)throw Error(result.error);
 return result.value;
}
async function completeSale() {
 if(!canBill())return;
 if (!cart.size || remaining() !== 0 || (!tenders.length&&total()>0)) return;
 if (completing) return;
 completing=true;
 const button=el('complete');
 const details=lineDetails();
 try {
  for (const product of saleProducts.values()) {
   if (!product.voucher) continue;
   const voucher=await lookupVoucher(product.voucher);
   if (!voucher || voucher.active || voucher.amount!==product.price) {
    if(button.isConnected && el('modal').open)message('This voucher is no longer available to sell. Remove it from the invoice.');
    return;
   }
  }
  for (const tender of tenders) if(tender.method==='Gift voucher') {
   const voucher=await lookupVoucher(tender.reference);
   if (!voucher?.active || voucher.balance<tender.amount) {if(button.isConnected)message('Voucher balance changed. Remove the payment and try again.');return;}
  }
  if(window.posWindow) {
   const response=await window.posWindow.erp('fifo-cost',{lines:[...cart].filter(([code])=>!lineProduct(code).voucher)});
   if(response.error)throw Error(response.error);
   const allocations=new Map(response.value);
   for(const line of details)if(!line.voucher)line.fifo=allocations.get(line.code);
  }
 } catch {if(button.isConnected)message('Could not validate the invoice. Try again.');return;}
 finally {completing=false;}
 if (!button.isConnected || !el('modal').open || remaining()!==0) return;
 if(details.reduce((n,l)=>n+l.total,0)!==total()){message('Promotion pricing changed. Reopen checkout to refresh the invoice.');return;}
 if(!canBill())return;
 const next = structuredClone(state);
 const points = tenders.filter(t => t.method==='Loyalty').reduce((sum,t) => sum+t.amount/100,0);
 if (points && (!next.customers[customerNumber] || next.customers[customerNumber].points < points)) { message('Loyalty balance is insufficient.'); return; }
 if (points) next.customers[customerNumber].points -= points;
 const sale = {number:recalledNumber ?? next.next++,at:new Date().toISOString(),date:activeShift(state).date,shiftId:activeShift(state).id,cashier:currentOperator,lines:[...cart],lineDetails:details,amount:total(),payments:tenders,customerNumber,creditAccount,returns:{},business:businessDetails(),billDiscount:invoicePricing().billDiscount};
 next.held = next.held.filter(held => held.number !== sale.number);
 next.sales.push(sale);
 if (!persist(next)) { message('Could not save the sale locally. Retry before closing checkout.'); return; }
 dismiss(); cart.clear(); saleProducts.clear(); recalledNumber=null; customerNumber=''; creditAccount=''; el('loyalty-number').value=''; refreshCustomer(); renderSale();
 status('Sale '+receiptNo(sale.number)+' saved locally.');
 el('item-code').focus();
}
el('checkout').onclick = () => { if(!canBill())return; if (cart.size) { method='Cash'; tenders=[]; drawCheckout('payment-amount'); } };
el('modal-content').onclick = event => {
 const option = event.target.closest('[data-method]'), remove = event.target.closest('[data-remove-tender]');
 if (option) { method=methods[Number(option.dataset.method)]; drawCheckout('payment-amount'); }
 if (remove) { tenders.splice(Number(remove.dataset.removeTender),1); drawCheckout('payment-amount'); }
};
const tiles = ['Hold','Recall','Void','Reprint','Gift voucher','Credit customer','Cash in','Cash out','Shift end','Day end','Loyalty registration','POS settings'];
renderTiles(tiles);
function formDialog(title,fields,onSubmit,label='Save') {
 showModal(title,'<form id="action-form">'+fields+'<p id="dialog-error" class="message" role="alert"></p><button class="primary">'+label+'</button></form>');
 el('action-form').onsubmit = event => { event.preventDefault(); onSubmit(new FormData(event.currentTarget)); };
}
function saveAndClose(next,notice) {
 if (!persist(next)) { message('Could not save the change locally.'); return false; }
 dismiss(); status(notice); return true;
}
function recordedName(sale, code) {
 return sale.lineDetails?.find(line=>line.code===code)?.name ?? legacyCatalog.get(code)?.name ?? catalog.get(code)?.name ?? code;
}
function receiptView(sale) {
 const business = sale.business ?? businessDetails();
 const items = sale.lines.map(([code,qty])=>{const line=sale.lineDetails?.find(l=>l.code===code);return '<li>'+escapeHTML(recordedName(sale,code))+' × '+qty+(line?' · '+money(qty*line.price):'')+'</li>';}).join('');
 const contact = [business.phone,business.email].filter(Boolean).map(escapeHTML).join(' · ');
 showModal('Receipt '+receiptNo(sale.number),'<article class="receipt"><header><strong>'+escapeHTML(business.name)+'</strong><div class="receipt-address">'+escapeHTML(business.address)+'</div><div>'+contact+'</div></header><p>Invoice '+escapeHTML(business.invoicePrefix??'')+receiptNo(sale.number)+' · '+localDate(new Date(sale.at))+' · '+localTime(new Date(sale.at))+'</p><ul>'+items+'</ul><p>Bill discount · '+money(sale.billDiscount??0)+'</p><strong>Total · '+money(sale.amount)+'</strong><p>'+escapeHTML(business.registrationNumber??'')+'</p><p>'+escapeHTML(business.footer??'')+'</p></article><button id="print-receipt" class="primary">Print receipt</button><p id="dialog-error" class="message" role="alert"></p>');
 el('print-receipt').onclick = async () => {
  if (!window.posWindow) { print(); return; }
  try { await window.posWindow.print(); } catch { message('Printing could not be completed. Check the Windows printer settings.'); }
 };
}
const actions = {
 Hold() {
  if (!cart.size) return status('Add an item before holding a sale.');
  const next=structuredClone(state);
  const number=recalledNumber ?? next.next++;
  next.held=next.held.filter(sale=>sale.number!==number);
  next.held.push({number,lines:[...cart],lineDetails:lineDetails(),customerNumber,creditAccount});
  if (!persist(next)) return status('Could not hold the sale locally.');
  cart.clear(); saleProducts.clear(); recalledNumber=null; customerNumber=''; creditAccount=''; el('loyalty-number').value=''; refreshCustomer(); renderSale(); status('Sale held.');
 },
 Recall() {
  if (cart.size) return status('Hold or clear the current sale before recalling.');
  if (!state.held.length) return status('No held sales.');
  const options=state.held.map(sale => '<option value="'+sale.number+'">'+receiptNo(sale.number)+'</option>').join('');
  formDialog('Recall held sale','<label>Invoice<select name="number">'+options+'</select></label>',values => {
   const number=Number(values.get('number'));
   const held=state.held.find(sale=>sale.number===number);
   if (!held) return message('That held sale was not found.');
   const restored = new Map((held.lineDetails ?? []).map(line=>[line.code,line]));
   for (const [code] of held.lines) {
    if (restored.has(code)) continue;
    const previous = legacyCatalog.get(code);
    if (!previous) return message('This held invoice includes an item without its original price.');
    restored.set(code,previous);
   }
   dismiss(); status('Recalled '+receiptNo(number)+'.');
   saleProducts=restored; cart=new Map(held.lines); recalledNumber=held.number; customerNumber=held.customerNumber; creditAccount=held.creditAccount;
   el('loyalty-number').value=customerNumber; refreshCustomer(); renderSale();
  },'Recall');
 },
 Void() {
  if (!cart.size) return status('There are no items to void.');
  confirmAction('Void entire bill','Remove all items from '+receiptNo(invoiceNumber())+'?',() => {
   if (recalledNumber !== null && !persist({...state,held:state.held.filter(sale=>sale.number!==recalledNumber)})) {
    dismiss(); status('Could not void the held bill locally.'); return;
   }
   cart.clear(); saleProducts.clear(); recalledNumber=null; dismiss(); renderSale(); status('Bill voided.');
  });
 },
 Reprint() {
  const today=state.sales.filter(sale => localDate(new Date(sale.at))===localDate(new Date()));
  formDialog('Reprint receipt','<button type="button" id="reprint-last" '+(!state.sales.length?'disabled':'')+'>Reprint last receipt</button><label>Find a bill from today<input name="number" inputmode="numeric" required placeholder="Invoice number"></label>',values => {
   const sale=today.find(s=>s.number===Number(values.get('number').trim().replace(/^#/,'')));
   if (sale) receiptView(sale); else message('No matching bill was found for today.');
  },'Find receipt');
  el('reprint-last').onclick=()=>receiptView(state.sales.at(-1));
 },
 'Gift voucher'() {
  formDialog('Sell and activate gift voucher','<label>Voucher number<input name="code" required maxlength="40"></label>',async values=>{
   const form=el('action-form'), voucherCode=values.get('code').trim().toUpperCase();
   try {
    const voucher=await lookupVoucher(voucherCode);
    if (!form.isConnected || !el('modal').open) return;
    if (!voucher || voucher.active || cart.has('VOUCHER:'+voucherCode)) return message('Enter an unsold voucher created in Back office.');
    const code='VOUCHER:'+voucher.code;
    saleProducts.set(code,{name:'Gift voucher '+voucher.code,price:voucher.amount,voucher:voucher.code});
    cart.set(code,1);dismiss();renderSale();status('Voucher will activate when this sale is paid.');
   } catch {if(form.isConnected)message('Could not load the voucher.');}
  },'Add voucher to invoice');
 },
 'Credit customer'() {
  formDialog('Select credit customer','<label>Customer account<select name="account" required><option value="">Choose account</option>'+Object.entries(accounts).map(([code,name])=>'<option value="'+escapeHTML(code)+'" '+(code===creditAccount?'selected':'')+'>'+escapeHTML(name)+' · '+escapeHTML(code)+'</option>').join('')+'</select></label>',values=>{
   creditAccount=values.get('account'); dismiss(); renderSale(); status('Credit account · '+accounts[creditAccount]);
  },'Use selected account');
 },
 'Loyalty registration'() {
  formDialog('Loyalty registration','<label>Customer name<input name="name" required maxlength="80"></label><label>Mobile number<input name="mobile" type="tel" required></label>',values=>{
   const mobile=normalizeMobile(values.get('mobile')), name=values.get('name').trim();
   if (!/^07\d{8}$/.test(mobile) || !name) return message('Enter a name and a valid 10-digit mobile number.');
   if (state.customers[mobile]) return message('That mobile number is already registered.');
   const next=structuredClone(state);next.customers[mobile]={name,points:0};
   if (saveAndClose(next,'Loyalty customer registered.')) { customerNumber=mobile; el('loyalty-number').value=mobile; refreshCustomer(); }
  },'Register customer');
 },
 'POS settings'() {
  const profile = businessDetails();
  const backup = desktop ? '<section class="setting-group"><h3>Live backup</h3><label>Backup location<input id="backup-folder" placeholder="E:/POS-Backup" value="'+escapeHTML(backupFolder)+'"></label><div class="row">'+(window.posWindow ? '<button id="browse-backup" type="button">Browse…</button>' : '')+'<button id="save-backup" type="button">Save backup location</button></div><small>Choose an existing folder on any drive. Leave blank to turn automatic backup off.</small><p id="backup-result" role="status"></p></section>' : '';
  const field = (label,name,type,max) => '<label>'+label+'<input name="'+name+'" type="'+type+'" maxlength="'+max+'" value="'+escapeHTML(profile[name])+'" '+(name==='name'?'required':'')+'></label>';
  const theme = '<section class="setting-group"><h3>Appearance</h3><label>POS colour<select name="theme">'+[['ocean','Ocean blue'],['forest','Forest green'],['custom','Custom colour']].map(([key,label])=>'<option value="'+key+'" '+(state.theme===key?'selected':'')+'>'+label+'</option>').join('')+'</select></label><label>Custom accent<input name="accent" type="color" value="'+escapeHTML(/^#[0-9a-f]{6}$/i.test(state.accent ?? '') ? state.accent : '#2254cb')+'"></label></section>';
  const receipt = '<section class="setting-group"><h3>Receipt details</h3>'+field('Business name','name','text',80)+field('Contact number','phone','tel',35)+field('Email','email','email',100)+'<label>Address<textarea name="address" maxlength="250" rows="3">'+escapeHTML(profile.address)+'</textarea></label></section>';
  const tools = window.posWindow ? '<section class="setting-group"><h3>Local POS network</h3><p>Set the host IP under Back office → Administration → Connections and sync.</p><button type="button" id="network-toggle" disabled>Checking network…</button><p id="network-settings-status" role="status"></p></section><section class="setting-group"><h3>Database files</h3><div class="row"><button type="button" id="export-register">Export POS SQL</button><button type="button" id="export-erp">Export Back office SQL</button><button type="button" id="restore-backup">Restore SQLite backup…</button></div><p id="database-result" role="status"></p></section><section class="setting-group"><h3>GitHub updates</h3><label>Repository<input id="github-repo" placeholder="owner/repository"></label><div class="row"><button type="button" id="github-save">Save repository</button><button type="button" id="github-updates">Check for updates</button></div><p id="github-result" role="status"></p></section>' : '';
  formDialog('POS settings',theme+receipt+backup+tools,async values=>{
   const business = Object.fromEntries(Object.keys(defaultBusiness).map(name=>[name,String(values.get(name)).trim()]));
   if (!business.name) { message('Enter the business name.'); return; }
   if(window.posWindow){try{const saved=await window.posWindow.erp('save-outlet',{...outletProfile,...business});if(saved.error)throw Error(saved.error);outletProfile={...outletProfile,...business};}catch(error){message(error.message);return;}}
   const next={...state,theme:values.get('theme'),accent:values.get('accent'),business};
   if (saveAndClose(next,'Appearance and receipt details saved.')) applySettings();
  },'Save appearance & receipt details');
  if (window.posWindow) {
   const networkStatus=el('network-settings-status'),networkToggle=el('network-toggle');
   let networkConfig;
   window.posWindow.sync('read').then(config=>{networkConfig=config;networkToggle.disabled=false;networkToggle.textContent=config.mode==='off'?'Turn network sync on':'Turn network sync off';networkStatus.textContent=config.status;}).catch(error=>{networkStatus.textContent=error.message;});
   networkToggle.onclick=async()=>{
    if(networkConfig.mode==='off'&&!networkConfig.lastMode){networkStatus.textContent='Configure Host or Terminal mode under Connections and sync first.';return;}
    networkToggle.disabled=true;
    try {
     networkConfig=await window.posWindow.sync('save',{...networkConfig,mode:networkConfig.mode==='off'?networkConfig.lastMode:'off'});
     networkToggle.textContent=networkConfig.mode==='off'?'Turn network sync on':'Turn network sync off';networkStatus.textContent=networkConfig.status;pollNetwork();
    } catch(error){networkStatus.textContent=error.message;}
    finally{networkToggle.disabled=false;}
   };
   const databaseResult=el('database-result'), githubResult=el('github-result'), repo=el('github-repo');
   const run=async (result,operation)=>{try {const text=await operation();if(text)result.textContent=text;}catch(error){result.textContent=error.message;}};
   for (const kind of ['register','erp']) el('export-'+kind).onclick=()=>run(databaseResult,async()=>await window.posWindow.exportSql(kind)?'SQL file exported.':'');
   el('restore-backup').onclick=()=>run(databaseResult,async()=>{
    if(cart.size)return 'Complete or hold this sale before staging a restore.';
    return await window.posWindow.restoreBackup()?'Backup staged. Close and reopen Counter POS to apply it.':'';
   });
   run(githubResult,async()=>{repo.value=await window.posWindow.github('read');});
   el('github-save').onclick=()=>run(githubResult,async()=>{await window.posWindow.github('save',repo.value.trim());return 'Repository saved.';});
   el('github-updates').onclick=()=>run(githubResult,async()=>{await window.posWindow.github('open');return 'Opened the latest GitHub release.';});
  }
  if (el('browse-backup')) el('browse-backup').onclick = async () => {
   try {
    const folder = await window.posWindow.chooseBackupFolder();
    if (folder && el('backup-folder')) el('backup-folder').value = folder;
   } catch { if (el('backup-result')) el('backup-result').textContent = 'Could not open the folder picker. Enter the path manually.'; }
  };
  if (desktop) el('save-backup').onclick = async event => {
   const button = event.currentTarget;
   const result = el('backup-result');
   const folder = el('backup-folder');
   button.disabled = true;
   try {
    const response = await fetch('/backup',{method:'POST',headers:{'Content-Type':'application/json','X-Counter-Key':desktop.key},body:JSON.stringify(folder.value)});
    if (!response.ok) { result.textContent = await response.text(); return; }
    backupFolder = (await response.json()).backupFolder;
    folder.value = backupFolder;
    result.textContent = backupFolder ? 'Backup location saved. Preparing backup…' : 'Automatic backup is off.';
    refreshSync();
   } catch { result.textContent = 'Could not save the backup location. Try again.'; }
   finally { button.disabled = false; }
  };
 }
};
function canBill() {
 const issue=billingIssue(state);
 if(!issue)return true;
 showModal('Register action required','<p>'+escapeHTML(issue)+'</p><button id="resolve-shift" class="primary">'+(pendingDay(state)?'Open Day end':'Open Cash in')+'</button>');
 el('resolve-shift').onclick=()=>actions[pendingDay(state)?'Day end':'Cash in']();
 return false;
}
async function printCloseReport(report) {
 const summary=report.summary;
 const rows=Object.entries(summary.payments).map(([method,value])=>'<tr><td>'+escapeHTML(method)+'</td><td>'+money(value)+'</td></tr>').join('');
 showModal(report.name+' · '+report.date,'<article class="receipt"><strong>'+escapeHTML(businessDetails().name)+'</strong><h3>'+report.name+'</h3><p>Business date · '+report.date+'</p><p>Recorded · '+localDate(new Date(report.at))+' '+localTime(new Date(report.at))+'</p><p>'+escapeHTML(report.cashier??'All shifts')+'</p><p>Invoices · '+summary.invoices+(summary.shifts?' · Shifts · '+summary.shifts:'')+'</p><table><tbody>'+rows+'</tbody></table><p>Total sales · '+money(summary.gross)+'</p>'+(summary.returned?'<p>Returns · '+money(summary.returned)+'</p>':'')+'<p>Cash in · '+money(summary.cashIn)+'</p><p>Cash out · '+money(summary.cashOut)+'</p><p>Recorded cash balance · '+money(summary.drawer)+'</p></article><button id="print-close-report" class="primary">Print report</button><p id="dialog-error" class="message" role="alert"></p>');
 const printReport=async()=>{try {if(window.posWindow)await window.posWindow.print();else print();}catch {message('Report saved. Printing failed. Use Print report to try again.');}};
 el('print-close-report').onclick=printReport;
 await printReport();
}
for (const name of ['Cash in','Cash out']) actions[name]=() => {
 const shift=activeShift(state),date=shift?.date??businessDay(new Date());
 const summary=shift?shiftSummary(state,shift):null;
 formDialog(name,'<p>Business date · '+date+'</p>'+(summary?'<p>Cash-in amount remaining to cash out · '+money(summary.floatRemaining)+'</p><p>Recorded cash available · '+money(summary.drawer)+'</p>':'<p>Record the opening cash to start your shift.</p>')+'<label>Amount (LKR)<input name="amount" inputmode="decimal" required></label><label>Reason<input name="reason" required></label>',values=>{
  try {saveAndClose(recordCash(state,name,parseAmount(values.get('amount')),values.get('reason'),new Date(),currentOperator),name+' recorded.');}
  catch(error){message(error.message);}
 });
};
for (const name of ['Shift end','Day end']) actions[name]=() => {
 const date=name==='Shift end'?(activeShift(state)?.date??businessDay(new Date())):(pendingDay(state)??businessDay(new Date()));
 const last=state.closes.filter(c=>c.name===name).at(-1);
 formDialog(name,'<p>Business date · '+date+'</p><p>Last '+name.toLowerCase()+' · '+escapeHTML(last?.date??(last?businessDay(last.at):'—'))+'</p>'+(last?.summary?'<button type="button" id="last-close-report">Reprint last '+name.toLowerCase()+'</button>':'')+'<p id="shift-rule">Cash out the cash-in amount before Shift end. Complete every shift before Day end.</p>',()=>{
  if(cart.size)return message('Complete or hold the current sale first.');
  try {
   const result=name==='Shift end'?closeShift(state):closeDay(state);
   if(saveAndClose(result.next,name+' recorded for '+result.report.date+'.'))printCloseReport(result.report);
  } catch(error){message(error.message);}
 },'Record '+name.toLowerCase());
 if(el('last-close-report'))el('last-close-report').onclick=()=>printCloseReport(last);
};
el('tiles').onclick = event => { const tile=event.target.closest('[data-tile]'); if(tile) actions[tiles[Number(tile.dataset.tile)]](); };
el('default-mode').onclick = () => { el('returns').textContent='Invoice';status('Sale mode.'); el('item-code').focus(); };
el('returns').onclick = () => {
 if(!canBill())return;
 el('returns').textContent='Return';
 formDialog('Return items','<label>Original invoice number<input name="number" inputmode="numeric" required></label>',values => {
 const sale=state.sales.find(s=>s.number===Number(values.get('number').trim().replace(/^#/,'')));
 if (!sale) return message('Invoice not found.');
 const returnable=sale.lines.filter(([code])=>!sale.lineDetails?.find(line=>line.code===code)?.voucher);
 if (!returnable.length) return message('This invoice has no returnable merchandise.');
 const fields=returnable.map(([code,quantity])=>{
  const available=quantity-(sale.returns?.[code] ?? 0);
  return '<label>'+escapeHTML(recordedName(sale,code))+' · Returnable '+available+'<input type="number" name="'+escapeHTML(code)+'" min="0" max="'+available+'" step="1" value="0" required></label>';
 }).join('');
 formDialog('Return '+receiptNo(sale.number),fields+'<button type="button" id="return-default">↺ Default sale mode</button>',quantities=>{
  if(!canBill())return;
  const next=structuredClone(state), original=next.sales.find(s=>s.number===sale.number);
  const selected=[...quantities].filter(([,qty])=>Number(qty)>0);
  if (!selected.length) return message('Enter a return quantity for at least one item.');
  original.returnEvents??=[];
  const at=new Date().toISOString();
  for (const [code,qty] of selected) {
   original.returns[code]=(original.returns[code] ?? 0)+Number(qty);
   original.returnEvents.push({code,quantity:Number(qty),at,shiftId:activeShift(state).id});
  }
  saveAndClose(next,'Return recorded locally for '+receiptNo(sale.number)+'.');
 },'Record return');
 el('return-default').onclick=()=>{dismiss();el('default-mode').click();};
 },'Find invoice');
};
async function pollNetwork(manual=false) {
 if(!window.posWindow)return;
 try {
  const result=await window.posWindow.sync(manual?'sync':'read');
  const button=el('network-sync');
  button.hidden=result.mode==='off';button.dataset.connected=String(!!result.connected);button.title=result.status;
  button.querySelector('span').textContent=result.connected?'Connected':result.mode==='host'?'Host ready':'Disconnected';
  if(!el('modal').open)await refreshCatalog();
 } catch(error){if(manual)status(error.message);}
}
el('network-sync').onclick=()=>pollNetwork(true);
setInterval(()=>{if(!el('sales').hidden)pollNetwork();},10000);
drawKeys();setQty(true);renderSale();

}
