# real loop: put Hiisi to sleep, stomp (or not), wake. args: tier WxH touch mode(play|idle|bad|evening) prefix
import os; ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
import sys,threading,http.server,functools,socketserver,time
from playwright.sync_api import sync_playwright
tier,size,touch,mode,pre=sys.argv[1:6]; W,H=map(int,size.split('x'))
class h(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
srv=socketserver.ThreadingTCPServer(('127.0.0.1',0),functools.partial(h,directory=ROOT)); threading.Thread(target=srv.serve_forever,daemon=True).start()
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'])
    c=b.new_context(viewport={'width':W,'height':H},has_touch=touch=='1',is_mobile=touch=='1'); g=c.new_page(); g.on('pageerror',lambda e:print('ERR',e)); g.on('console',lambda m:m.type=='error' and 'FAILED' not in m.text and print('[err]',m.text[:600])); g.route('**fonts.g**',lambda r:r.abort())
    g.add_init_script(f"localStorage.setItem('hiisi-gen','5');localStorage.setItem('hiisi-tier','{tier}');localStorage.setItem('hiisi-venue','{'night' if mode=='evening' else 'field'}')")
    g.goto(f'http://127.0.0.1:{srv.server_address[1]}/site/index.html?three=/dev/three.module.min.js&debug'); g.wait_for_function("window.__hiisi&&!document.getElementById('enter').disabled",timeout=200000)
    g.evaluate("document.getElementById('enter').click()"); g.wait_for_timeout(5000)
    if mode=='evening':
        g.evaluate("document.getElementById('skip').click()"); g.wait_for_timeout(4000); print('phase',g.evaluate("__hiisi.E.phase")); g.evaluate("document.getElementById('skip').click()")
    else: g.screenshot(path=pre+'0.jpg',type='jpeg'); g.evaluate("document.getElementById('a-nap').click()")
    # a player: presses when a note reaches the line
    g.evaluate("""m=>{ window.LOG=[]; window.PK={}; { const o=__hiisi.audio.output,a=o.context.createAnalyser(); a.fftSize=2048; o.connect(a); const d=new Float32Array(2048); setInterval(()=>{ a.getFloatTimeDomainData(d); let m=0,e=0; for(const v of d){ m=Math.max(m,Math.abs(v)); e+=v*v; } const k=__hiisi.Z.phase+(__hiisi.Z.phase==='stomp'?(__hiisi.Z.n>>3):''); const p=PK[k]||=[0,0,0]; p[0]=Math.max(p[0],m); p[1]+=e/2048; p[2]++; },45); } let q=null; const L=()=>{ const z=__hiisi.Z,D=__hiisi.D,S=__hiisi.ctx.S,a=[z.phase,__hiisi.E.phase].join('/'); if(a!==q){ q=a; LOG.push([a,+S.beat.toFixed(2),S.section,z.n]); } if((m==='play'||m==='evening')&&z.phase==='stomp'&&D.on)for(const n of [...D.notes])if(Math.abs(n.b-S.beat)<.13){ D.step(n.f); break; } requestAnimationFrame(L); }; L(); }""",mode)
    t0=time.time(); shots={}; last=''
    while time.time()-t0<75:
        ph,n,pp=g.evaluate("[__hiisi.Z.phase,__hiisi.Z.n,__hiisi.Z.p]")
        k=ph+(str(int(n//5)) if ph=='stomp' else '')
        if ph!='off' and k not in shots and ph!='fall': shots[k]=1; g.wait_for_timeout(700); g.screenshot(path=f'{pre}{k}.jpg',type='jpeg'); print(k,round(time.time()-t0,1),g.evaluate("JSON.stringify([__hiisi.ctx.S.beat.toFixed(2),__hiisi.Z.p.toFixed(2),__hiisi.ctx.S.danceAmt.toFixed(2),document.getElementById('whisper').textContent])"))
        if ph=='off' and shots: g.wait_for_timeout(1500); g.screenshot(path=pre+'woke.jpg',type='jpeg'); print('woke',g.evaluate("JSON.stringify([__hiisi.ctx.S.section,__hiisi.ctx.S.beat.toFixed(2),__hiisi.ctx.S.awake,document.getElementById('banner').textContent,__hiisi.E.phase,__hiisi.ctx.S.sleep,__hiisi.ctx.S.wake])")); break
        g.wait_for_timeout(120)
    if mode=='evening': g.evaluate("document.getElementById('skip').click()"); g.wait_for_function("__hiisi.E.phase==='dawn'",timeout=30000); g.wait_for_timeout(3000); print('dawn',g.evaluate("JSON.stringify([__hiisi.ctx.S.section,__hiisi.ctx.S.dawn,__hiisi.audio.state().idx])"))
    print(g.evaluate("JSON.stringify(LOG)+' peak/rms '+JSON.stringify(Object.fromEntries(Object.entries(PK).map(([k,p])=>[k,[p[0].toFixed(2),Math.sqrt(p[1]/p[2]).toFixed(3)]])))")); b.close()
