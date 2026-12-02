export const businessDay = value => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Colombo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
const recordDay = record => record.date ?? businessDay(record.at);
const dayClosed = (state,date) => (state.closes??[]).some(c=>c.name==='Day end'&&recordDay(c)===date);

export function pendingDay(state,now=new Date()) {
  const today=businessDay(now);
  const days=[...(state.sales??[]),...(state.cash??[]),...(state.shifts??[]),...(state.closes??[]).filter(c=>c.name==='Shift end')]
    .map(recordDay).filter(date=>date<today&&!dayClosed(state,date));
  return [...new Set(days)].sort()[0]??null;
}

export function activeShift(state) {
  const current=(state.shifts??[]).find(s=>!s.closedAt);
  if(current)return current;
  // Existing registers can have cash and sales before shifts were recorded explicitly.
  const records=[...(state.cash??[]),...(state.sales??[])].filter(r=>!r.shiftId&&!dayClosed(state,recordDay(r))&&!(state.closes??[]).some(c=>c.name==='Shift end'&&recordDay(c)===recordDay(r)&&c.at>=r.at)).sort((a,b)=>a.at.localeCompare(b.at));
  if(!records.length)return null;
  return {id:'legacy-'+records[0].at,date:recordDay(records[0]),at:records[0].at,legacy:true,cashier:'Legacy register'};
}

export function shiftRecords(state,shift,kind) {
  return (state[kind]??[]).filter(r=>r.shiftId===shift.id || shift.legacy&&!r.shiftId&&recordDay(r)===shift.date&&r.at>=shift.at&&(!shift.closedAt||r.at<=shift.closedAt));
}

export function shiftSummary(state,shift) {
  const sales=shiftRecords(state,shift,'sales'),cash=shiftRecords(state,shift,'cash');
  const cashIn=cash.filter(c=>c.name==='Cash in').reduce((n,c)=>n+c.amount,0);
  const cashOut=cash.filter(c=>c.name==='Cash out').reduce((n,c)=>n+c.amount,0);
  const payments={};
  for(const sale of sales)for(const tender of sale.payments??[])payments[tender.method]=(payments[tender.method]??0)+tender.amount;
  let returned=0;
  for(const sale of state.sales??[]) {
    const previous=new Map();
    for(const event of sale.returnEvents??[]) {
      const quantity=sale.lines.find(([code])=>code===event.code)?.[1]??0;
      if(!quantity)continue;
      const line=sale.lineDetails?.find(l=>l.code===event.code);
      const total=line?.total??quantity*(line?.price??0);
      const before=previous.get(event.code)??0,after=before+event.quantity;
      const value=Number(BigInt(total)*BigInt(after)/BigInt(quantity)-BigInt(total)*BigInt(before)/BigInt(quantity));
      if(event.shiftId===shift.id)returned+=value;
      previous.set(event.code,after);
    }
  }
  return {invoices:sales.length,gross:sales.reduce((n,s)=>n+s.amount,0),payments,cashIn,cashOut,floatRemaining:Math.max(0,cashIn-cashOut),drawer:cashIn+(payments.Cash??0)-cashOut,returned};
}

export function billingIssue(state,now=new Date()) {
  const pending=pendingDay(state,now);
  if(pending)return 'Complete day end for '+pending+' before billing today.';
  if(dayClosed(state,businessDay(now)))return 'Day end is already complete for today.';
  const shift=activeShift(state);
  if(!shift||shift.date!==businessDay(now)||!shiftSummary(state,shift).cashIn)return 'Record Cash in to start your shift before billing.';
  return '';
}

export function recordCash(state,name,amount,reason,now=new Date(),cashier='Cashier') {
  if(!Number.isSafeInteger(amount)||amount<=0||!reason.trim())throw Error('Enter a positive amount and reason.');
  const next=structuredClone(state),date=businessDay(now),pending=pendingDay(next,now);
  let shift=activeShift(next);
  if(name==='Cash in') {
    if(pending)throw Error('Complete day end for '+pending+' before starting another shift.');
    if(dayClosed(next,date))throw Error('Day end is already complete for today.');
    if(!shift) {
      shift={id:crypto.randomUUID(),date,at:now.toISOString(),cashier};
      (next.shifts??=[]).push(shift);
    }
  } else if(name!=='Cash out')throw Error('Choose Cash in or Cash out.');
  if(!shift)throw Error('Record Cash in before Cash out.');
  if(pending&&shift.date!==pending)throw Error('Close the earlier business date '+pending+' first.');
  const summary=shiftSummary(next,shift);
  if(name==='Cash out'&&amount>summary.drawer)throw Error('Cash out exceeds recorded cash available, '+(summary.drawer/100).toFixed(2)+'.');
  (next.cash??=[]).push({name,amount,reason:reason.trim(),date:shift.date,at:now.toISOString(),shiftId:shift.id,cashier});
  return next;
}

export function closeShift(state,now=new Date()) {
  const shift=activeShift(state);
  if(!shift)throw Error('There is no open shift. Record Cash in to start a shift.');
  const summary=shiftSummary(state,shift);
  if(summary.floatRemaining)throw Error('Record Cash out for the remaining cash-in amount, '+(summary.floatRemaining/100).toFixed(2)+', before Shift end.');
  const next=structuredClone(state),at=now.toISOString(),closed={...shift,closedAt:at};
  next.shifts??=[];
  const index=next.shifts.findIndex(s=>s.id===shift.id);
  if(index<0)next.shifts.push(closed);else next.shifts[index]=closed;
  const report={name:'Shift end',date:shift.date,at,shiftId:shift.id,cashier:shift.cashier,summary};
  (next.closes??=[]).push(report);
  return {next,report};
}

export function closeDay(state,now=new Date()) {
  const date=pendingDay(state,now)??businessDay(now);
  if(activeShift(state))throw Error('Record Cash out and Shift end for the open shift first.');
  if(dayClosed(state,date))throw Error('Day end is already recorded for '+date+'.');
  const shifts=(state.closes??[]).filter(c=>c.name==='Shift end'&&recordDay(c)===date);
  if(!shifts.length)throw Error('Record Shift end for '+date+' first.');
  const sales=(state.sales??[]).filter(s=>recordDay(s)===date),payments={};
  for(const sale of sales)for(const tender of sale.payments??[])payments[tender.method]=(payments[tender.method]??0)+tender.amount;
  const cash=(state.cash??[]).filter(c=>recordDay(c)===date),cashIn=cash.filter(c=>c.name==='Cash in').reduce((n,c)=>n+c.amount,0),cashOut=cash.filter(c=>c.name==='Cash out').reduce((n,c)=>n+c.amount,0);
  const report={name:'Day end',date,at:now.toISOString(),summary:{shifts:shifts.length,invoices:sales.length,gross:sales.reduce((n,s)=>n+s.amount,0),payments,cashIn,cashOut,drawer:cashIn+(payments.Cash??0)-cashOut}};
  const next=structuredClone(state);(next.closes??=[]).push(report);
  return {next,report};
}
