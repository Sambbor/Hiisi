"""Verify the shipped MP3 against the beat map. Run with python -B synth/check_routa.py."""
import json
import re
import subprocess

import numpy as np
from scipy import signal

from routa import BPM, FORM, OUT, SR, imageio_ffmpeg, kick, kick_voice, samples


def check_kicks():
    # Pad each isolated F# hit to one second for 1 Hz bins.
    bands = [(35, 100), (300, 600), (1000, 4000), (4000, 11000)]
    print('F# kick energy %: sub / low mids / crunch / air')
    for style in ('full', 'gate', 'iron', 'short'):
        x = kick(30, samples(1)-225, style)
        assert np.isfinite(x).all() and abs(x).max() < 1
        power = abs(np.fft.rfft(x, n=SR))**2
        sub, box, crunch, air = [100*power[a:b].sum()/power.sum() for a, b in bands]
        print(f'{style:5} {sub:5.2f} / {box:4.2f} / {crunch:5.2f} / {air:4.2f}')
        assert sub > crunch > 2*box and box < 5


def check_hits(mono, start, kicks, name):
    radius = round(.008*SR)
    offsets, scores = [], []
    for beat in kicks:
        # Match the first 38 ms of the pitched, downsampled punch.
        root, style = kick_voice(name, beat)
        head = kick(root, round(.065*SR), style)[:round(.038*SR)]
        template = head / np.linalg.norm(head)
        i = start+samples(beat)
        x = mono[i-radius:i+len(template)+radius]
        power = np.cumsum(np.r_[0., x*x], dtype=float)
        corr = signal.correlate(x, template, mode='valid')
        score = corr / np.sqrt(np.maximum(1e-12, power[len(template):]-power[:-len(template)]))
        lag = score.argmax()-radius
        offsets.append(abs(lag))
        scores.append(score.max())
        assert abs(lag) < .001*SR and score.max() > .52, (beat, lag, score.max())
    return max(offsets, default=0), min(scores, default=1)


def check():
    path = OUT/'routa.mp3'
    assert 3e6 < path.stat().st_size < 4.5e6
    meta = json.loads((OUT/'routa.json').read_text(encoding='utf8'))
    assert meta['title'] == 'HIISI – Routa' and meta['bpm'] == BPM and meta['rate'] == SR and meta['sync'] == .1
    proc = subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), '-hide_banner', '-i', str(path),
                           '-f', 'f32le', '-'], capture_output=True, check=True)
    assert re.search(rb'Audio: mp3.*44100 Hz, stereo.*192 kb/s', proc.stderr), proc.stderr
    audio = np.frombuffer(proc.stdout, '<f4').reshape(-1, 2).T
    assert np.isfinite(audio).all()
    pulse = abs(audio[0, :int(.25*SR)])
    sync = (pulse.argmax()-1.5)/SR
    assert pulse.max() > .2 and abs(sync-.1) < .001
    shift = sync-.1
    assert abs(audio.shape[1]/SR-meta['duration']) < .001
    peak = abs(audio).max()
    dc = abs(audio.mean(axis=1, dtype=float)).max()
    # Overlap blocks to exclude interpolation artefacts at the boundaries.
    oversampled = 0
    for i in range(0, audio.shape[1], SR):
        x = audio[:, max(0, i-64):i+SR+64]
        y = signal.resample_poly(x, 4, 1, axis=1)
        oversampled = max(oversampled, abs(y[:, (256 if i else 0):256+SR*4]).max())
    print(f'{path.stat().st_size} bytes, {audio.shape[1]/SR:.5f} s, sync {sync:.7f} s, '
          f'peak {peak:.5f}, 4x {oversampled:.5f}, DC {dc:.7f}')
    print('section peak   RMS   crest  low/mid/high %    corr  side/mid   hits lag(samples) min match')
    mono = audio.mean(0)
    assert list(meta['segments']) == list(FORM)
    pos = round(.6*SR)
    loudness = {}
    for k, s in meta['segments'].items():
        bars, a, b, _ = FORM[k]
        assert round(s['start']*SR) == pos and s['bars'] == bars and s['tail'] == 2
        assert len(s['energy']) == bars and a == s['energy'][0] and b == s['energy'][-1]
        assert np.all(np.diff(s['energy']) >= 0)
        kicks = s['kicks']
        assert len(kicks) == len(s['vel']) and bool(kicks) == (k != 'break')
        assert all(0 < v <= 1 for v in s['vel']) and np.all(np.diff(kicks) > 0)
        assert all(0 <= q < bars*4 for q in kicks)
        i = round((s['start']+shift)*SR)
        lag, score = check_hits(mono, i, kicks, k)
        x = audio[:, i:i+samples(bars*4)].astype(float)
        rms = np.sqrt(np.mean(x*x))
        level = loudness[k] = 20*np.log10(rms)
        crest = 20*np.log10(abs(x).max()/rms)
        width = np.std(x[0]-x[1])/np.std(x[0]+x[1])
        corr = np.corrcoef(x)[0, 1]
        f, power = signal.welch(x, SR, nperseg=8192)
        bands = [100*power[:, (f >= lo) & (f < hi)].sum()/power.sum()
                 for lo, hi in [(0, 150), (150, 4000), (4000, 22051)]]
        print(f'{k:6} {abs(x).max():.3f} {level:6.2f} {crest:5.2f}  '
              f'{bands[0]:4.1f}/{bands[1]:4.1f}/{bands[2]:4.1f}    {corr:.3f}   {width:.3f}     '
              f'{len(kicks):3d}     {lag:2d}      {score:.3f}')
        assert 0 < corr < .995 and .05 < width < 1 and abs(x.mean()) < .0005
        if k == 'build':
            assert abs(x[:, samples(31.3):]).max() < .001
        if k == 'raw':
            assert abs(x[:, samples(32):samples(33.9)]).max() < .001
        pos += samples(4*(bars+2)) + round(.15*SR)
    assert round(meta['duration']*SR) == pos and max(peak, oversampled) <= .96 and dc < .0001
    assert loudness['break'] < loudness['drop']-5
    assert all(-10 <= loudness[k] <= -7.5 for k in ('drop', 'raw', 'drop2'))


if __name__ == '__main__':
    check_kicks()
    check()
