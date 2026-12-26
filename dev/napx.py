import re; s=open('dev/nap.py').read()
i=s.index("    t0=time.time(); shots"); j=s.index("    print(g.evaluate(\"JSON.stringify(LOG)")
s=s[:i]+'''    st="JSON.stringify([__hiisi.Z.phase,__hiisi.ctx.S.section,__hiisi.ctx.S.hall,__hiisi.ctx.S.dusk,__hiisi.ctx.S.sleep,__hiisi.D.on,!!__hiisi.D.script,document.getElementById('hud').className,__hiisi.audio.state().playing,__hiisi.E.phase])"
    g.wait_for_function("__hiisi.Z.phase==='stomp'",timeout=60000); g.wait_for_timeout(1500); print('stomp',g.evaluate(st)); g.evaluate("document.getElementById('swap').click()"); g.wait_for_timeout(9000); print('hall',g.evaluate(st),g.evaluate("document.getElementById('a-nap').hidden")); g.evaluate("document.getElementById('swap').click()"); g.wait_for_timeout(6000)
    g.evaluate("document.getElementById('a-nap').click()"); g.wait_for_function("__hiisi.Z.phase==='still'",timeout=60000); g.evaluate("document.getElementById('again').click()"); g.wait_for_timeout(14000); print('evening',g.evaluate(st))
'''+s[j:]; exec(compile(s,'x','exec'))
