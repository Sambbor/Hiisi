#!/bin/bash
cd "$(dirname "$0")/.."
J="js:window.R=__hiisi.ctx.renderer.render.bind(__hiisi.ctx.renderer);window.OFF=()=>__hiisi.ctx.renderer.render=()=>{};window.ON=()=>__hiisi.ctx.renderer.render=R;OFF();0"
S="js:document.getElementById('skip').click()"; A="js:ON();0"; O="js:OFF();0"
timeout 580 python3 -u dev/play.py shots/lead/$1 $2 $3 "$J" "js:document.getElementById('ve-night').click()" wait:7000 sim:.3 "$A" shot:gate "$O" enter wait:500 sim:12 "$A" shot:walk "$O" "$S" wait:1200 sim:.5 "$A" shot:arr "$O" "js:__hiisi.P.x=9;__hiisi.P.z=62" sim:75 "$S" wait:6500 sim:9 "$A" shot:hush "$O" wait:13000 sim:9 "$S" wait:7500 sim:1 "eval:__hiisi.E.phase" sim:32 "js:__hiisi.P.x=13;__hiisi.P.z=74;__hiisi.P.yaw=-.35;__hiisi.P.pitch=.06" "$A" sim:.2 shot:d1 "$O" sim:30 "$A" sim:.2 shot:d2 "$O" sim:42 "$A" sim:.2 shot:end "js:document.getElementById('e-stay').click();__hiisi.P.yaw=2.6;0" sim:.2 shot:stay "js:document.getElementById('e-night').click()" wait:700 sim:.6 shot:back 2>&1 | grep -v FAILED
cd shots/lead; for g in "gate walk arr hush" "d1 d2 end stay"; do set -- $1 $g; ffmpeg -v error -y -i $1$2.jpg -i $1$3.jpg -i $1$4.jpg -i $1$5.jpg -filter_complex "$F" /tmp/$1$2.jpg; done
