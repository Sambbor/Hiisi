import sys,threading,http.server,functools,os,socketserver
from playwright.sync_api import sync_playwright
out,q=sys.argv[1],sys.argv[2]; W,H=map(int,(sys.argv[3] if len(sys.argv)>3 else '960x540').split('x'))
root=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
class h(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
socketserver.ThreadingTCPServer.allow_reuse_address=True
srv=socketserver.ThreadingTCPServer(('127.0.0.1',0),functools.partial(h,directory=root)); threading.Thread(target=srv.serve_forever,daemon=True).start()
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg=b.new_page(viewport={'width':W,'height':H}); pg.on('console',lambda m:(None if 'ReadPixels' in m.text else print('[%s]'%m.type,m.text[:900]))); pg.on('pageerror',lambda e:print('ERR',e))
    pg.goto(f'http://127.0.0.1:{srv.server_address[1]}/dev/harness.html?{q}')
    pg.wait_for_function("document.title.startsWith('ok')||document.title=='fail'",timeout=280000); print(pg.title())
    pg.screenshot(path=out,type='jpeg',quality=88,timeout=120000); b.close()
