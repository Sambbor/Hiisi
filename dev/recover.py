# the page is killed while it starts; next visit must be lighter. Then all venue changes in the real loop.
import os; ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
import sys,threading,http.server,functools,socketserver,json
from playwright.sync_api import sync_playwright
class h(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
srv=socketserver.ThreadingTCPServer(('127.0.0.1',0),functools.partial(h,directory=ROOT)); threading.Thread(target=srv.serve_forever,daemon=True).start()
U=f'http://127.0.0.1:{srv.server_address[1]}/site/index.html?three=/dev/three.module.min.js'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']); cx=b.new_context(viewport={'width':960,'height':540})
    def pageof(pre=None):
        g=cx.new_page(); g.on('pageerror',lambda e:print('ERR',e)); g.on('console',lambda m:m.type=='error' and 'FAILED' not in m.text and print('[err]',m.text[:400])); g.route('**fonts.g**',lambda r:r.abort()); return g
    ls=lambda g:g.evaluate("()=>JSON.stringify({...localStorage})")
    g=pageof(); g.goto(U.split('?')[0].replace('index.html','js/boot.js')); g.evaluate("localStorage.setItem('hiisi-tier','low');localStorage.setItem('hiisi-boot','low')"); g.goto(U)   # as if killed on 'low'
    ok="window.__hiisi&&!document.getElementById('enter').disabled"
    g.wait_for_function(ok,timeout=120000); print('after kill:',g.evaluate("JSON.stringify([__hiisi.quality(),document.getElementById('slow').textContent,document.getElementById('tier').value])"),ls(g))
    st="JSON.stringify([__hiisi.quality().step,__hiisi.E.phase,__hiisi.ctx.S.hall,document.getElementById('enter').textContent,document.getElementById('fade').hidden,__hiisi.hold,document.getElementById('msg').textContent])"
    seen=[]
    def click(i): g.evaluate(f"document.getElementById('{i}').click()")
    def settle(): g.wait_for_function("document.getElementById('fade').hidden&&!__hiisi.hold",timeout=120000); g.wait_for_timeout(900)
    click('ve-hall'); g.wait_for_timeout(300); print('fade',g.evaluate("document.getElementById('fade').textContent")); settle(); print('hall',g.evaluate(st))
    click('ve-night'); settle(); g.wait_for_function("!document.getElementById('enter').disabled",timeout=60000); print('night',g.evaluate(st))
    click('ve-field'); settle(); print('field',g.evaluate(st)); click('ve-night'); settle(); g.wait_for_timeout(1500)
    click('enter'); g.wait_for_timeout(3000); print('walk',g.evaluate(st)); click('skip'); settle(); print('warm',g.evaluate(st))
    click('swap'); settle(); print('to hall',g.evaluate(st)); click('again'); settle(); print('again',g.evaluate(st)); click('again'); g.wait_for_timeout(900); print('stop',g.evaluate(st))
    g.wait_for_timeout(9000); print('store',ls(g)); g.screenshot(path='/tmp/rec.jpg',type='jpeg'); g.close()
    g=pageof(); g.goto(U); g.wait_for_function(ok,timeout=120000); print('next visit',g.evaluate("JSON.stringify([__hiisi.quality(),document.getElementById('slow').textContent])")); b.close()
