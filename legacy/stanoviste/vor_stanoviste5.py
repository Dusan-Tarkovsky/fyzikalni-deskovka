Web VPython 3.2
# Trosečníci mechaniky – Stanoviště 5: Vor (Archimédův zákon)
# Žáci si vyberou materiál, sestaví z něj vor a vyzkoušejí ho na vodě.
# F_vz,max = rho · g · V_plováků,   F_g = (m_plošiny + m_plováků + m_nákladu) · g
# Výsledek: potopí se (F_g > F_vz,max) / převrátí se (plováky nesouměrně)
#           / příliš hluboký ponor (víc než 80 %) / úspěch – vor vypluje.

# ===== KONFIGURACE SKUPIN =====
VARIANTY = [
    {'nazev': 'Skupina 1', 'naklad': 300, 'rho': 1025, 'voda': 'mořská voda'},
    {'nazev': 'Skupina 2', 'naklad': 360, 'rho': 1000, 'voda': 'sladká voda v laguně'},
    {'nazev': 'Skupina 3', 'naklad': 450, 'rho': 1010, 'voda': 'brakická voda u ústí potoka'},
    {'nazev': 'Skupina 4', 'naklad': 500, 'rho': 1025, 'voda': 'mořská voda'}
]
TYPY = [
    {'nazev': 'sud 200 l', 'V': 0.2, 'm': 15},
    {'nazev': 'kanystr 50 l', 'V': 0.05, 'm': 3},
    {'nazev': 'kmen', 'V': 0.12, 'm': 70}
]
G = 10
M_PLOSINA = 60
BEZPECNY_PONOR = 0.8      # plováky smí být ponořené nejvýše z 80 %
MAX_POSUN = 0.25          # dovolený posun středu plováků od středu voru [m]
CAS_LIMIT = 10 * 60
SX = [-0.9, -0.3, 0.3, 0.9]
SZ = [-0.5, 0.0, 0.5]
H_PLOV = 0.5              # výška plováků
Y_PALUBA = 0.58

TEORIE = (
    "<div style='display:block; box-sizing:border-box; width:760px; white-space:normal; background:#fffdf3; border-left:5px solid #c0392b; padding:12px 18px; font-family:Georgia, serif; line-height:1.5'>" +
    "<h3 style='margin:0 0 6px 0; color:#c0392b'>Zápis do sešitu: Archimédův zákon</h3>" +
    "<b>1. Vztlaková síla</b><br>" +
    "Na každé těleso ponořené do kapaliny působí kapalina silou svisle <b>vzhůru</b> – vztlakovou silou <i>F</i><sub>vz</sub>.<br><br>" +
    "<b>2. Archimédův zákon</b><br>" +
    "<i>Těleso ponořené do kapaliny je nadlehčováno vztlakovou silou, jejíž velikost se rovná velikosti tíhové síly kapaliny stejného objemu, jako je ponořená část tělesa.</i>" +
    "<div style='text-align:center; font-size:1.25em; margin:6px 0'><b><i>F</i><sub>vz</sub> = <i>V</i> · <i>ρ</i><sub>k</sub> · <i>g</i></b></div>" +
    "<i>V</i> … objem ponořené části tělesa (v m³), &nbsp; <i>ρ</i><sub>k</sub> … hustota kapaliny (v kg/m³), &nbsp; <i>g</i> = 10 N/kg<br><br>" +
    "<b>3. Potopí se, vznáší se, nebo plove?</b><br>" +
    "• <i>F</i><sub>g</sub> &gt; <i>F</i><sub>vz</sub> … těleso <b>klesá ke dnu</b>, <i>ρ</i><sub>t</sub> &gt; <i>ρ</i><sub>k</sub><br>" +
    "• <i>F</i><sub>g</sub> = <i>F</i><sub>vz</sub> při úplném ponoření … těleso se <b>vznáší</b>, <i>ρ</i><sub>t</sub> = <i>ρ</i><sub>k</sub><br>" +
    "• těleso <b>plove</b>, když se vynoří jen tolik, aby <i>F</i><sub>vz</sub> = <i>F</i><sub>g</sub>, <i>ρ</i><sub>t</sub> &lt; <i>ρ</i><sub>k</sub><br><br>" +
    "<b>4. Vor</b><br>" +
    "Plováky vytlačí nejvýše objem <i>V</i> a dají největší vztlakovou sílu <i>F</i><sub>vz,max</sub> = <i>V</i> · <i>ρ</i><sub>k</sub> · <i>g</i>.<br>" +
    "Vor neklesne ke dnu, když <b><i>F</i><sub>vz,max</sub> ≥ <i>F</i><sub>g</sub></b> = <i>m</i><sub>celk</sub> · <i>g</i>.<br>" +
    "Pro bezpečnou plavbu potřebujeme <b>rezervu</b> – plováky nesmí být ponořené celé, jinak vlny zaplaví palubu.<br>" +
    "<br>" +
    "<b>5. Příklad</b><br>" +
    "4 sudy po 0,2 m³: <i>V</i> = 0,8 m³, mořská voda <i>ρ</i><sub>k</sub> = 1025 kg/m³<br>" +
    "<i>F</i><sub>vz,max</sub> = 0,8 · 1025 · 10 = <b>8200 N</b><br>" +
    "hmotnost: plošina 60 kg + sudy 60 kg + náklad 300 kg = 420 kg, &nbsp; <i>F</i><sub>g</sub> = 420 · 10 = <b>4200 N</b><br>" +
    "8200 N je mnohem víc než 4200 N → vor bezpečně plove s rezervou.<br><br>" +
    "<b>6. Na čem ještě záleží</b><br>" +
    "• Těžký plovák, například kmen, sám mnoho vztlaku spotřebuje na udržení vlastní tíhy.<br>" +
    "• Ve slané mořské vodě je vztlak o trochu větší než ve sladké, protože mořská voda má větší hustotu.<br>" +
    "• Plováky je třeba rozmístit <b>souměrně</b>, jinak se vor nakloní a převrátí." +
    "</div>")

# ===== STAV =====
cfg = VARIANTY[0]
PORADI = [5, 6, 1, 10, 2, 9, 0, 11, 3, 8, 4, 7]   # sloty se plní po souměrných dvojicích
kusy = []          # seznam materiálu: {'ti': typ, 'objs': [...]}
paluba = []        # prkna a rám
naklad_obj = []
postaveno = False
mode = 'idle'
t = 0
vysledek = ''
pokusy = 0
log_text = ''
cas_start = clock()
y_cil = 0.0
f_ponor = 0.0
osa_rot = vec(0, 0, 1)
uhel = 0.0

def f2(x):
    return ",".join("{:.2f}".format(x).split("."))

def f3(x):
    return ",".join("{:.3f}".format(x).split("."))

def sx_slot(k):
    return SX[k % 4]

def sz_slot(k):
    return SZ[int(k / 4)]

# ===== SCÉNA =====
scene.width = 960
scene.height = 540
scene.background = vec(0.62, 0.82, 0.98)
scene.center = vec(-0.9, 0.2, 0.7)
scene.forward = vec(0.2, -0.35, -1)
scene.range = 3.3
scene.caption = ""
scene.userspin = False
distant_light(direction=vec(0.3, 1, 0.6), color=color.gray(0.5))

box(pos=vec(-5.6, -0.25, 0), size=vec(10, 0.5, 14), color=vec(0.95, 0.87, 0.62))
box(pos=vec(6, -1.6, 0), size=vec(13, 0.2, 14), color=vec(0.85, 0.78, 0.55))
voda = box(pos=vec(6, -0.75, 0), size=vec(13, 1.5, 14), color=vec(0.15, 0.5, 0.8), opacity=0.55)
for k in range(30):
    sh = 0.5 + 0.3 * random()
    sphere(pos=vec(-9 + 8 * random(), 0, -6 + 12 * random()), radius=0.03 + 0.05 * random(), color=vec(sh, sh * 0.95, sh * 0.85))

def palma(x, z, vyska):
    cylinder(pos=vec(x, 0, z), axis=vec(0.3, vyska, 0), radius=0.13, color=vec(0.55, 0.4, 0.25))
    vrch = vec(x + 0.3, vyska, z)
    for k in range(7):
        a = 2 * pi * k / 7
        box(pos=vrch + vec(0.6 * cos(a), -0.15, 0.6 * sin(a)), size=vec(1.3, 0.04, 0.3),
            axis=vec(cos(a), -0.25, sin(a)), color=vec(0.15, 0.55, 0.2))
palma(-5.0, -3.0, 3.5)
palma(-4.0, -4.5, 4.0)
palma(-6.5, -2.0, 3.2)
# malá ozdobná hromádka materiálu vpředu vpravo
for k in range(2):
    cylinder(pos=vec(-2.3, 0.08, 2.95 + 0.17 * k), axis=vec(0.7, 0, 0), radius=0.08, color=vec(0.5, 0.33, 0.17))
cylinder(pos=vec(-2.3, 0.22, 3.03), axis=vec(0.7, 0, 0), radius=0.08, color=vec(0.55, 0.37, 0.2))
cylinder(pos=vec(-1.65, 0, 3.4), axis=vec(0, 0.35, 0), radius=0.15, color=vec(0.2, 0.35, 0.65))
box(pos=vec(-2.05, 0.12, 3.45), size=vec(0.18, 0.24, 0.22), color=vec(0.85, 0.15, 0.1))
label(pos=vec(-3.5, 0.05, 2.9), text="hromada materiálu", box=False, height=12, color=vec(0.4, 0.3, 0.1), opacity=0)
label(pos=vec(-2.3, 1.5, -0.9), text="místo stavby voru", box=False, height=12, color=vec(0.4, 0.3, 0.1), opacity=0)

O0 = vec(-2.3, 0, 0)
O = vec(O0.x, O0.y, O0.z)

sip_g = arrow(pos=vec(0, 0, 0), axis=vec(0, -1, 0), shaftwidth=0.07, color=color.red, visible=False)
sip_vz = arrow(pos=vec(0, 0, 0), axis=vec(0, 1, 0), shaftwidth=0.07, color=vec(0.1, 0.65, 0.1), visible=False)
lbl_g = label(pos=vec(0, 0, 0), text="<i>F</i><sub>g</sub>", box=False, height=13, color=color.red, opacity=0, visible=False)
lbl_vz = label(pos=vec(0, 0, 0), text="<i>F</i><sub>vz</sub>", box=False, height=13, color=vec(0, 0.5, 0), opacity=0, visible=False)

def tvar(ti, p):
    # vytvoří plovák se spodkem v bodě p
    s = []
    if ti == 0:
        s.append(cylinder(pos=p + vec(0, 0.25, -0.21), axis=vec(0, 0, 0.42), radius=0.25, color=vec(0.2, 0.35, 0.65)))
        s.append(cylinder(pos=p + vec(0, 0.25, -0.12), axis=vec(0, 0, 0.03), radius=0.257, color=vec(0.3, 0.3, 0.3)))
        s.append(cylinder(pos=p + vec(0, 0.25, 0.09), axis=vec(0, 0, 0.03), radius=0.257, color=vec(0.3, 0.3, 0.3)))
    elif ti == 1:
        s.append(box(pos=p + vec(0, 0.21, 0), size=vec(0.3, 0.42, 0.4), color=vec(0.85, 0.15, 0.1)))
        s.append(cylinder(pos=p + vec(0, 0.42, 0.1), axis=vec(0, 0.08, 0), radius=0.045, color=vec(0.2, 0.2, 0.2)))
    else:
        s.append(cylinder(pos=p + vec(0, 0.24, -0.25), axis=vec(0, 0, 0.5), radius=0.24, color=vec(0.5, 0.33, 0.17)))
        s.append(cylinder(pos=p + vec(0, 0.24, 0.25), axis=vec(0, 0, 0.005), radius=0.2, color=vec(0.85, 0.7, 0.45)))
    return s

def pozice_hromada(i):
    return vec(-3.6 + 0.62 * (i % 6), 0, 1.8 + 0.6 * int(i / 6))

def pozice_vor(i, o):
    k = PORADI[i]
    return o + vec(sx_slot(k), 0, sz_slot(k))

def skryj_vse():
    global paluba, naklad_obj
    for ku in kusy:
        for ob in ku['objs']:
            ob.visible = False
    for ob in paluba:
        ob.visible = False
    paluba = []
    naklad_obj = []

def postav_palubu(o):
    for k in range(6):
        paluba.append(box(pos=o + vec(-1.0 + 0.4 * k, Y_PALUBA - 0.04, 0), size=vec(0.36, 0.06, 1.6), color=vec(0.72, 0.55, 0.32)))
    paluba.append(box(pos=o + vec(0, Y_PALUBA - 0.1, -0.75), size=vec(2.4, 0.08, 0.1), color=vec(0.55, 0.4, 0.22)))
    paluba.append(box(pos=o + vec(0, Y_PALUBA - 0.1, 0.75), size=vec(2.4, 0.08, 0.1), color=vec(0.55, 0.4, 0.22)))
    nk = []
    nk.append(box(pos=o + vec(0, Y_PALUBA + 0.2, 0), size=vec(0.5, 0.4, 0.45), color=vec(0.6, 0.4, 0.2)))
    nk.append(cylinder(pos=o + vec(-0.7, Y_PALUBA, -0.3), axis=vec(0, 0.55, 0), radius=0.12, color=vec(0.85, 0.35, 0.2)))
    nk.append(sphere(pos=o + vec(-0.7, Y_PALUBA + 0.67, -0.3), radius=0.11, color=vec(0.95, 0.8, 0.65)))
    nk.append(cylinder(pos=o + vec(0.7, Y_PALUBA, 0.3), axis=vec(0, 0.55, 0), radius=0.12, color=vec(0.2, 0.45, 0.8)))
    nk.append(sphere(pos=o + vec(0.7, Y_PALUBA + 0.67, 0.3), radius=0.11, color=vec(0.95, 0.8, 0.65)))
    nk.append(sphere(pos=o + vec(0.55, Y_PALUBA + 0.12, -0.45), radius=0.16, color=vec(0.8, 0.75, 0.55)))
    for ob in nk:
        ob.visible = False
        paluba.append(ob)
        naklad_obj.append(ob)

def prekresli():
    # znovu vykreslí materiál na hromadě, nebo hotový vor na břehu
    skryj_vse()
    for i in range(len(kusy)):
        if postaveno:
            p = pozice_vor(i, O0)
        else:
            p = pozice_hromada(i)
        kusy[i]['objs'] = tvar(kusy[i]['ti'], p)
    if postaveno:
        postav_palubu(O0)

def vsechny_objekty():
    s = []
    for ku in kusy:
        for ob in ku['objs']:
            s.append(ob)
    for ob in paluba:
        s.append(ob)
    return s

def posun_vor(d):
    global O
    for ob in vsechny_objekty():
        ob.pos = ob.pos + d
    O = O + d

def posun_kus(ku, d):
    for ob in ku['objs']:
        ob.pos = ob.pos + d

# ===== VÝPOČTY =====
def soucty():
    V = 0.0
    m = 0.0
    mx = 0.0
    mz = 0.0
    pocty = [0, 0, 0]
    for i in range(len(kusy)):
        ti = kusy[i]['ti']
        k = PORADI[i]
        v = TYPY[ti]['V']
        V += v
        m += TYPY[ti]['m']
        mx += v * sx_slot(k)
        mz += v * sz_slot(k)
        pocty[ti] += 1
    ox = 0.0
    oz = 0.0
    if V > 0:
        ox = mx / V
        oz = mz / V
    return [V, m, ox, oz, pocty]

# ===== TEXTY =====
def update_info():
    s = "<b>" + cfg['nazev'] + " – zadání</b><br>"
    s += "Posádka a zásoby: <b>" + str(cfg['naklad']) + " kg</b>, &nbsp; plošina voru: <b>" + str(M_PLOSINA) + " kg</b><br>"
    s += "Voda: " + cfg['voda'] + ", hustota <b><i>ρ</i> = " + str(cfg['rho']) + " kg/m³</b>, &nbsp; <i>g</i> = " + str(G) + " N/kg<br>"
    s += "Materiál: "
    for i in range(3):
        s += "<b>" + TYPY[i]['nazev'] + "</b> – objem " + f2(TYPY[i]['V']) + " m³, hmotnost " + str(TYPY[i]['m']) + " kg"
        if i < 2:
            s += "; &nbsp; "
    s += "<br>Pod vor se vejde nejvýše <b>12</b> plováků. Pro bezpečnou plavbu potřebuje vor <b>rezervu</b>: největší vztlaková síla musí být výrazně větší než tíhová síla."
    wt_info.text = s
    r = soucty()
    wt_poc.text = ("Na hromadě / ve voru: sudů <b>" + str(r[4][0]) + "</b>, kanystrů <b>" + str(r[4][1]) + "</b>, kmenů <b>" + str(r[4][2]) +
                   "</b>, celkem <b>" + str(len(kusy)) + "/12</b> &nbsp; | &nbsp; objem: <b>" + f3(r[0]) + " m³</b>, hmotnost plováků: <b>" + str(r[1]) + " kg</b>")

def stav(msg, barva):
    wt_stav.text = "<span style='color:" + barva + ";font-weight:bold'>" + msg + "</span>"

def zapis_pokus(vysl):
    global pokusy, log_text
    pokusy += 1
    r = soucty()
    log_text = ("Pokus " + str(pokusy) + ": " + str(r[4][0]) + " sudů, " + str(r[4][1]) + " kanystrů, " + str(r[4][2]) +
                " kmenů – " + vysl + "<br>" + log_text)
    wt_log.text = log_text

def cas_zbyva():
    return CAS_LIMIT - (clock() - cas_start)

def schovej_sipky():
    sip_g.visible = False
    sip_vz.visible = False
    lbl_g.visible = False
    lbl_vz.visible = False

# ===== OVLÁDÁNÍ =====
def na_breh():
    # vrátí vor po pokusu zpět na břeh
    global mode, t, O, uhel
    mode = 'idle'
    t = 0
    uhel = 0.0
    O = vec(O0.x, O0.y, O0.z)
    schovej_sipky()
    prekresli()
    btn_spust.disabled = True
    if postaveno:
        btn_spust.disabled = False

def muze_stavet():
    if mode == 'konec':
        na_breh()
    if mode != 'idle':
        return False
    return True

def rozlozit():
    global postaveno
    if postaveno:
        postaveno = False
        btn_spust.disabled = True

def pridej_kus(ti):
    ok = muze_stavet()
    if not ok:
        return
    if len(kusy) >= 12:
        stav("Pod vor se vejde nejvýše 12 plováků!", "#b06000")
        return
    rozlozit()
    kusy.append({'ti': ti, 'objs': []})
    prekresli()
    update_info()
    stav("Na hromadu přibyl: " + TYPY[ti]['nazev'] + ". Až budete mít vše, stiskněte Sestavit vor.", "#333333")

def pridej_sud(b):
    pridej_kus(0)

def pridej_kanystr(b):
    pridej_kus(1)

def pridej_kmen(b):
    pridej_kus(2)

def odeber(b):
    ok = muze_stavet()
    if not ok:
        return
    if len(kusy) == 0:
        return
    rozlozit()
    skryj_vse()
    kusy.pop()
    prekresli()
    update_info()
    stav("Poslední kus materiálu odebrán.", "#333333")

def rozebrat(b):
    global kusy
    ok = muze_stavet()
    if not ok:
        return
    rozlozit()
    skryj_vse()
    kusy = []
    prekresli()
    update_info()
    stav("Vše rozebráno. Vyberte materiál tlačítky +.", "#333333")

def sestav(b):
    global mode, t
    ok = muze_stavet()
    if not ok:
        return
    if postaveno:
        stav("Vor už stojí. Můžete ho spustit na vodu.", "#333333")
        return
    if len(kusy) == 0:
        stav("Nejdřív si vyberte materiál – tlačítka + sud, + kanystr, + kmen.", "#b06000")
        return
    for i in range(len(kusy)):
        kusy[i]['zakl'] = pozice_hromada(i)
    t = 0
    mode = 'sestav'
    stav("Stavíme vor…", "#005a9e")

def zvol_skupinu(mn):
    global cfg, pokusy, log_text, cas_start, kusy, postaveno
    skryj_vse()
    kusy = []
    postaveno = False
    cfg = VARIANTY[mn.index]
    pokusy = 0
    log_text = ''
    wt_log.text = ''
    cas_start = clock()
    btn_zapis.disabled = True
    btn_zapis.text = "Zápis"
    wt_teorie.text = ""
    na_breh()
    update_info()
    stav("Vyberte materiál tlačítky +, pak stiskněte Sestavit vor.", "#333333")

def vrat(b):
    if mode == 'konec' or mode == 'idle':
        na_breh()
        if postaveno:
            stav("Vor je zpět na břehu. Upravte materiál, nebo ho spusťte znovu.", "#333333")

def test(b):
    global mode, t, vysledek, y_cil, f_ponor, osa_rot
    if mode != 'idle':
        if mode == 'konec':
            stav("Nejdřív stiskněte Vrátit vor na břeh.", "#b06000")
        return
    if not postaveno:
        stav("Vor ještě není sestavený.", "#b06000")
        return
    if cas_zbyva() <= 0:
        stav("Čas vypršel!", "#b00000")
        return
    r = soucty()
    Fmax = r[0] * cfg['rho'] * G
    Fg = (M_PLOSINA + r[1] + cfg['naklad']) * G
    f_ponor = Fg / Fmax
    posun = mag(vec(r[2], 0, r[3]))
    if f_ponor > 1:
        vysledek = 'potop'
    elif posun > MAX_POSUN:
        vysledek = 'prevrat'
        osa_rot = norm(cross(vec(0, 1, 0), vec(r[2], 0, r[3])))
    elif f_ponor > BEZPECNY_PONOR:
        vysledek = 'hluboko'
    else:
        vysledek = 'ok'
    y_cil = -H_PLOV * min(f_ponor, 1)
    for ob in naklad_obj:
        ob.visible = True
    btn_spust.disabled = True
    t = 0
    mode = 'naklad'
    stav("Nakládáme posádku a zásoby…", "#005a9e")

def ukaz_zapis(b):
    if wt_teorie.text == "":
        wt_teorie.text = TEORIE
        b.text = "Skrýt zápis"
    else:
        wt_teorie.text = ""
        b.text = "Zápis"

# ===== UI POD SCÉNOU =====
scene.append_to_caption("\n")
wt_cas = wtext(text="")
scene.append_to_caption(" &nbsp; ")
menu(choices=['Skupina 1', 'Skupina 2', 'Skupina 3', 'Skupina 4'], bind=zvol_skupinu)
scene.append_to_caption("\n\n<b>1. Vyberte materiál:</b> ")
button(text="+ sud 200 l", bind=pridej_sud)
scene.append_to_caption(" ")
button(text="+ kanystr 50 l", bind=pridej_kanystr)
scene.append_to_caption(" ")
button(text="+ kmen", bind=pridej_kmen)
scene.append_to_caption(" &nbsp; ")
button(text="− odebrat poslední", bind=odeber)
scene.append_to_caption(" ")
button(text="Rozebrat vše", bind=rozebrat)
scene.append_to_caption("\n\n")
wt_poc = wtext(text="")
scene.append_to_caption("\n\n<b>2. Postavte a vyzkoušejte:</b> ")
button(text="Sestavit vor", bind=sestav)
scene.append_to_caption(" ")
btn_spust = button(text="Spustit na vodu", bind=test, disabled=True)
scene.append_to_caption(" ")
button(text="Vrátit vor na břeh", bind=vrat)
scene.append_to_caption("\n\n")
wt_stav = wtext(text="")
scene.append_to_caption("\n\n")
wt_info = wtext(text="")
scene.append_to_caption("\n\n<b>Záznam pokusů:</b><br>")
wt_log = wtext(text="")
scene.append_to_caption("\n\n")
btn_zapis = button(text="Zápis", bind=ukaz_zapis, disabled=True)
scene.append_to_caption("\n\n")
wt_teorie = wtext(text="")

update_info()
stav("Vyberte materiál tlačítky +, pak stiskněte Sestavit vor.", "#333333")

# ===== ANIMACE =====
dt = 1 / 60
posledni_cas = -1

def sipky():
    r = soucty()
    Fg = (M_PLOSINA + r[1] + cfg['naklad']) * G
    Fvz = min(Fg, r[0] * cfg['rho'] * G)
    zaklad = O + vec(1.5, 0.3, 0.9)
    sip_g.pos = zaklad
    sip_g.axis = vec(0, -Fg / 5000, 0)
    sip_vz.pos = zaklad + vec(0.15, 0, 0)
    sip_vz.axis = vec(0, Fvz / 5000, 0)
    lbl_g.pos = zaklad + vec(-0.3, -Fg / 10000, 0)
    lbl_vz.pos = zaklad + vec(0.45, Fvz / 10000, 0)
    sip_g.visible = True
    sip_vz.visible = True
    lbl_g.visible = True
    lbl_vz.visible = True

def hlaseni():
    global mode
    r = soucty()
    Fmax = r[0] * cfg['rho'] * G
    Fg = (M_PLOSINA + r[1] + cfg['naklad']) * G
    proc = str(int(f_ponor * 100 + 0.5))
    cisla = "<i>F</i><sub>g</sub> = " + str(int(Fg + 0.5)) + " N, <i>F</i><sub>vz,max</sub> = " + str(int(Fmax + 0.5)) + " N"
    if vysledek == 'potop':
        stav("Vor se potopil! Tíhová síla je větší než největší vztlaková síla plováků: " + cisla + ". Potřebujete větší objem plováků.", "#b00000")
        zapis_pokus("potopil se, " + cisla)
    elif vysledek == 'prevrat':
        stav("Vor se převrátil! Plováky nejsou vyvážené – jedna strana nemá dost vztlaku. Plováky se pod vor kladou po dvojicích, přidejte nebo vyměňte kus tak, aby dvojice byly stejné.", "#b00000")
        zapis_pokus("převrátil se – nevyvážené plováky")
    elif vysledek == 'hluboko':
        stav("Vor plove, ale sedí příliš hluboko – vlny zaplavují palubu! " + cisla + ". Vztlaková síla je jen o málo větší než tíhová, potřebujete větší rezervu.", "#b06000")
        zapis_pokus("sedí příliš hluboko, " + cisla)
    mode = 'konec'

while True:
    rate(60)
    zb = cas_zbyva()
    sec = int(max(0, zb))
    if sec != posledni_cas:
        posledni_cas = sec
        mm = int(sec / 60)
        ss = sec % 60
        sstr = str(ss)
        if ss < 10:
            sstr = "0" + sstr
        tx = "Zbývající čas: <b>" + str(mm) + ":" + sstr + "</b>"
        if sec == 0:
            tx = "<span style='color:#b00000'><b>Čas vypršel!</b></span>"
        wt_cas.text = tx

    if mode == 'sestav':
        t += dt
        u = min(1, t / 1.6)
        for i in range(len(kusy)):
            a = pozice_hromada(i)
            c = pozice_vor(i, O0)
            p = a + (c - a) * u + vec(0, 0.9 * sin(pi * u), 0)
            posun_kus(kusy[i], p - kusy[i]['zakl'])
            kusy[i]['zakl'] = p
        if u >= 1:
            postaveno = True
            mode = 'idle'
            prekresli()
            btn_spust.disabled = False
            stav("Vor je postavený! Stiskněte Spustit na vodu.", "#005a9e")

    elif mode == 'naklad':
        t += dt
        if t >= 0.8:
            t = 0
            mode = 'spust'
            stav("Spouštíme vor na vodu…", "#005a9e")

    elif mode == 'spust':
        t += dt
        u = min(1, t / 2.0)
        cil = vec(O0.x + 3.6 * u, y_cil * max(0, (u - 0.4) / 0.6), 0)
        if vysledek == 'potop':
            cil = vec(O0.x + 3.6 * u, 0, 0)
        posun_vor(cil - O)
        sipky()
        if u >= 1:
            t = 0
            if vysledek == 'ok':
                mode = 'vyplouva'
                r = soucty()
                Fmax = r[0] * cfg['rho'] * G
                Fg = (M_PLOSINA + r[1] + cfg['naklad']) * G
                proc = str(int(f_ponor * 100 + 0.5))
                stav("ÚSPĚCH! Vor bezpečně plove, <i>F</i><sub>g</sub> = " + str(int(Fg + 0.5)) + " N, <i>F</i><sub>vz,max</sub> = " + str(int(Fmax + 0.5)) + " N. VOR VYPLOUVÁ K ZÁCHRANĚ!", "#007a00")
                zapis_pokus("ÚSPĚCH, vor vyplul")
                btn_zapis.disabled = False
            else:
                mode = 'selhani'

    elif mode == 'vyplouva':
        t += dt
        posun_vor(vec(1.4 * dt, 0.004 * sin(4 * t) - 0.004 * sin(4 * (t - dt)), 0))
        sipky()
        if t >= 5:
            schovej_sipky()
            mode = 'konec'

    elif mode == 'selhani':
        t += dt
        if vysledek == 'potop':
            posun_vor(vec(0, -0.6 * dt, 0))
            sipky()
            if O.y <= -1.3:
                hlaseni()
        elif vysledek == 'prevrat':
            du = 1.2 * dt
            if uhel + du > 1.5:
                du = 1.5 - uhel
            for ob in vsechny_objekty():
                ob.rotate(angle=-du, axis=osa_rot, origin=O + vec(0, 0.3, 0))
            uhel += du
            schovej_sipky()
            if uhel >= 1.5 - 1e-6:
                hlaseni()
        else:
            posun_vor(vec(0, 0.02 * sin(5 * t) - 0.02 * sin(5 * (t - dt)), 0))
            if t >= 2:
                hlaseni()
