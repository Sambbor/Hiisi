# drive the real page: play.py outprefix WxH touch(0/1) steps...   step: enter | view:dj | shot:name | sim:sec | js:code | eval:code
import sys,threading,http.server,functools,os,socketserver
from playwright.sync_api import sync_playwright
W,H=map(int,sys.argv[2].split('x')); root=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STUB={'path':"export const createPath=(T)=>({group:new T.Group(),update(){},pass(){}})",'people':"export const createAvatar=(T)=>({group:new T.Group(),set(){},update(){}})",'stage':"export const createStage=(T)=>({group:new T.Group(),anchors:{},update(){}})",'world':"export const createWorld=(T)=>({group:new T.Group(),update(){}})",'fx':"export const createFx=(T)=>({group:new T.Group(),update(){},trigger(){}})",'show':"export const createShow=()=>({update(){},auto:true})",
'audio':"export const createAudio=async()=>({ready:Promise.resolve(),unlock(){},start(){},state(){const b=(performance.now()/400);return{playing:true,beat:b,section:'drop',sectionBeat:b%64,sectionLen:64,kick:1-b%1,kickNow:false,energy:1,bpm:150}},queue(){},setVolume(){},crowd(){},sfx(){},trackName:'Hiisi',setPlace(){}})"}
class h(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
socketserver.ThreadingTCPServer.allow_reuse_address=True
srv=socketserver.ThreadingTCPServer(('127.0.0.1',0),functools.partial(h,directory=root)); threading.Thread(target=srv.serve_forever,daemon=True).start()
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    cx=b.new_context(viewport={'width':W,'height':H},has_touch=sys.argv[3]=='1',is_mobile=sys.argv[3]=='1'); pg=cx.new_page()
    pg.on('console',lambda m:m.type in('error','log') and print('[%s]'%m.type,m.text[:1200])); pg.on('pageerror',lambda e:print('ERR',e))
    for k,v in STUB.items():
        if not os.path.exists(f'{root}/site/js/{k}.js'): pg.route(f'**/js/{k}.js',(lambda v:(lambda r:r.fulfill(body=v,content_type='text/javascript')))(v))
    pg.route('**fonts.g**',lambda r:r.abort())
    tier=os.environ.get('TIER','low'); pg.add_init_script(f"localStorage.setItem('hiisi-gen','5');localStorage.setItem('hiisi-tier','{tier}')")
    pg.goto(f'http://127.0.0.1:{srv.server_address[1]}/site/index.html?'+os.environ.get('MODE','manual')+f'&three=/dev/three.module.min.js')
    pg.wait_for_function("window.__hiisi&&!document.getElementById('enter').disabled",timeout=120000)
    for s in sys.argv[4:]:
        a,_,v=s.partition(':')
        if a=='enter': pg.click('#enter')
        elif a=='view': pg.click('#v-'+v)
        elif a=='sim': pg.evaluate("async n=>{for(let i=0;i<n;i++){__hiisi.step(1/30);window.__hiisi.auto&&__hiisi.D.on&&__hiisi.auto();await new Promise(r=>setTimeout(r,1))}}",int(float(v)*30))
        elif a=='js': pg.evaluate(v)
        elif a=='eval': print(v,'=>',pg.evaluate(v))
        elif a=='file': pg.set_input_files('#file1',v)
        elif a=='wait': pg.wait_for_timeout(int(v))
        elif a=='shot': pg.evaluate("__hiisi.step(1/30)"); pg.screenshot(path=f'{sys.argv[1]}{v}.jpg',type='jpeg',quality=88,timeout=120000)
    b.close()
