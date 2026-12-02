const live = (promotions,now) => promotions.filter(p=>p.active&&Date.parse(p.starts_at)<=now&&Date.parse(p.ends_at)>now);
const discount = (base,p) => Math.min(base,p.discount_type==='percent'?Math.round(base*p.value/10000):p.value);

export function promotionalPrice(product,code,promotions,now=Date.now()) {
  if(product.voucher)return product.price;
  const offers=live(promotions,now).filter(p=>p.scope==='item'&&p.target===code||p.scope==='category'&&p.target===product.category);
  return product.price-Math.max(0,...offers.map(p=>discount(product.price,p)));
}

export function billPricing(lines,promotions,now=Date.now()) {
  const subtotal=lines.reduce((sum,line)=>sum+line.price*line.quantity,0);
  const eligible=lines.filter(l=>!l.voucher).reduce((sum,l)=>sum+l.price*l.quantity,0);
  const offers=live(promotions,now).filter(p=>p.scope==='bill'&&eligible>=p.minimum);
  const billDiscount=Math.max(0,...offers.map(p=>discount(eligible,p)));
  let cumulative=0,allocated=0;
  const totals=lines.map(line=>{
    const gross=line.price*line.quantity;
    if(line.voucher)return {...line,total:gross};
    cumulative+=gross;
    const share=eligible?Number(BigInt(billDiscount)*BigInt(cumulative)/BigInt(eligible)):0;
    const total=gross-(share-allocated);allocated=share;
    return {...line,total};
  });
  return {subtotal,billDiscount,total:subtotal-billDiscount,lines:totals};
}
