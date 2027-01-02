"""Arma los sonidos de public/assets/sonidos/ a partir de grabaciones de uso libre (CC0).

Necesita ffmpeg. Las grabaciones vienen en el paquete de npm game-sound-effects 0.2.6:
    python3 -I scripts/sonidos.py <carpeta>/package/public/sounds
"""
import re
import subprocess
import sys
from pathlib import Path

SRC = Path(sys.argv[1])
OUT = Path(__file__).resolve().parent.parent / 'public/assets/sonidos'
K, O, F, U, I = 'rpg-audio/', 'opengameart/', 'freesound/', 'ui-audio/', 'impact-sounds/'


def run(args):
    return subprocess.run(['ffmpeg', '-hide_banner', '-nostdin', '-y', *args], capture_output=True, text=True, check=True).stderr


def write(name, files, graph, rate='64k'):
    """`graph` deja el resultado en [o]. El pico queda en -3 dB."""
    inputs = [x for f in files for x in ('-i', str(SRC / f'{f}.mp3'))]
    tmp = OUT / f'{name}.wav'
    run([*inputs, '-filter_complex', graph, '-map', '[o]', '-ac', '1', '-ar', '44100', str(tmp)])
    peak = float(re.search(r'max_volume: (\S+) dB', run(['-i', str(tmp), '-af', 'volumedetect', '-f', 'null', '-'])).group(1))
    run(['-i', str(tmp), '-af', f'volume={-3 - peak}dB', '-c:a', 'libmp3lame', '-b:a', rate, str(OUT / f'{name}.mp3')])
    tmp.unlink()


def one(name, file, fx='anull'):
    write(name, [file], f'[0]{fx}[o]')


def mix(name, parts, fx='anull', rate='64k'):
    """Cada parte: archivo, segundo en que entra, volumen y filtros propios."""
    steps = [f'[{i}]{f or "anull"},volume={v},adelay={int(at * 1000)}:all=1[p{i}]' for i, (_, at, v, f) in enumerate(parts)]
    tags = ''.join(f'[p{i}]' for i in range(len(parts)))
    write(name, [p[0] for p in parts], ';'.join(steps) + f';{tags}amix={len(parts)}:duration=longest:normalize=0,{fx}[o]', rate)


def loop(name, file, start, length, fx='anull'):
    """Un tramo que se repite sin corte: la cola se funde con el principio. Sobran 0,2 s de cada lado."""
    cross, pad = 1.0, 0.2
    a = f'[0]{fx},asplit=2[a][b];[a]atrim={start}:{start + length + cross},asetpts=PTS-STARTPTS,asplit=2[x][y];[b]anullsink;'
    body = (
        f'[x]atrim={cross}:{length + cross},asetpts=PTS-STARTPTS,afade=t=out:st={length - cross}:d={cross}:curve=qsin[m];'
        f'[y]atrim=0:{cross},asetpts=PTS-STARTPTS,afade=t=in:d={cross}:curve=qsin,adelay={int((length - cross) * 1000)}:all=1[n];'
        f'[m][n]amix=2:normalize=0,asplit=3[l1][l2][l3];'
        f'[l1]atrim={length - pad},asetpts=PTS-STARTPTS[h];[l3]atrim=0:{pad},asetpts=PTS-STARTPTS[t];[h][l2][t]concat=n=3:v=0:a=1[o]'
    )
    write(name, [file], a + body, '80k')


OUT.mkdir(parents=True, exist_ok=True)

# --- Ambiente ---
loop('viento', O + 'wind-4', 0.3, 12)
loop('grillos', O + 'crickets-2', 0.2, 12, 'highpass=f=1200')
loop('motor', F + 'generator-2', 0.5, 11)
one('rafaga', O + 'wind-1')
one('buho', F + 'owl-2', 'afade=t=out:st=2.5:d=0.5')
one('rama-1', O + 'twig_snap-1')
one('rama-2', O + 'twig_snap-2')
one('hojas-1', O + 'leaves-2', 'lowpass=f=5000,afade=t=in:d=0.3,afade=t=out:st=1.2:d=0.6')
one('hojas-2', O + 'leaves-4', 'lowpass=f=5000,afade=t=in:d=0.3,afade=t=out:st=1.5:d=0.6')
one('gota-1', F + 'drip-4', 'atrim=0:0.5,afade=t=out:st=0.3:d=0.2')
one('gota-2', F + 'drip-4', 'atrim=4.1:4.8,asetpts=PTS-STARTPTS,afade=t=out:st=0.4:d=0.3')

# --- El portón: madera y hierro pesado que corre, sin notas sostenidas ---
SLOW = 'asetrate=44100*{},aresample=44100'
ROLL = 'lowpass=f=420,highpass=f=45,tremolo=f=5.3:d=0.55,tremolo=f=2.1:d=0.4'


def clatter(until, every):
    """Golpes de los tablones contra la guía, cada vez en un lugar distinto."""
    hits, t, i = [], 0.5, 0
    while t < until:
        f = I + ('impactWood_heavy_00' if i % 3 else 'impactPlank_medium_00') + str(i % 5)
        hits.append((f, t, 0.16 + 0.07 * ((i * 7) % 4), SLOW.format(0.7 + 0.06 * ((i * 3) % 4)) + ',lowpass=f=1800'))
        t += every * (0.75 + 0.17 * ((i * 5) % 4))
        i += 1
    return hits


mix(
    'porton-abre',
    [
        (K + 'doorOpen_2', 0, 0.9, SLOW.format(0.8) + ',lowpass=f=3000'),
        (F + 'traffic-5', 0.35, 0.8, f'atrim=1:5.1,asetpts=PTS-STARTPTS,{ROLL},volume=2.2,afade=t=in:d=0.5,afade=t=out:st=3.5:d=0.6'),
        *clatter(4.1, 0.42),
        (I + 'impactSoft_heavy_001', 4.35, 0.9, SLOW.format(0.7)),
        (I + 'impactWood_heavy_002', 4.35, 0.6, SLOW.format(0.6) + ',lowpass=f=2200'),
    ],
    rate='80k',
)
mix(
    'porton-cierra',
    [
        (K + 'doorClose_2', 0, 0.5, SLOW.format(0.75) + ',lowpass=f=2500'),
        # Baja por su peso: el roce crece hasta el golpe.
        (F + 'traffic-5', 0.1, 0.9, f'atrim=1:6.4,asetpts=PTS-STARTPTS,{ROLL},volume=2.2,afade=t=in:d=4.5,afade=t=out:st=5.2:d=0.15'),
        *clatter(5.1, 0.36),
        (O + 'ground_slam-1', 5.4, 1.3, SLOW.format(0.75) + ',lowpass=f=2600'),
        (I + 'impactWood_heavy_000', 5.4, 1.1, SLOW.format(0.5) + ',lowpass=f=2400'),
        (I + 'impactSoft_heavy_003', 5.42, 1.1, SLOW.format(0.6)),
        # Rebota y queda trabado.
        (I + 'impactWood_heavy_003', 5.68, 0.35, SLOW.format(0.6) + ',lowpass=f=1800'),
        (K + 'doorClose_3', 5.85, 0.45, SLOW.format(0.8) + ',lowpass=f=3000'),
    ],
    rate='80k',
)

# --- Puertas y mecanismos ---
one('puerta', K + 'doorOpen_1', SLOW.format(0.9))
mix('candado', [(O + 'unlock-3', 0, 0.9, None), (K + 'doorOpen_2', 0.65, 0.9, None)])
mix(
    'compuerta',
    [
        (O + 'unlock-2', 0, 0.8, None),
        (K + 'doorOpen_2', 0.5, 0.7, SLOW.format(0.7)),
        (K + 'doorClose_1', 1.6, 1, SLOW.format(0.7)),
        (I + 'impactSoft_heavy_000', 1.68, 0.8, SLOW.format(0.7)),
    ],
)
mix('fusible', [(K + 'doorClose_4', 0, 0.6, SLOW.format(1.3)), (U + 'switch12', 0.12, 0.5, 'lowpass=f=4000')])
one('nafta', O + 'pour-2', 'lowpass=f=4500')
one('arranca', O + 'car_start-1', SLOW.format(0.8))
mix(
    'no-arranca',
    [
        (O + 'car_start-1', 0, 1, SLOW.format(0.7) + ',atrim=0:0.55,afade=t=out:st=0.2:d=0.35,lowpass=f=1800'),
        (O + 'car_start-1', 0.8, 0.8, SLOW.format(0.62) + ',atrim=0:0.7,afade=t=out:st=0.15:d=0.55,lowpass=f=1300'),
    ],
)
mix('manivela', [(K + 'doorClose_2', 0, 0.8, None), (I + 'impactWood_medium_001', 0.16, 0.6, None)])
mix(
    'trinquete',
    [
        (O + 'wrench-2', 0, 0.5, 'atrim=0:1.9,lowpass=f=3200,afade=t=out:st=1.7:d=0.2'),
        (K + 'doorClose_3', 1.9, 1, SLOW.format(0.7)),
        (I + 'impactSoft_heavy_002', 2.05, 0.8, SLOW.format(0.7)),
    ],
)
mix('auto', [
    (O + 'car_start-1', 0, 0.9, 'afade=t=out:st=1.6:d=1.3'),
    (F + 'traffic-5', 0.7, 0.9, 'atrim=0:8,' + SLOW.format(0.8) + ',lowpass=f=1100,afade=t=in:d=1,afade=t=out:st=2:d=7:curve=qsin'),
], rate='80k')

# --- Lo que lleva y toca quien juega ---
one('recoger', K + 'handleSmallLeather')
for i in (1, 2, 3):
    one(f'papel-{i}', K + f'bookFlip{i}')
one('linterna', U + 'switch2')
one('tecla', U + 'switch7', 'lowpass=f=5000')
mix('clave-bien', [(U + 'switch13', 0, 0.6, None), (O + 'unlock-3', 0.18, 1, None)])
mix('clave-mal', [(U + 'switch13', 0, 0.6, None), (I + 'impactSoft_medium_001', 0.15, 1, None)])
one('aire-1', O + 'breath-3', 'atrim=0.12:0.95,asetpts=PTS-STARTPTS,highpass=f=300,afade=t=in:d=0.08,afade=t=out:st=0.55:d=0.25')
one('aire-2', O + 'breath-3', 'atrim=1.3:2.15,asetpts=PTS-STARTPTS,highpass=f=300,afade=t=in:d=0.08,afade=t=out:st=0.55:d=0.25')

# --- Pasos ---
for i in range(5):
    one(f'pasto-{i}', I + f'footstep_grass_00{i}')
    one(f'madera-{i}', I + f'footstep_wood_00{i}')
    one(f'piedra-{i}', I + f'footstep_concrete_00{i}')
    one(f'tierra-{i}', K + f'footstep0{i}')

# --- Lo que hace el bosque ---
mix('golpe', [
    (O + 'ground_slam-1', 0, 1, SLOW.format(0.8) + ',lowpass=f=3000'),
    (I + 'impactWood_heavy_001', 0, 1, SLOW.format(0.7)),
])
one('soplo', O + 'breath-1', 'highpass=f=250,lowpass=f=3500,' + SLOW.format(0.85))
mix('vidrio', [
    (O + 'pencil-2', 0, 1, SLOW.format(1.25) + ',highpass=f=900,lowpass=f=6000,afade=t=in:d=0.05'),
    (I + 'impactGlass_light_001', 0, 0.14, 'lowpass=f=3500'),
    (I + 'impactGlass_light_003', 0.62, 0.1, 'lowpass=f=3500'),
])
one('voces', O + 'breath-3', SLOW.format(0.72) + ',highpass=f=350,lowpass=f=3200,afade=t=in:d=0.3,afade=t=out:st=3.6:d=0.8')

# --- Locura: los golpes, los faroles que estallan y la captura ---
GROAN = 'highpass=f=90,lowpass=f=3200,afade=t=in:d=0.04'
one('quejido-1', F + 'gasp-2', 'atrim=0:0.5,' + SLOW.format(0.78) + f',{GROAN},afade=t=out:st=0.4:d=0.22')
one('quejido-2', O + 'zombie-5', SLOW.format(0.92) + f',{GROAN},afade=t=out:st=0.35:d=0.35')
one('quejido-3', O + 'zombie-3', SLOW.format(0.95) + f',{GROAN},afade=t=out:st=0.4:d=0.4')
for i, (c, g) in enumerate([('cloth1', 0), ('cloth3', 2), ('cloth4', 4)], 1):
    mix(f'arrastre-{i}', [
        (K + c, 0, 1, SLOW.format(0.7) + ',lowpass=f=3500'),
        (I + f'footstep_grass_00{g}', 0.1, 0.8, SLOW.format(0.55)),
        (I + f'footstep_grass_00{(g + 1) % 5}', 0.34, 0.5, SLOW.format(0.5)),
    ])
for i in (1, 2, 3):
    mix(f'estalla-{i}', [
        (O + f'ground_slam-{i}', 0, 0.55, SLOW.format(1.25) + ',lowpass=f=2600,afade=t=out:st=0.3:d=0.3,atrim=0:0.6'),
        (I + f'impactGlass_heavy_00{i}', 0, 1, None),
        (I + f'impactGlass_medium_00{i}', 0.03, 0.8, SLOW.format(1.1)),
        (F + f'porcelain-{i}', 0.16, 0.35, 'atrim=0:0.9,highpass=f=1200,afade=t=out:st=0.5:d=0.4'),
        (I + f'impactGlass_light_00{i}', 0.42, 0.3, SLOW.format(1.2)),
    ])
mix('auto-rapido', [
    (O + 'car_start-1', 0, 0.8, 'atrim=0:1.1,' + SLOW.format(1.1) + ',afade=t=out:st=0.6:d=0.4'),
    (F + 'traffic-5', 0.35, 1, 'atrim=0:6,' + SLOW.format(1.12) + ',lowpass=f=1900,afade=t=in:d=0.35,afade=t=out:st=1.3:d=3.6:curve=qsin'),
    # La tierra que patean las ruedas.
    (O + 'dig-1', 0.45, 0.9, 'atrim=0:1.2,' + SLOW.format(1.3) + ',afade=t=out:st=0.5:d=0.4'),
], rate='80k')
mix('corazon', [
    (I + 'impactSoft_heavy_001', 0, 1, SLOW.format(0.5) + ',lowpass=f=170'),
    (I + 'impactSoft_heavy_003', 0.24, 0.7, SLOW.format(0.55) + ',lowpass=f=170'),
])
mix('raices', [
    (O + 'leaves-2', 0, 0.9, SLOW.format(0.6)),
    (O + 'leaves-4', 1.5, 1, SLOW.format(0.55)),
    (K + 'creak1', 0.5, 0.8, SLOW.format(0.5) + ',lowpass=f=1800'),
    (K + 'creak3', 1.9, 1, SLOW.format(0.45) + ',lowpass=f=1800'),
    (O + 'twig_snap-1', 1.1, 0.6, SLOW.format(0.7)),
    (O + 'twig_snap-2', 2.4, 0.8, SLOW.format(0.65)),
    (O + 'twig_snap-1', 3.3, 1, SLOW.format(0.55)),
], rate='80k')
mix('se-lo-llevan', [
    (K + 'cloth1', 0, 1, SLOW.format(0.5)),
    (O + 'leaves-4', 0.05, 1, SLOW.format(0.75)),
    (O + 'leaves-2', 0.9, 1, SLOW.format(0.85) + ',afade=t=out:st=0.9:d=0.9'),
    (O + 'twig_snap-2', 0.35, 0.8, SLOW.format(0.6)),
    (O + 'roar-1', 0.2, 0.55, SLOW.format(0.55) + ',lowpass=f=700,atrim=0:2.6,afade=t=in:d=0.5,afade=t=out:st=1.4:d=1.2'),
], rate='80k')

# --- Tiza, que también es el lápiz del registro: se usa de a pedacitos ---
one('tiza', O + 'pencil-1', 'highpass=f=700,silenceremove=stop_periods=-1:stop_duration=0.04:stop_threshold=-38dB,dynaudnorm=f=50:g=5:m=20')
one('trapo', K + 'cloth1')
