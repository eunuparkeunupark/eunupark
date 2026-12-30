# Colour recipes of the looks: read by make-looks.py (arguments of grade()). Hues are OKLab degrees:
# red 29, skin 45-60, orange 60, yellow 105, green 142, cyan 195, sky 245, blue 262, violet 300, pink 350.
B = lambda s, t=0: (250, 45, t, s, 0)      # blues
G = lambda s, t=0, l=0: (135, 36, t, s, l)  # greens
R = lambda s, t=0, l=0: (25, 20, t, s, l)   # reds
Y = lambda s, t=0: (100, 22, t, s, 0)       # yellows
RECIPES = {
    # everyday cinema
    'hollywood': dict(film='250d', mix=0.8, con=0.03, sat=0.96, dens=0.3, hues=[G(0.72, -8), B(0.8, -18)], sh=(215, 0.012), hi=(75, 0.010)),
    'tealorange': dict(film='250d', mix=0.75, con=0.06, dens=0.3, axis=(52, 0.5), hues=[G(0.6, 0), B(1.05, -40)], sh=(205, 0.038), mid=(60, 0.006), hi=(65, 0.022), skin=0.7),
    'clean': dict(film='250d', mix=0.45, con=0.02, sat=0.95, dens=0.15, hues=[G(0.8, -4), B(0.9, -8)], sathi=0.85),
    'blockbuster': dict(film='500t', mix=0.9, ev=-0.25, con=0.10, sat=0.8, dens=0.4, wb=(-0.16, -0.04), axis=(50, 0.65), hues=[G(0.45), B(0.85, -30)], sh=(225, 0.03), hi=(80, 0.012)),
    'golden': dict(film='250d', mix=0.7, wb=(0.42, 0.06), con=-0.02, dens=0.25, hues=[G(0.75, -22), B(0.65, -10)], sh=(35, 0.012), mid=(65, 0.012), hi=(78, 0.032), sathi=1.1),
    'bluehour': dict(film='500t', mix=0.8, wb=(-0.42, 0.04), ev=-0.12, con=0.04, sat=0.9, hues=[G(0.5, 30), B(0.9, -4)], sh=(258, 0.028), hi=(75, 0.012)),
    'bleach': dict(film='250d', mix=0.8, con=0.24, sat=0.42, dens=0.2, hues=[R(1.35)], sh=(235, 0.008), hi=(95, 0.006)),
    'day': dict(film='250d', hi=(100, 0.007)), 'night': dict(film='500t', wb=(-0.14, 0.02), con=0.04, sat=0.94, hi=(80, 0.012)),
    # films and series
    'breakingbad': dict(film='250d', mix=0.85, wb=(0.42, -0.10), con=0.10, sat=0.92, dens=0.35, axis=(82, 0.72), hues=[(145, 40, -28, 0.75, -0.02), (250, 45, -30, 0.5, -0.02), (30, 25, 12, 0.95, 0)], sh=(105, 0.018), mid=(80, 0.014), hi=(88, 0.03), sathi=0.9),
    'mexico': dict(film='250d', mix=0.8, wb=(0.95, -0.10), ev=0.12, con=0.12, sat=0.85, dens=0.3, axis=(78, 0.35), hues=[B(0.3)], sh=(70, 0.03), mid=(80, 0.045), hi=(92, 0.075), skin=0.2),
    'saul': dict(film='250d', mix=0.85, con=0.12, sat=0.9, dens=0.4, wb=(0.10, -0.04), hues=[G(0.6, 18), B(0.95, -22), Y(1.05, -8)], sh=(200, 0.024), hi=(85, 0.026)),
    'joker': dict(film='500t', mix=0.9, con=0.10, sat=0.86, dens=0.4, wb=(-0.14, -0.14), axis=(62, 0.72), hues=[G(0.7, 28), B(0.9, -35), R(1.15, 6)], sh=(205, 0.034), mid=(175, 0.010), hi=(88, 0.030)),
    'batman': dict(film='500t', mix=1, ev=-0.5, con=0.12, sat=0.62, dens=0.5, wb=(0.16, 0), axis=(42, 0.6), hues=[R(1.6, 4), B(0.35), G(0.35), (60, 20, -8, 1.15, 0)], sh=(50, 0.010), mid=(52, 0.010), hi=(78, 0.024)),
    'dune': dict(film='250d', mix=0.7, con=0.06, sat=0.58, dens=0.2, wb=(0.22, 0.02), axis=(75, 0.55), hues=[B(0.3), G(0.4, -30)], sh=(60, 0.010), mid=(72, 0.012), hi=(82, 0.020), white=0.97),
    'bladerunner': dict(film='500t', mix=0.8, ev=-0.35, wb=(0.72, 0.05), con=0.0, sat=0.88, curve_=[(0, 0), (0.3, 0.31), (0.6, 0.6), (0.85, 0.79), (1, 0.93)], axis=(62, 0.28), hues=[B(0.4), G(0.5)], sh=(48, 0.05), mid=(60, 0.066), hi=(74, 0.072), skin=0.1, black=0.03),
    'matrix': dict(film='500t', mix=0.85, wb=(-0.05, -0.34), ev=-0.1, con=0.14, sat=0.6, axis=(140, 0.55), hues=[B(0.5, -60), R(0.8)], sh=(155, 0.032), mid=(145, 0.030), hi=(130, 0.026), skin=0.35),
    'madmax': dict(film='250dv', mix=0.8, wb=(0.34, 0.03), con=0.12, sat=1.15, dens=0.45, axis=(56, 0.5), hues=[Y(1.05, -22), G(0.6, -40), B(1.35, -38), R(1.05, 12)], sh=(35, 0.014), mid=(58, 0.018), hi=(75, 0.034)),
    'interstellar': dict(film='250d', mix=0.85, con=0.04, sat=0.7, dens=0.3, wb=(-0.10, -0.05), hues=[G(0.7, -14), B(0.75, -14)], sh=(225, 0.014), hi=(100, 0.012), white=0.98),
    'oppenheimer': dict(film='250d', mix=0.95, con=0.08, sat=0.8, dens=0.45, wb=(0.12, 0.03), hues=[G(0.55, -20), B(0.7, -14), R(1.1)], sh=(40, 0.008), mid=(55, 0.006), hi=(85, 0.016)),
    'lalaland': dict(film='50d', mix=0.75, con=0.05, sat=1.16, dens=0.45, wb=(0.02, 0.12), hues=[B(1.2, 10), G(0.95, 14), Y(1.1, -8), R(1.1)], sh=(285, 0.030), mid=(330, 0.006), hi=(65, 0.022), skin=0.75),
    'her': dict(film='250d', mix=0.6, ev=0.12, con=-0.10, sat=0.9, wb=(0.30, 0.14), axis=(35, 0.7), hues=[B(0.35), G(0.5, -40), R(1.25)], sh=(20, 0.018), mid=(35, 0.018), hi=(55, 0.024), black=0.05, white=0.98),
    'budapest': dict(film='50d', mix=0.45, ev=0.18, con=-0.10, sat=0.98, wb=(0.18, 0.10), hues=[R(1.1, -14), (350, 35, 6, 1.2, 0.02), (60, 25, -14, 0.95, 0.02), G(0.6, 20), B(0.75, 14)], sh=(340, 0.018), mid=(10, 0.022), hi=(45, 0.024), black=0.05, white=0.985),
    'amelie': dict(film='250dv', mix=0.75, con=0.06, sat=1.08, dens=0.4, wb=(0.34, -0.20), axis=(95, 0.85), hues=[R(1.35), G(1.0, -14), B(0.45, -70)], sh=(140, 0.026), mid=(105, 0.018), hi=(98, 0.036)),
    'mood': dict(film='500tv', mix=0.85, ev=-0.15, con=0.08, sat=1.12, dens=0.5, wb=(0.26, 0.02), axis=(50, 0.85), hues=[R(1.4, -4), G(0.95, 22, -0.02), B(0.4, -60), Y(1.05, -14)], sh=(150, 0.022), mid=(45, 0.018), hi=(72, 0.032)),
    'chungking': dict(film='500tv', mix=0.8, con=0.10, sat=1.15, dens=0.35, wb=(-0.12, -0.16), hues=[B(1.15, -20), G(1.05, 18), R(1.2), Y(1.1, 8)], sh=(190, 0.036), mid=(170, 0.012), hi=(100, 0.022)),
    'drive': dict(film='500t', mix=0.85, ev=-0.1, con=0.12, sat=1.02, dens=0.4, wb=(0.08, 0), axis=(55, 0.62), hues=[B(1.2, -14), G(0.5, 40), (330, 30, 10, 1.2, 0)], sh=(240, 0.036), mid=(60, 0.014), hi=(70, 0.030)),
    'fightclub': dict(film='500t', mix=0.9, ev=-0.2, con=0.12, sat=0.7, dens=0.4, wb=(0.12, -0.26), axis=(105, 0.7), hues=[B(0.45, -40), R(1.05)], sh=(160, 0.024), mid=(115, 0.014), hi=(105, 0.028)),
    'godfather': dict(film='200t', mix=1, ev=-0.3, con=0.08, sat=0.88, dens=0.5, wb=(0.52, 0.0), axis=(66, 0.62), hues=[B(0.35), G(0.55, -24), R(1.1)], sh=(48, 0.020), mid=(62, 0.022), hi=(78, 0.040)),
    'twilight': dict(film='500t', mix=0.8, ev=-0.08, con=0.08, sat=0.62, wb=(-0.42, -0.16), hues=[G(0.8, 26), R(1.2), B(0.9, -16)], sh=(215, 0.034), mid=(205, 0.018), hi=(190, 0.010), skin=0.6),
    'potter': dict(film='500t', mix=0.85, ev=-0.2, con=0.10, sat=0.52, dens=0.3, wb=(-0.20, -0.08), axis=(70, 0.75), hues=[B(0.85, -12), G(0.6, 16), (65, 22, 0, 1.4, 0)], sh=(195, 0.022), hi=(95, 0.016)),
    'peaky': dict(film='250d', mix=0.9, ev=-0.15, con=0.14, sat=0.55, dens=0.35, wb=(0.06, -0.02), axis=(65, 0.7), hues=[(58, 22, 0, 1.25, 0), B(0.8, -20), G(0.5, -16)], sh=(220, 0.022), hi=(72, 0.030)),
    'euphoria': dict(film='500tv', mix=0.75, con=0.08, sat=1.12, dens=0.35, wb=(-0.10, 0.22), hues=[B(1.2, 16), (310, 40, 0, 1.25, 0), G(0.6, 50), Y(0.95, -18)], sh=(288, 0.052), mid=(325, 0.018), hi=(60, 0.030), skin=0.6),
    'stranger': dict(film='500t', mix=0.9, ev=-0.1, con=0.06, sat=0.95, dens=0.45, wb=(0.14, 0.02), hues=[R(1.3, 2), B(0.95, -10), G(0.65, 14)], sh=(222, 0.030), mid=(50, 0.010), hi=(72, 0.026)),
    'oldboy': dict(film='500tv', mix=0.85, ev=-0.15, con=0.14, sat=0.82, dens=0.4, wb=(0.04, -0.24), axis=(95, 0.8), hues=[R(1.35, -6), B(0.55, -50), G(1.0, 8)], sh=(165, 0.036), mid=(130, 0.012), hi=(98, 0.024)),
    'parasite': dict(film='250d', mix=0.7, con=0.05, sat=0.78, dens=0.3, wb=(-0.04, -0.12), hues=[G(0.85, 8), B(0.8, -20), Y(0.95, 6)], sh=(170, 0.022), hi=(110, 0.012)),
    'neon': dict(film='500tv', mix=0.7, con=0.08, sat=1.2, wb=(-0.24, 0.16), hues=[B(1.25, 4), (320, 45, 6, 1.35, 0), G(0.8, 45)], sh=(270, 0.050), mid=(300, 0.016), hi=(205, 0.026), skin=0.6),
    'fade': dict(film='250d', mix=0.5, con=-0.14, sat=0.74, wb=(0.10, 0.02), hues=[G(0.6, -12), B(0.7, -16)], sh=(200, 0.018), hi=(75, 0.018), black=0.13, white=0.95),
    'nineties': dict(film='250d', mix=0.6, con=-0.04, sat=0.86, wb=(0.20, 0.06), hues=[G(0.7, 16), B(0.8, -20), R(1.1)], sh=(300, 0.026), mid=(60, 0.008), hi=(92, 0.032), black=0.08, white=0.96),
    'noir': dict(film=None, mono=(0.36, 0.52, 0.12), con=0.42, curve_=[(0, 0), (0.25, 0.17), (0.55, 0.55), (0.85, 0.9), (1, 1)]),
}
