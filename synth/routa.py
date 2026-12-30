"""HIISI – Routa. Original F# minor score, synth and master.

python -m pip install numpy==1.24.4 scipy==1.10.1 imageio-ffmpeg==0.5.1
python synth/routa.py && python synth/check_routa.py
"""
import json
import subprocess
from functools import lru_cache
from pathlib import Path

import imageio_ffmpeg
import numpy as np
from scipy import ndimage, signal

SR, BPM, TAIL = 44100, 154, 2
BEAT = 60 / BPM
TAU = np.pi * 2
OUT = Path(__file__).resolve().parents[1] / 'site' / 'audio'
# Bars, energy range, pre-limiter RMS target in dB.
FORM = {
    'intro': (16, .45, .70, -11.2),
    'break': (16, .18, .42, -16.8),
    'build': (8, .45, .95, -12.5),
    'drop': (16, .92, .96, -7.45),
    'raw': (16, .86, .93, -7.4),
    'drop2': (16, .97, 1., -6.9),
}
# Sub root and close voicing. Bm9 -> Dmaj7 -> C#7 resolves into F#m.
CHORDS = [(30, (57, 61, 66, 68)), (38, (57, 62, 66, 69)),
          (35, (59, 62, 66, 73)), (28, (56, 59, 64, 71)),
          (33, (57, 61, 64, 69)), (35, (59, 62, 66, 69)),
          (38, (57, 61, 66, 69)), (37, (56, 59, 61, 65))]
# (sixteenth, MIDI). A rising minor third, a breath, then the falling answer.
A = [
    [(0, 73), (2, 78), (5, 81), (10, 80), (12, 78)],
    [(0, 76), (3, 74), (6, 73), (8, 74), (14, 69)],
    [(0, 71), (2, 74), (5, 78), (10, 81), (12, 78)],
    [(0, 80), (6, 76), (9, 71), (12, 76), (14, 80)],
    [(0, 81), (2, 80), (5, 76), (8, 73), (11, 76), (14, 81)],
    [(0, 83), (5, 81), (7, 78), (10, 74), (12, 71)],
    [(0, 69), (2, 74), (5, 78), (10, 76), (12, 74)],
    [(0, 73), (6, 68), (8, 73), (11, 77), (14, 80)],
]
B = A[:2] + [
    [(0, 71), (2, 74), (5, 78), (8, 81), (11, 83), (14, 81)],
    [(0, 80), (5, 78), (7, 76), (10, 80), (12, 83)],
    [(0, 85), (6, 83), (8, 81), (11, 76), (14, 73)],
    [(0, 74), (2, 78), (5, 83), (10, 81), (12, 78)],
    [(0, 81), (3, 78), (6, 74), (8, 73), (11, 74), (14, 78)],
    [(0, 77), (6, 80), (8, 85), (12, 80), (14, 77)],
]


def samples(beats):
    return round(beats * BEAT * SR)


def hz(m):
    return 440 * 2 ** ((m - 69) / 12)


def filt(x, freq, kind='lowpass', order=2):
    return signal.sosfilt(signal.butter(order, freq, kind, fs=SR, output='sos'), x)


def band(x, lo, hi):
    return filt(x, [lo, hi], 'bandpass')


def ramp(x):
    return np.clip(x, 0, 1)


def env(t, rise, release):
    return ramp(t / rise) * ramp((t[-1] - t) / release)


def phase(f):
    return np.cumsum(f) / SR


def sweep(x, u, cutoffs):
    # Crossfade adjacent octaves of a filter bank.
    p = ramp(u) * (len(cutoffs)-1)
    return sum(filt(x, f) * ramp(1-abs(p-i)) for i, f in enumerate(cutoffs))


@lru_cache(None)
def saw_table(harmonics):
    p = TAU * np.arange(4096) / 4096
    return sum(np.sin(i*p)/i for i in range(1, harmonics+1)) * (2/np.pi)


def unison(m, t, seed, glide=0, width=.011, count=7):
    rng = np.random.default_rng(seed)
    f = hz(m)
    cycles = f*t if not glide else phase(f * 2**(glide*np.exp(-t/.014)/12))
    table = saw_table(max(2, int(16000/hz(m+max(glide, 0)))))
    x = np.zeros((2, len(t)))
    for j, d in enumerate(np.linspace(-1, 1, count)):
        pos = cycles*(1+d*width) + rng.random()
        v = table[(pos*4096).astype(int) & 4095]
        pan = (-1)**j * .95 if d else 0
        x[0] += v*np.sqrt(1-pan)
        x[1] += v*np.sqrt(1+pan)
    return x/np.sqrt(count), cycles


def punch(t):
    # Fixed falling drum head, noisy mallet and a high wooden knock.
    p = TAU*phase(61 + 225*np.exp(-t/.018) + 1150*np.exp(-t/.0026))
    mallet = np.random.default_rng(42).standard_normal(len(t))
    click = band(mallet, 2300, 10500)*np.exp(-t/.005)
    tok = np.sin(2.94*p+.35)*np.exp(-t/.016)
    return np.tanh(2.45*np.sin(p) + 1.5*tok + 1.6*click)*np.exp(-t/.137)


@lru_cache(None)
def kick(root, n, style):
    t = np.arange(n)/SR
    raw = style in ('gate', 'iron')
    p = TAU*phase(hz(root)*(1 + .31*np.exp(-t/.06)))
    # Sweep the distortion harmonics through two nasal resonances.
    sub = np.sin(p)
    grit = np.tanh(5*sub + (2.1 if raw else 1.1)*np.sin(3*p+.65))
    ring = band(grit, 340, 620) + 1.5*band(grit, 950, 1510)
    bite = np.tanh(3*grit + (13 if raw else 7)*ring + .65*np.sin(2*p))
    if style == 'iron':
        bite = np.tanh(3*bite + 2.4*np.sin(11*p+4*sub))
    tail = .60*sub + .22*np.sin(2*p-.3) + (.59 if raw else .44)*band(bite, 115, 6200)
    gate = {'gate': .255, 'iron': .315, 'short': .17}.get(style, .39)
    tail *= ramp((gate-t)/(.015 if raw else .055))
    if style == 'short':
        tail += (.49*sub + .21*np.sin(2*p) + .13*bite)*ramp((t-.155)/.16)
    mix = ramp((t-.043)/.035)
    head = punch(t)
    x = 1.25*(head+.28*band(head, 1100, 4000))*(1-mix) + tail*mix
    return filt(x, 23, 'highpass')*env(t, .0003, .011)


def bell(m, decay):
    t = np.arange(round(SR*decay*5))/SR
    p = TAU*hz(m)*t
    x = np.sin(p+2.7*np.exp(-t/.07)*np.sin(2.003*p))
    x += .27*np.sin(3.008*p)*np.exp(-t/.15) + .09*np.sin(5.41*p)*np.exp(-t/.18)
    return x*np.exp(-t/decay)*env(t, .002, .05)


def cry(m, length, down):
    t = np.arange(samples(length))/SR
    u = t/t[-1]
    bend = np.interp(u, [0, .13, .57, 1], [7, 0, -2, -14] if down else [-12, 0, 7, 5])
    p = TAU*phase(hz(m+bend+.34*np.sin(TAU*6.5*t)))
    y = np.tanh(4*np.sin(p+1.6*np.sin(2.01*p)) + 1.4*np.sin(3.02*p))
    vowel = band(y, 520, 920)*(1-u) + band(y, 1300, 2300)*u
    return band(np.tanh(y*.6 + 4*vowel), 245, 7400)*env(t, .009, .055)


def rhythm(name, beats):
    if name == 'break':
        return []
    events = []
    for b in range(beats):
        steps = 1
        if name == 'build':
            if b >= 31:
                break
            steps = 4 if b >= 24 else 2 if b >= 16 else 1
        elif name == 'raw':
            if b in (30, 31, 32, 33, 54):
                continue
            steps = {7: 2, 13: 2, 15: 3, 20: 2, 23: 4, 27: 3, 29: 2,
                     39: 2, 45: 3, 47: 4, 53: 3, 58: 2, 60: 3, 61: 3, 62: 4}.get(b, 1)
        elif b % 16 == 15:
            steps = (2, 3, 2, 4)[b//16] if name != 'intro' else 1+b//32
        elif name == 'drop2' and b in (7, 23, 39, 55, 62):
            steps = 2
        for i in range(steps):
            pos = b+i/steps
            v = .58+.25*pos/31 if name == 'build' else 1
            events.append((pos, round(v*(.91 if i else 1), 2)))
    return events


class Section:
    def __init__(self, name):
        self.name = name
        self.bars = FORM[name][0]
        self.beats = self.bars*4
        self.n = samples(self.beats+4*TAIL)
        self.b = np.arange(self.n)/(SR*BEAT)
        self.rng = np.random.default_rng(401 + list(FORM).index(name))
        self.audio = {k: np.zeros((2, self.n)) for k in ('kick', 'bass', 'kit', 'pad', 'lead', 'ice', 'air')}
        self.hits = rhythm(name, self.beats)
        self.duck = np.zeros(self.n)

    def put(self, bus, at, x, gain=1, pan=0):
        i = samples(at)
        n = min(x.shape[-1], self.n-i)
        g = np.sqrt([[1-pan], [1+pan]])*gain
        self.audio[bus][:, i:i+n] += x[..., :n]*g

    def drums(self):
        raw, build = self.name == 'raw', self.name == 'build'
        if not self.hits:
            return
        for j, (at, v) in enumerate(self.hits):
            bar = int(at//4)
            root = CHORDS[bar%8][0]
            style = 'full'
            if raw:
                root = (30, 30, 30, 38, 30, 30, 28, 37)[bar%8]
                style = 'iron' if 16 <= at < 24 or 34 <= at < 48 else 'gate'
            elif build:
                root, style = 30+max(0, at-22)*1.3, 'short'
            elif self.name == 'intro' and bar < 12:
                style = 'short'
            gap = self.hits[j+1][0]-at if j+1 < len(self.hits) else self.beats-at
            n = samples(min(1, gap))-225
            self.put('kick', at, kick(root, n, style), v)
            i = samples(at)
            t = np.arange(int(.245*SR))/SR
            self.duck[i:i+len(t)] = v*ramp((.235-t)/.185)**1.35
            if build or (at%2 == 1 and (self.name != 'intro' or at >= 16)):
                t = np.arange(int(.24*SR))/SR
                p = TAU*phase((188+105*np.exp(-t/.018))*(1+at/58 if build else 1))
                noise = band(self.rng.normal(size=len(t)), 1150, 11000)
                clap = noise*(1+.7*np.cos(460*t)*np.exp(-t/.034)) + .61*np.sin(p)
                gain = .10+.25*at/31 if build else .22
                self.put('kit', at+.018, clap*np.exp(-t/.059)*env(t, .0007, .04), gain*v)
        self.duck = ndimage.uniform_filter1d(self.duck, 260)
        if build:
            return
        for b in range(self.beats):
            if self.name == 'intro' and b < 8:
                continue
            for h in (.25, .5, .75):
                big = h == .5
                t = np.arange(samples(.65))/SR
                hat = band(self.rng.normal(size=len(t)), 6000, 15700)
                if self.name == 'drop2':
                    hat += .32*np.sin(TAU*7381*t)*np.sin(TAU*3410*t)
                self.put('kit', b+h, hat*np.exp(-t/(.067 if big else .015))*env(t, .001, .03),
                         .17 if big else .077, self.rng.uniform(-.63, .63))

    def harmony(self):
        calm = self.name == 'break'
        for bar in range(self.bars):
            at = bar*4
            root, chord = CHORDS[bar%8]
            t = np.arange(samples(5 if calm else 4))/SR
            pad = sum(unison(m, t, bar*4+j, width=.008, count=5)[0] for j, m in enumerate(chord))
            pad *= env(t, .36 if calm else .021, .51 if calm else .045)
            self.put('pad', at, pad)
            if calm:
                p = TAU*hz(root)*t
                reese = np.tanh(2*np.sin(p*1.011)+2*np.sin(p*.989))
                self.put('bass', at, (.84*np.sin(p)+.44*band(reese, 100, 520))*env(t, .15, .55))
            if calm or self.name == 'intro' or self.name == 'drop2':
                for j, ix in enumerate((0, 2, 3, 1, 2, 0, 3, 2)):
                    if bar < 4 and j%2:
                        continue
                    m = chord[ix]+(12 if j in (2, 6) else 0)
                    self.put('ice', at+j/2, bell(m, .22), .45 if j%2 else .65, .56*(-1)**j)
        b = self.b/self.beats
        cutoff = (.18+.82*b if calm else b if self.name in ('build','intro') else .9)
        self.audio['pad'] = sweep(filt(self.audio['pad'], 170, 'highpass'), cutoff, [400, 900, 2300, 7100])

    def hook(self):
        calm, final = self.name == 'break', self.name == 'drop2'
        last = None
        for bar, row in enumerate((A+B)[:self.bars]):
            chord = CHORDS[bar%8][1]
            if self.name == 'intro' and bar in (3, 7, 11, 15):
                self.put('lead', 4*bar+1.5, cry(64 if bar%8 == 3 else 73, 2, bar > 7), .95)
            for j, (pos, m) in enumerate(row):
                at = 4*bar + pos/4
                span = ((row[j+1][0] if j+1 < len(row) else 16)-pos)/4
                if calm and bar < 8:
                    self.put('ice', at, bell(m-12 if bar < 4 else m, .52), 1.3)
                    continue
                if self.name == 'intro' and bar < 8:
                    continue
                t = np.arange(samples(span))/SR
                bend = np.clip(last-m, -5, 5) if last else 0
                last = m
                seed = int(1000*at)
                x, p = unison(m, t, seed, bend, count=9)
                x += .57*unison(m-12, t, seed+1, bend, .008, 5)[0]
                x += .47*np.tanh(2.2*np.sin(TAU*p))
                if final or bar >= 8:
                    lower = max(q for base in chord for q in (base, base+12) if q <= m-3)
                    x += .53*unison(lower, t, seed+2, width=.009, count=5)[0]
                if final:
                    x += .30*unison(m+12, t, seed+3, bend, .006, 5)[0]
                    if span >= 1:
                        self.put('ice', at+.5, bell(chord[2]+24, .16), .75, .48)
                gate = env(t, .004, .023)*ramp((t[-1]*.94-t)/.014)
                self.put('lead', at, x*gate*(.86+.25*np.exp(-t/.048)))
        x = filt(self.audio['lead'], 225, 'highpass')
        x = np.tanh(1.38*(x + .53*band(x, 1600, 6400)))
        u = self.b/self.beats
        if self.name in ('intro', 'break', 'build'):
            u = u if self.name == 'build' else 2*u-1
            if self.name == 'intro':
                x = sweep(x, u, [1800, 2900, 4100])
            else:
                x = sweep(x, u, [1700, 3800, 11000] if self.name == 'build' else [420, 890, 1900, 5800])
        self.audio['lead'] = x

    def machine(self):
        for bar in range(16):
            at = bar*4
            down = bar%2 == 1
            if bar != 8:
                self.put('lead', at+.36, cry((66, 73, 69, 78)[bar%4], .84 if down else 1.57, down),
                         .85, .3 if down else -.3)
            for j in ((2, 2.75, 3.5) if down else (2.5, 3.25)):
                t = np.arange(samples(.65))/SR
                m = (54, 61, 66, 57)[(int(4*j)+bar)%4]
                p = TAU*hz(m)*t
                acid = np.tanh(2*np.sin(p+5*np.exp(-t/.057)*np.sin(3*p)))
                self.put('ice', at+j, acid*np.exp(-t/.075)*env(t, .002, .04), .88, (-1)**bar*.43)
        self.put('lead', 30, cry(78, 1.52, True), 1.16)

    def atmosphere(self):
        for at in range(0, self.beats, 16):
            t = np.arange(samples(5))/SR
            crash = band(self.rng.normal(size=(2,len(t))), 3600, 14200)
            self.put('air', at, crash*np.exp(-t/.44)*env(t, .005, .07), .64)
        build = self.name == 'build'
        for end in ([31] if build else [32, 64]):
            length = 31 if build else 8
            t = np.arange(samples(length))/SR
            u = t/t[-1]
            wind = self.rng.normal(size=(2, len(t)))
            y = sweep(band(wind, 520, 15800), u, [640, 1650, 3600, 8400, 15000])
            if build:
                p = TAU*phase(hz(42+31*u**1.65))
                y += .42*np.sin(p+.9*np.sin(3.002*p))
            self.put('air', end-length, y*u**1.5*env(t, .05, .01))

    def mix(self):
        # Relative bus levels, then duck the wide layers around each transient.
        levels = {
            'intro': (1, 0, .21, .22, .39, .27, .14),
            'break': (0, .64, 0, .48, .43, .52, .14),
            'build': (.81, 0, .51, .28, .58, 0, .41),
            'drop': (1, 0, .24, .33, .77, 0, .14),
            'raw': (1, 0, .21, 0, .49, .31, .12),
            'drop2': (1, 0, .26, .35, .81, .21, .16),
        }
        drums, music = np.zeros((2, 2, self.n))
        for (k, x), g in zip(self.audio.items(), levels[self.name]):
            if not g:
                continue
            x *= g/np.std(x[:, :samples(self.beats)])
            if k in ('kick', 'bass', 'kit'):
                drums += x
            elif k == 'air':
                drums += x*(1-.45*self.duck)
            else:
                music += x
        wet = np.zeros_like(music)
        echo = band(music.mean(0), 470, 6300)
        for j in range(1, 7):
            d = samples(.75*j)
            wet[j%2, d:] += echo[:-d]*.38*.56**(j-1)
        t = np.arange(3*SR)/SR
        for ch in range(2):
            ir = band(self.rng.normal(size=len(t)), 350, 7600)*np.exp(-t*2.35)*ramp((t-.036)/.025)
            ir /= np.linalg.norm(ir)
            wet[ch] += .38*signal.fftconvolve(music[ch], ir)[:self.n]
        x = drums + music*(1-.83*self.duck) + wet*(1-.93*self.duck)
        if self.name == 'break':
            x *= .70 + .55*ramp(self.b/64)
        if self.name == 'build':
            x *= ramp((31.05-self.b)*10)
        if self.name == 'raw':
            x *= 1-ramp((self.b-31.4)*7)*ramp((34-self.b)*24)
        x *= ramp((self.beats+8-self.b)/8)**1.5
        return master(x, self.beats, FORM[self.name][3])


def master(x, beats, db):
    mid = filt(x.mean(0), 24, 'highpass')
    side = filt((x[0]-x[1])/2, 155, 'highpass', 3)
    x = np.stack((mid+side, mid-side))
    x *= 10**(db/20)/np.std(x[:, :samples(beats)])
    # Soft knee and linked lookahead. Reserve space for codec overshoots.
    a = abs(x)
    x = np.sign(x)*np.where(a < .58, a, .58+.28*np.tanh((a-.58)/.28))
    x = filt(filt(x, 20, 'highpass'), 16000, order=4)
    peak = ndimage.maximum_filter1d(abs(x).max(0), 1101)
    x *= ndimage.uniform_filter1d(np.minimum(1, .815/(peak+1e-8)), 531)
    x -= x.mean(axis=1, keepdims=True)
    return x.astype('f')


def render():
    lead = np.zeros((2, round(.6*SR)), 'f')
    lead[:, SR//10:SR//10+4] = .9
    parts = [lead]
    segments = {}
    gap = np.zeros((2, round(.15*SR)), 'f')
    for k, (bars, lo, hi, _) in FORM.items():
        s = Section(k)
        s.drums()
        if k == 'raw':
            s.machine()
        else:
            s.harmony()
            s.hook()
        s.atmosphere()
        y = s.mix()
        start = sum(p.shape[1] for p in parts)/SR
        energy = [round(lo+(hi-lo)*(j/(bars-1))**(1.5 if k == 'build' else 1), 3) for j in range(bars)]
        segments[k] = dict(start=round(start, 6), bars=bars, tail=TAIL, energy=energy,
                           kicks=[round(at, 5) for at, _ in s.hits], vel=[v for _, v in s.hits])
        parts.extend((y, gap))
        print(k, 'peak %.3f RMS %.2f' % (abs(y).max(), 20*np.log10(y[:, :samples(s.beats)].std())), flush=True)
        del s
    audio = np.concatenate(parts, axis=1)
    assert np.isfinite(audio).all() and abs(audio).max() <= .96
    data = dict(title='HIISI – Routa', bpm=BPM, sync=.1, rate=SR,
                duration=round(audio.shape[1]/SR, 6), segments=segments)
    subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), '-loglevel', 'error', '-y', '-f', 'f32le',
                    '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '192k',
                    '-compression_level', '0', '-cutoff', '17500', '-id3v2_version', '0', str(OUT/'routa.mp3')],
                   input=audio.T.tobytes(), check=True)
    (OUT/'routa.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf8')


if __name__ == '__main__':
    render()
