import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';

const files=new Map([
 ['/',['index.html','text/html']],['/index.html',['index.html','text/html']],
 ['/app.mjs',['app.mjs','text/javascript']],['/engine.mjs',['engine.mjs','text/javascript']],
 ['/workspace-storage.mjs',['workspace-storage.mjs','text/javascript']],
 ['/style.css',['style.css','text/css']],['/mark.svg',['mark.svg','image/svg+xml']]
]);
const requested=process.argv[2]??'8080';
if(!/^\d{1,5}$/.test(requested)||Number(requested)>65535)throw new Error('Choose a port from 0 to 65535.');
const server=createServer(async(req,res)=>{
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Referrer-Policy','no-referrer');
 if(req.method!=='GET'&&req.method!=='HEAD'){
  res.writeHead(405,{Allow:'GET, HEAD'});res.end();return;
 }
 let path;
 try{path=new URL(req.url,'http://localhost').pathname;}catch{res.writeHead(400);res.end();return;}
 const entry=files.get(path);
 if(!entry){res.writeHead(404);res.end('Not found');return;}
 try{
  const data=await readFile(new URL(entry[0],import.meta.url));
  res.writeHead(200,{'Content-Type':entry[1]+'; charset=utf-8','Content-Length':data.length});
  res.end(req.method==='HEAD'?undefined:data);
 }catch{res.writeHead(500);res.end('Could not open the app file');}
});
server.listen(Number(requested),'127.0.0.1',()=>console.log('Scope Replay: http://127.0.0.1:'+server.address().port));
