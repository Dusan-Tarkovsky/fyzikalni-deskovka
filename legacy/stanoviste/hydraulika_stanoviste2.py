Web VPython 3.2
# Trosečníci mechaniky – Stanoviště 2: Hydraulický zvedák
# Vysílačka je zaklíněná pod plechem z trupu letadla. Pod plechem je velký píst (S2),
# tým zatlačí malý píst (S1) jedním dlouhým plynulým stiskem. Pascalův zákon: F1/S1 = F2/S2.
# Podmínka 1 (síla):  F1 = F2 * S1 / S2 <= max_sila
# Podmínka 2 (zdvih): velký píst vystoupí o s1 * S1 / S2 >= potrebny_zdvih
#   (s1 = o kolik tým malý píst nejvýš zatlačí – doraz)

# ===== KONFIGURACE SKUPIN =====
VARIANTY = [
    {'nazev': 'Skupina 1', 'm_zatez': 1200, 'g': 10, 'max_sila': 600, 's1': 1.25, 'potrebny_zdvih': 0.05},
    {'nazev': 'Skupina 2', 'm_zatez': 1500, 'g': 10, 'max_sila': 700, 's1': 1.20, 'potrebny_zdvih': 0.05},
    {'nazev': 'Skupina 3', 'm_zatez': 1000, 'g': 10, 'max_sila': 450, 's1': 1.35, 'potrebny_zdvih': 0.05},
    {'nazev': 'Skupina 4', 'm_zatez': 1800, 'g': 10, 'max_sila': 800, 's1': 1.50, 'potrebny_zdvih': 0.05}
]
S1_MIN = 2
S1_MAX = 20
S2_MIN = 50
S2_MAX = 500
CAS_LIMIT = 10 * 60
R_MIN = 5      # graf: poměr S2/S1 od
R_MAX = 50     # do

# ===== ZÁPIS DO SEŠITU =====
TEORIE = (
    "<div style='display:block; box-sizing:border-box; width:760px; white-space:normal; background:#fffdf3; border-left:5px solid #c0392b; padding:12px 18px; font-family:Georgia, serif; line-height:1.5'>" +
    "<h3 style='margin:0 0 6px 0; color:#c0392b'>Zápis do sešitu: Hydraulické zařízení</h3>" +
    "<b>1. Tlak</b><br>" +
    "Tlak vyjadřuje, jak velká síla působí na jednotku plochy.<br>" +
    "<span style='font-size:1.15em'><b><i>p</i> = <i>F</i> : <i>S</i></b></span> &nbsp; (jednotka pascal: 1 Pa = 1 N/m<sup>2</sup>)<br>" +
    "Čím menší plocha, tím větší tlak při stejné síle (jehla, nůž).<br><br>" +
    "<b>2. Pascalův zákon</b><br>" +
    "<i>Tlak vyvolaný vnější silou na kapalinu v uzavřené nádobě je ve všech místech kapaliny stejný.</i><br>" +
    "Kapalina je téměř nestlačitelná – tlak „přenese“ do všech míst.<br><br>" +
    "<b>3. Hydraulický lis (zvedák, brzdy)</b><br>" +
    "Dva válce s písty propojené kapalinou: <b>malý píst</b> (plocha <i>S</i><sub>1</sub>, síla <i>F</i><sub>1</sub>) a <b>velký píst</b> (plocha <i>S</i><sub>2</sub>, síla <i>F</i><sub>2</sub>).<br>" +
    "Tlak pod oběma písty je stejný:<br>" +
    "<span style='font-size:1.2em'><b><i>F</i><sub>1</sub> : <i>S</i><sub>1</sub> = <i>F</i><sub>2</sub> : <i>S</i><sub>2</sub></b></span><br>" +
    "Potřebná síla na malém pístu: <span style='font-size:1.2em'><b><i>F</i><sub>1</sub> = <i>F</i><sub>2</sub> · <i>S</i><sub>1</sub> : <i>S</i><sub>2</sub></b></span><br>" +
    "→ Kolikrát je velký píst větší než malý, <b>tolikrát menší</b> sílu potřebujeme.<br>" +
    "Plochy stačí dosadit ve stejných jednotkách (např. obě v cm<sup>2</sup>) – záleží jen na jejich poměru.<br><br>" +
    "<b>4. Tíhová síla</b><br>" +
    "<span style='font-size:1.15em'><b><i>F</i><sub>g</sub> = <i>m</i> · <i>g</i></b></span> &nbsp; <i>g</i> = 10 N/kg<br><br>" +
    "<b>5. Zlaté pravidlo mechaniky</b><br>" +
    "<i>Co ušetříme na síle, ztratíme na dráze.</i><br>" +
    "Kapalina, kterou vytlačí malý píst, se přelije pod velký píst (objem <i>V</i> = <i>S</i> · <i>h</i> je stejný):<br>" +
    "<span style='font-size:1.15em'><b><i>S</i><sub>1</sub> · <i>h</i><sub>1</sub> = <i>S</i><sub>2</sub> · <i>h</i><sub>2</sub></b></span> &nbsp; → &nbsp; <b><i>h</i><sub>2</sub> = <i>h</i><sub>1</sub> · <i>S</i><sub>1</sub> : <i>S</i><sub>2</sub></b><br>" +
    "Malý píst musíme zatlačit o velký kus, aby se velký píst zvedl jen o malý kousek.<br>" +
    "Velký poměr ploch = malá síla, ale malý zdvih. Musíme najít <b>rozumný kompromis</b>.<br><br>" +
    "<b>6. Řešený příklad</b><br>" +
    "Auto 900 kg, <i>S</i><sub>1</sub> = 5 cm<sup>2</sup>, <i>S</i><sub>2</sub> = 150 cm<sup>2</sup>, malý píst zatlačíme o <i>h</i><sub>1</sub> = 1,5 m.<br>" +
    "<i>F</i><sub>2</sub> = 900 · 10 = 9 000 N<br>" +
    "<i>F</i><sub>1</sub> = 9 000 · 5 : 150 = <b>300 N</b><br>" +
    "<i>h</i><sub>2</sub> = 1,5 · 5 : 150 = 0,05 m = <b>5 cm</b> → auto se zvedne o 5 cm.<br>" +
    "<i>Skutečný zvedák má krátký malý válec a pumpuje se: každé pumpnutí dotlačí kousek kapaliny. Dlouhý stisk je totéž, jako kdybychom sečetli všechna pumpnutí.</i><br><br>" +
    "<b>7. Kde se hydraulika používá</b><br>" +
    "Hydraulický zvedák v autoservisu, brzdy auta, bagr, lis, zvedací plošina, kadeřnické křeslo." +
    "</div>")

GRAF_TEXT = (
    "<div style='display:block; box-sizing:border-box; width:760px; white-space:normal; background:#eef6ff; border-left:5px solid #1f5fbf; padding:10px 16px; line-height:1.5'>" +
    "<b>Jak číst graf</b><br>" +
    "• <span style='color:#1f3fff'><b>Modrá křivka</b></span> – jakou sílu musíte vyvinout na malý píst při daném poměru ploch <i>S</i><sub>2</sub> : <i>S</i><sub>1</sub>.<br>" +
    "• <span style='color:#008800'><b>Zelená čára</b></span> – největší síla vašeho týmu. Vlevo od průsečíku je síla příliš velká.<br>" +
    "• <span style='color:#8e44ad'><b>Fialová čára</b></span> – největší poměr, při kterém plech ještě zvednete o potřebný kus, když malý píst zatlačíte až na doraz. Vpravo od ní je zdvih příliš malý.<br>" +
    "• <span style='color:#e07000'><b>Oranžový bod</b></span> – vaše nastavení.<br><br>" +
    "Potřebná síla a poměr ploch jsou <b>nepřímo úměrné</b>: když poměr <i>S</i><sub>2</sub> : <i>S</i><sub>1</sub> zvětšíme 2×, potřebná síla se 2× zmenší. " +
    "Tým uspěje, když je bod <b>pod zelenou čarou</b> a zároveň <b>vlevo od fialové</b>." +
    "</div>")

# ===== STAV =====
cfg = VARIANTY[0]
m_zatez = cfg['m_zatez']
S1 = 10
S2 = 100
mode = 'idle'
vysledek = ''
t = 0
stisk = 0          # jaká část dorazu se při stisku využije (0..1)
zdvih_cil = 0      # konečný zdvih plechu
zdvih = 0
pokusy = 0
log_text = ''
cas_start = clock()

def f0(x):
    return "{:.0f}".format(x)

def f1(x):
    return ",".join("{:.1f}".format(x).split("."))

def f2(x):
    return ",".join("{:.2f}".format(x).split("."))

# ===== VÝPOČTY =====
def F2():
    return m_zatez * cfg['g']

def pomer():
    return S2 / S1

def potrebna_sila():
    return F2() * S1 / S2

def zdvih_max():
    # zdvih plechu, když se malý píst zatlačí až na doraz
    return cfg['s1'] * S1 / S2

def pomer_max():
    return cfg['s1'] / cfg['potrebny_zdvih']

def rv(S):
    # vizuální poloměr pístu (2× zvětšeno, aby byly malé písty vidět)
    return 2 * sqrt(S / pi) / 100

# ===== SCÉNA =====
scene.width = 960
scene.height = 480
scene.background = vec(0.62, 0.82, 0.98)
scene.center = vec(0.1, 0.35, 0)
scene.forward = vec(0, -0.15, -1)
scene.range = 2.2
scene.caption = ""
distant_light(direction=vec(0.3, 1, 0.6), color=color.gray(0.5))

box(pos=vec(0, -0.1, 0), size=vec(20, 0.2, 12), color=vec(1, 0.92, 0.7), shininess=0)
box(pos=vec(0, -0.15, -9), size=vec(40, 0.2, 8), color=vec(0.1, 0.5, 0.75))
for i in range(60):
    sh = 0.45 + 0.3 * random()
    px = -5 + 10 * random()
    pz = -3 + 6 * random()
    if abs(pz) < 0.9 and px > -2.3 and px < 2.6:
        pz = pz + 1.8
    sphere(pos=vec(px, 0, pz), radius=0.02 + 0.04 * random(), color=vec(sh, sh * 0.97, sh * 0.92))

# trup letadla v pozadí
cylinder(pos=vec(-4, 0.6, -3.2), axis=vec(8, 0, 0), radius=1.1, color=vec(0.88, 0.89, 0.9))
cone(pos=vec(4, 0.6, -3.2), axis=vec(1.6, 0.1, 0), radius=1.1, color=vec(0.85, 0.86, 0.88))
for k in range(9):
    box(pos=vec(-3.4 + 0.8 * k, 1.05, -2.15), size=vec(0.28, 0.25, 0.05), color=vec(0.15, 0.2, 0.3))
box(pos=vec(-4.5, 0.6, -3.2), size=vec(0.3, 2.0, 2.0), color=vec(0.3, 0.3, 0.3))   # utržený konec
box(pos=vec(-1.5, 0.2, -1.6), size=vec(3.0, 0.08, 0.7), color=vec(0.7, 0.72, 0.75))  # kus křídla
box(pos=vec(3.0, 0.1, 1.2), size=vec(0.8, 0.2, 0.5), color=vec(0.55, 0.57, 0.6))

# --- vysílačka (zaklíněná pod plechem) ---
RADIO_X = 1.6
rp = []
rp.append(box(pos=vec(0, 0.1, 0), size=vec(0.42, 0.2, 0.3), color=vec(0.2, 0.32, 0.18)))
rp.append(box(pos=vec(0, 0.12, 0.155), size=vec(0.3, 0.12, 0.01), color=vec(0.1, 0.1, 0.1)))
rp.append(cylinder(pos=vec(-0.1, 0.12, 0.16), axis=vec(0, 0, 0.02), radius=0.03, color=color.gray(0.7)))
rp.append(cylinder(pos=vec(0.08, 0.12, 0.16), axis=vec(0, 0, 0.02), radius=0.025, color=color.gray(0.7)))
rp.append(box(pos=vec(0.0, 0.17, 0.161), size=vec(0.1, 0.03, 0.005), color=vec(0.3, 1, 0.3)))
radio = compound(rp)
radio.pos = vec(RADIO_X, 0.1, 0)
RADIO0 = vec(radio.pos)

# --- velký válec pod plechem ---
X2 = 0.6
Y_TOP = 0.22          # horní plocha pístu = spodní plocha plechu
valec2 = cylinder(pos=vec(X2, 0, 0), axis=vec(0, 0.16, 0), radius=0.2, color=color.gray(0.6), opacity=0.35)
kap2 = cylinder(pos=vec(X2, 0.01, 0), axis=vec(0, 0.14, 0), radius=0.19, color=vec(0.2, 0.45, 0.95), opacity=0.7)
pist2 = cylinder(pos=vec(X2, 0.15, 0), axis=vec(0, 0.07, 0), radius=0.19, color=vec(0.75, 0.75, 0.78))

# --- plech z trupu (zátěž) ---
pp = []
pp.append(box(pos=vec(1.1, 0, 0), size=vec(2.4, 0.08, 1.1), color=vec(0.72, 0.74, 0.77)))
for k in range(8):
    pp.append(sphere(pos=vec(0.0 + 0.3 * k, 0.045, 0.5), radius=0.015, color=color.gray(0.4)))
    pp.append(sphere(pos=vec(0.0 + 0.3 * k, 0.045, -0.5), radius=0.015, color=color.gray(0.4)))
pp.append(box(pos=vec(1.1, 0.045, 0), size=vec(0.6, 0.005, 0.3), color=vec(0.8, 0.1, 0.1)))
plech = compound(pp)
plech.pos = vec(1.1, Y_TOP + 0.04, 0)
PLECH0 = vec(plech.pos)

# --- malý válec (tým ho zatlačí jedním dlouhým stiskem) ---
X1 = -1.6
Y1_TOP = 0.95
TRAVEL = 0.75      # vizuální posun malého pístu při zatlačení až na doraz
valec1 = cylinder(pos=vec(X1, 0, 0), axis=vec(0, 0.97, 0), radius=0.06, color=color.gray(0.6), opacity=0.35)
kap1 = cylinder(pos=vec(X1, 0.01, 0), axis=vec(0, Y1_TOP - 0.01, 0), radius=0.055, color=vec(0.2, 0.45, 0.95), opacity=0.7)
pist1 = cylinder(pos=vec(X1, Y1_TOP, 0), axis=vec(0, 0.04, 0), radius=0.055, color=vec(0.75, 0.75, 0.78))
tyc1 = cylinder(pos=vec(X1, Y1_TOP + 0.04, 0), axis=vec(0, 0.3, 0), radius=0.015, color=color.gray(0.3))
rukojet = cylinder(pos=vec(X1, Y1_TOP + 0.34, -0.2), axis=vec(0, 0, 0.4), radius=0.025, color=vec(0.8, 0.1, 0.1))
sipka = arrow(pos=vec(X1, Y1_TOP + 0.95, 0), axis=vec(0, -0.5, 0), shaftwidth=0.06, color=vec(1, 0.5, 0))
# potrubí
cylinder(pos=vec(X1, 0.04, 0), axis=vec(X2 - X1, 0, 0), radius=0.035, color=color.gray(0.45))
cylinder(pos=vec(X1, 0.04, 0), axis=vec(X2 - X1, 0, 0), radius=0.02, color=vec(0.2, 0.45, 0.95))
label(pos=vec(X1, -0.02, 0.45), text="malý píst <i>S</i><sub>1</sub>", box=False, opacity=0, line=False, height=13, color=color.gray(0.15))
label(pos=vec(X2, -0.02, 0.75), text="velký píst <i>S</i><sub>2</sub>", box=False, opacity=0, line=False, height=13, color=color.gray(0.15))

def update_geometry(dy1, lift):
    r1 = rv(S1)
    r2 = rv(S2)
    valec1.radius = r1 + 0.008
    kap1.radius = r1
    pist1.radius = r1
    pist1.pos = vec(X1, Y1_TOP - dy1, 0)
    kap1.axis = vec(0, Y1_TOP - dy1 - 0.01, 0)
    tyc1.pos = vec(X1, Y1_TOP - dy1 + 0.04, 0)
    rukojet.pos = vec(X1, Y1_TOP - dy1 + 0.34, -0.2)
    sipka.pos = vec(X1, Y1_TOP - dy1 + 0.95, 0)
    valec2.radius = r2 + 0.01
    kap2.radius = r2
    pist2.radius = r2
    pist2.pos = vec(X2, 0.15 + lift, 0)
    kap2.axis = vec(0, 0.14 + lift, 0)
    plech.pos = PLECH0 + vec(0, lift, 0)

# ===== TEXTY =====
def update_info():
    s = "<b>" + cfg['nazev'] + " – zadání</b><br>"
    s += "Hmotnost plechu a trosek na vysílačce: <b>" + f0(m_zatez) + " kg</b>, <i>g</i> = " + f0(cfg['g']) + " N/kg<br>"
    s += "Největší síla, kterou tým zvládne na malém pístu: <b>" + f0(cfg['max_sila']) + " N</b><br>"
    s += "Jedním dlouhým stiskem zatlačíte malý píst nejvýš o <b>" + f2(cfg['s1']) + " m</b><br>"
    s += "Aby šla vysílačka vytáhnout, musí se plech zvednout aspoň o <b>" + f0(cfg['potrebny_zdvih'] * 100) + " cm</b>"
    wt_info.text = s
    w_m.text = "Hmotnost zátěže: <b>" + f0(m_zatez) + " kg</b>"
    wt_s1.text = " <i>S</i><sub>1</sub> = " + f0(S1) + " cm²"
    wt_s2.text = " <i>S</i><sub>2</sub> = " + f0(S2) + " cm²"
    GRAF[0] = True

def stav(msg, barva):
    wt_stav.text = "<span style='color:" + barva + ";font-weight:bold'>" + msg + "</span>"

def zapis_pokus(vysl):
    global pokusy, log_text
    pokusy += 1
    log_text = "Pokus " + str(pokusy) + ": <i>S</i><sub>1</sub> = " + f0(S1) + " cm², <i>S</i><sub>2</sub> = " + f0(S2) + " cm² – " + vysl + "<br>" + log_text
    wt_log.text = log_text

def cas_zbyva():
    return CAS_LIMIT - (clock() - cas_start)

GRAF = [True]

# ===== GRAF (odemkne se až po úspěchu) =====
gr = None
krivka = None
tym = None
hranice = None
bod = None
odemceno = False

def update_graph():
    if not odemceno or krivka is None:
        return
    Fz = F2() / 1000
    pts = []
    r = R_MIN
    while r <= R_MAX:
        pts.append([r, Fz / r])
        r += 0.5
    krivka.data = pts
    Fm = cfg['max_sila'] / 1000
    tym.data = [[0, Fm], [R_MAX, Fm]]
    rm = pomer_max()
    hranice.data = [[rm, 0], [rm, Fz / R_MIN]]
    bod.data = [[pomer(), Fz / pomer()]]

def vykresli_graf(b):
    global gr, krivka, tym, hranice, bod, odemceno
    if gr is None:
        gr = graph(title="<b>Čím větší je velký píst oproti malému, tím menší sílu potřebujete</b>",
                   xtitle="poměr ploch <i>S</i><sub>2</sub> : <i>S</i><sub>1</sub>  (kolikrát je velký píst větší)",
                   ytitle="potřebná síla &nbsp; <i>F</i><sub>1</sub>/kN   (1 kN = 1 000 N)",
                   width=760, height=380, xmin=0, xmax=R_MAX)
        krivka = gcurve(color=color.blue, width=3, label="síla potřebná na malém pístu")
        tym = gcurve(color=vec(0, 0.6, 0), width=2, label="největší síla vašeho týmu")
        hranice = gcurve(color=vec(0.56, 0.27, 0.68), width=2, label="hranice zdvihu (dál už píst nezatlačíte)")
        bod = gdots(color=vec(1, 0.5, 0), radius=7, label="vaše nastavení")
        wt_graf.text = GRAF_TEXT
        btn_zapis.disabled = False
    odemceno = True
    GRAF[0] = True

def ukaz_zapis(b):
    if wt_teorie.text == "":
        wt_teorie.text = TEORIE
        b.text = "Skrýt zápis"
    else:
        wt_teorie.text = ""
        b.text = "Zápis"

# ===== OVLÁDÁNÍ =====
def zvol_skupinu(m):
    global cfg, m_zatez, pokusy, log_text, cas_start, odemceno
    cfg = VARIANTY[m.index]
    m_zatez = cfg['m_zatez']
    pokusy = 0
    log_text = ''
    wt_log.text = ''
    odemceno = False
    btn_graf.disabled = True
    if krivka is not None:
        krivka.data = []
        tym.data = []
        hranice.data = []
        bod.data = []
    cas_start = clock()
    reset()

def zmena_s1(s):
    global S1
    if mode != 'idle':
        sl_s1.value = S1
        return
    S1 = s.value
    update_geometry(0, 0)
    update_info()

def zmena_s2(s):
    global S2
    if mode != 'idle':
        sl_s2.value = S2
        return
    S2 = s.value
    update_geometry(0, 0)
    update_info()

def zmacknout(b):
    global mode, t, stisk, zdvih_cil, vysledek
    if mode != 'idle':
        return
    if cas_zbyva() <= 0:
        stav("Čas vypršel!", "#b00000")
        return
    t = 0
    if potrebna_sila() > cfg['max_sila'] + 1e-9:
        mode = 'shake'
        stav("Tým se opírá do pístu ze všech sil… píst se ani nehne. Potřebná síla je " + f0(potrebna_sila()) + " N – na to nestačíte!", "#b00000")
        zapis_pokus("síla nestačí")
        return
    zm = zdvih_max()
    if zm >= cfg['potrebny_zdvih'] - 1e-9:
        # tlačí se jen tak daleko, aby plech vyjel o potřebný kus
        stisk = min(1, cfg['potrebny_zdvih'] / zm)
        zdvih_cil = cfg['potrebny_zdvih']
        vysledek = 'ok'
    else:
        stisk = 1
        zdvih_cil = zm
        vysledek = 'zdvih'
    mode = 'press'
    stav("Tlačíme…", "#005a9e")

def reset(b=None):
    global mode, t, zdvih
    mode = 'idle'
    t = 0
    zdvih = 0
    radio.pos = vec(RADIO0)
    sl_s1.value = S1
    sl_s2.value = S2
    update_geometry(0, 0)
    update_info()
    stav("Nastavte plochy obou pístů a stiskněte Zmáčknout – tým zatlačí malý píst jedním dlouhým stiskem.", "#333333")

# ===== UI POD SCÉNOU =====
scene.append_to_caption("\n")
wt_cas = wtext(text="")
scene.append_to_caption("\n\n")
menu(choices=['Skupina 1', 'Skupina 2', 'Skupina 3', 'Skupina 4'], bind=zvol_skupinu)
scene.append_to_caption(" &nbsp; ")
w_m = wtext(text="")
scene.append_to_caption("\n\nPlocha malého pístu (tlačí tým): ")
sl_s1 = slider(min=S1_MIN, max=S1_MAX, value=S1, step=1, length=380, bind=zmena_s1)
wt_s1 = wtext(text="")
scene.append_to_caption("\n\nPlocha velkého pístu (pod plechem): ")
sl_s2 = slider(min=S2_MIN, max=S2_MAX, value=S2, step=10, length=380, bind=zmena_s2)
wt_s2 = wtext(text="")
scene.append_to_caption("\n\n")
button(text="Zmáčknout", bind=zmacknout)
scene.append_to_caption(" ")
button(text="Reset", bind=reset)
scene.append_to_caption(" ")
btn_graf = button(text="Vykreslit graf", bind=vykresli_graf, disabled=True)
scene.append_to_caption("\n\n")
wt_stav = wtext(text="")
scene.append_to_caption("\n\n")
wt_info = wtext(text="")
scene.append_to_caption("\n\n<b>Záznam pokusů:</b><br>")
wt_log = wtext(text="")

# ===== GRAF A ZÁPIS (pod grafem) =====
wt_graf = wtext(pos=print_anchor, text="")
wtext(pos=print_anchor, text="<br>")
btn_zapis = button(pos=print_anchor, text="Zápis", bind=ukaz_zapis, disabled=True)
wtext(pos=print_anchor, text="<br><br>")
wt_teorie = wtext(pos=print_anchor, text="")

reset()

# ===== ANIMACE =====
dt = 1 / 60
PRESS = 5.0        # doba stisku až na doraz [s]
posledni_cas = -1
while True:
    rate(60)
    if GRAF[0]:
        GRAF[0] = False
        update_graph()
    zb = cas_zbyva()
    sec = int(max(0, zb))
    if sec != posledni_cas:
        posledni_cas = sec
        mm = int(sec / 60)
        ss = sec % 60
        tx = "Zbývající čas: <b>" + str(mm) + ":" + ("0" if ss < 10 else "") + str(ss) + "</b>"
        if sec == 0:
            tx = "<span style='color:#b00000'><b>Čas vypršel!</b></span>"
        wt_cas.text = tx
    if mode == 'press':
        # jeden dlouhý plynulý stisk: píst jede rovnoměrně dolů, plech úměrně nahoru
        t += dt
        s = min(1, t / (stisk * PRESS))
        k = stisk * s
        zdvih = zdvih_cil * s
        update_geometry(k * TRAVEL, zdvih)
        pct = int(round(100 * k))
        bar = ("<span style='display:inline-block;width:90px;height:10px;border:1px solid #005a9e;vertical-align:middle'>" +
               "<span style='display:block;height:100%;width:" + str(pct) + "%;background:#005a9e'></span></span>")
        stav("Tlačíme… " + bar + " " + str(pct) + " %, píst zatlačen o " + f2(k * cfg['s1']) + " m, plech je nahoře o " + f1(zdvih * 100) + " cm", "#005a9e")
        if s >= 1:
            t = 0
            if vysledek == 'ok':
                mode = 'slide'
            else:
                mode = 'wiggle'
    elif mode == 'slide':
        t += dt
        s = min(1, t / 1.5)
        radio.pos = RADIO0 + vec(0, 0, 1.3 * s * s * (3 - 2 * s))
        if s >= 1:
            mode = 'done'
            stav("ÚSPĚCH! Stačilo zatlačit malý píst o " + f2(stisk * cfg['s1']) + " m a plech je nahoře o " + f1(zdvih * 100) + " cm – vysílačka je venku! Teď si můžete vykreslit graf.", "#007a00")
            zapis_pokus("ÚSPĚCH (píst zatlačen o " + f2(stisk * cfg['s1']) + " m, síla " + f0(potrebna_sila()) + " N)")
            btn_graf.disabled = False
    elif mode == 'wiggle':
        t += dt
        radio.pos = RADIO0 + vec(0, 0, 0.04 * abs(sin(12 * t)))
        if t >= 1.2:
            radio.pos = vec(RADIO0)
            mode = 'done'
            stav("Malý píst je zatlačený až na doraz, ale plech je nahoře jen o " + f1(zdvih * 100) + " cm. Vysílačka nejde vytáhnout. Potřebujete větší zdvih!", "#b06000")
            zapis_pokus("malý zdvih (" + f1(zdvih * 100) + " cm)")
    elif mode == 'shake':
        t += dt
        update_geometry(0.01 * abs(sin(30 * t)) * max(0, 1 - t / 1.5), 0)
        if t >= 1.5:
            update_geometry(0, 0)
            mode = 'idle'
