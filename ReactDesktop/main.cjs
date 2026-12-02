const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const { spawn } = require('node:child_process');
const { mkdirSync } = require('node:fs');
const { mkdir, mkdtemp, readFile, rm, rmdir, writeFile, rename } = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { setTimeout: delay } = require('node:timers/promises');
const { createPosNetwork } = require('./pos-network.cjs');
const {htmlReport,excelReport,purchaseReport,validateReport}=require('./reports.cjs');
const {pathToFileURL}=require('node:url');
const { openErp } = require('./erp.cjs');
const { exportSql, stageRestore } = require('./maintenance.cjs');

let registerWindow;
let service;
let serviceClosed;
let origin;
let stopping = false;
let erp;
let network;
let operator;
let dataFolder;
const localData = process.env.LOCALAPPDATA || path.join(app.getPath('appData'), '..', 'Local');
const registerData = path.resolve(process.env.COUNTER_POS_DATA_DIR || path.join(localData, 'Counter POS'));
const profile = path.join(registerData, 'DesktopProfile');
mkdirSync(profile, {recursive:true});
app.setPath('userData', profile);
const repositoryPattern=/^[a-z\d](?:[a-z\d-]{0,38})\/[a-z\d_.-]{1,100}$/i;

async function startRegister() {
  const backend = app.isPackaged ? path.join(process.resourcesPath, 'backend') : path.join(__dirname, 'backend');
  const data = registerData;
  dataFolder=data;
  const readiness = await mkdtemp(path.join(os.tmpdir(), 'counter-pos-start-'));
  const readyFile = path.join(readiness, 'ready');
  try {
    await mkdir(data, { recursive: true });
    service = spawn(path.join(backend, 'RegisterService.exe'), ['--serve-only', '--watch-stdin'], {
      cwd: backend, windowsHide: true, stdio: ['pipe', 'ignore', 'ignore'],
      env: { ...process.env, COUNTER_POS_DATA_DIR: data, COUNTER_POS_READY_FILE: readyFile }
    });
    serviceClosed = new Promise(resolve => service.once('close', resolve));
    service.stdin.on('error', () => {});
    let failure;
    service.once('error', error => { failure = error; });
    service.once('exit', code => {
      failure = Error(code === 32 ? 'The register is already open in another POS version. Return to that window, or close it before upgrading.' : 'The local register service could not start (code ' + code + ').');
      if (!stopping && registerWindow && !registerWindow.isDestroyed()) {
        dialog.showErrorBox('Counter POS', failure.message);
        app.quit();
      }
    });
    for (let attempt = 0; attempt < 100; attempt++) {
      if (failure) throw failure;
      const address = await readFile(readyFile, 'utf8').catch(error => {
        if (error.code !== 'ENOENT') throw error;
        return '';
      });
      if (/^http:\/\/127\.0\.0\.1:\d+\/$/.test(address.trim())) {
        erp = openErp(data);
        network = createPosNetwork(data,erp);
        return new URL(address.trim()).origin;
      }
      await delay(100);
    }
    throw Error('Local register service did not start.');
  } finally {
    await rm(readyFile, { force: true });
    await rmdir(readiness);
  }
}

function validate(event) {
  if (event.sender !== registerWindow?.webContents || !event.senderFrame || new URL(event.senderFrame.url).origin !== origin) {
    throw Error('This action is available only in Counter POS.');
  }
}
ipcMain.handle('pos:minimize', event => { validate(event); registerWindow.minimize(); });
ipcMain.handle('pos:close', event => { validate(event); registerWindow.close(); });
ipcMain.handle('pos:login', (event, username, password) => {
  validate(event);
  operator=undefined;
  try {operator=erp.authenticate({username,password})??undefined;}
  catch {return null;}
  return operator??null;
});
function admin(event) {
  validate(event);
  if (operator?.role!=='admin') throw Error('Administrator access is required.');
}
ipcMain.handle('pos:erp', (event, action, payload) => {
  validate(event);
  if (!operator) return {error:'Sign in first.'};
  if (!['catalog','credit-accounts','voucher-lookup','fifo-cost','pricing','outlet'].includes(action) && operator.role!=='admin') return {error:'Administrator access is required.'};
  if(action==='credit-document')return {error:'Use the document save action.'};
  try { return {value:erp.query(action, payload)}; }
  catch (error) {
    const message = error.errcode && error.message.includes('UNIQUE') ? 'A record with these details already exists.'
      : error.errcode && error.message.includes('FOREIGN KEY') ? 'Select an existing category, supplier, or bill.'
      : error.message;
    return {error:message};
  }
});
ipcMain.handle('pos:report', async(event,request) => {
  admin(event);
  const {format,kind,id,payload}=request??{};
  if(!['preview','pdf','excel'].includes(format))throw Error('Choose a report format.');
  let report;
  if(['po','grn'].includes(kind))report=purchaseReport(erp.query('load'),kind,id);
  else if(kind==='form')report=validateReport(payload);
  else throw Error('Choose a report.');
  report.outlet=erp.query('outlet')??erp.query('network-state').document.state?.business??{};
  const filename=(report.title+'-'+(report.subtitle??'')).replace(/[^a-z0-9_-]/gi,'-').slice(0,100);
  if(format==='excel') {
    const selected=await dialog.showSaveDialog(registerWindow,{title:'Export Excel workbook',defaultPath:filename+'.xlsx',filters:[{name:'Excel workbook',extensions:['xlsx']}]});
    if(selected.canceled)return false;
    await writeFile(selected.filePath,await excelReport(report));return true;
  }
  let destination;
  if(format==='pdf') {
    const selected=await dialog.showSaveDialog(registerWindow,{title:'Save PDF',defaultPath:filename+'.pdf',filters:[{name:'PDF',extensions:['pdf']}]});
    if(selected.canceled)return false;
    destination=selected.filePath;
  }
  const renderer=new BrowserWindow({show:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
  let bytes;
  try {
    renderer.webContents.setWindowOpenHandler(()=>({action:'deny'}));
    await renderer.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(htmlReport(report)));
    bytes=await renderer.webContents.printToPDF({printBackground:true,pageSize:'A4',preferCSSPageSize:true,displayHeaderFooter:true,headerTemplate:'<span></span>',footerTemplate:'<div style="font-size:8px;text-align:right;width:100%;padding:0 14mm"><span class="pageNumber"></span> / <span class="totalPages"></span></div>'});
  } finally {renderer.destroy();}
  if(destination){await writeFile(destination,bytes);return true;}
  const folder=await mkdtemp(path.join(os.tmpdir(),'counter-pos-report-'));
  const file=path.join(folder,filename+'.pdf');await writeFile(file,bytes);
  const preview=new BrowserWindow({title:report.title,width:1000,height:800,autoHideMenuBar:true,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
  preview.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  preview.on('closed',()=>{if(path.dirname(folder)===os.tmpdir()&&path.basename(folder).startsWith('counter-pos-report-'))rm(folder,{force:true,recursive:true}).catch(()=>{});});
  await preview.loadURL(pathToFileURL(file).href);return true;
});
ipcMain.handle('pos:document', async (event,id) => {
  admin(event);
  const document=erp.query('credit-document',{id});
  const destination=await dialog.showSaveDialog(registerWindow,{title:'Save a copy of the customer document',defaultPath:document.name});
  if(destination.canceled)return false;
  await writeFile(destination.filePath,document.content);
  return true;
});
ipcMain.handle('pos:export', async (event,kind) => {
  admin(event);
  if (!['register','erp'].includes(kind)) throw Error('Choose a database.');
  const file=await dialog.showSaveDialog(registerWindow,{title:'Export SQL',defaultPath:'Counter-POS-'+kind+'.sql',filters:[{name:'SQL export',extensions:['sql']}]});
  if (file.canceled) return false;
  exportSql(dataFolder,kind,file.filePath);return true;
});
ipcMain.handle('pos:restore', async event => {
  admin(event);
  const file=await dialog.showOpenDialog(registerWindow,{title:'Select a Counter POS backup',properties:['openFile'],filters:[{name:'SQLite backup',extensions:['sqlite3','sqlite','db']}]});
  if (file.canceled) return null;
  const confirm=await dialog.showMessageBox(registerWindow,{type:'warning',title:'Restore backup',message:'Restore '+path.basename(file.filePaths[0])+' on the next app launch?',detail:'The current database is kept as a recovery copy. Close or hold any current sale before restarting.',buttons:['Cancel','Stage restore'],defaultId:0,cancelId:0});
  return confirm.response===1 ? stageRestore(dataFolder,file.filePaths[0]) : null;
});
ipcMain.handle('pos:github', async (event,action,repo) => {
  admin(event);
  const config=path.join(dataFolder,'github-update.json');
  if (action==='save') {
    if (!repositoryPattern.test(repo)||repo.endsWith('/.')||repo.endsWith('/..')) throw Error('Enter a GitHub repository as owner/repository.');
    const temporary=config+'.tmp';
    await writeFile(temporary,JSON.stringify({repository:repo}));
    await rename(temporary,config);
    return repo;
  }
  const settings=JSON.parse(await readFile(config,'utf8').catch(error=>{if(error.code==='ENOENT')return '{}';throw error;}));
  repo=settings.repository??'';
  if (action==='read') return repo;
  if (!repositoryPattern.test(repo)||repo.endsWith('/.')||repo.endsWith('/..')) throw Error('Save the GitHub repository first.');
  const url='https://github.com/'+repo+'/releases/latest';
  await shell.openExternal(url);
  return repo;
});
ipcMain.handle('pos:sync', async (event,action,values) => {
  validate(event);
  if(!operator)throw Error('Sign in first.');
  if(!['read','sync'].includes(action))admin(event);
  const result=await network.query(action,values);
  if(operator.role!=='admin')delete result.token;
  return result;
});
ipcMain.handle('pos:folder', async event => {
  admin(event);
  const selected = await dialog.showOpenDialog(registerWindow, { title: 'Choose POS backup folder', properties: ['openDirectory', 'createDirectory'] });
  return selected.canceled ? null : selected.filePaths[0];
});
ipcMain.handle('pos:print', event => {
  validate(event);
  return new Promise((resolve, reject) => {
    event.sender.print({ printBackground: false }, (success, reason) => {
      if (success || reason === 'Print job canceled') resolve(success);
      else reject(Error(reason));
    });
  });
});

if (!app.requestSingleInstanceLock()) app.exit(0);
else {
  app.on('second-instance', () => {
    if (!registerWindow || registerWindow.isDestroyed()) return;
    if (registerWindow.isMinimized()) registerWindow.restore();
    registerWindow.show();
    registerWindow.focus();
  });
  app.whenReady().then(async () => {
    origin = await startRegister();
    registerWindow = new BrowserWindow({
      title: 'Counter POS', width: 1280, height: 800, minWidth: 900, minHeight: 640,
      autoHideMenuBar: true, show: false, backgroundColor: '#132238',
      webPreferences: { preload: path.join(__dirname, 'preload.cjs'), nodeIntegration: false, contextIsolation: true, sandbox: true }
    });
    registerWindow.once('closed',()=>app.quit());
    registerWindow.removeMenu();
    registerWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    registerWindow.webContents.on('will-navigate', (event, url) => {
      if (new URL(url).origin !== origin) event.preventDefault();
    });
    registerWindow.once('ready-to-show', () => registerWindow.show());
    await registerWindow.loadURL(origin);
  }).catch(error => { dialog.showErrorBox('Could not open Counter POS', error.message); app.quit(); });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', event => {
    if (!serviceClosed) return;
    event.preventDefault();
    if (stopping) return;
    stopping = true;
    network?.close();
    erp?.close();
    erp = null;
    // EOF asks the service to dispose its database and release the register lock.
    service.stdin.end();
    serviceClosed.then(() => {
      serviceClosed = null;
      app.quit();
    });
  });
}
