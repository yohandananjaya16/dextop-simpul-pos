const { DatabaseSync } = require('node:sqlite');
const { randomUUID } = require('node:crypto');
const { renameSync, rmSync, writeFileSync } = require('node:fs');
const path = require('node:path');

const files = { register:'register.sqlite3', erp:'erp.sqlite3' };
const identifier = value => '"' + value.replaceAll('"','""') + '"';
const literal = value => value == null ? 'NULL' : typeof value === 'number' || typeof value === 'bigint' ? String(value)
  : typeof value === 'string' && !value.includes('\0') ? "'" + value.replaceAll("'","''") + "'"
  : (typeof value === 'string' ? 'CAST(' : '') + "X'" + Buffer.from(value).toString('hex') + "'" + (typeof value === 'string' ? ' AS TEXT)' : '');

function exportSql(folder, kind, destination) {
  if (!files[kind]) throw Error('Choose a database.');
  const db = new DatabaseSync(path.join(folder,files[kind]),{readOnly:true});
  try {
    db.exec('PRAGMA trusted_schema=OFF; BEGIN');
    const schema = db.prepare("SELECT type,name,sql FROM sqlite_schema WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY type='table' DESC").all();
    const statements = ['PRAGMA foreign_keys=OFF;','BEGIN TRANSACTION;'];
    for (const table of schema.filter(entry=>entry.type==='table')) {
      statements.push(table.sql+';');
      const rows=db.prepare('SELECT * FROM '+identifier(table.name));
      rows.setReadBigInts(true);
      for (const row of rows.iterate()) statements.push('INSERT INTO '+identifier(table.name)+' VALUES('+Object.values(row).map(literal).join(',')+');');
    }
    statements.push(...schema.filter(entry=>entry.type!=='table').map(entry=>entry.sql+';'),'COMMIT;','PRAGMA foreign_keys=ON;');
    writeFileSync(destination,statements.join('\n')+'\n','utf8');
  } finally { db.close(); }
}

function stageRestore(folder, source) {
  const db=new DatabaseSync(source,{readOnly:true});
  let temporary;
  try {
    db.exec('PRAGMA trusted_schema=OFF');
    if (db.prepare('PRAGMA quick_check').get().quick_check!=='ok') throw Error('This SQLite backup failed its integrity check.');
    const tables=new Set(db.prepare("SELECT name FROM sqlite_schema WHERE type='table'").all().map(x=>x.name));
    let kind;
    if (tables.has('register')&&tables.has('settings')) {
      const doc=JSON.parse(db.prepare('SELECT document FROM register WHERE id=1').get()?.document??'null');
      if (!doc?.deviceId || (doc.state!=null && (!Array.isArray(doc.state.sales)||!Array.isArray(doc.state.held)))) throw Error('Register records are missing from this backup.');
      kind='register';
    } else if (['items','categories','suppliers','erp_meta','supplier_bills','supplier_payments','expenses'].every(t=>tables.has(t))) kind='erp';
    else throw Error('Select a Counter POS or Back office SQLite backup.');
    temporary=path.join(folder,'restore-'+randomUUID()+'.tmp');
    db.prepare('VACUUM INTO ?').run(temporary);
    renameSync(temporary,path.join(folder,files[kind]+'.restore'));
    return kind;
  } finally {
    db.close();
    if(temporary)rmSync(temporary,{force:true});
  }
}
module.exports={exportSql,stageRestore};
