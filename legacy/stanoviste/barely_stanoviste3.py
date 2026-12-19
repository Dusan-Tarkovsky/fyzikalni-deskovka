Web VPython 3.2
# Trosečníci mechaniky – Stanoviště 3: Doprava vody na vyvýšeninu – nakloněná rovina
# Příliv se zvedá, barel s pitnou vodou je potřeba dostat na skálu do výšky h.
# Žáci volí délku rampy l z plechů křídla letadla.
# Podmínka 1 – síla:  F = Fg · h : l musí být nejvýše F_max (síla týmu)
# Podmínka 2 – místo: rampa smí být nejvýše L_max dlouhá, jinak její konec skončí v příboji

# ===== KONFIGURACE SKUPIN =====
VARIANTY = [
    {'nazev': 'Skupina 1', 'm': 120, 'h': 1.5, 'fmax': 400, 'lmax': 6.0},
    {'nazev': 'Skupina 2', 'm': 150, 'h': 1.2, 'fmax': 300, 'lmax': 7.0},
    {'nazev': 'Skupina 3', 'm': 100, 'h': 2.0, 'fmax': 350, 'lmax': 7.0},
    {'nazev': 'Skupina 4', 'm': 180, 'h': 1.0, 'fmax': 350, 'lmax': 6.0}
]
G = 10
L_MIN = 2.0
L_MAX_SL = 9.0
CAS_LIMIT = 10 * 60
R = 0.3            # poloměr barelu
SK = 0.0012        # měřítko šipek sil [m na 1 N]

# ===== ZÁPIS DO SEŠITU =====
TEORIE = (
    "<div style='display:block; box-sizing:border-box; width:760px; white-space:normal; background:#fffdf3; border-left:5px solid #c0392b; padding:12px 18px; font-family:Georgia, serif; line-height:1.5'>" +
    "<h3 style='margin:0 0 6px 0; color:#c0392b'>Zápis do sešitu: Nakloněná rovina</h3>" +
    "<b>1. Co je nakloněná rovina</b><br>" +
    "Nakloněná rovina je rovná plocha skloněná vůči vodorovné rovině – rampa, cesta do kopce, schody, klín, šroub.<br>" +
    "<i>l</i> … délka nakloněné roviny &nbsp; <i>h</i> … výška, do které těleso dostaneme<br><br>" +
    "<b>2. Síla potřebná k tlačení tělesa nahoru</b><br>" +
    "Zvednout těleso svisle nahoru vyžaduje sílu stejně velkou jako tíhová síla <i>F</i><sub>g</sub> = <i>m</i> · <i>g</i>. Po nakloněné rovině stačí síla menší:<br>" +
    "<span style='font-size:1.2em'><b><i>F</i> = <i>F</i><sub>g</sub> · <i>h</i> : <i>l</i></b></span><br>" +
    "→ Čím <b>delší</b> rampa do stejné výšky, tím <b>menší</b> síla stačí.<br>" +
    "→ Síla a délka rampy jsou <b>nepřímo úměrné</b>: když <i>l</i> zvětšíme 2×, potřebná síla se 2× zmenší.<br><br>" +
    "<b>3. Zlaté pravidlo mechaniky</b><br>" +
    "Co ušetříme na síle, musíme přidat na dráze: <b><i>F</i> · <i>l</i> = <i>F</i><sub>g</sub> · <i>h</i></b>.<br>" +
    "Po dlouhé rampě tlačíme menší silou, ale musíme ujít delší cestu.<br><br>" +
    "<b>4. Kde se nakloněná rovina používá</b><br>" +
    "Nájezdové rampy pro vozíky a auta, serpentiny na horských silnicích, schody, klín, sekera, šroub – závit šroubu je nakloněná rovina navinutá kolem válce.<br><br>" +
    "<b>5. Řešený příklad</b><br>" +
    "Barel 100 kg → <i>F</i><sub>g</sub> = <i>m</i> · <i>g</i> = 100 · 10 = 1000 N. Musíme ho dostat do výšky <i>h</i> = 1 m. Tým zvládne tlačit silou 250 N.<br>" +
    "Potřebujeme: <i>F</i><sub>g</sub> · <i>h</i> : <i>l</i> ≤ 250 → <i>l</i> ≥ 1000 · 1 : 250 = <b>4 m</b>.<br>" +
    "Na rampě dlouhé 5 m je potřeba síla <i>F</i> = 1000 · 1 : 5 = <b>200 N</b> – to tým zvládne." +
    "</div>")

GRAF_TEXT = (
    "<div style='display:block; box-sizing:border-box; width:760px; white-space:normal; background:#eef6ff; border-left:5px solid #1f5fbf; padding:10px 16px; line-height:1.5'>" +
    "<b>Jak číst graf</b><br>" +
    "• <span style='color:#1f3fff'><b>Modrá křivka</b></span> – jakou silou musíte barel tlačit při dané délce rampy <i>l</i>.<br>" +
    "• <span style='color:#008800'><b>Zelená čára</b></span> – největší síla vašeho týmu. Nad ní barel neutlačíte.<br>" +
    "• <span style='color:#8e44ad'><b>Fialová čára</b></span> – nejdelší rampa, která se vejde na pláž. Vpravo od ní by konec rampy byl v moři.<br>" +
    "• <span style='color:#e07000'><b>Oranžový bod</b></span> – vaše rampa.<br><br>" +
    "Potřebná síla a délka rampy jsou <b>nepřímo úměrné</b>: když rampu prodloužíme 2×, síla se 2× zmenší – křivka je hyperbola. " +
    "Barel dostanete nahoru, když je bod <b>pod zelenou čarou</b> a zároveň <b>vlevo od fialové</b>." +
    "</div>")

# ===== STAV =====
cfg = VARIANTY[0]
L = 3.0
mode = 'idle'
vysledek = ''
t = 0
s_bar = -0.6
pokusy = 0
log_text = ''
cas_start = clock()

def f0(x):
    return "{:.0f}".format(x)

def f2(x):
    return ",".join("{:.2f}".format(x).split("."))

# ===== VÝPOČTY =====
def tiha():
    return cfg['m'] * G

def potrebna_sila():
    return tiha() * cfg['h'] / L

def ramp_c():
    v = L * L - cfg['h'] * cfg['h']
    if v < 0:
        v = 0
    return sqrt(v)

def x_more():
    # okraj moře – rampa delší než lmax by do něj zasahovala
    v = cfg['lmax'] * cfg['lmax'] - cfg['h'] * cfg['h']
    return -sqrt(v)

def pata():
    return vec(-ramp_c(), 0, 0)

def bod_na(s, off):
    # bod na trase barelu: s < 0 písek, 0..L rampa, s > L skála; off = výška nad povrchem
    h = cfg['h']
    if s < 0:
        return pata() + vec(s, off, 0)
    if s > L:
        return vec(s - L, h + off, 0)
    c = ramp_c()
    u = vec(c, h, 0) / L
    n = vec(-h, c, 0) / L
    return pata() + s * u + off * n

# ===== SCÉNA =====
scene.width = 960
scene.height = 480
scene.background = vec(0.62, 0.82, 0.98)
scene.center = vec(-2.6, 1.1, 0)
scene.forward = vec(0.06, -0.22, -1)
scene.range = 4.4
scene.caption = ""
distant_light(direction=vec(0.3, 1, 0.6), color=color.gray(0.5))

box(pos=vec(-3, -0.1, 0), size=vec(30, 0.2, 14), color=vec(1, 0.92, 0.7), shininess=0)
more = box(pos=vec(-15, -0.02, 0), size=vec(20, 0.1, 14), color=vec(0.1, 0.5, 0.75), opacity=0.92)
for i in range(40):
    sh = 0.45 + 0.3 * random()
    px = -5 + 10 * random()
    pz = -4 + 7 * random()
    if abs(pz) < 1.0:
        pz = pz + 2.5
    sphere(pos=vec(px, 0, pz), radius=0.02 + 0.04 * random(), color=vec(sh, sh * 0.97, sh * 0.92))

def palma(x, z, vyska):
    cylinder(pos=vec(x, 0, z), axis=vec(0.25, vyska, 0), radius=0.12, color=vec(0.55, 0.4, 0.25))
    vrch = vec(x + 0.25, vyska, z)
    for k in range(7):
        a = 2 * pi * k / 7
        box(pos=vrch + vec(0.6 * cos(a), -0.15, 0.6 * sin(a)), size=vec(1.3, 0.04, 0.3),
            axis=vec(cos(a), -0.25, sin(a)), color=vec(0.15, 0.55, 0.2))
palma(3.2, -3.0, 4.2)
palma(1.0, -4.5, 3.6)
palma(-2.5, -4.2, 3.9)

# skála – bezpečné místo
skala = box(pos=vec(2.5, 0.75, 0), size=vec(5, 1.5, 3.2), color=vec(0.52, 0.47, 0.42))
travnik = box(pos=vec(2.5, 1.52, 0), size=vec(5, 0.04, 3.2), color=vec(0.35, 0.6, 0.25))
label(pos=vec(2.6, 2.6, 0), text='bezpečné místo nad přílivem', box=False, height=13, color=color.black)

# rampa z plechů křídla
rampa = box(pos=vec(-1, 0.75, 0), size=vec(3, 0.06, 1.5), color=vec(0.72, 0.74, 0.78), shininess=0.6)

# barel a dva trosečníci
barel = cylinder(pos=vec(0, 0, -0.45), axis=vec(0, 0, 0.9), radius=R, color=vec(0.15, 0.35, 0.75))
obruc1 = cylinder(pos=vec(0, 0, -0.25), axis=vec(0, 0, 0.05), radius=R + 0.015, color=vec(0.3, 0.3, 0.3))
obruc2 = cylinder(pos=vec(0, 0, 0.2), axis=vec(0, 0, 0.05), radius=R + 0.015, color=vec(0.3, 0.3, 0.3))
lide = []
for i in range(2):
    telo = cylinder(pos=vec(0, 0, 0), axis=vec(0, 0.9, 0), radius=0.15, color=vec(0.9, 0.35, 0.2))
    hlava = sphere(pos=vec(0, 1.05, 0), radius=0.13, color=vec(0.95, 0.8, 0.65))
    lide.append([telo, hlava])
lide[1][0].color = vec(0.2, 0.45, 0.85)

# další barely ohrožené přílivem – jen ozdoba
for i in range(2):
    cylinder(pos=vec(-0.6 - 0.7 * i, 0, -1.9), axis=vec(0, 0.85, 0), radius=0.28, color=vec(0.15, 0.35, 0.75))

# šipky sil
sip_g = arrow(pos=vec(0, 0, 0), axis=vec(0, -1, 0), shaftwidth=0.07, color=vec(0.85, 0.1, 0.1))
sip_f = arrow(pos=vec(0, 0, 0), axis=vec(1, 0, 0), shaftwidth=0.07, color=vec(0.1, 0.7, 0.1))
lab_g = label(pos=vec(0, 0, 0), text='F<sub>g</sub>', box=False, opacity=0, line=False, height=14, color=vec(0.7, 0, 0))
lab_f = label(pos=vec(0, 0, 0), text='F', box=False, opacity=0, line=False, height=14, color=vec(0, 0.5, 0))

def nastav_more(xe):
    more.size = vec(25 + xe, 0.1, 14)
    more.pos = vec((-25 + xe) / 2, -0.02, 0)

def update_geometry():
    h = cfg['h']
    skala.size = vec(5, h, 3.2)
    skala.pos = vec(2.5, h / 2, 0)
    travnik.pos = vec(2.5, h + 0.02, 0)
    c = ramp_c()
    rampa.axis = vec(c, h, 0)
    rampa.size = vec(L, 0.06, 1.5)
    rampa.pos = vec(-c / 2, h / 2, 0) + vec(-h, c, 0) / L * 0.03
    nastav_more(x_more())

def posun_barel(s, sila_vidim):
    stred = bod_na(s, R + 0.03)
    barel.pos = stred - vec(0, 0, 0.45)
    obruc1.pos = stred - vec(0, 0, 0.25)
    obruc2.pos = stred + vec(0, 0, 0.2)
    for i in range(2):
        z = -0.35
        if i == 1:
            z = 0.35
        p = bod_na(s - 0.75, 0) + vec(0, 0, z)
        lide[i][0].pos = p
        lide[i][1].pos = p + vec(0, 1.05, 0)
    fg = tiha() * SK
    sip_g.pos = stred + vec(0, R + fg, 0.6)
    sip_g.axis = vec(0, -fg, 0)
    lab_g.pos = stred + vec(0.25, R + fg * 0.6, 0.6)
    c = ramp_c()
    u = vec(c, cfg['h'], 0) / L
    if s > L:
        u = vec(1, 0, 0)
    fl = 0.55  # stálá délka: šipka ukazuje jen směr tlačení, potřebnou sílu neprozradí
    zac = stred - u * (R + 0.05 + fl)
    sip_f.pos = zac + vec(0, 0, 0.6)
    sip_f.axis = u * fl
    lab_f.pos = zac + vec(0, 0.35, 0.6)
    sip_f.visible = sila_vidim
    lab_f.visible = sila_vidim

# ===== TEXTY =====
def update_info():
    s = "<b>" + cfg['nazev'] + " – zadání</b><br>"
    s += "Hmotnost barelu s pitnou vodou: <b>" + str(cfg['m']) + " kg</b>, <i>g</i> = 10 N/kg<br>"
    s += "Výška skály, kam barel musí: <b><i>h</i> = " + f2(cfg['h']) + " m</b><br>"
    s += "Největší síla, kterou tým barel utlačí: <b>" + str(cfg['fmax']) + " N</b><br>"
    s += "Místo na pláži mezi skálou a mořem: rampa smí být dlouhá nejvýše <b>" + f2(cfg['lmax']) + " m</b> – delší by skončila v příboji."
    wt_info.text = s
    wt_l.text = " délka rampy <i>l</i> = <b>" + f2(L) + " m</b>"
    GRAF[0] = True

def stav(msg, barva):
    wt_stav.text = "<span style='color:" + barva + ";font-weight:bold'>" + msg + "</span>"

def zapis_pokus(vysl):
    global pokusy, log_text
    pokusy += 1
    log_text = "Pokus " + str(pokusy) + ": rampa <i>l</i> = " + f2(L) + " m, síla " + f0(potrebna_sila()) + " N – " + vysl + "<br>" + log_text
    wt_log.text = log_text

def cas_zbyva():
    return CAS_LIMIT - (clock() - cas_start)

GRAF = [True]

# ===== GRAF – odemkne se až po úspěchu =====
gr = None
krivka = None
prah = None
hranice = None
bod = None
odemceno = False

def update_graph():
    if odemceno == False or krivka is None:
        return
    pts = []
    x = cfg['h']
    while x <= L_MAX_SL + 1e-9:
        pts.append([x, tiha() * cfg['h'] / x])
        x += 0.1
    krivka.data = pts
    prah.data = [[0, cfg['fmax']], [L_MAX_SL, cfg['fmax']]]
    hranice.data = [[cfg['lmax'], 0], [cfg['lmax'], tiha()]]
    bod.data = [[L, potrebna_sila()]]

def vykresli_graf(b):
    global gr, krivka, prah, hranice, bod, odemceno
    if gr is None:
        gr = graph(title="<b>Čím delší rampa, tím menší síla stačí</b>",
                   xtitle="délka rampy &nbsp; <i>l</i>/m",
                   ytitle="potřebná síla &nbsp; <i>F</i>/N",
                   width=760, height=380, xmin=0, xmax=L_MAX_SL, ymin=0)
        krivka = gcurve(color=color.blue, width=3, label="potřebná síla <i>F</i> = <i>F</i><sub>g</sub> · <i>h</i> : <i>l</i>")
        prah = gcurve(color=vec(0, 0.6, 0), width=2, label="největší síla vašeho týmu")
        hranice = gcurve(color=vec(0.56, 0.27, 0.68), width=2, label="nejdelší rampa, která se vejde na pláž")
        bod = gdots(color=vec(1, 0.5, 0), radius=7, label="vaše rampa")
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
def zpet_na_start():
    global mode, s_bar
    mode = 'idle'
    s_bar = -0.6
    update_geometry()
    posun_barel(s_bar, True)

def zvol_skupinu(m):
    global cfg, pokusy, log_text, cas_start, odemceno
    cfg = VARIANTY[m.index]
    pokusy = 0
    log_text = ''
    wt_log.text = ''
    odemceno = False
    btn_graf.disabled = True
    wt_teorie.text = ""
    btn_zapis.text = "Zápis"
    if krivka is not None:
        krivka.data = []
        prah.data = []
        hranice.data = []
        bod.data = []
    cas_start = clock()
    reset()

def zmena_l(sl):
    global L
    if mode == 'push':
        sl_l.value = L
        return
    zpet_na_start()
    L = sl.value
    update_geometry()
    posun_barel(s_bar, True)
    update_info()

def tlacit(b):
    global mode, t, vysledek
    if mode == 'push':
        return
    zpet_na_start()
    if cas_zbyva() <= 0:
        stav("Čas vypršel!", "#b00000")
        return
    t = 0
    if L > cfg['lmax'] + 1e-9:
        vysledek = 'voda'
        stav("Pokládáte rampu…", "#005a9e")
    elif potrebna_sila() > cfg['fmax'] + 1e-9:
        vysledek = 'sila'
        stav("Tlačíme barel nahoru…", "#005a9e")
    else:
        vysledek = 'ok'
        stav("Tlačíme barel nahoru…", "#005a9e")
    mode = 'push'

def reset(b=None):
    global mode, t, s_bar
    mode = 'idle'
    t = 0
    s_bar = -0.6
    sl_l.value = L
    update_geometry()
    posun_barel(s_bar, True)
    update_info()
    stav("Nastavte délku rampy a zkuste barel dotlačit na skálu.", "#333333")

# ===== UI POD SCÉNOU =====
scene.append_to_caption("\n")
wt_cas = wtext(text="")
scene.append_to_caption("\n\n")
menu(choices=['Skupina 1', 'Skupina 2', 'Skupina 3', 'Skupina 4'], bind=zvol_skupinu)
scene.append_to_caption("\n\nDélka rampy z plechů křídla: ")
sl_l = slider(min=L_MIN, max=L_MAX_SL, value=L, step=0.25, length=380, bind=zmena_l)
wt_l = wtext(text="")
scene.append_to_caption("\n\n")
button(text="Tlačit barel", bind=tlacit)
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

# ===== GRAF A ZÁPIS – pod grafem =====
wt_graf = wtext(pos=print_anchor, text="")
wtext(pos=print_anchor, text="<br>")
btn_zapis = button(pos=print_anchor, text="Zápis", bind=ukaz_zapis, disabled=True)
wtext(pos=print_anchor, text="<br><br>")
wt_teorie = wtext(pos=print_anchor, text="")

reset()

# ===== ANIMACE =====
dt = 1 / 60
posledni_cas = -1
tv = 0

while True:
    rate(60)
    tv += dt
    if GRAF[0]:
        GRAF[0] = False
        update_graph()
    zb = cas_zbyva()
    sec = int(max(0, zb))
    if sec != posledni_cas:
        posledni_cas = sec
        mm = int(sec / 60)
        ss = sec % 60
        nula = ""
        if ss < 10:
            nula = "0"
        tx = "Zbývající čas: <b>" + str(mm) + ":" + nula + str(ss) + "</b>"
        if sec == 0:
            tx = "<span style='color:#b00000'><b>Čas vypršel!</b></span>"
        wt_cas.text = tx

    if mode != 'push':
        # klidné vlnění příboje
        nastav_more(x_more() + 0.12 * sin(1.5 * tv))
        continue

    t += dt
    if vysledek == 'ok':
        cil = L + 0.9
        k = min(1, t / 4.0)
        s_bar = -0.6 + (cil + 0.6) * k
        posun_barel(s_bar, k < 1)
        if k >= 1:
            mode = 'done'
            stav("ÚSPĚCH! Na rampě dlouhé " + f2(L) + " m stačí síla " + f0(potrebna_sila()) + " N a tým zvládne " + str(cfg['fmax']) + " N. Barel s vodou je v bezpečí na skále! Teď si můžete vykreslit graf.", "#007a00")
            zapis_pokus("ÚSPĚCH")
            btn_graf.disabled = False
    elif vysledek == 'sila':
        horni = 0.3 * L
        if t < 1.5:
            s_bar = -0.6 + (horni + 0.6) * t / 1.5
        elif t < 2.2:
            s_bar = horni + 0.04 * sin(40 * t)
        elif t < 3.2:
            s_bar = horni - (horni + 0.6) * (t - 2.2)
        else:
            s_bar = -0.6
        posun_barel(s_bar, True)
        if t >= 3.2:
            mode = 'done'
            stav("Barel sjel zpátky! Na rampě dlouhé " + f2(L) + " m je potřeba síla " + f0(potrebna_sila()) + " N, ale tým zvládne jen " + str(cfg['fmax']) + " N. Prodlužte rampu.", "#b00000")
            zapis_pokus("síla moc velká – barel sjel")
    else:
        # rampa je moc dlouhá – konec leží v příboji, vlny ji podemelou
        okraj = x_more()
        pata_x = -ramp_c()
        cil_x = pata_x + 1.2
        k = min(1, t / 1.2)
        nastav_more(okraj + (cil_x - okraj) * k + 0.25 * sin(6 * t))
        posun = 0.12 * sin(9 * t) * k
        c = ramp_c()
        rampa.pos = vec(-c / 2 + posun, cfg['h'] / 2, 0) + vec(-cfg['h'], c, 0) / L * 0.03
        if t >= 3.0:
            update_geometry()
            mode = 'done'
            stav("Rampa je moc dlouhá! Na pláži je místo jen pro rampu dlouhou nejvýše " + f2(cfg['lmax']) + " m. Spodní konec skončil v příboji a vlny rampu podemlely. Zkraťte ji.", "#b06000")
            zapis_pokus("rampa v moři")
