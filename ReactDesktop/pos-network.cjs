const http = require('node:http');
const {readFile,writeFile,rename} = require('node:fs/promises');
const path = require('node:path');
const {randomBytes,timingSafeEqual} = require('node:crypto');
const {networkInterfaces} = require('node:os');

function createPosNetwork(folder,erp) {
  const file=path.join(folder,'pos-network.json');
  let config={mode:'off',port:8080,host:'',token:randomBytes(24).toString('hex')};
  let server,timer,running=false,closed=false,changing=false,status='Network sync is off',lastSync=null;
  const addresses=()=>Object.values(networkInterfaces()).flat().filter(a=>a.family==='IPv4'&&!a.internal).map(a=>a.address);
  function validateHost(value) {
    const host=String(value??'').trim();
    const octets=host.split('.').map(Number);
    if(!/^\d+\.\d+\.\d+\.\d+$/.test(host)||octets.some(n=>n>255)||!(octets[0]===10||octets[0]===127||octets[0]===192&&octets[1]===168||octets[0]===172&&octets[1]>=16&&octets[1]<=31))throw Error('Enter a local network IPv4 address.');
    return host;
  }
  function authorized(token) {
    const expected=Buffer.from('Bearer '+config.token),actual=Buffer.from(token??'');
    return actual.length===expected.length&&timingSafeEqual(actual,expected);
  }
  async function stopServer() {
    if(!server)return;
    const old=server;server=null;
    old.closeAllConnections();
    await new Promise(resolve=>old.close(resolve));
  }
  async function exchange() {
    if(config.mode!=='terminal'||running||closed)return;
    running=true;
    try {
      const response=await fetch('http://'+config.host+':'+config.port+'/pos-sync',{
        method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+config.token},
        body:JSON.stringify({documents:[erp.query('network-state').document],changes:erp.query('network-changes')}),signal:AbortSignal.timeout(8000),redirect:'error'
      });
      if(!response.ok)throw Error('Host returned '+response.status);
      const text=await response.text();
      if(text.length>32*1024*1024)throw Error('Host snapshot is too large.');
      if(closed)return;
      erp.query('network-receive',JSON.parse(text));
      lastSync=new Date().toISOString();status='Connected · Sales and pricing synced';
    } catch(error){status='Connection pending · '+error.message;}
    finally{running=false;}
  }
  async function apply() {
    clearInterval(timer);await stopServer();
    if(closed)return;
    if(config.mode==='host') {
      const listener=http.createServer(async(req,res)=>{
        res.setHeader('Content-Type','application/json');
        if(req.method!=='POST'||req.url!=='/pos-sync'){res.writeHead(404);res.end('{}');return;}
        if(!authorized(req.headers.authorization)){res.writeHead(401);res.end('{}');return;}
        try {
          const chunks=[];let size=0;
          for await(const chunk of req){size+=chunk.length;if(size>8*1024*1024)throw Error('POS snapshot exceeds 8 MB.');chunks.push(chunk);}
          if(closed)throw Error('Host is closing.');
          erp.query('network-receive',JSON.parse(Buffer.concat(chunks).toString('utf8')));
          const result=JSON.stringify({documents:erp.query('network-documents'),changes:erp.query('network-changes')});
          if(Buffer.byteLength(result)>32*1024*1024)throw Error('Network snapshot exceeds 32 MB.');
          res.end(result);lastSync=new Date().toISOString();status='Host running · Sales and pricing synced';
        } catch(error){res.writeHead(400);res.end(JSON.stringify({error:error.message}));}
      });
      listener.requestTimeout=15000;
      await new Promise((resolve,reject)=>{listener.once('error',reject);listener.listen(config.port,'0.0.0.0',resolve);});
      server=listener;listener.on('error',error=>{status='Host error · '+error.message;});
      status='Host listening on port '+config.port;
    } else if(config.mode==='terminal') {
      timer=setInterval(exchange,10000);timer.unref();await exchange();
    } else status='Network sync is off';
  }
  const ready=(async()=>{
    try {config={...config,...JSON.parse(await readFile(file,'utf8'))};await apply();}
    catch(error){if(error.code!=='ENOENT')status='Network setup needs attention · '+error.message;}
  })();
  return {
    async query(action,values={}) {
      await ready;
      if(action==='save') {
        if(changing)throw Error('Network settings are being saved.');
        changing=true;
        try {
        const mode=values.mode,port=Number(values.port);
        if(!['off','host','terminal'].includes(mode)||!Number.isInteger(port)||port<1024||port>65535)throw Error('Choose a mode and a port from 1024 to 65535.');
        const token=String(values.token??'').trim()||config.token;
        if(token.length<16||token.length>256||/[\r\n]/.test(token))throw Error('Use a shared key with 16 to 256 characters.');
        const next={mode,port,token,host:mode==='terminal'?validateHost(values.host):mode==='off'?config.host:'',lastMode:mode==='off'?(config.mode==='off'?config.lastMode:config.mode):mode},previous=config;
        config=next;lastSync=null;
        try {
          await apply();
          const temporary=file+'.tmp';await writeFile(temporary,JSON.stringify(config),{mode:0o600});await rename(temporary,file);
        } catch(error){config=previous;await apply();throw error;}
        } finally {changing=false;}
      } else if(action==='sync')await exchange();
      else if(action!=='read')throw Error('Unsupported network action.');
      const state=erp.query('network-state');
      return {...config,addresses:addresses(),connected:config.mode!=='off'&&!!lastSync&&Date.now()-Date.parse(lastSync)<30000,status,lastSync,deviceId:state.document.deviceId,revision:state.document.revision,peers:state.peers};
    },
    close(){closed=true;clearInterval(timer);server?.closeAllConnections();server?.close();}
  };
}
module.exports={createPosNetwork};
