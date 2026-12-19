Web VPython 3.2
# Trosečníci mechaniky – Stanoviště 4: Kladky a kladkostroje
# Nouzová bedna vypadla z letadla na dno rokle mezi dvěma kopci.
# Tým ji musí vytáhnout z rokle do výšky h = 3 m.
# Kladkostroj s n nosnými lany: F = m · g / n   (ideální, bez tření)
# Něco za něco: tým musí přitáhnout lano délky s = n · h.
# Úspěch: F <= síla týmu  A ZÁROVEŇ  n · h <= délka volného lana.

# ===== KONFIGURACE SKUPIN =====
VARIANTY = [
    {'nazev': 'Skupina 1', 'm': 150, 'g': 10, 'fmax': 400, 'lano': 15},
    {'nazev': 'Skupina 2', 'm': 200, 'g': 10, 'fmax': 450, 'lano': 18},
    {'nazev': 'Skupina 3', 'm': 120, 'g': 10, 'fmax': 350, 'lano': 15},
    {'nazev': 'Skupina 4', 'm': 250, 'g': 10, 'fmax': 500, 'lano': 18}
]
H = 3.0                 # výška, do které se bedna zvedá [m]
N_MAX = 7
CAS_LIMIT = 10 * 60

GRAF_TEXT = (
    "<div style='display:block; box-sizing:border-box; width:760px; white-space:normal; background:#eef6ff; border-left:5px solid #2471a3; padding:10px 16px; font-family:Arial, sans-serif; line-height:1.45'>" +
    "<b>Jak číst graf</b><br>" +
    "• Na vodorovné ose je počet nosných lan <b>n</b>, na svislé ose potřebná tažná síla <b>F</b> v kilonewtonech, 1 kN = 1000 N.<br>" +
    "• Modré body ukazují sílu pro 1, 2, 3 … nosných lan. Křivka mezi nimi je <b>hyperbola</b> – síla a počet lan jsou <b>nepřímo úměrné</b>: dvakrát víc lan = poloviční síla.<br>" +
    "• Zelená čára je síla vašeho týmu. Body <b>pod</b> zelenou čarou tým utáhne.<br>" +
    "• Fialová svislá čára ukazuje, kolik nosných lan nejvýše dovolí délka vašeho lana: <i>s</i> = <i>n</i> · <i>h</i>. Vpravo od ní lano nestačí.<br>" +
    "• Oranžový bod je vaše aktuální nastavení. Vyhovuje jen pásmo pod zelenou čarou a vlevo od fialové." +
    "</div>")

TEORIE = (
    "<div style='display:block; box-sizing:border-box; width:760px; white-space:normal; background:#fffdf3; border-left:5px solid #c0392b; padding:12px 18px; font-family:Georgia, serif; line-height:1.5'>" +
    "<h3 style='margin:0 0 6px 0; color:#c0392b'>Zápis do sešitu: Kladky a kladkostroje</h3>" +
    "<b>1. Pevná kladka</b><br>" +
    "Je upevněná na místě a otáčí se kolem pevné osy. <b>Mění jen směr síly</b>, velikost ne: <i>F</i> = <i>F</i><sub>g</sub>.<br>" +
    "Výhoda: můžeme táhnout dolů a pomáhat si vlastní vahou.<br><br>" +
    "<b>2. Volná kladka</b><br>" +
    "Pohybuje se spolu s břemenem. Břemeno visí na <b>dvou</b> lanech, každé nese polovinu: <i>F</i> = <i>F</i><sub>g</sub> : 2.<br><br>" +
    "<b>3. Kladkostroj</b><br>" +
    "Spojení pevných a volných kladek. Je-li břemeno zavěšeno na <b>n nosných lanech</b>, potřebujeme sílu<br>" +
    "<div style='text-align:center; font-size:1.25em; margin:6px 0'><b><i>F</i> = <i>F</i><sub>g</sub> : <i>n</i> = <i>m</i> · <i>g</i> : <i>n</i></b></div>" +
    "Nosná lana počítáme jen ta, která vedou k volným kladkám nebo k břemenu – ne konec, za který táhneme.<br><br>" +
    "<b>4. Něco za něco</b><br>" +
    "Kladkostroj ušetří sílu, ale ne práci. Když zvedneme břemeno o výšku <i>h</i>, musíme přitáhnout lano délky<br>" +
    "<div style='text-align:center; font-size:1.25em; margin:6px 0'><b><i>s</i> = <i>n</i> · <i>h</i></b></div>" +
    "Síla je <i>n</i>-krát menší, dráha <i>n</i>-krát delší. Práce <i>W</i> = <i>F</i> · <i>s</i> zůstává stejná jako bez kladek: <i>W</i> = <i>F</i><sub>g</sub> · <i>h</i>.<br><br>" +
    "<b>5. Příklad</b><br>" +
    "Bedna <i>m</i> = 150 kg, <i>g</i> = 10 N/kg, <i>F</i><sub>g</sub> = 1500 N, <i>h</i> = 3 m, kladkostroj se 4 nosnými lany:<br>" +
    "<i>F</i> = 1500 N : 4 = <b>375 N</b>, &nbsp; <i>s</i> = 4 · 3 m = <b>12 m</b> lana, &nbsp; <i>W</i> = 375 N · 12 m = 4500 J = 1500 N · 3 m.<br><br>" +
    "<b>6. Ve skutečnosti</b><br>" +
    "Kladky mají tření a lano i kladky něco váží, proto je skutečná síla o něco <b>větší</b> než <i>F</i><sub>g</sub> : <i>n</i>.<br>" +
    "Kladkostroje najdeme u jeřábů, na lodích, v horolezectví nebo v tělocvičnách u posilovacích strojů." +
    "</div>")

# ===== STAV =====
cfg = VARIANTY[0]
n = 1
mode = 'idle'
t = 0
vysledek = ''
zdvih = 0.0
cil = 0.0
pokusy = 0
log_text = ''
cas_start = clock()
GRAF = [False]
graf_ok = [False]
graf_vid = [False]
g_obj = [None]

def f2(x):
    return ",".join("{:.2f}".format(x).split("."))

def f1(x):
    return ",".join("{:.1f}".format(x).split("."))

def sila(nn):
    return cfg['m'] * cfg['g'] / nn

# žáci volí počet pevných a volných kladek, z toho plyne počet nosných lan n
pevne = 1
volne = 0
platne = True

def spocti_n():
    # pevný konec lana nahoře: pevné = volné, n = 2 · volné
    # pevný konec lana dole: pevné = volné + 1, n = 2 · volné + 1
    # další pevné kladky jen mění směr lana, n už nezvětší
    global n, platne
    platne = pevne >= 1 and pevne >= volne
    if pevne == volne:
        n = 2 * volne
    else:
        n = 2 * volne + 1

# ===== SCÉNA =====
scene.width = 960
scene.height = 540
scene.background = vec(0.62, 0.82, 0.98)
scene.center = vec(0.6, 2.4, 0)
scene.forward = vec(0.15, -0.12, -1)
scene.range = 4.0
scene.caption = ""
scene.userspin = False
distant_light(direction=vec(0.3, 1, 0.6), color=color.gray(0.5))

SKALA = vec(0.55, 0.5, 0.45)
SKALA2 = vec(0.48, 0.43, 0.38)
box(pos=vec(0, -0.15, 0), size=vec(14, 0.3, 6), color=vec(0.4, 0.37, 0.33))
box(pos=vec(-3.6, 1.5, 0), size=vec(4.4, 3.0, 4), color=SKALA)
box(pos=vec(4.2, 1.5, 0), size=vec(5.6, 3.0, 4), color=SKALA)
box(pos=vec(-3.6, 3.05, 0), size=vec(4.4, 0.1, 4), color=vec(0.35, 0.6, 0.3))
box(pos=vec(4.2, 3.05, 0), size=vec(5.6, 0.1, 4), color=vec(0.35, 0.6, 0.3))
# dva kopce za okraji rokle
ellipsoid(pos=vec(-5.6, 3.1, -2.6), size=vec(6.0, 4.4, 3.4), color=vec(0.31, 0.57, 0.22))
ellipsoid(pos=vec(6.2, 3.1, -2.6), size=vec(6.6, 4.4, 3.4), color=vec(0.31, 0.57, 0.22))
for k in range(14):
    sphere(pos=vec(-1.4 - 0.1 * random(), 0.2 * k + 0.1, -1.8 + 3.6 * random()), radius=0.15 + 0.1 * random(), color=SKALA2)
    sphere(pos=vec(1.4 + 0.1 * random(), 0.2 * k + 0.1, -1.8 + 3.6 * random()), radius=0.15 + 0.1 * random(), color=SKALA2)
for k in range(8):
    sphere(pos=vec(-1.0 + 2.0 * random(), 0, -1.5 + 3 * random()), radius=0.1 + 0.12 * random(), color=SKALA2)

# břevno na dvou kůlech
DREVO = vec(0.5, 0.33, 0.18)
Y_BREVNO = 4.75
cylinder(pos=vec(-1.7, 3.1, 0), axis=vec(0.2, Y_BREVNO - 3.0, 0), radius=0.08, color=DREVO)
cylinder(pos=vec(1.9, 3.1, 0), axis=vec(-0.2, Y_BREVNO - 3.0, 0), radius=0.08, color=DREVO)
cylinder(pos=vec(-1.8, Y_BREVNO, 0), axis=vec(3.8, 0, 0), radius=0.1, color=DREVO)

# tým na pravé římse
TYM_X = 3.2
cylinder(pos=vec(TYM_X, 3.1, 0), axis=vec(0, 0.9, 0), radius=0.18, color=vec(0.85, 0.35, 0.2))
sphere(pos=vec(TYM_X, 4.2, 0), radius=0.16, color=vec(0.95, 0.8, 0.65))
RUKA = vec(TYM_X - 0.3, 3.75, 0)
cylinder(pos=vec(TYM_X, 3.85, 0), axis=RUKA - vec(TYM_X, 3.85, 0), radius=0.05, color=vec(0.95, 0.8, 0.65))
cylinder(pos=vec(TYM_X + 0.55, 3.1, 0), axis=vec(0, 0.9, 0), radius=0.16, color=vec(0.2, 0.45, 0.8))
sphere(pos=vec(TYM_X + 0.55, 4.18, 0), radius=0.15, color=vec(0.95, 0.8, 0.65))
klubko = cylinder(pos=vec(TYM_X + 1.0, 3.1, 0.6), axis=vec(0, 0.02, 0), radius=0.25, color=vec(0.85, 0.75, 0.5))

# nouzová bedna z letadla (červená s bílým křížem)
BEDNA_Y0 = 0.35
bedna = box(pos=vec(0, BEDNA_Y0, 0), size=vec(1.4, 0.7, 0.9), color=vec(0.78, 0.27, 0.18))
pruh1 = box(pos=vec(0, BEDNA_Y0, 0.46), size=vec(0.42, 0.13, 0.02), color=color.white)
pruh2 = box(pos=vec(0, BEDNA_Y0, 0.461), size=vec(0.13, 0.42, 0.02), color=color.white)

# šipky sil
sip_g = arrow(pos=vec(-1.0, BEDNA_Y0, 0.5), axis=vec(0, -1, 0), shaftwidth=0.08, color=color.red)
sip_f = arrow(pos=RUKA, axis=vec(0.5, -0.3, 0), shaftwidth=0.08, color=vec(0.1, 0.6, 0.1))
lbl_g = label(pos=vec(-1.0, BEDNA_Y0, 0.5), text="", box=False, height=12, color=color.red, opacity=0)
lbl_f = label(pos=RUKA, text="", box=False, height=12, color=vec(0, 0.45, 0), opacity=0)

LANO_C = vec(0.9, 0.8, 0.55)
KLADKA_C = vec(0.35, 0.35, 0.4)
Y_HORNI = 4.3            # středy horních (pevných) kladek
R_K = 0.11               # poloměr kladky = polovina rozteče lan
objekty = []

def y_dolni():
    return bedna.pos.y + 0.35 + 0.45

def x_lana(i):
    return (i - (n - 1) / 2) * 2 * R_K - 0.15

def pridej(o):
    objekty.append(o)
    return o

def postav_kladkostroj():
    # smaže a znovu nakreslí kladky a lano pro aktuální n
    global objekty
    for o in objekty:
        o.visible = False
    objekty = []
    yd = y_dolni()
    if not platne:
        # neplatná sestava: kladky jen leží připravené, lano navléknout nejde
        for k in range(pevne):
            pridej(cylinder(pos=vec(-0.6 + 0.3 * k, Y_HORNI, -0.04), axis=vec(0, 0, 0.08), radius=R_K, color=KLADKA_C))
        for k in range(volne):
            pridej(cylinder(pos=vec(-0.4 + 0.3 * k, yd, -0.04), axis=vec(0, 0, 0.08), radius=R_K, color=vec(0.55, 0.55, 0.6)))
        sip_f.visible = False
        lbl_f.text = ""
        return
    sip_f.visible = True
    # nadbytečné pevné kladky: visí na břevně, lano jimi nevede
    for k in range(pevne - int((n + 1) / 2)):
        xk = x_lana(0) - 0.45 - 0.3 * k
        pridej(cylinder(pos=vec(xk, Y_HORNI + 0.13, 0), axis=vec(0, Y_BREVNO - Y_HORNI - 0.13, 0), radius=0.03, color=KLADKA_C))
        pridej(cylinder(pos=vec(xk, Y_HORNI, -0.04), axis=vec(0, 0, 0.08), radius=R_K, color=KLADKA_C))
    # horní kladnice zavěšená na břevně
    pridej(box(pos=vec(-0.15, Y_HORNI + 0.2, 0), size=vec(2 * R_K * n + 0.3, 0.08, 0.14), color=KLADKA_C))
    pridej(cylinder(pos=vec(-0.15, Y_HORNI + 0.24, 0), axis=vec(0, Y_BREVNO - Y_HORNI - 0.24, 0), radius=0.03, color=KLADKA_C))
    # dolní kladnice na bedně
    if n >= 2:
        pridej(box(pos=vec(-0.15, yd - 0.2, 0), size=vec(2 * R_K * n + 0.1, 0.08, 0.14), color=KLADKA_C))
    pridej(cylinder(pos=vec(-0.15, bedna.pos.y + 0.35, 0), axis=vec(0, yd - 0.2 - bedna.pos.y - 0.35, 0), radius=0.03, color=KLADKA_C))
    # nosná lana
    for i in range(n):
        x = x_lana(i)
        pridej(cylinder(pos=vec(x, yd, 0), axis=vec(0, Y_HORNI - yd, 0), radius=0.02, color=LANO_C))
    # kladky mezi sousedními lany: lichý n -> pevný konec dole, sudý n -> nahoře
    for i in range(n - 1):
        xc = x_lana(i) + R_K
        nahore = (i % 2 == 0) == (n % 2 == 1)
        if nahore:
            pridej(cylinder(pos=vec(xc, Y_HORNI, -0.04), axis=vec(0, 0, 0.08), radius=R_K, color=KLADKA_C))
        else:
            pridej(cylinder(pos=vec(xc, yd, -0.04), axis=vec(0, 0, 0.08), radius=R_K, color=vec(0.55, 0.55, 0.6)))
    # poslední pevná kladka, přes kterou vede tažný konec
    xl = x_lana(n - 1)
    pridej(cylinder(pos=vec(xl + R_K, Y_HORNI, -0.04), axis=vec(0, 0, 0.08), radius=R_K, color=KLADKA_C))
    # pevný konec lana
    if n % 2 == 1:
        pridej(sphere(pos=vec(x_lana(0), yd, 0), radius=0.05, color=color.red))
    else:
        pridej(sphere(pos=vec(x_lana(0), Y_HORNI, 0), radius=0.05, color=color.red))
    # tažný konec k ruce týmu
    zac = vec(xl + 2 * R_K, Y_HORNI, 0)
    pridej(cylinder(pos=zac, axis=RUKA - zac, radius=0.02, color=LANO_C))
    # šipky
    fg = cfg['m'] * cfg['g']
    sip_g.pos = vec(0.95, bedna.pos.y + 0.3, 0.5)
    sip_g.axis = vec(0, -fg / 2500, 0)
    lbl_g.pos = sip_g.pos + vec(0.3, -fg / 5000, 0)
    lbl_g.text = "<i>F</i><sub>g</sub>"
    smer = norm(RUKA - zac)
    sip_f.pos = RUKA
    sip_f.axis = smer * (sila(n) / 1000)
    lbl_f.pos = RUKA + smer * (sila(n) / 1000) + vec(0.25, 0, 0)
    lbl_f.text = "F"

def nastav_bednu(y):
    bedna.pos.y = y
    pruh1.pos.y = y
    pruh2.pos.y = y

def nastav_bednu_x(x):
    bedna.pos.x = x
    pruh1.pos.x = x
    pruh2.pos.x = x

# ===== TEXTY =====
def update_info():
    s = "<b>" + cfg['nazev'] + " – zadání</b><br>"
    s += "<i>Při havárii vypadla z letadla nouzová bedna a skončila na dně rokle mezi dvěma kopci.</i><br>"
    s += "Hmotnost bedny: <b>" + str(cfg['m']) + " kg</b>, &nbsp; <i>g</i> = " + str(cfg['g']) + " N/kg<br>"
    s += "Největší síla, kterou tým udrží: <b>" + str(cfg['fmax']) + " N</b><br>"
    s += "Volné lano, které můžete přitáhnout: <b>" + str(cfg['lano']) + " m</b><br>"
    s += "Bednu je třeba vytáhnout ze dna rokle do výšky <b><i>h</i> = " + f1(H) + " m</b> na římsu."
    wt_info.text = s
    wt_p.text = "<b>" + str(pevne) + "</b>"
    wt_v.text = "<b>" + str(volne) + "</b>"
    if platne:
        wt_n.text = "→ břemeno visí na <b>" + str(n) + "</b> nosných lanech"
    else:
        wt_n.text = "<span style='color:#b06000'>→ takhle lano navléknout nejde</span>"

def stav(msg, barva):
    wt_stav.text = "<span style='color:" + barva + ";font-weight:bold'>" + msg + "</span>"

def zapis_pokus(vysl):
    global pokusy, log_text
    pokusy += 1
    log_text = "Pokus " + str(pokusy) + ": " + str(pevne) + " pevné + " + str(volne) + " volné kladky, <i>n</i> = " + str(n) + " – " + vysl + "<br>" + log_text
    wt_log.text = log_text

def cas_zbyva():
    return CAS_LIMIT - (clock() - cas_start)

# ===== OVLÁDÁNÍ =====
def zmen_kladky(sl):
    global pevne, volne
    if mode != 'idle':
        sl_p.value = pevne
        sl_v.value = volne
        return
    pevne = int(sl_p.value)
    volne = int(sl_v.value)
    spocti_n()
    postav_kladkostroj()
    update_info()
    if platne:
        if pevne > volne + 1:
            stav("Pozor: navíc přidaná pevná kladka jen mění směr lana – sílu nezmenší.", "#b06000")
        else:
            stav("Sestava je připravená. Zkuste bednu vytáhnout.", "#333333")
    else:
        stav("Každá volná kladka potřebuje nad sebou pevnou kladku, přes kterou lano vede zpět nahoru. Přidejte pevnou kladku.", "#b06000")
    GRAF[0] = True

def zvol_skupinu(m):
    global cfg, pokusy, log_text, cas_start
    cfg = VARIANTY[m.index]
    pokusy = 0
    log_text = ''
    wt_log.text = ''
    cas_start = clock()
    graf_ok[0] = False
    btn_graf.disabled = True
    obnov()
    GRAF[0] = True

def obnov(b=None):
    global mode, t, zdvih
    mode = 'idle'
    t = 0
    zdvih = 0.0
    nastav_bednu_x(0)
    sip_g.visible = True
    nastav_bednu(BEDNA_Y0)
    klubko.axis = vec(0, 0.02, 0)
    postav_kladkostroj()
    update_info()
    stav("Zvolte počet pevných a volných kladek a zkuste bednu vytáhnout.", "#333333")

def tahni(b):
    global mode, t, vysledek, cil
    if mode != 'idle':
        if mode == 'done' or mode == 'fail':
            stav("Nejdřív stiskněte Reset.", "#b06000")
        return
    if cas_zbyva() <= 0:
        stav("Čas vypršel!", "#b00000")
        return
    if not platne:
        stav("Takhle lano navléknout nejde – každá volná kladka potřebuje nad sebou pevnou.", "#b06000")
        return
    F = sila(n)
    s = n * H
    t = 0
    if F > cfg['fmax']:
        vysledek = 'sila'
        mode = 'fail'
        stav("Táhneme…", "#005a9e")
    else:
        if s > cfg['lano']:
            vysledek = 'lano'
            cil = cfg['lano'] / n
        else:
            vysledek = 'ok'
            cil = H
        mode = 'anim'
        stav("Táhneme…", "#005a9e")

def ukaz_graf(b):
    if graf_ok[0]:
        graf_vid[0] = True
        GRAF[0] = True

def ukaz_zapis(b):
    if wt_teorie[0].text == "":
        wt_teorie[0].text = TEORIE
        b.text = "Skrýt zápis"
    else:
        wt_teorie[0].text = ""
        b.text = "Zápis"

# ===== UI POD SCÉNOU =====
scene.append_to_caption("\n")
wt_cas = wtext(text="")
scene.append_to_caption("\n\n")
menu(choices=['Skupina 1', 'Skupina 2', 'Skupina 3', 'Skupina 4'], bind=zvol_skupinu)
scene.append_to_caption("\n\nPevné kladky na břevně: ")
sl_p = slider(min=1, max=4, step=1, value=1, length=200, bind=zmen_kladky)
scene.append_to_caption(" ")
wt_p = wtext(text="")
scene.append_to_caption("\nVolné kladky na bedně: &nbsp;")
sl_v = slider(min=0, max=3, step=1, value=0, length=200, bind=zmen_kladky)
scene.append_to_caption(" ")
wt_v = wtext(text="")
scene.append_to_caption(" &nbsp; ")
wt_n = wtext(text="")
scene.append_to_caption("\n\n")
button(text="Táhnout", bind=tahni)
scene.append_to_caption(" ")
button(text="Reset", bind=obnov)
scene.append_to_caption(" ")
btn_graf = button(text="Vykreslit graf", bind=ukaz_graf, disabled=True)
scene.append_to_caption("\n\n")
wt_stav = wtext(text="")
scene.append_to_caption("\n\n")
wt_info = wtext(text="")
scene.append_to_caption("\n\n<b>Záznam pokusů:</b><br>")
wt_log = wtext(text="")
scene.append_to_caption("\n\n")

obnov()

# ===== GRAF =====
gc_krivka = [None]
gd_body = [None]
gc_tym = [None]
gc_lano = [None]
gd_akt = [None]

def aktualizuj_graf():
    if not graf_vid[0]:
        return
    if g_obj[0] is None:
        g_obj[0] = graph(title="Potřebná síla a počet nosných lan", xtitle="počet nosných lan &nbsp; <i>n</i>", ytitle="potřebná síla &nbsp; <i>F</i>/kN",
                         width=760, height=330)
        gc_krivka[0] = gcurve(graph=g_obj[0], color=vec(0.6, 0.75, 0.95), width=2, label="potřebná síla <i>F</i> = <i>F</i><sub>g</sub> : <i>n</i>")
        gd_body[0] = gdots(graph=g_obj[0], color=color.blue, radius=4, label="síla pro 1, 2, 3 … nosných lan")
        gc_tym[0] = gcurve(graph=g_obj[0], color=vec(0, 0.6, 0), width=3, label="největší síla vašeho týmu")
        gc_lano[0] = gcurve(graph=g_obj[0], color=vec(0.6, 0.2, 0.8), width=3, label="hranice lana – víc nosných lan už lano nedovolí")
        gd_akt[0] = gdots(graph=g_obj[0], color=vec(1, 0.5, 0), radius=7, label="vaše nastavení")
        wtext(pos=print_anchor, text=GRAF_TEXT)
        wtext(pos=print_anchor, text="<br>")
        button(pos=print_anchor, text="Zápis", bind=ukaz_zapis)
        wtext(pos=print_anchor, text="<br><br>")
        wt_teorie[0] = wtext(pos=print_anchor, text="")
    fg = cfg['m'] * cfg['g'] / 1000
    d = []
    x = 1.0
    while x <= N_MAX + 1e-9:
        d.append([x, fg / x])
        x += 0.05
    gc_krivka[0].data = d
    b = []
    for k in range(1, N_MAX + 1):
        b.append([k, fg / k])
    gd_body[0].data = b
    gc_tym[0].data = [[0.5, cfg['fmax'] / 1000], [N_MAX + 0.5, cfg['fmax'] / 1000]]
    nl = cfg['lano'] / H
    gc_lano[0].data = [[nl, 0], [nl, fg]]
    if platne and n >= 1:
        gd_akt[0].data = [[n, fg / n]]
    else:
        gd_akt[0].data = []

wt_teorie = [None]

# ===== ANIMACE =====
dt = 1 / 60
posledni_cas = -1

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

    if GRAF[0]:
        GRAF[0] = False
        aktualizuj_graf()

    if mode == 'anim':
        t += dt
        zdvih = min(cil, zdvih + 0.8 * dt)
        nastav_bednu(BEDNA_Y0 + zdvih)
        klubko.axis = vec(0, 0.02 + 0.03 * n * zdvih, 0)
        postav_kladkostroj()
        stav("Táhneme… bedna je ve výšce " + f2(zdvih) + " m, přitaženo " + f1(n * zdvih) + " m lana", "#005a9e")
        if zdvih >= cil - 1e-9:
            F = sila(n)
            if vysledek == 'ok':
                mode = 'presun'
                t = 0
                sip_g.visible = False
                lbl_g.text = ''
                stav("ÚSPĚCH! Síla " + str(int(F + 0.5)) + " N stačí a přitáhli jste " + f1(n * H) + " m lana. Bedna je na římse! Můžete si vykreslit graf.", "#007a00")
                zapis_pokus("síla " + str(int(F + 0.5)) + " N, lano " + f1(n * H) + " m – ÚSPĚCH")
                graf_ok[0] = True
                btn_graf.disabled = False
            else:
                mode = 'fail'
                vysledek = 'lano_hotovo'
                stav("Došlo lano! Při " + str(n) + " nosných lanech je třeba přitáhnout " + str(n) + " · 3 m = " + f1(n * H) + " m, ale máte jen " + str(cfg['lano']) + " m. Bedna visí ve výšce " + f2(zdvih) + " m. Zkuste méně nosných lan.", "#b00000")
                zapis_pokus("síla " + str(int(F + 0.5)) + " N stačí, ale lano by muselo mít " + f1(n * H) + " m – došlo lano")

    elif mode == 'presun':
        # odepnutá bedna se přesune na pravou římsu
        t += dt
        u = min(1, t / 1.5)
        nastav_bednu_x(2.05 * u)
        nastav_bednu(BEDNA_Y0 + H + 0.1 * u + 0.3 * sin(pi * u))
        if u >= 1:
            mode = 'done'

    elif mode == 'fail' and vysledek == 'sila':
        t += dt
        nastav_bednu(BEDNA_Y0 + 0.03 * abs(sin(30 * t)))
        if t >= 1.2:
            nastav_bednu(BEDNA_Y0)
            vysledek = 'sila_hotovo'
            F = sila(n)
            stav("Bedna se ani nehnula! Potřebná síla je " + str(int(F + 0.5)) + " N, ale tým udrží jen " + str(cfg['fmax']) + " N. Přidejte nosná lana – víc kladek.", "#b00000")
            zapis_pokus("síla " + str(int(F + 0.5)) + " N je moc velká – bedna se nehnula")
