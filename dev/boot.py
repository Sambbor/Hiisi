# start-up profile of the real page: boot.py [site dir] [cpu throttle] [tier] [WxH] [seconds in game] [query]
import os; ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
import sys,threading,http.server,functools,os,socketserver,time,json
from playwright.sync_api import sync_playwright
root=os.path.abspath(sys.argv[1]) if len(sys.argv)>1 else ROOT; thr=float(sys.argv[2]) if len(sys.argv)>2 else 1; tier=sys.argv[3] if len(sys.argv)>3 else 'auto'; W,H=map(int,(sys.argv[4] if len(sys.argv)>4 else '1280x720').split('x')); secs=float(sys.argv[5]) if len(sys.argv)>5 else 8
class h(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
srv=socketserver.ThreadingTCPServer(('127.0.0.1',0),functools.partial(h,directory=root)); threading.Thread(target=srv.serve_forever,daemon=True).start()
INIT="""localStorage.setItem('hiisi-gen','5');localStorage.setItem('hiisi-tier','%s');window.LT=[];window.PR={links:0,ms:{}};new PerformanceObserver(l=>l.getEntries().forEach(e=>LT.push([Math.round(e.startTime),Math.round(e.duration)]))).observe({entryTypes:['longtask']});
for(const k of ['compileShader','linkProgram','getProgramParameter','getProgramInfoLog','getActiveUniform','useProgram','drawElements','drawElementsInstanced','texImage2D','bufferData','getShaderPrecisionFormat','readPixels']){const o=WebGL2RenderingContext.prototype[k];WebGL2RenderingContext.prototype[k]=function(...a){const t=performance.now(),r=o.apply(this,a);PR.ms[k]=(PR.ms[k]||0)+performance.now()-t;if(k==='linkProgram')PR.links++;return r}}
window.FR=[];(function f(t){FR.push(t);requestAnimationFrame(f)})(0);"""%tier
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg=b.new_page(viewport={'width':W,'height':H}); pg.on('console',lambda m:(m.type in('error','log') and 'FAILED' not in m.text) and print('[%s]'%m.type,m.text[:600])); pg.on('pageerror',lambda e:print('ERR',e)); pg.route('**fonts.g**',lambda r:r.abort()); pg.add_init_script(INIT)
    if thr>1: pg.context.new_cdp_session(pg).send('Emulation.setCPUThrottlingRate',{'rate':thr})
    pg.goto(f'http://127.0.0.1:{srv.server_address[1]}/site/index.html?three=/dev/three.module.min.js&'+(sys.argv[6] if len(sys.argv)>6 else ''))
    def rep(n):
        r=pg.evaluate("()=>{const l=LT.slice();LT.length=0;const f=FR.slice(1);FR.length=1;const d=f.slice(1).map((x,i)=>x-f[i]).sort((a,b)=>a-b);const m=Object.fromEntries(Object.entries(PR.ms).map(([k,v])=>[k,Math.round(v)]));PR.ms={};const n=PR.links;PR.links=0;return {now:Math.round(performance.now()),longest:l.sort((a,b)=>b[1]-a[1]).slice(0,8),blocked:l.reduce((s,x)=>s+x[1],0),links:n,ms:m,frames:d.length,med:Math.round(d[d.length>>1]||0),worst:Math.round(d[d.length-1]||0),q:window.__hiisi?.quality?.()}}"); print(n,json.dumps(r))
    pg.wait_for_function("window.__hiisi&&!document.getElementById('enter').disabled",timeout=200000); rep('READY'); pg.wait_for_timeout(2500); rep('GATE')
    pg.click('#enter',timeout=120000); pg.wait_for_timeout(int(secs*1000)); rep('GAME')
    pg.evaluate("__hiisi.audio.queue('drop',{now:true});0"); pg.wait_for_timeout(int(secs*1000)); rep('DROP'); pg.screenshot(path='/tmp/boot.jpg',type='jpeg',quality=80,timeout=120000)
    b.close()
