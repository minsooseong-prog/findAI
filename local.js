import http from 'node:http';
import {readFile} from 'node:fs/promises';
import handler from './api/game.js';
process.env.LOCAL_MEMORY='1';
const types={'/index.html':'text/html','/app.js':'text/javascript','/style.css':'text/css'};
http.createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  try{
    if(path==='/api/game'){
      let body='';
      for await(const chunk of req){body+=chunk;if(body.length>4096){res.writeHead(413).end();return;}}
      req.body=JSON.parse(body||'{}');
      res.status=code=>{res.statusCode=code;return res};
      res.json=data=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data))};
      return await handler(req,res);
    }
    const file=path==='/'?'/index.html':path;
    if(!Object.hasOwn(types,file))return res.writeHead(404).end();
    res.setHeader('Content-Type',types[file]+'; charset=utf-8');
    res.end(await readFile(new URL('./public'+file,import.meta.url)));
  }catch{res.writeHead(400).end();}
}).listen(3000,'127.0.0.1',()=>console.log('http://localhost:3000'));

