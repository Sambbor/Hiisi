#!/bin/sh
# Rebuild all audio: needs gcc, python3 (numpy, scipy), ffmpeg
set -e; cd "$(dirname "$0")"; gcc -O3 -march=native -ffast-math -shared -fPIC dsp.c -o dsp.so -lm
python3 hiisi3.py; python3 fxpack.py; python3 pack.py; python3 ilta.py
