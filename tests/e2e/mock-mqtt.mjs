// Broker MQTT minimale per i soli test locali, senza connessioni esterne.
const clients = new Set(), retained = new Map();
function number(n) {
  const r = [];
  do { const b=n%128; n=Math.floor(n/128); r.push(b+(n?128:0)); } while(n);
  return r;
}
export async function broker(ctx) {
  let offline=false;
  const active=new Set(),setOffline=ctx.setOffline.bind(ctx);
  ctx.setOffline=async value=>{
    offline=value;
    await setOffline(value);
    if(value) for(const ws of [...active]) await ws.close();
  };
  await ctx.routeWebSocket(/^wss:/, ws=>{
    if(offline) return ws.close();
    active.add(ws);
    const sub=new Set(), url=ws.url(); let v=4, will, buffer=Buffer.alloc(0);
    const send=(kind,data)=>ws.send(Buffer.from([kind,...number(data.length),...data]));
    const client={ url, deliver(topic,payload,old=false) {
      if(sub.has(topic)) send(old?49:48,[0,topic.length,...Buffer.from(topic),...(v===5?[0]:[]),...payload]);
    }};
    clients.add(client);
    function publish(topic,data) { for(const c of clients) if(c.url===url)c.deliver(topic,data); }
    ws.onClose(()=>{active.delete(ws);clients.delete(client);if(will)publish(...will);});
    ws.onMessage(bytes=>{
      buffer=Buffer.concat([buffer,Buffer.from(bytes)]);
      while(buffer.length>=2) {
        let i=1,n=0,m=1,b;
        do { if(i>=buffer.length)return; b=buffer[i++]; n+=(b&127)*m; m*=128; }while(b&128);
        if(buffer.length<i+n)return;
        const type=buffer[0], a=buffer.subarray(i,i+n); buffer=buffer.subarray(i+n);
        let p=0;
        function field(){const len=a.readUInt16BE(p);p+=2;const result=a.subarray(p,p+len);p+=len;return result;}
        function props(){if(v===5){let k=0,z=1,x;do{x=a[p++];k+=(x&127)*z;z*=128;}while(x&128);p+=k;}}
        switch(type>>4) {
          case 1: field(); v=a[p++]; const flags=a[p++];p+=2;props();field();
            if(flags&4){props();will=[field().toString(),field()];}
            send(32,v===5?[0,0,0]:[0,0]);break;
          case 8: p=2;props();const topics=[];
            while(p<a.length){ const t=field().toString();sub.add(t);topics.push(t);p++; }
            send(144,[a[0],a[1],...(v===5?[0]:[]),...topics.map(()=>0)]);
            for(const t of topics)if(retained.has(url+t))client.deliver(t,retained.get(url+t),true);
            break;
          case 3: const topic=field().toString();
            if(type&6){send(64,[a[p],a[p+1]]);p+=2;}props();
            const data=a.subarray(p);
            if(type&1){if(data.length)retained.set(url+topic,data);else retained.delete(url+topic);}
            publish(topic,data);break;
          case 12:send(208,[]);break;
          case 14:will=null;break;
        }
      }
    });
  });
}
