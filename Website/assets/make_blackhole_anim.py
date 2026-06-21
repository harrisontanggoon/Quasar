#!/usr/bin/env python3
"""Seamless looping accretion-disk animation -> WebP (700x500 version)."""
import math, os, numpy as np
from PIL import Image

W, H = 700, 500
cx, cy = W / 2, H / 2
m = min(W, H)
rEH      = m * 0.085          # event horizon radius
rConsume = rEH * 1.4          # matter vanishes here
rSpawn   = max(W, H) * 0.6    # outer feed radius
G        = 4.5 * m            # gravity strength
soft     = (rEH * 0.9) ** 2
TILT     = 0.5               # vertical squash -> disk seen at an angle
N        = 1100              # particle count
FADE     = 0.85             # trail persistence
FPS      = 20
L        = 60                # loop frames (3.0s)
C        = 14                # crossfade frames for a seamless loop
WARMUP   = 120               # physics-only steps to reach steady state
PREROLL  = 32                # splat steps to populate trails

rng = np.random.default_rng(7)

# ---- particle state ----
ang = rng.uniform(0, 2*math.pi, N)
r0  = rConsume + rng.uniform(0, 1, N) * (rSpawn - rConsume)
x, y = np.cos(ang)*r0, np.sin(ang)*r0
v  = np.sqrt(G/np.maximum(r0, 1)) * (0.80 + rng.uniform(0, 1, N)*0.14)
vx, vy = -np.sin(ang)*v, np.cos(ang)*v
size = 0.5 + rng.uniform(0, 1, N) * 1.3

def reseed(mask):
    k = int(mask.sum())
    if not k: return
    a  = rng.uniform(0, 2*math.pi, k)
    rr = rSpawn * (0.7 + rng.uniform(0, 1, k)*0.6)
    x[mask], y[mask] = np.cos(a)*rr, np.sin(a)*rr
    vv = np.sqrt(G/np.maximum(rr, 1)) * (0.80 + rng.uniform(0, 1, k)*0.14)
    vx[mask], vy[mask] = -np.sin(a)*vv, np.cos(a)*vv
    size[mask] = 0.5 + rng.uniform(0, 1, k)*1.3

def step():
    global x, y, vx, vy
    r = np.sqrt(x*x + y*y)
    a = G / (r*r + soft)
    vx -= a*x/r; vy -= a*y/r
    x += vx; y += vy
    reseed(np.sqrt(x*x + y*y) < rConsume)

# ---- gaussian splat kernel ----
KR = 5
ky, kx = np.mgrid[-KR:KR+1, -KR:KR+1]
kernel = np.exp(-(kx*kx + ky*ky) / (2*2.0**2)).astype(np.float32)

def tint(t):
    t = np.clip(t, 0, 1); lo = t < 0.5
    k = np.where(lo, t/0.5, (t-0.5)/0.5)
    return np.stack([
        np.where(lo, 99 + 69*k, 168 + 68*k),
        np.where(lo, 102 - 17*k, 85 - 13*k),
        np.where(lo, 241 + 6*k, 247 - 94*k)], axis=1) / 255.0

acc = np.zeros((H, W, 3), np.float32)

def splat():
    global acc
    acc *= FADE
    sx, sy = cx + x, cy + y*TILT
    r = np.sqrt(x*x + y*y)
    t = np.clip((rSpawn - r)/(rSpawn - rConsume), 0, 1)
    col = tint(t)
    sp = np.sqrt(vx*vx + vy*vy) + 1e-6
    dopp = 0.55 + 0.55*(vx/sp*0.5 + 0.5)
    amp = (0.20 + 1.0*t) * dopp * (0.5 + size*0.55)
    ix, iy = np.round(sx).astype(int), np.round(sy).astype(int)
    ok = (ix >= KR) & (ix < W-KR) & (iy >= KR) & (iy < H-KR) & (r >= rConsume)
    for i in np.nonzero(ok)[0]:
        yy, xx = iy[i], ix[i]
        acc[yy-KR:yy+KR+1, xx-KR:xx+KR+1, :] += \
            kernel[:, :, None] * col[i][None, None, :] * amp[i]

# ---- static layers: background, photon ring, event-horizon mask ----
gy, gx = np.mgrid[0:H, 0:W].astype(np.float32)
ex, ey = gx - cx, (gy - cy)/TILT
er = np.sqrt(ex*ex + ey*ey)
bg = np.zeros((H, W, 3), np.float32)
bg[:] = np.array([5, 2, 16])                       # near-black base
halo = np.exp(-(er/(rSpawn*0.9))**2)[..., None]    # faint central glow
bg += halo * np.array([18, 8, 34])
ring_i = np.exp(-((er - 1.32*rEH)/(0.5*rEH))**2)
ring = ring_i[..., None]*np.array([0.95, 0.30, 0.62]) + (ring_i**3)[..., None]*np.array([0.45, 0.55, 0.40])
core = np.clip((er - rEH)/(0.16*rEH), 0, 1)[..., None]   # 0 inside horizon, soft edge

def compose():
    light = acc + ring
    glow = 255.0 * (1.0 - np.exp(-light*0.95))
    frame = (bg + glow) * core
    return np.clip(frame, 0, 255).astype(np.uint8)

# ---- run ----
for _ in range(WARMUP): step()
for _ in range(PREROLL): step(); splat()
caps = []
for _ in range(L + C):
    step(); splat()
    caps.append(compose().astype(np.float32))

# ---- seamless crossfade ----
out = []
for i in range(L):
    if i < C:
        a = 0.5*(1 - math.cos(math.pi * i / C))   # 0->1
        f = (1-a)*caps[L+i] + a*caps[i]
    else:
        f = caps[i]
    out.append(Image.fromarray(np.clip(f, 0, 255).astype(np.uint8), "RGB"))

out[L//2].save("/Users/niko/Documents/GitHub/Quasar/Website/assets/_bh_preview.png")
webp = "/Users/niko/Documents/GitHub/Quasar/Website/assets/blackhole.webp"
out[0].save(webp, save_all=True, append_images=out[1:],
            duration=int(1000/FPS), loop=0, quality=90, method=6)
print(f"WebP {W}x{H}  {L} frames @ {FPS}fps  ->  {os.path.getsize(webp)/1024:.0f} KB")
