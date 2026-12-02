import React, {useState} from 'react';

function cellValue(cell,column) {
  const value=cell.textContent.trim();
  if(/^Rs\.\s*-?[\d,]+(?:\.\d+)?$/.test(value))return Number(value.replace(/[^\d.-]/g,''));
  if(/quantity|qty|units|count|balance|amount|value|cost|price|sales|profit|discount|stock/i.test(column)&&/^-?[\d,]+(?:\.\d+)?$/.test(value))return Number(value.replaceAll(',',''));
  return value;
}
export function formReport(title) {
  const panels=[...document.querySelectorAll('#erp-workspace .erp-panel')];
  const sections=[],fields=[];
  const metrics=[...document.querySelectorAll('#erp-workspace .erp-metrics article')];
  if(metrics.length)sections.push({title:'Summary',columns:['Metric','Value'],rows:metrics.map(m=>[m.querySelector('small').textContent,cellValue(m.querySelector('strong'),'Amount')])});
  for(const label of document.querySelectorAll('#erp-workspace .erp-period label')){const input=label.querySelector('input');fields.push({label:label.textContent,value:input.value||'All dates'});}
  for(const panel of panels) {
    const heading=panel.querySelector('h2')?.textContent??title;
    for(const note of panel.querySelectorAll(':scope > p'))if(note.textContent.trim())fields.push({label:heading,value:note.textContent.trim()});
    for(const label of panel.querySelectorAll('label')) {
      const input=label.querySelector('input,select,textarea');
      if(!input||['password','file','hidden'].includes(input.type)||input.name==='token')continue;
      const text=[...label.childNodes].filter(node=>node.nodeType===Node.TEXT_NODE).map(node=>node.textContent).join('').trim();
      if(!text)continue;
      const value=input.tagName==='SELECT'?input.selectedOptions[0]?.textContent:input.type==='checkbox'?(input.checked?'Yes':'No'):input.value;
      if(value)fields.push({label:heading+' · '+text,value});
    }
    for(const table of panel.querySelectorAll('table')) {
      const headers=[...table.querySelectorAll('thead th')];
      const included=headers.map((h,i)=>({text:h.textContent,index:i})).filter(h=>h.text&&!/action/i.test(h.text));
      const rows=[...table.querySelectorAll('tbody tr')].filter(tr=>tr.cells.length===headers.length).map(tr=>included.map(h=>cellValue(tr.cells[h.index],h.text)));
      if(included.length)sections.push({title:heading,columns:included.map(h=>h.text),rows});
    }
  }
  if(!sections.length)sections.push({title:'Form details',columns:['Field','Value'],rows:fields.map(f=>[f.label,f.value])});
  return {title,subtitle:'Form snapshot · '+new Date().toLocaleString('en-LK'),fields:sections.length&&sections[0].title==='Form details'?[]:fields,sections};
}

export function ReportButtons({title,kind='form',id}) {
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
  async function run(format) {
    setBusy(true);setMessage('');
    try {
      const saved=await window.posWindow.report({format,kind,id,payload:kind==='form'?formReport(title):undefined});
      if(saved)setMessage(format==='preview'?'PDF preview opened.':'File saved.');
    } catch(error){setMessage(error.message);}
    finally{setBusy(false);}
  }
  return <div className="erp-buttons report-tools"><button disabled={busy} onClick={()=>run('preview')}>View PDF</button><button disabled={busy} onClick={()=>run('pdf')}>Save PDF</button><button disabled={busy} onClick={()=>run('excel')}>Excel</button>{message&&<small role="status">{message}</small>}</div>;
}
