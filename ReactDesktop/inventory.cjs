function prorate(total, part, whole) {
  return Number(BigInt(total)*BigInt(part)/BigInt(whole));
}

function splitCost(lot, quantity) {
  return lot.cost == null ? null : prorate(lot.cost,quantity,lot.quantity);
}

function take(lots, quantity) {
  const result=[];
  while(quantity>0 && lots.length) {
    const lot=lots[0], count=Math.min(quantity,lot.quantity), cost=splitCost(lot,count);
    result.push({quantity:count,cost,receivedAt:lot.receivedAt,receivedOrder:lot.receivedOrder});
    if(count===lot.quantity) lots.shift();
    else {lot.quantity-=count;if(cost!=null)lot.cost-=cost;}
    quantity-=count;
  }
  if(quantity)result.push({quantity,cost:null,uncovered:true});
  return result;
}

function fifo(events) {
  const stocks=new Map(), sold=new Map();
  function stock(code) {
    if(!stocks.has(code))stocks.set(code,{lots:[],deficit:0});
    return stocks.get(code);
  }
  function receive(item,lot) {
    const offset=Math.min(item.deficit,lot.quantity);
    item.deficit-=offset;
    if(offset<lot.quantity) {
      item.lots.push({...lot,quantity:lot.quantity-offset,cost:lot.cost==null?null:lot.cost-splitCost(lot,offset)});
      item.lots.sort((a,b)=>a.receivedAt.localeCompare(b.receivedAt)||a.receivedOrder.localeCompare(b.receivedOrder));
    }
  }
  function issue(item,quantity) {
    return take(item.lots,quantity).map(lot=>{
      if(lot.uncovered)item.deficit+=lot.quantity;
      return {quantity:lot.quantity,cost:lot.cost,receivedAt:lot.receivedAt,receivedOrder:lot.receivedOrder};
    });
  }
  for(const event of events.sort((a,b)=>a.at.localeCompare(b.at)||a.priority-b.priority)) {
    const item=stock(event.code);
    if(event.kind==='return') {
      const original=sold.get(event.invoice+':'+event.code);
      for(const lot of take(original??[],event.quantity))receive(item,{...lot,receivedAt:lot.receivedAt??event.at,receivedOrder:lot.receivedOrder??event.at});
    } else if(event.quantity>0 && event.kind!=='sale') receive(item,{quantity:event.quantity,cost:event.cost,receivedAt:event.receivedAt??event.at,receivedOrder:event.receivedOrder??event.at});
    else {
      const allocation=issue(item,Math.abs(event.quantity));
      if(event.kind==='sale')sold.set(event.invoice+':'+event.code,(event.allocation??allocation).map(lot=>({...lot})).reverse());
    }
  }
  return (code,quantity)=>take(stock(code).lots.map(lot=>({...lot})),quantity).map(({quantity,cost,receivedAt,receivedOrder})=>({quantity,cost,receivedAt,receivedOrder}));
}

module.exports={fifo,take,prorate};
