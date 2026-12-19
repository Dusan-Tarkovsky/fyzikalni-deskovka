Web VPython 3.2
# Trosečníci mechaniky – Stanoviště 3: Stavba přístřešku (podpůrná varianta)
# Střešní plachta má pevnou délku l. Žáci volí převýšení h (o kolik je jeden okraj výš).
# Podmínka 1 (vítr):   rám musí mít šikmou vzpěru – trojúhelník je tuhý, obdélník se zkosí.
# Podmínka 2 (krytí):  vodorovně plachta zakryje √(l² − h²) >= šířka chráněného prostoru d
# Podmínka 3 (odtok):  nakloněná rovina F = G · h / l, voda steče, když h / l >= min_pomer

# ===== KONFIGURACE SKUPIN =====
VARIANTY = [
    {'nazev': 'Skupina 1', 'l': 3.0, 'd': 2.6, 'min_pomer': 0.40, 'dest': 'silný tropický liják'},
    {'nazev': 'Skupina 2', 'l': 2.5, 'd': 2.0, 'min_pomer': 0.50, 'dest': 'velmi silný liják'},
    {'nazev': 'Skupina 3', 'l': 3.5, 'd': 3.0, 'min_pomer': 0.45, 'dest': 'silný liják s nárazy'},
    {'nazev': 'Skupina 4', 'l': 2.8, 'd': 2.3, 'min_pomer': 0.50, 'dest': 'velmi silný liják'}
]
G_VODA = 10        # tíha 1 kg vody [N] (g = 10 N/kg)
H_MAX = 2.5
CAS_LIMIT = 10 * 60
VYZTUHY = ['bez výztuhy', 'vodorovná příčka', 'šikmá vzpěra (trojúhelník)']

# ===== ZÁPIS DO SEŠITU =====
TEORIE = (
    "<div style='display:block; box-sizing:border-box; width:760px; white-space:normal; background:#fffdf3; border-left:5px solid #c0392b; padding:12px 18px; font-family:Georgia, serif; line-height:1.5'>" +
    "<h3 style='margin:0 0 6px 0; color:#c0392b'>Zápis do sešitu: Nakloněná rovina a stabilita konstrukce</h3>" +
    "<b>1. Nakloněná rovina</b><br>" +
    "Nakloněná rovina je rovná plocha skloněná pod úhlem k vodorovné rovině (rampa, střecha, kopec, šroub).<br>" +
    "<i>l</i> … délka nakloněné roviny &nbsp; <i>h</i> … výška (převýšení)<br><br>" +
    "<b>2. Síla na nakloněné rovině</b><br>" +
    "Tíhová síla <i>F</i><sub>g</sub> působí na těleso svisle dolů. Na nakloněné rovině ho po svahu táhne jen její část:<br>" +
    "<span style='font-size:1.2em'><b><i>F</i> = <i>F</i><sub>g</sub> · <i>h</i> : <i>l</i></b></span><br>" +
    "→ Čím <b>strmější</b> rovina (větší <i>h</i> při stejné délce <i>l</i>), tím <b>větší</b> síla táhne těleso dolů.<br>" +
    "→ Síla <i>F</i> je <b>přímo úměrná</b> výšce <i>h</i>: když <i>h</i> zvětšíme 2×, síla se 2× zvětší.<br>" +
    "Naopak: když těleso táhneme <b>nahoru</b>, pomůže nám co nejmírnější (dlouhá) rovina – menší síla, ale delší dráha (zlaté pravidlo mechaniky).<br><br>" +
    "<b>3. Proč stéká voda ze střechy</b><br>" +
    "Na vodu na střeše působí síla <i>F</i> = <i>F</i><sub>g</sub> · <i>h</i> : <i>l</i>. Listy a drsný povrch vodu trochu drží. " +
    "Voda steče, jen když je <i>F</i> dost velká, tedy když je střecha <b>dost strmá</b> (poměr <i>h</i> : <i>l</i> je dost velký).<br><br>" +
    "<b>4. Kolik střecha zakryje (Pythagorova věta)</b><br>" +
    "Plachta délky <i>l</i>, zvednutá o <i>h</i>, zakryje vodorovně jen: <span style='font-size:1.15em'><b><i>c</i> = √(<i>l</i><sup>2</sup> − <i>h</i><sup>2</sup>)</b></span><br>" +
    "→ Čím strmější střecha, tím <b>menší</b> plochu zakryje. Musíme najít <b>rozumný kompromis</b>.<br><br>" +
    "<b>5. Stabilita konstrukce – tuhost trojúhelníku</b><br>" +
    "Obdélníkový rám ze 4 tyčí se pod bočním tlakem (vítr) <b>zkosí</b> na kosodélník – úhly v rozích se mohou měnit.<br>" +
    "<b>Trojúhelník je tuhý</b>: ze tří stran daných délek jde sestavit jen jeden trojúhelník, jeho tvar se nemůže změnit.<br>" +
    "Proto se rámy zpevňují <b>šikmou vzpěrou</b> (úhlopříčkou) – rám se tím rozdělí na trojúhelníky (mosty, jeřáby, střešní krovy, stožáry).<br><br>" +
    "<b>6. Řešený příklad</b><br>" +
    "Plachta <i>l</i> = 2 m, chceme zakrýt <i>d</i> = 1,6 m, voda steče při <i>h</i> : <i>l</i> ≥ 0,5.<br>" +
    "Odtok: <i>h</i> ≥ 0,5 · 2 = <b>1 m</b><br>" +
    "Krytí: √(2<sup>2</sup> − <i>h</i><sup>2</sup>) ≥ 1,6 → <i>h</i><sup>2</sup> ≤ 4 − 2,56 = 1,44 → <i>h</i> ≤ <b>1,2 m</b><br>" +
    "Vyhovuje převýšení od 1 m do 1,2 m. Pro 1 kg vody při <i>h</i> = 1 m: <i>F</i> = 10 · 1 : 2 = <b>5 N</b>." +
    "</div>")

GRAF_TEXT = (
    "<div style='display:block; box-sizing:border-box; width:760px; white-space:normal; background:#eef6ff; border-left:5px solid #1f5fbf; padding:10px 16px; line-height:1.5'>" +
    "<b>Jak číst graf</b><br>" +
    "• <span style='color:#1f3fff'><b>Modrá přímka</b></span> – jak velká síla táhne 1 kg vody dolů po vaší střeše při daném převýšení <i>h</i>.<br>" +
    "• <span style='color:#008800'><b>Zelená čára</b></span> – síla potřebná, aby voda opravdu stekla (listy ji drží). Pod ní voda zůstává na střeše a zatéká.<br>" +
    "• <span style='color:#8e44ad'><b>Fialová čára</b></span> – největší převýšení, kdy plachta ještě zakryje celý chráněný prostor. Vpravo od ní je střecha moc krátká.<br>" +
    "• <span style='color:#e07000'><b>Oranžový bod</b></span> – vaše střecha.<br><br>" +
    "Síla a převýšení jsou <b>přímo úměrné</b>: graf je přímka z počátku – když <i>h</i> zvětšíme 2×, síla se 2× zvětší. " +
    "Přístřešek je v suchu, když je bod <b>nad zelenou čarou</b> a zároveň <b>vlevo od fialové</b>." +
    "</div>")

# ===== STAV =====
cfg = VARIANTY[0]
H = 0.6
vyztuha = 0
mode = 'idle'
vysledek = ''
t = 0
pokusy = 0
log_text = ''
cas_start = clock()
Y0 = 1.0          # výška nízkého okraje střechy
ZW = 1.0          # polovina hloubky přístřešku (z)

def f0(x):
    return "{:.0f}".format(x)

def f1(x):
    return ",".join("{:.1f}".format(x).split("."))

def f2(x):
    return ",".join("{:.2f}".format(x).split("."))

# ===== VÝPOČTY =====
def pomer():
    return H / cfg['l']

def sila_vody():
    return G_VODA * H / cfg['l']

def kryti():
    if H >= cfg['l']:
        return 0
    return sqrt(cfg['l'] ** 2 - H ** 2)

def h_max_kryti():
    return sqrt(cfg['l'] ** 2 - cfg['d'] ** 2)

def roof_y(x):
    c = max(0.05, kryti())
    return Y0 + H * (x + c / 2) / c

# ===== SCÉNA =====
scene.width = 960
scene.height = 480
scene.background = vec(0.62, 0.82, 0.98)
scene.center = vec(0, 1.1, 0)
scene.forward = vec(0.25, -0.25, -1)
scene.range = 2.8
scene.caption = ""
distant_light(direction=vec(0.3, 1, 0.6), color=color.gray(0.5))

box(pos=vec(0, -0.1, 0), size=vec(20, 0.2, 14), color=vec(1, 0.92, 0.7), shininess=0)
box(pos=vec(0, -0.15, -10), size=vec(40, 0.2, 8), color=vec(0.1, 0.5, 0.75))
for i in range(50):
    sh = 0.45 + 0.3 * random()
    px = -6 + 12 * random()
    pz = -4 + 7 * random()
    if abs(px) < 2.2 and abs(pz) < 1.4:
        pz = pz + 3
    sphere(pos=vec(px, 0, pz), radius=0.02 + 0.04 * random(), color=vec(sh, sh * 0.97, sh * 0.92))

# palmy (okraj džungle)
def palma(x, z, vyska):
    kmen = cylinder(pos=vec(x, 0, z), axis=vec(0.25, vyska, 0), radius=0.12, color=vec(0.55, 0.4, 0.25))
    vrch = vec(x + 0.25, vyska, z)
    for k in range(7):
        a = 2 * pi * k / 7
        box(pos=vrch + vec(0.6 * cos(a), -0.15, 0.6 * sin(a)), size=vec(1.3, 0.04, 0.3),
            axis=vec(cos(a), -0.25, sin(a)), color=vec(0.15, 0.55, 0.2))
palma(-4.2, -2.5, 3.6)
palma(4.0, -2.8, 3.2)
palma(-3.0, -4.0, 4.0)
palma(5.2, -1.2, 3.8)

# chráněný prostor: rohož, bedna se zásobami, vysílačka
rohoz = box(pos=vec(0, 0.01, 0), size=vec(2.6, 0.02, 1.8), color=vec(0.75, 0.65, 0.35))
bedna = box(pos=vec(-0.4, 0.2, -0.2), size=vec(0.6, 0.4, 0.5), color=vec(0.6, 0.4, 0.2))
radio = box(pos=vec(0.45, 0.1, 0.1), size=vec(0.42, 0.2, 0.3), color=vec(0.2, 0.32, 0.18))
BEDNA_C = vec(0.6, 0.4, 0.2)

# rám: 4 sloupky, střecha, výztuhy
sloupky = []
for i in range(4):
    sloupky.append(cylinder(pos=vec(0, 0, 0), axis=vec(0, 1, 0), radius=0.05, color=vec(0.55, 0.42, 0.25)))
strecha = box(pos=vec(0, Y0, 0), size=vec(2, 0.04, 2 * ZW + 0.3), color=vec(0.2, 0.55, 0.22))
pricky = []
for i in range(2):
    pricky.append(cylinder(pos=vec(0, 0, 0), axis=vec(1, 0, 0), radius=0.035, color=vec(0.6, 0.47, 0.28)))
vzpery = []
for i in range(2):
    vzpery.append(cylinder(pos=vec(0, 0, 0), axis=vec(1, 0, 0), radius=0.035, color=vec(0.6, 0.47, 0.28)))

# vítr a déšť
vitr = []
for i in range(5):
    vitr.append(arrow(pos=vec(-4.5, 0.4 + 0.4 * i, -0.5 + 0.25 * i), axis=vec(1.2, 0, 0), shaftwidth=0.05,
                      color=vec(0.85, 0.9, 1), visible=False))
kapky = []
kstav = []
for i in range(90):
    kapky.append(sphere(pos=vec(0, -5, 0), radius=0.025, color=vec(0.3, 0.55, 1), visible=False))
    kstav.append(0)
louze = box(pos=vec(0, 0, 0), size=vec(0.5, 0.02, 1.6), color=vec(0.3, 0.55, 1), opacity=0.7, visible=False)

def update_geometry(sx):
    c = max(0.05, kryti())
    d = cfg['d']
    rohoz.size = vec(d, 0.02, 1.8)
    xs = [-d / 2, d / 2, -d / 2, d / 2]
    zs = [-ZW, -ZW, ZW, ZW]
    for i in range(4):
        h = roof_y(xs[i])
        sloupky[i].pos = vec(xs[i], 0, zs[i])
        sloupky[i].axis = vec(sx, h, 0)
    L = cfg['l']
    strecha.axis = vec(c, H, 0)
    strecha.size = vec(L, 0.04, 2 * ZW + 0.3)
    strecha.pos = vec(sx, Y0 + H / 2, 0)
    for i in range(2):
        z = -ZW if i == 0 else ZW
        y = 0.7
        pricky[i].visible = (vyztuha == 1)
        pricky[i].pos = vec(-d / 2 + sx * y / roof_y(-d / 2), y, z)
        pricky[i].axis = vec(d, 0, 0)
        vzpery[i].visible = (vyztuha == 2)
        vzpery[i].pos = vec(-d / 2, 0, z)
        vzpery[i].axis = vec(d + sx, roof_y(d / 2), 0)

# ===== TEXTY =====
def update_info():
    s = "<b>" + cfg['nazev'] + " – zadání</b><br>"
    s += "Délka střešní plachty z palmových listů: <b><i>l</i> = " + f2(cfg['l']) + " m</b><br>"
    s += "Chráněný prostor (rohož se zásobami a vysílačkou) je široký <b><i>d</i> = " + f2(cfg['d']) + " m</b> – plachta ho musí celý zakrýt<br>"
    s += "Předpověď: " + cfg['dest'] + " a silný vítr. Voda z listů steče, jen když je <b><i>h</i> : <i>l</i> ≥ " + f2(cfg['min_pomer']) + "</b><br>"
    s += "Nízký okraj střechy je ve výšce 1 m, vysoký okraj o <i>h</i> výš."
    wt_info.text = s
    wt_h.text = " převýšení <i>h</i> = " + f2(H) + " m"
    GRAF[0] = True

def stav(msg, barva):
    wt_stav.text = "<span style='color:" + barva + ";font-weight:bold'>" + msg + "</span>"

def zapis_pokus(vysl):
    global pokusy, log_text
    pokusy += 1
    log_text = "Pokus " + str(pokusy) + ": <i>h</i> = " + f2(H) + " m, " + VYZTUHY[vyztuha] + " – " + vysl + "<br>" + log_text
    wt_log.text = log_text

def cas_zbyva():
    return CAS_LIMIT - (clock() - cas_start)

GRAF = [True]

# ===== GRAF (odemkne se až po úspěchu) =====
gr = None
krivka = None
prah = None
hranice = None
bod = None
odemceno = False

def update_graph():
    if not odemceno or krivka is None:
        return
    L = cfg['l']
    krivka.data = [[0, 0], [L, G_VODA]]
    Fp = G_VODA * cfg['min_pomer']
    prah.data = [[0, Fp], [H_MAX, Fp]]
    hm = h_max_kryti()
    hranice.data = [[hm, 0], [hm, G_VODA]]
    bod.data = [[H, sila_vody()]]

def vykresli_graf(b):
    global gr, krivka, prah, hranice, bod, odemceno
    if gr is None:
        gr = graph(title="<b>Čím strmější střecha, tím větší síla táhne vodu dolů</b>",
                   xtitle="převýšení střechy &nbsp; <i>h</i>/m",
                   ytitle="síla táhnoucí 1 kg vody po střeše &nbsp; <i>F</i>/N",
                   width=760, height=380, xmin=0, xmax=H_MAX)
        krivka = gcurve(color=color.blue, width=3, label="síla <i>F</i> = <i>F</i><sub>g</sub> · <i>h</i> : <i>l</i>")
        prah = gcurve(color=vec(0, 0.6, 0), width=2, label="potřebná síla, aby voda stekla")
        hranice = gcurve(color=vec(0.56, 0.27, 0.68), width=2, label="hranice krytí (víc už plachta nezakryje)")
        bod = gdots(color=vec(1, 0.5, 0), radius=7, label="vaše střecha")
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
    global cfg, pokusy, log_text, cas_start, odemceno
    cfg = VARIANTY[m.index]
    pokusy = 0
    log_text = ''
    wt_log.text = ''
    odemceno = False
    btn_graf.disabled = True
    if krivka is not None:
        krivka.data = []
        prah.data = []
        hranice.data = []
        bod.data = []
    cas_start = clock()
    reset()

def zmena_h(s):
    global H
    if mode != 'idle':
        sl_h.value = H
        return
    H = s.value
    update_geometry(0)
    update_info()

def zvol_vyztuhu(m):
    global vyztuha
    if mode != 'idle':
        m.index = vyztuha
        return
    vyztuha = m.index
    update_geometry(0)

def test(b):
    global mode, t, vysledek
    if mode != 'idle':
        return
    if cas_zbyva() <= 0:
        stav("Čas vypršel!", "#b00000")
        return
    t = 0
    if vyztuha != 2:
        vysledek = 'vitr'
    elif kryti() < cfg['d'] - 1e-9:
        vysledek = 'kryti'
    elif pomer() < cfg['min_pomer'] - 1e-9:
        vysledek = 'odtok'
    else:
        vysledek = 'ok'
    for a in vitr:
        a.visible = True
    mode = 'wind'
    stav("Přichází vítr…", "#005a9e")

def reset(b=None):
    global mode, t
    mode = 'idle'
    t = 0
    for a in vitr:
        a.visible = False
    for i in range(len(kapky)):
        kapky[i].visible = False
        kstav[i] = 0
    louze.visible = False
    bedna.color = BEDNA_C
    sl_h.value = H
    update_geometry(0)
    update_info()
    stav("Nastavte převýšení střechy, vyberte výztuhu a spusťte test počasí.", "#333333")

# ===== UI POD SCÉNOU =====
scene.append_to_caption("\n")
wt_cas = wtext(text="")
scene.append_to_caption("\n\n")
menu(choices=['Skupina 1', 'Skupina 2', 'Skupina 3', 'Skupina 4'], bind=zvol_skupinu)
scene.append_to_caption("\n\nPřevýšení střechy (o kolik je vysoký okraj výš): ")
sl_h = slider(min=0, max=H_MAX, value=H, step=0.05, length=380, bind=zmena_h)
wt_h = wtext(text="")
scene.append_to_caption("\n\nVýztuha rámu: ")
menu(choices=VYZTUHY, bind=zvol_vyztuhu)
scene.append_to_caption("\n\n")
button(text="Test počasí", bind=test)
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
posledni_cas = -1
mokro = 0

def nova_kapka(i):
    kapky[i].pos = vec(-1.9 + 3.8 * random(), 3 + 1.5 * random(), -0.9 + 1.8 * random())
    kapky[i].visible = True
    kstav[i] = 0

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

    if mode == 'wind':
        t += dt
        for a in vitr:
            a.pos.x = -4.5 + ((t * 3 + a.pos.y) % 3)
        if vysledek == 'vitr':
            sx = min(0.9, 0.9 * t / 2.0)
            update_geometry(sx)
            if t >= 2.0:
                mode = 'done'
                for a in vitr:
                    a.visible = False
                if vyztuha == 0:
                    duvod = "Rám bez výztuhy je obdélník – vítr ho zkosil a přístřešek se zbortil!"
                else:
                    duvod = "Vodorovná příčka nepomohla – rám je pořád čtyřúhelník a vítr ho zkosil. Zkuste trojúhelník!"
                stav(duvod, "#b00000")
                zapis_pokus("zbortil se ve větru")
        else:
            update_geometry(0.03 * sin(20 * t) * max(0, 1 - t / 2))
            if t >= 2.0:
                update_geometry(0)
                for a in vitr:
                    a.visible = False
                stav("Rám vydržel vítr. Začíná pršet…", "#005a9e")
                for i in range(len(kapky)):
                    nova_kapka(i)
                mokro = 0
                t = 0
                mode = 'rain'

    elif mode == 'rain':
        t += dt
        c = max(0.05, kryti())
        odtece = pomer() >= cfg['min_pomer'] - 1e-9
        for i in range(len(kapky)):
            k = kapky[i]
            if kstav[i] == 0:          # padá
                k.pos.y -= 4 * dt
                if abs(k.pos.x) <= c / 2 and k.pos.y <= roof_y(k.pos.x) + 0.03:
                    k.pos.y = roof_y(k.pos.x) + 0.03
                    kstav[i] = 1 if odtece else 2
                elif k.pos.y <= 0.03:
                    if abs(k.pos.x) < cfg['d'] / 2:
                        mokro += 1
                    if t < 3.5:
                        nova_kapka(i)
                    else:
                        k.visible = False
            elif kstav[i] == 1:        # stéká po střeše
                k.pos.x -= 1.5 * dt
                k.pos.y = roof_y(k.pos.x) + 0.03
                if k.pos.x < -c / 2:
                    kstav[i] = 3
            elif kstav[i] == 2:        # stojí na střeše a prosakuje
                if random() < 0.04:
                    kstav[i] = 4
            elif kstav[i] == 3:        # padá mimo přístřešek
                k.pos.x -= 0.6 * dt
                k.pos.y -= 4 * dt
                if k.pos.y <= 0.03:
                    if t < 3.5:
                        nova_kapka(i)
                    else:
                        k.visible = False
            elif kstav[i] == 4:        # kape skrz listy dovnitř
                k.pos.y -= 4 * dt
                if k.pos.y <= 0.03:
                    mokro += 1
                    if t < 3.5:
                        nova_kapka(i)
                    else:
                        k.visible = False
        if mokro > 10:
            louze.visible = True
            louze.pos = vec(-0.1, 0.03, 0)
            bedna.color = vec(0.4, 0.27, 0.15)
        if t >= 4.5:
            for i in range(len(kapky)):
                kapky[i].visible = False
            mode = 'done'
            if vysledek == 'ok':
                stav("ÚSPĚCH! Rám vydržel vítr, voda stéká po střeše (<i>h</i> : <i>l</i> = " + f2(pomer()) + ") a zásoby zůstaly v suchu! Teď si můžete vykreslit graf.", "#007a00")
                zapis_pokus("ÚSPĚCH (<i>h</i> : <i>l</i> = " + f2(pomer()) + ", krytí " + f2(kryti()) + " m)")
                btn_graf.disabled = False
            elif vysledek == 'kryti':
                stav("Střecha je moc strmá – plachta zakryje vodorovně jen " + f2(kryti()) + " m, ale prostor je široký " + f2(cfg['d']) + " m. Na kraj zásob prší!", "#b06000")
                zapis_pokus("málo zakryto (" + f2(kryti()) + " m)")
            else:
                stav("Střecha je moc plochá (<i>h</i> : <i>l</i> = " + f2(pomer()) + ") – voda zůstává v listech a prosakuje dovnitř. Zásoby zmokly!", "#b06000")
                zapis_pokus("zatéká (<i>h</i> : <i>l</i> = " + f2(pomer()) + ")")
