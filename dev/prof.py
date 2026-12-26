import os; ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
import sys,threading,http.server,functools,os,socketserver,json
from playwright.sync_api import sync_playwright
root=ROOT; tier=sys.argv[1]
class h(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
srv=socketserver.ThreadingTCPServer(('127.0.0.1',0),functools.partial(h,directory=root)); threading.Thread(target=srv.serve_forever,daemon=True).start()
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg=b.new_page(viewport={'width':1280,'height':720}); pg.on('pageerror',lambda e:print('ERR',e)); pg.route('**fonts.g**',lambda r:r.abort()); pg.add_init_script(f"localStorage.setItem('hiisi-gen','5');localStorage.setItem('hiisi-tier','{tier}')")
    c=pg.context.new_cdp_session(pg); c.send('Profiler.enable'); c.send('Profiler.setSamplingInterval',{'interval':500}); c.send('Profiler.start')
    pg.goto(f'http://127.0.0.1:{srv.server_address[1]}/site/index.html?three=/dev/three.module.min.js&manual')
    pg.wait_for_function("window.__hiisi&&!document.getElementById('enter').disabled",timeout=200000)
    def top(name,n=22):
        r=c.send('Profiler.stop')['profile']; dt=r['timeDeltas']; self={}; par={}; nodes={x['id']:x for x in r['nodes']}
        for x in r['nodes']:
            for k in x.get('children',[]): par[k]=x['id']
        tot={}
        for i,s in enumerate(r['samples']):
            seen=set(); q=s; first=True
            while q:
                f=nodes[q]['callFrame']; k=(f['functionName'] or 'anon')+' '+f['url'].split('/')[-1][:18]+':'+str(f['lineNumber']+1)
                if first: self[k]=self.get(k,0)+dt[i]; first=False
                if k not in seen: tot[k]=tot.get(k,0)+dt[i]; seen.add(k)
                q=par.get(q)
        print('==',name); print(' total:',[(k,round(v/1000)) for k,v in sorted(tot.items(),key=lambda x:-x[1])[:n]]); print(' self:',[(k,round(v/1000)) for k,v in sorted(self.items(),key=lambda x:-x[1])[:12]])
    top('boot',40)
    for nm,js in (('first step','__hiisi.step(1/30);0'),('second','__hiisi.step(1/30);0'),('enter',"document.getElementById('enter').click();__hiisi.step(1/30);0"),('third','__hiisi.step(1/30);0')):
        c.send('Profiler.start'); print(nm, pg.evaluate("()=>{const t=performance.now();"+js.replace(';0','')+";const g=__hiisi.ctx.renderer.getContext();g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array(4));return Math.round(performance.now()-t)}")); top(nm,12)
    b.close()
