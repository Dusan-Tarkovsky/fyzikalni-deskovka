Web VPython 3.2
# Trosečníci mechaniky – Stanoviště 1: Jednozvratná páka
# Motor stojí na bedně se zásobami. Jeho úchyt je v bodě x = 0.
# Tyč leží na balvanu (opora) v bodě xB, vede pod úchytem motoru a tým zvedá její druhý konec.
# a1 = vzdálenost opora -> úchyt motoru = -xB, a2 = délka tyče L
# Podmínka 1 (síla):  F = m*g*a1/L <= max_sila
# Podmínka 2 (zdvih): motor se zvedne o a1*zdvih_konce/L >= potrebny_zdvih

# ===== KONFIGURACE SKUPIN =====
VARIANTY = [
    {'nazev': 'Skupina 1', 'm_motor': 300, 'g': 10, 'max_sila': 900, 'zdvih_konce': 1.5, 'potrebny_zdvih': 0.35},
    {'nazev': 'Skupina 2', 'm_motor': 350, 'g': 10, 'max_sila': 1000, 'zdvih_konce': 1.6, 'potrebny_zdvih': 0.35},
    {'nazev': 'Skupina 3', 'm_motor': 250, 'g': 10, 'max_sila': 700, 'zdvih_konce': 1.4, 'potrebny_zdvih': 0.35},
    {'nazev': 'Skupina 4', 'm_motor': 400, 'g': 10, 'max_sila': 1100, 'zdvih_konce': 1.6, 'potrebny_zdvih': 0.35}
]
MAX_M = 400
L_MIN = 1.5
L_MAX = 5.0
XB_MIN = -4.5
XB_MAX = 4.5
CAS_LIMIT = 10 * 60

# ===== TEORIE (sem doplňte vlastní text, HTML značky <br>, <b> fungují) =====
TEORIE = (
    "<div style='display:block; box-sizing:border-box; width:760px; white-space:normal; background:#fffdf3; border-left:5px solid #c0392b; padding:12px 18px; font-family:Georgia, serif; line-height:1.5'>" +
    "<h3 style='margin:0 0 6px 0; color:#c0392b'>Zápis do sešitu: Páka</h3>" +
    "<b>1. Co je páka</b><br>" +
    "Páka je tuhá tyč, která se může otáčet kolem pevného bodu – <b>osy otáčení</b> (opory). Pomocí páky zvedneme těžké břemeno menší silou.<br><br>" +
    "<b>2. Druhy pák</b><br>" +
    "• <b>Dvojzvratná páka</b> – osa otáčení je <u>mezi</u> břemenem a silou (houpačka, nůžky, kleště).<br>" +
    "• <b>Jednozvratná páka</b> – osa otáčení je <u>na konci</u> tyče, břemeno i síla jsou na stejné straně od osy (kolečko, louskáček, otvírák na lahve). Tlačíme <u>nahoru</u>, proti tíze břemene.<br><br>" +
    "<b>3. Rameno síly</b><br>" +
    "Rameno síly je <b>vzdálenost</b> místa, kde síla působí, <b>od osy otáčení</b>. Měříme ho v metrech.<br>" +
    "<i>a</i><sub>1</sub> … rameno břemene (od osy k břemeni)<br>" +
    "<i>a</i><sub>2</sub> … rameno síly (od osy k místu, kde tlačíme)<br><br>" +
    "<b>4. Tíhová síla</b><br>" +
    "<span style='font-size:1.15em'><b><i>F</i><sub>g</sub> = <i>m</i> · <i>g</i></b></span> &nbsp;&nbsp; <i>g</i> = 10 N/kg<br>" +
    "Příklad: motor 200 kg → <i>F</i><sub>g</sub> = 200 · 10 = 2 000 N<br><br>" +
    "<b>5. Moment síly</b><br>" +
    "Otáčivý účinek síly popisuje <b>moment síly</b>: <span style='font-size:1.15em'><b><i>M</i> = <i>F</i> · <i>a</i></b></span> &nbsp; (jednotka N·m)<br>" +
    "Čím delší rameno, tím větší otáčivý účinek má stejná síla.<br><br>" +
    "<b>6. Rovnováha na páce (momentová věta)</b><br>" +
    "Páka je v rovnováze, když jsou momenty obou sil stejně velké:<br>" +
    "<span style='font-size:1.2em'><b><i>F</i><sub>g</sub> · <i>a</i><sub>1</sub> = <i>F</i> · <i>a</i><sub>2</sub></b></span><br>" +
    "Potřebná síla: <span style='font-size:1.2em'><b><i>F</i> = <i>F</i><sub>g</sub> · <i>a</i><sub>1</sub> : <i>a</i><sub>2</sub></b></span><br>" +
    "→ Čím <b>blíž</b> je břemeno k ose a čím <b>dál</b> od osy tlačíme, tím <b>menší</b> sílu potřebujeme.<br><br>" +
    "<b>7. Zlaté pravidlo mechaniky</b><br>" +
    "<i>Co ušetříme na síle, ztratíme na dráze.</i><br>" +
    "Když konec tyče zvedneme o výšku <i>h</i>, břemeno se zvedne jen o: <span style='font-size:1.15em'><b><i>h</i><sub>b</sub> = <i>h</i> · <i>a</i><sub>1</sub> : <i>a</i><sub>2</sub></b></span><br>" +
    "Malá síla = malý zdvih. Velký zdvih = velká síla. Musíme najít <b>rozumný kompromis</b>.<br><br>" +
    "<b>8. Řešený příklad</b><br>" +
    "Motor 200 kg, délka tyče <i>a</i><sub>2</sub> = 2 m, balvan (osa) je <i>a</i><sub>1</sub> = 0,5 m od motoru, konec tyče zvedneme o 1 m.<br>" +
    "<i>F</i><sub>g</sub> = 200 · 10 = 2 000 N<br>" +
    "<i>F</i> = 2 000 · 0,5 : 2 = <b>500 N</b><br>" +
    "<i>h</i><sub>b</sub> = 1 · 0,5 : 2 = 0,25 m = <b>25 cm</b>" +
    "</div>")

GRAF_TEXT = (
    "<div style='display:block; box-sizing:border-box; width:760px; white-space:normal; background:#eef6ff; border-left:5px solid #1f5fbf; padding:10px 16px; line-height:1.5'>" +
    "<b>Jak číst graf</b><br>" +
    "• <span style='color:#1f3fff'><b>Modrá křivka</b></span> – jakou sílu potřebujete, když tlačíte v dané vzdálenosti od balvanu.<br>" +
    "• <span style='color:#d00000'><b>Červená čára</b></span> – tíhová síla motoru (tolik byste zvedali bez páky).<br>" +
    "• <span style='color:#008800'><b>Zelená čára</b></span> – největší síla vašeho týmu.<br>" +
    "• <span style='color:#e07000'><b>Oranžový bod</b></span> – vaše tyč.<br><br>" +
    "Potřebná síla a rameno síly jsou <b>nepřímo úměrné</b>: když rameno <i>a</i><sub>2</sub> zvětšíme 2×, potřebná síla se 2× zmenší. " +
    "Když tlačíme blíž k ose, než leží břemeno (<i>a</i><sub>2</sub> &lt; <i>a</i><sub>1</sub>), potřebná síla je <b>větší než tíhová síla</b> motoru – páka nepomáhá. " +
    "Tým uspěje tam, kde je modrá křivka <b>pod</b> zelenou čárou." +
    "</div>")

# geometrie
CH = 0.35       # výška bedny
Y_BAR = 0.64    # osa tyče v klidu
Z_BAR = 0.75    # tyč leží před motorem
BAR_T = 0.12
CRATE_Z_END = 2.3

# ===== STAV =====
cfg = VARIANTY[0]
m_motor = min(cfg['m_motor'], MAX_M)
L = 3.0
xB = -1.5
theta = 0
theta_cil = 0
mode = 'idle'
vysledek = ''
t = 0
dragging = False
pokusy = 0
log_text = ''
cas_start = clock()

def f2(x):
    return ",".join("{:.2f}".format(x).split("."))

def strana():
    return "vlevo" if xB < 0 else "vpravo"

def f1(x):
    return ",".join("{:.1f}".format(x).split("."))

def f0(x):
    return "{:.0f}".format(x)

# ===== SCÉNA =====
scene.width = 960
scene.height = 480
scene.background = vec(0.62, 0.82, 0.98)
scene.center = vec(0, 0.9, 0.3)
scene.forward = vec(0, -0.6, -1)
scene.range = 3.0
scene.caption = ""
distant_light(direction=vec(0.3, 1, 0.6), color=color.gray(0.5))

box(pos=vec(0, -0.1, 0), size=vec(20, 0.2, 10), color=vec(1, 0.92, 0.7), shininess=0)
box(pos=vec(0, -0.15, -8), size=vec(40, 0.2, 8), color=vec(0.1, 0.5, 0.75))
for i in range(70):
    sh = 0.45 + 0.3 * random()
    px = -6 + 10 * random()
    pz = -4 + 6 * random()
    if abs(pz - Z_BAR) < 0.5:
        pz = pz - 1.2
    sphere(pos=vec(px, 0, pz), radius=0.02 + 0.05 * random(), color=vec(sh, sh * 0.97, sh * 0.92))

# měřítko na písku
for k in range(-10, 11):
    x = k * 0.5
    if k % 2 == 0:
        box(pos=vec(x, 0.005, 1.25), size=vec(0.03, 0.01, 0.3), color=color.gray(0.25))
        label(pos=vec(x, 0, 1.6), text=f0(abs(x)) + " m", box=False, opacity=0, line=False,
              height=13, color=color.gray(0.15))
    else:
        box(pos=vec(x, 0.005, 1.2), size=vec(0.02, 0.01, 0.15), color=color.gray(0.35))
box(pos=vec(0, 0.004, 1.1), size=vec(10, 0.008, 0.02), color=color.gray(0.3))

# --- bedna se zásobami (pod motorem) ---
cp = []
cp.append(box(pos=vec(0, CH / 2, 0), size=vec(0.75, CH, 0.65), color=vec(0.6, 0.4, 0.2)))
for yy in [0.06, CH - 0.06]:
    cp.append(box(pos=vec(0, yy, 0), size=vec(0.77, 0.05, 0.67), color=vec(0.45, 0.28, 0.12)))
cp.append(box(pos=vec(0.38, CH / 2, 0), size=vec(0.01, 0.14, 0.14), color=color.white))
cp.append(box(pos=vec(0.386, CH / 2, 0), size=vec(0.01, 0.1, 0.035), color=color.red))
cp.append(box(pos=vec(0.386, CH / 2, 0), size=vec(0.01, 0.035, 0.1), color=color.red))
crate = compound(cp)
CRATE0 = vec(crate.pos)

# --- motor (složený) ---
parts = []
parts.append(box(pos=vec(0, CH + 0.25, 0), size=vec(0.9, 0.5, 0.8), color=vec(0.42, 0.45, 0.48)))
for k in range(3):
    for zz in [-0.22, 0.22]:
        parts.append(cylinder(pos=vec(-0.3 + 0.3 * k, CH + 0.5, zz), axis=vec(0, 0.24, 0),
                              radius=0.11, color=vec(0.6, 0.62, 0.65)))
parts.append(box(pos=vec(0, CH + 0.77, 0), size=vec(0.95, 0.06, 0.85), color=vec(0.75, 0.2, 0.15)))
parts.append(cylinder(pos=vec(0.45, CH + 0.28, 0), axis=vec(0.3, 0, 0), radius=0.06, color=vec(0.3, 0.3, 0.3)))
parts.append(cylinder(pos=vec(0.72, CH + 0.28, 0), axis=vec(0.06, 0, 0), radius=0.16, color=vec(0.2, 0.2, 0.2)))
# úchyt, pod který se zasune tyč (spodní hrana v Y_BAR + BAR_T/2)
parts.append(box(pos=vec(0, Y_BAR + BAR_T / 2 + 0.06, 0.64), size=vec(0.2, 0.12, 0.48), color=vec(0.85, 0.65, 0.1)))
parts.append(box(pos=vec(0, Y_BAR + BAR_T / 2 + 0.06, 0.4), size=vec(0.3, 0.3, 0.05), color=vec(0.85, 0.65, 0.1)))
motor = compound(parts)
MOTOR0 = vec(motor.pos)

# --- balvan (složený) ---
rp = []
rp.append(ellipsoid(pos=vec(0, 0.4, 0), size=vec(0.9, 0.9, 0.7), color=vec(0.45, 0.43, 0.4), shininess=0))
rp.append(ellipsoid(pos=vec(-0.3, 0.25, 0.1), size=vec(0.7, 0.55, 0.6), color=vec(0.4, 0.38, 0.36), shininess=0))
rp.append(ellipsoid(pos=vec(0.25, 0.2, -0.15), size=vec(0.6, 0.45, 0.5), color=vec(0.5, 0.48, 0.45), shininess=0))
rp.append(ellipsoid(pos=vec(0.1, 0.15, 0.25), size=vec(0.5, 0.3, 0.4), color=vec(0.38, 0.36, 0.34), shininess=0))
rock = compound(rp)
rock.color = vec(0.75, 0.72, 0.68)
ROCK_H = Y_BAR - BAR_T / 2 + 0.1
rock.size = vec(rock.size.x, ROCK_H, rock.size.z)
ROCK_Y = ROCK_H / 2 - 0.1
ROCK_DX = 0
osa = cylinder(pos=vec(0, Y_BAR, Z_BAR - 0.13), axis=vec(0, 0, 0.26), radius=0.025, color=color.red)

# --- tyč a síla týmu ---
bar = box(pos=vec(0, Y_BAR, Z_BAR), size=vec(L, BAR_T, 0.16), color=vec(0.55, 0.35, 0.18))
sipka = arrow(pos=vec(0, 0, 0), axis=vec(0, 0.9, 0), shaftwidth=0.07, color=vec(1, 0.5, 0))

# ===== VÝPOČTY =====
def a1():
    return -xB

def potrebna_sila():
    return m_motor * cfg['g'] * a1() / L

def uhel_max():
    return asin(min(0.99, cfg['zdvih_konce'] / L))

def zdvih_motoru(th):
    if a1() <= 0 or xB + L <= 0:
        return 0
    return a1() * sin(th)   # = a1 * zdvih_konce / L

def chyba_geometrie():
    if xB > -0.3:
        return "Takto páka nefunguje: opora musí být na druhé straně motoru než tým, motor musí ležet mezi oporou a koncem tyče."
    if xB + L < 0.35:
        return "Tyč je příliš krátká: vůbec nedosáhne pod úchyt motoru."
    return ""

# ===== GEOMETRIE A TEXT =====
def update_geometry():
    dirv = vec(cos(theta), sin(theta), 0)
    P = vec(xB, Y_BAR, Z_BAR)
    bar.axis = dirv * (L + 0.15)
    bar.size = vec(L + 0.15, BAR_T, 0.16)
    bar.pos = P + dirv * ((L - 0.15) / 2)
    rock.pos = vec(xB + ROCK_DX, ROCK_Y, Z_BAR)
    osa.pos = vec(xB, Y_BAR, Z_BAR - 0.13)
    motor.pos = MOTOR0 + vec(0, zdvih_motoru(theta), 0)
    sipka.pos = P + dirv * L + vec(0, BAR_T / 2, 0)

def update_info():
    s = "<b>" + cfg['nazev'] + " – zadání</b><br>"
    s += "Hmotnost motoru: <b>" + f0(m_motor) + " kg</b>, <i>g</i> = " + f0(cfg['g']) + " N/kg<br>"
    s += "Největší síla, kterou tým zvládne (tah nahoru na konci tyče): <b>" + f0(cfg['max_sila']) + " N</b><br>"
    s += "Konec tyče tým zvedne nejvýš o <b>" + f2(cfg['zdvih_konce']) + " m</b><br>"
    s += "Bedna je vysoká 35 cm – vytáhnete ji, až se motor zvedne aspoň o <b>" + f0(cfg['potrebny_zdvih'] * 100) + " cm</b><br>"
    s += "Úchyt motoru (žlutý) je v bodě <b>0</b> měřítka. Vzdálenosti odečítejte na měřítku."
    wt_info.text = s
    w_m.text = "Hmotnost motoru: <b>" + f0(m_motor) + " kg</b>"
    GRAF[0] = True
    wt_xb.text = " vzdálenost balvanu od motoru: " + f2(abs(xB)) + " m (" + strana() + ")"
    wt_L.text = " <i>L</i> = " + f2(L) + " m"

GRAF = [True]   # graf se překreslí v hlavní smyčce

def update_graph():
    if not odemceno or krivka is None:
        return
    Fg = m_motor * cfg['g'] / 1000   # v kN
    tiha.data = [[0, Fg], [L_MAX, Fg]]
    Fm = cfg['max_sila'] / 1000
    tym.data = [[0, Fm], [L_MAX, Fm]]
    a = a1()
    if a <= 0:
        krivka.data = []
        bod.data = []
        return
    pts = []
    x = a / 2
    while x <= L_MAX:
        pts.append([x, Fg * a / x])
        x += 0.05
    krivka.data = pts
    bod.data = [[L, Fg * a / L]]

def stav(msg, barva):
    wt_stav.text = "<span style='color:" + barva + ";font-weight:bold'>" + msg + "</span>"

def zapis_pokus(vysl):
    global pokusy, log_text
    pokusy += 1
    log_text = "Pokus " + str(pokusy) + ": balvan " + f2(abs(xB)) + " m " + strana() + " od motoru, <i>L</i> = " + f2(L) + " m, <i>m</i> = " + f0(m_motor) + " kg – " + vysl + "<br>" + log_text
    wt_log.text = log_text

def cas_zbyva():
    return CAS_LIMIT - (clock() - cas_start)

# ===== OVLÁDÁNÍ =====
def zvol_skupinu(m):
    global cfg, m_motor, pokusy, log_text, cas_start, odemceno
    cfg = VARIANTY[m.index]
    m_motor = min(cfg['m_motor'], MAX_M)
    pokusy = 0
    log_text = ''
    wt_log.text = ''
    odemceno = False
    btn_graf.disabled = True
    if krivka is not None:
        krivka.data = []
        tiha.data = []
        tym.data = []
        bod.data = []
    cas_start = clock()
    reset()

def posun_balvan(s):
    global xB
    if mode != 'idle':
        sl_xb.value = xB
        return
    xB = s.value
    update_geometry()
    update_info()

def zmena_delky(s):
    global L
    if mode != 'idle':
        sl_L.value = L
        return
    L = s.value
    update_geometry()
    update_info()

def zvednout(b):
    global mode, t, theta_cil, vysledek
    if mode != 'idle':
        return
    if cas_zbyva() <= 0:
        stav("Čas vypršel!", "#b00000")
        return
    t = 0
    chyba = chyba_geometrie()
    if chyba != "":
        stav(chyba, "#b00000")
        zapis_pokus("páka nefunguje")
        return
    theta_cil = uhel_max()
    h = zdvih_motoru(theta_cil)
    if potrebna_sila() > cfg['max_sila']:
        mode = 'shake'
        vysledek = 'sila'
        stav("Tlačíte ze všech sil… páka se jen zachvěla. Síla týmu nestačí!", "#b00000")
        zapis_pokus("síla nestačí")
    elif h < cfg['potrebny_zdvih']:
        mode = 'lift'
        vysledek = 'zdvih'
        stav("Zvedáme…", "#005a9e")
    else:
        mode = 'lift'
        vysledek = 'ok'
        stav("Zvedáme…", "#005a9e")

def reset(b=None):
    global mode, theta, t
    mode = 'idle'
    theta = 0
    t = 0
    crate.pos = vec(CRATE0)
    sl_xb.value = xB
    sl_L.value = L
    update_geometry()
    update_info()
    stav("Umístěte balvan, zvolte délku tyče a stiskněte Zvednout.", "#333333")

def mys_x():
    p = scene.mouse.project(normal=vec(0, 1, 0), point=vec(0, Y_BAR, 0))
    if p is None:
        return scene.mouse.pos.x
    return p.x

def mouse_down():
    global dragging
    if mode != 'idle':
        return
    p = scene.mouse.pick
    if p is rock or abs(mys_x() - xB) < 0.5:
        dragging = True

def mouse_move():
    global xB
    if not dragging:
        return
    xB = max(XB_MIN, min(XB_MAX, round(mys_x() * 20) / 20))
    sl_xb.value = xB
    update_geometry()
    update_info()

def mouse_up():
    global dragging
    dragging = False

scene.bind('mousedown', mouse_down)
scene.bind('mousemove', mouse_move)
scene.bind('mouseup', mouse_up)

# ===== GRAF (odemkne se až po úspěchu) =====
gr = None
krivka = None
tiha = None
bod = None
tym = None
odemceno = False

def vykresli_graf(b):
    global gr, krivka, tiha, bod, tym, odemceno
    if gr is None:
        gr = graph(title="<b>Čím dál od osy tlačíte, tím menší sílu potřebujete</b>",
                   xtitle="rameno síly (vzdálenost od balvanu, kde tým tlačí) &nbsp; <i>a</i><sub>2</sub>/m",
                   ytitle="potřebná síla &nbsp; <i>F</i>/kN   (1 kN = 1 000 N)",
                   width=760, height=380, xmin=0, xmax=L_MAX)
        krivka = gcurve(color=color.blue, width=3, label="síla potřebná ke zvednutí motoru")
        tiha = gcurve(color=color.red, width=2, label="tíhová síla motoru – tolik bychom zvedali bez páky")
        tym = gcurve(color=vec(0, 0.6, 0), width=2, label="největší síla vašeho týmu")
        bod = gdots(color=vec(1, 0.5, 0), radius=7, label="vaše tyč")
        wt_graf.text = GRAF_TEXT
        btn_zapis.disabled = False
    odemceno = True
    GRAF[0] = True

# ===== UI POD SCÉNOU =====
scene.append_to_caption("\n")
wt_cas = wtext(text="")
scene.append_to_caption("\n\n")
menu(choices=['Skupina 1', 'Skupina 2', 'Skupina 3', 'Skupina 4'], bind=zvol_skupinu)
scene.append_to_caption(" &nbsp; ")
w_m = wtext(text="")
scene.append_to_caption("\n\nPoloha balvanu (nebo táhněte balvan myší): ")
sl_xb = slider(min=XB_MIN, max=XB_MAX, value=xB, step=0.05, length=380, bind=posun_balvan)
wt_xb = wtext(text="")
scene.append_to_caption("\n\nDélka tyče: ")
sl_L = slider(min=L_MIN, max=L_MAX, value=L, step=0.05, length=380, bind=zmena_delky)
wt_L = wtext(text="")
scene.append_to_caption("\n\n")
button(text="Zvednout", bind=zvednout)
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

# ===== GRAF A TEORIE =====
def ukaz_zapis(b):
    if wt_teorie.text == "":
        wt_teorie.text = TEORIE
        b.text = "Skrýt zápis"
    else:
        wt_teorie.text = ""
        b.text = "Zápis"

wt_graf = wtext(pos=print_anchor, text="")
wtext(pos=print_anchor, text="<br>")
btn_zapis = button(pos=print_anchor, text="Zápis", bind=ukaz_zapis, disabled=True)
wtext(pos=print_anchor, text="<br><br>")
wt_teorie = wtext(pos=print_anchor, text="")

reset()

# ===== ANIMACE =====
dt = 1 / 60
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
    if mode == 'lift':
        t += dt
        s = min(1, t / 2.0)
        theta = theta_cil * s * s * (3 - 2 * s)
        update_geometry()
        if s >= 1:
            t = 0
            if vysledek == 'ok':
                mode = 'slide'
            else:
                mode = 'wiggle'
    elif mode == 'slide':
        t += dt
        s = min(1, t / 1.5)
        crate.pos = CRATE0 + vec(0, 0, (CRATE_Z_END - CRATE0.z) * s * s * (3 - 2 * s))
        if s >= 1:
            mode = 'done'
            stav("ÚSPĚCH! Motor je zvednutý o " + f1(zdvih_motoru(theta) * 100) + " cm a bedna se zásobami je venku! Teď si můžete vykreslit graf.", "#007a00")
            zapis_pokus("ÚSPĚCH")
            btn_graf.disabled = False
    elif mode == 'wiggle':
        t += dt
        crate.pos = CRATE0 + vec(0, 0, -0.04 * abs(sin(12 * t)))
        if t >= 1.2:
            crate.pos = vec(CRATE0)
            mode = 'done'
            stav("Motor se zvedl jen o " + f1(zdvih_motoru(theta) * 100) + " cm – bedna pořád nejde vytáhnout. Potřebujete větší zdvih!", "#b06000")
            zapis_pokus("malý zdvih (" + f1(zdvih_motoru(theta) * 100) + " cm)")
    elif mode == 'shake':
        t += dt
        theta = radians(1.2) * abs(sin(30 * t)) * max(0, 1 - t / 1.5)
        update_geometry()
        if t >= 1.5:
            theta = 0
            update_geometry()
            mode = 'idle'
