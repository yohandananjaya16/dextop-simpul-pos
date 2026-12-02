const ExcelJS = require('exceljs');
const escape = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function validateReport(report) {
  if(!report||typeof report.title!=='string'||report.title.length>160||!Array.isArray(report.sections)||report.sections.length>60)throw Error('Invalid report.');
  let cells=0;
  for(const section of report.sections) {
    if(!Array.isArray(section.columns)||section.columns.length>40||!Array.isArray(section.rows))throw Error('Invalid report table.');
    for(const row of section.rows){if(!Array.isArray(row)||row.length!==section.columns.length)throw Error('Invalid report row.');cells+=row.length;}
  }
  if(cells>300000)throw Error('Choose a smaller report range.');
  if(Buffer.byteLength(JSON.stringify(report))>16*1024*1024)throw Error('Report is too large.');
  return report;
}
function htmlReport(report) {
  validateReport(report);
  const outlet=report.outlet??{};
  return '<!doctype html><html><head><meta charset="utf-8"><title>'+escape(report.title+' · '+(report.subtitle??''))+'</title><style>@page{size:A4;margin:15mm 12mm}body{font:11px Arial,sans-serif;color:#172b40;margin:0}header{border-bottom:3px solid #213d58;padding-bottom:14px;margin-bottom:22px;display:flex;justify-content:space-between;gap:20px}h1{font-size:23px;margin:0 0 8px}h2{font-size:17px;margin:0 0 10px}h3{font-size:12px;margin:18px 0 8px}p{margin:4px 0;line-height:1.5}.meta{white-space:pre-wrap;line-height:1.6}.document-title{text-align:right}.fields{display:grid;grid-template-columns:1fr 1fr;gap:6px 22px;margin-bottom:18px}.field{white-space:pre-wrap;overflow-wrap:anywhere}table{border-collapse:collapse;width:100%;table-layout:auto;font-size:10px;margin-bottom:16px}thead{display:table-header-group}th{background:#edf2f7;text-align:left;padding:8px 6px;border-bottom:1px solid #c4cfda}td{border-bottom:1px solid #e0e6ec;padding:7px 6px;vertical-align:top;overflow-wrap:anywhere}tr{break-inside:avoid}td.number{text-align:right;font-variant-numeric:tabular-nums}.totals{margin:18px 0 0 auto;width:280px}.totals p{display:flex;justify-content:space-between;gap:15px}.total{border-top:2px solid #213d58;padding-top:8px;font-weight:bold;font-size:14px}footer{border-top:1px solid #c4cfda;margin-top:28px;padding-top:10px;color:#54677b;font-size:10px;white-space:pre-wrap}</style></head><body><header><div><h2>'+escape(outlet.name||'Counter POS')+'</h2><div class="meta">'+escape([outlet.address,outlet.phone,outlet.email,outlet.registrationNumber].filter(Boolean).join('\n'))+'</div></div><div class="document-title"><h1>'+escape(report.title)+'</h1><div>'+escape(report.subtitle||'')+'</div></div></header><div class="fields">'+(report.fields??[]).map(f=>'<div class="field"><strong>'+escape(f.label)+'</strong><br>'+escape(f.value)+'</div>').join('')+'</div>'+report.sections.map(section=>'<section><h3>'+escape(section.title??'')+'</h3><table><thead><tr>'+section.columns.map(c=>'<th>'+escape(c)+'</th>').join('')+'</tr></thead><tbody>'+section.rows.map(row=>'<tr>'+row.map((cell,index)=>'<td class="'+(typeof cell==='number'?'number':'')+'">'+escape(typeof cell==='number'?cell.toLocaleString('en-LK',{minimumFractionDigits:/LKR|amount|value|cost|price|discount|total|balance|revenue|profit/i.test(section.columns[index])?2:0,maximumFractionDigits:2}):cell)+'</td>').join('')+'</tr>').join('')+'</tbody></table></section>').join('')+((report.totals??[]).length?'<div class="totals">'+report.totals.map((t,i)=>'<p class="'+(i===report.totals.length-1?'total':'')+'"><span>'+escape(t.label)+'</span><span>'+escape(typeof t.value==='number'?t.value.toLocaleString('en-LK',{minimumFractionDigits:2,maximumFractionDigits:2}):t.value)+'</span></p>').join('')+'</div>':'')+'<footer>'+escape(outlet.footer||'')+'</footer></body></html>';
}

async function excelReport(report) {
  validateReport(report);
  const workbook=new ExcelJS.Workbook();
  workbook.creator=report.outlet?.name||'Counter POS';
  workbook.created=new Date();
  const sheet=workbook.addWorksheet('Report',{pageSetup:{paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0},views:[{showGridLines:false}]});
  const width=Math.max(4,...report.sections.map(s=>s.columns.length));
  sheet.columns=Array.from({length:width},(_,i)=>({width:i===1?35:22}));
  sheet.mergeCells(1,1,1,width);sheet.getCell(1,1).value=report.outlet?.name||'Counter POS';sheet.getRow(1).height=28;sheet.getCell(1,1).font={size:19,bold:true,color:{argb:'FF213D58'}};
  sheet.mergeCells(2,1,2,width);sheet.getCell(2,1).value=report.title+(report.subtitle?' · '+report.subtitle:'');sheet.getCell(2,1).font={size:14,bold:true};
  let at=4;
  for(const field of [...(report.fields??[]),...Object.entries(report.outlet??{}).filter(([key])=>['phone','address','email'].includes(key)).map(([label,value])=>({label,value}))]) {
    sheet.getCell(at,1).value=field.label;sheet.getCell(at,1).font={bold:true};sheet.mergeCells(at,2,at,width);sheet.getCell(at,2).value=String(field.value??'');sheet.getRow(at).alignment={wrapText:true,vertical:'top'};sheet.getRow(at).height=30;at++;
  }
  let firstHeader,commercialRange,subtotalRow,discountRow,expensesRow;
  workbook.calcProperties.fullCalcOnLoad=true;
  for(const section of report.sections) {
    at++;sheet.getCell(at,1).value=section.title??'';sheet.getCell(at,1).font={bold:true,size:12};at++;
    const header=at;firstHeader??=header;
    section.columns.forEach((name,i)=>{const cell=sheet.getCell(at,i+1);cell.value=name;cell.font={bold:true,color:{argb:'FFFFFFFF'}};cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF213D58'}};});
    sheet.getRow(at).height=26;at++;
    const firstData=at;
    const commercial=section.columns[6]==='Line total (LKR)';
    for(const row of section.rows) {
      row.forEach((value,i)=>{const cell=sheet.getCell(at,i+1);cell.value=typeof value==='number'?value:String(value??'');if(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(value)&&/date|time/i.test(section.columns[i])){cell.value=new Date(value);cell.numFmt='dd-mmm-yyyy hh:mm';}cell.alignment={wrapText:true,vertical:'top'};if(typeof value==='number')cell.numFmt=section.formats?.[i]||'#,##0.00';if((at-header)%2===0)cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFF1F5F9'}};});
      if(commercial)sheet.getCell(at,7).value={formula:'C'+at+'*E'+at+'-F'+at,result:row[6]};
      sheet.getRow(at).height=30;at++;
    }
    if(commercial&&section.rows.length)commercialRange='G'+firstData+':G'+(at-1);
  }
  for(const total of report.totals??[]) {at++;sheet.getCell(at,1).value=total.label;sheet.getCell(at,1).font={bold:true};sheet.getCell(at,2).value=total.value;if(typeof total.value==='number')sheet.getCell(at,2).numFmt='#,##0.00';
    if(total.label==='Subtotal (LKR)'&&commercialRange){subtotalRow=at;sheet.getCell(at,2).value={formula:'SUM('+commercialRange+')',result:total.value};}
    if(total.label==='Bill discount (LKR)')discountRow=at;
    if(total.label==='Other expenses (LKR)')expensesRow=at;
    if(total.label==='Total (LKR)'&&subtotalRow)sheet.getCell(at,2).value={formula:'B'+subtotalRow+'-B'+discountRow+'+B'+expensesRow,result:total.value};
  }
  sheet.views=[{state:'frozen',ySplit:firstHeader??3,showGridLines:false}];
  if(firstHeader&&report.sections.length===1)sheet.autoFilter={from:{row:firstHeader,column:1},to:{row:firstHeader+report.sections[0].rows.length,column:report.sections[0].columns.length}};
  sheet.pageSetup.printTitlesRow='1:2';
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

function purchaseReport(data,kind,id) {
  const ordering=kind==='po',record=(ordering?data.purchaseOrders:data.grns).find(r=>r.id===Number(id));
  if(!record)throw Error('Document not found.');
  const supplier=data.suppliers.find(s=>s.id===record.supplier_id),distributor=data.distributors.find(d=>d.id===record.distributor_id);
  const lines=(ordering?data.purchaseOrderLines:data.grnLines).filter(l=>(ordering?l.order_id:l.grn_id)===record.id);
  const subtotal=lines.reduce((n,l)=>n+(ordering?l.quantity:l.quantity-l.free_quantity)*l.unit_cost-l.discount,0);
  const total=ordering?subtotal-record.discount+record.delivery:record.total;
  return {title:ordering?'PURCHASE ORDER':'GOODS RECEIVED NOTE',subtitle:record.number??record.reference,outlet:data.outlet,
    fields:[{label:'Date',value:record.date},{label:'Supplier',value:[supplier?.name,supplier?.address,supplier?.phone,supplier?.email].filter(Boolean).join('\n')},{label:'Distributor',value:distributor?.name??'—'},{label:ordering?'Reference':'Supplier invoice',value:record.reference}],
    sections:[{title:'Items',columns:['Item code','Description','Qty','Free','Unit cost (LKR)','Discount (LKR)','Line total (LKR)'],formats:['@','@','#,##0','#,##0','#,##0.00','#,##0.00','#,##0.00'],rows:lines.map(l=>[l.code,l.item,ordering?l.quantity:l.quantity-l.free_quantity,l.free_quantity,l.unit_cost/100,l.discount/100,((ordering?l.quantity:l.quantity-l.free_quantity)*l.unit_cost-l.discount)/100])}],
    totals:[{label:'Subtotal (LKR)',value:subtotal/100},{label:'Bill discount (LKR)',value:record.discount/100},{label:'Other expenses (LKR)',value:record.delivery/100},{label:'Total (LKR)',value:total/100}]};
}
module.exports={htmlReport,excelReport,purchaseReport,validateReport};
