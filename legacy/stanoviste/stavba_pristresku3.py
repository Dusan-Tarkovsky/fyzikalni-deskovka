Web VPython 3.2
# Trosečníci mechaniky – Stanoviště 3: Stavba přístřešku (stavebnice + test prostředí)
# Žáci klikají na body (uzly) a spojují je špejlemi. Spoje jsou z provázku = kloubové,
# takže čtyřúhelník se zkosí a drží jen trojúhelníky (příhradová konstrukce).
# Tuhost se počítá z matice tuhosti: konstrukce je tuhá, když hodnost matice = 2 × počet volných uzlů.
# Test prostředí: 1) zátěž na střechu, 2) náraz větru, 3) déšť 10 s – zásoby musí zůstat v suchu.

# ===== KONFIGURACE SKUPIN =====
VARIANTY = [
    {'nazev': 'Skupina 1', 'spejle': 20, 'kryti': 0.7},
    {'nazev': 'Skupina 2', 'spejle': 20, 'kryti': 0.7},
    {'nazev': 'Skupina 3', 'spejle': 20, 'kryti': 1.1},
    {'nazev': 'Skupina 4', 'spejle': 20, 'kryti': 0.7}
]
NX = 5              # sloupce uzlů
NY = 4              # řady uzlů (řada 0 = zem)
DX = 0.75           # délka jedné špejle (vodorovně / svisle)
X0 = -1.5
Y_STRECHA = 2       # střecha musí být aspoň v řadě 2 (podchozí výška)
ZF = 0.45           # přední rám
ZB = -0.45          # zadní rám (kopie)
CAS_LIMIT = 10 * 60

# ===== STAV =====
cfg = VARIANTY[0]
mode = 'idle'
vybrany = -1
spejle = []          # seznam dvojic (a, b), a < b
obj_spejle = []      # objekty ke každé špejli: [predni, zadni, strecha nebo None]
t = 0
vysledek = ''
pokusy = 0
log_text = ''
cas_start = clock()
mokro = 0

def f2(x):
    return ",".join("{:.2f}".format(x).split("."))

def uzel_pos(k):
    i = k % NX
    j = int(k / NX)
    return vec(X0 + i * DX, j * DX, 0)

def ij(k):
    return [k % NX, int(k / NX)]

def sousede(a, b):
    pa = ij(a)
    pb = ij(b)
    di = abs(pa[0] - pb[0])
    dj = abs(pa[1] - pb[1])
    if di > 1 or dj > 1 or (di == 0 and dj == 0):
        return False
    if pa[1] == 0 and pb[1] == 0:
        return False      # špejle ležící na zemi nic nedrží
    return True

def je_strecha(s):
    pa = ij(s[0])
    pb = ij(s[1])
    return pa[1] >= Y_STRECHA and pb[1] >= Y_STRECHA and pa[0] != pb[0]

# ===== SCÉNA =====
scene.width = 960
scene.height = 520
scene.background = vec(0.62, 0.82, 0.98)
scene.center = vec(0, 1.0, 0)
scene.forward = vec(0.2, -0.2, -1)
scene.range = 2.6
scene.caption = ""
scene.userspin = False
distant_light(direction=vec(0.3, 1, 0.6), color=color.gray(0.5))

box(pos=vec(0, -0.1, 0), size=vec(20, 0.2, 14), color=vec(1, 0.92, 0.7), shininess=0)
box(pos=vec(0, -0.15, -10), size=vec(40, 0.2, 8), color=vec(0.1, 0.5, 0.75))
for n in range(45):
    sh = 0.45 + 0.3 * random()
    px = -6 + 12 * random()
    pz = -4 + 7 * random()
    if abs(px) < 2.2 and abs(pz) < 1.2:
        pz = pz + 2.6
    sphere(pos=vec(px, 0, pz), radius=0.02 + 0.04 * random(), color=vec(sh, sh * 0.97, sh * 0.92))

def palma(x, z, vyska):
    cylinder(pos=vec(x, 0, z), axis=vec(0.25, vyska, 0), radius=0.12, color=vec(0.55, 0.4, 0.25))
    vrch = vec(x + 0.25, vyska, z)
    for k in range(7):
        a = 2 * pi * k / 7
        box(pos=vrch + vec(0.6 * cos(a), -0.15, 0.6 * sin(a)), size=vec(1.3, 0.04, 0.3),
            axis=vec(cos(a), -0.25, sin(a)), color=vec(0.15, 0.55, 0.2))
palma(-4.2, -2.5, 3.6)
palma(4.0, -2.8, 3.2)
palma(-3.0, -4.0, 4.0)
palma(5.2, -1.2, 3.8)

# chráněný prostor se zásobami
rohoz = box(pos=vec(0, 0.01, 0), size=vec(1.4, 0.02, 0.8), color=vec(0.75, 0.65, 0.35))
bedna = box(pos=vec(0, 0.17, 0), size=vec(0.5, 0.32, 0.4), color=vec(0.6, 0.4, 0.2))
BEDNA_C = vec(0.6, 0.4, 0.2)

# uzly (klikací) – jen přední rám
uzly = []
for k in range(NX * NY):
    p = uzel_pos(k)
    if ij(k)[1] == 0:
        c = vec(0.35, 0.22, 0.1)    # kolík v zemi
    else:
        c = vec(0.95, 0.95, 0.95)
    uzly.append(sphere(pos=p + vec(0, 0, ZF), radius=0.07, color=c))
    if ij(k)[1] == 0:
        cylinder(pos=p + vec(0, -0.1, ZB), axis=vec(0, 0.12, 0), radius=0.03, color=vec(0.35, 0.22, 0.1))
UZEL_C = vec(0.95, 0.95, 0.95)
uzel_akt = []
for k in range(NX * NY):
    uzel_akt.append(uzel_pos(k))   # aktuální polohy (mění se při bortění)

# test prostředí
vitr = []
for i in range(5):
    vitr.append(arrow(pos=vec(-4.5, 0.4 + 0.4 * i, -0.4 + 0.2 * i), axis=vec(1.2, 0, 0), shaftwidth=0.05,
                      color=vec(0.85, 0.9, 1), visible=False))
zatez = cylinder(pos=vec(0, 3, 0), axis=vec(0, 0.18, 0), radius=0.14, color=vec(0.8, 0.75, 0.3), visible=False)
kapky = []
for i in range(90):
    kapky.append(sphere(pos=vec(0, -5, 0), radius=0.025, color=vec(0.3, 0.55, 1), visible=False))
louze = box(pos=vec(0, 0.03, 0), size=vec(0.8, 0.02, 0.7), color=vec(0.3, 0.55, 1), opacity=0.7, visible=False)

def vytvor_objekty(s):
    o = []
    o.append(cylinder(pos=vec(0, 0, 0), axis=vec(1, 0, 0), radius=0.03, color=vec(0.85, 0.7, 0.45)))
    o.append(cylinder(pos=vec(0, 0, 0), axis=vec(1, 0, 0), radius=0.03, color=vec(0.8, 0.65, 0.4)))
    if je_strecha(s):
        o.append(box(pos=vec(0, 0, 0), size=vec(1, 0.02, ZF - ZB + 0.2), color=vec(0.92, 0.92, 0.88)))
    else:
        o.append(None)
    return o

def update_spejle():
    for n in range(len(spejle)):
        s = spejle[n]
        o = obj_spejle[n]
        pa = uzel_akt[s[0]]
        pb = uzel_akt[s[1]]
        o[0].pos = pa + vec(0, 0, ZF)
        o[0].axis = pb - pa
        o[1].pos = pa + vec(0, 0, ZB)
        o[1].axis = pb - pa
        if o[2] is not None:
            o[2].pos = (pa + pb) / 2 + vec(0, 0.04, 0)
            o[2].axis = pb - pa
            o[2].size = vec(mag(pb - pa), 0.02, ZF - ZB + 0.2)
    for k in range(NX * NY):
        uzly[k].pos = uzel_akt[k] + vec(0, 0, ZF)

# ===== VÝPOČTY: TUHOST A KRYTÍ =====
def volne_uzly():
    u = []
    for s in spejle:
        for k in s:
            if ij(k)[1] > 0 and k not in u:
                u.append(k)
    return u

def hodnost(M, ncol):
    rows = []
    for r in M:
        rows.append(r[:])
    rank = 0
    for c in range(ncol):
        piv = -1
        best = 1e-9
        for r in range(rank, len(rows)):
            if abs(rows[r][c]) > best:
                best = abs(rows[r][c])
                piv = r
        if piv < 0:
            continue
        tmp = rows[piv]
        rows[piv] = rows[rank]
        rows[rank] = tmp
        for r in range(len(rows)):
            if r != rank and abs(rows[r][c]) > 1e-12:
                f = rows[r][c] / rows[rank][c]
                for cc in range(ncol):
                    rows[r][cc] -= f * rows[rank][cc]
        rank += 1
    return rank

def je_tuha():
    u = volne_uzly()
    n = len(u)
    if n == 0:
        return True
    M = []
    for s in spejle:
        pa = uzel_pos(s[0])
        pb = uzel_pos(s[1])
        d = norm(pa - pb)
        row = []
        for q in range(2 * n):
            row.append(0)
        if s[0] in u:
            i = u.index(s[0])
            row[2 * i] = d.x
            row[2 * i + 1] = d.y
        if s[1] in u:
            i = u.index(s[1])
            row[2 * i] = -d.x
            row[2 * i + 1] = -d.y
        M.append(row)
    return hodnost(M, 2 * n) == 2 * n

def strecha_y(x):
    # nejvyšší místo střechy nad bodem x (None = tady střecha není)
    best = None
    for s in spejle:
        if je_strecha(s):
            pa = uzel_pos(s[0])
            pb = uzel_pos(s[1])
            x1 = min(pa.x, pb.x)
            x2 = max(pa.x, pb.x)
            if x >= x1 - 1e-9 and x <= x2 + 1e-9:
                y = pa.y + (pb.y - pa.y) * (x - pa.x) / (pb.x - pa.x)
                if best is None or y > best:
                    best = y
    return best

def zakryto():
    c = cfg['kryti']
    x = -c
    while x <= c + 1e-9:
        if strecha_y(x) is None:
            return False
        x += 0.05
    return True

def ma_strechu():
    for s in spejle:
        if je_strecha(s):
            return True
    return False

# ===== TEXTY =====
def update_info():
    s = "<b>" + cfg['nazev'] + " – zadání</b><br>"
    s += "Máte nejvýše <b>" + str(cfg['spejle']) + " špejlí</b>. Spoje jsou <b>kloubové</b> – tyče se v nich mohou otáčet.<br>"
    s += "Hnědé body jsou kolíky v zemi, bílé body jsou volné uzly. Špejle spojí jen dva sousední body, i šikmo.<br>"
    s += "<b>Jak postavit střechu:</b> spojte špejlí sousední body ve 3. nebo 4. řadě, vodorovně nebo šikmo – na tyto špejle se položí střecha.<br>"
    s += "Střecha musí zakrýt zásoby: celý pruh <b>" + f2(2 * cfg['kryti']) + " m</b> uprostřed.<br>"
    s += "Test: na střechu položíme zátěž, pak foukne vichřice a 10 s prší."
    wt_info.text = s
    wt_poc.text = "Použito špejlí: <b>" + str(len(spejle)) + " / " + str(cfg['spejle']) + "</b> &nbsp; Volných uzlů: <b>" + str(len(volne_uzly())) + "</b>"
    rohoz.size = vec(2 * cfg['kryti'], 0.02, 0.8)

def stav(msg, barva):
    wt_stav.text = "<span style='color:" + barva + ";font-weight:bold'>" + msg + "</span>"

def zapis_pokus(vysl):
    global pokusy, log_text
    pokusy += 1
    log_text = "Pokus " + str(pokusy) + ": " + str(len(spejle)) + " špejlí, " + str(len(volne_uzly())) + " volných uzlů – " + vysl + "<br>" + log_text
    wt_log.text = log_text

def cas_zbyva():
    return CAS_LIMIT - (clock() - cas_start)

# ===== STAVĚNÍ MYŠÍ =====
def najdi_uzel():
    p = scene.mouse.pick
    if p is not None:
        for k in range(len(uzly)):
            if uzly[k] is p:
                return k
    m = scene.mouse.project(normal=vec(0, 0, 1), point=vec(0, 0, ZF))
    if m is None:
        return -1
    best = -1
    bd = 0.2
    for k in range(NX * NY):
        d = mag(vec(m.x, m.y, 0) - uzel_pos(k))
        if d < bd:
            bd = d
            best = k
    return best

def klik():
    global vybrany
    if mode != 'idle':
        return
    k = najdi_uzel()
    if k < 0:
        return
    if vybrany < 0:
        vybrany = k
        uzly[k].color = vec(1, 0.5, 0)
        stav("Vybrán bod – klikněte na sousední bod, kam vede špejle (opětovné spojení špejli odebere).", "#005a9e")
        return
    a = min(vybrany, k)
    b = max(vybrany, k)
    if ij(vybrany)[1] > 0:
        uzly[vybrany].color = UZEL_C
    else:
        uzly[vybrany].color = vec(0.35, 0.22, 0.1)
    vybrany = -1
    if a == b:
        stav("Výběr zrušen.", "#333333")
        return
    for n in range(len(spejle)):
        if spejle[n][0] == a and spejle[n][1] == b:
            for o in obj_spejle[n]:
                if o is not None:
                    o.visible = False
            spejle.pop(n)
            obj_spejle.pop(n)
            update_info()
            stav("Špejle odebrána.", "#333333")
            return
    if not sousede(a, b):
        stav("Tyhle body špejle nespojí – špejle sahá jen k sousednímu bodu (i šikmo) a na zemi nic nedrží.", "#b06000")
        return
    if len(spejle) >= cfg['spejle']:
        stav("Došly vám špejle! Nějakou odeberte (klikněte znovu na její dva konce).", "#b06000")
        return
    s = [a, b]
    spejle.append(s)
    obj_spejle.append(vytvor_objekty(s))
    update_spejle()
    update_info()
    stav("Špejle přidána.", "#333333")

scene.bind('mousedown', klik)

# ===== OVLÁDÁNÍ =====
def smaz_vse():
    global spejle, obj_spejle
    for o3 in obj_spejle:
        for o in o3:
            if o is not None:
                o.visible = False
    spejle = []
    obj_spejle = []

def zvol_skupinu(m):
    global cfg, pokusy, log_text, cas_start
    cfg = VARIANTY[m.index]
    pokusy = 0
    log_text = ''
    wt_log.text = ''
    cas_start = clock()
    smaz_vse()
    obnov()

def obnov(b=None):
    global mode, t, vybrany
    mode = 'idle'
    t = 0
    for k in range(NX * NY):
        uzel_akt[k] = uzel_pos(k)
        if ij(k)[1] > 0:
            uzly[k].color = UZEL_C
        else:
            uzly[k].color = vec(0.35, 0.22, 0.1)
    vybrany = -1
    for a in vitr:
        a.visible = False
    for kp in kapky:
        kp.visible = False
    zatez.visible = False
    louze.visible = False
    bedna.color = BEDNA_C
    update_spejle()
    update_info()
    stav("Stavějte: klikněte na bod a pak na sousední bod – vznikne špejle.", "#333333")

def zbourat(b):
    if mode != 'idle' and mode != 'done':
        return
    smaz_vse()
    obnov()

def test(b):
    global mode, t, vysledek
    if mode != 'idle':
        return
    if cas_zbyva() <= 0:
        stav("Čas vypršel!", "#b00000")
        return
    strecha_ok = ma_strechu()
    tuha = je_tuha()
    kryto = zakryto()
    if not strecha_ok:
        stav("Přístřešek nemá střechu v podchozí výšce – položte špejle mezi body aspoň ve 3. řadě.", "#b06000")
        return
    if not tuha:
        vysledek = 'zbortil'
    elif not kryto:
        vysledek = 'kryti'
    else:
        vysledek = 'ok'
    t = 0
    zatez.visible = True
    zatez.pos = vec(0, 3.2, 0)
    mode = 'zatez'
    stav("Pokládáme zátěž na střechu…", "#005a9e")

# ===== UI POD SCÉNOU =====
scene.append_to_caption("\n")
wt_cas = wtext(text="")
scene.append_to_caption("\n\n")
menu(choices=['Skupina 1', 'Skupina 2', 'Skupina 3', 'Skupina 4'], bind=zvol_skupinu)
scene.append_to_caption(" &nbsp; ")
wt_poc = wtext(text="")
scene.append_to_caption("\n\n")
button(text="Test prostředí", bind=test)
scene.append_to_caption(" ")
button(text="Postavit znovu (opravit)", bind=obnov)
scene.append_to_caption(" ")
button(text="Zbourat vše", bind=zbourat)
scene.append_to_caption("\n\n")
wt_stav = wtext(text="")
scene.append_to_caption("\n\n")
wt_info = wtext(text="")
scene.append_to_caption("\n\n<b>Záznam pokusů:</b><br>")
wt_log = wtext(text="")
scene.append_to_caption("\n\n")

obnov()

# ===== ANIMACE =====
dt = 1 / 60
posledni_cas = -1

def nova_kapka(kp):
    kp.pos = vec(-2.0 + 4.0 * random(), 3 + 1.5 * random(), -0.4 + 0.8 * random())
    kp.visible = True

def bortit(s):
    # kloubová konstrukce se zkosí a spadne
    for k in range(NX * NY):
        p = uzel_pos(k)
        if ij(k)[1] > 0 and k in volne_uzly():
            uzel_akt[k] = p + vec(0.9 * s * p.y, -0.55 * s * p.y, 0)
    update_spejle()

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

    if mode == 'zatez':
        t += dt
        yc = strecha_y(0)
        if yc is None:
            yc = 0.4
        zatez.pos.y = max(yc + 0.06, 3.2 - 3 * t)
        if zatez.pos.y <= yc + 0.06:
            t = 0
            for a in vitr:
                a.visible = True
            mode = 'vitr'
            stav("Zátěž leží na střeše. Přichází vichřice!", "#005a9e")

    elif mode == 'vitr':
        t += dt
        for a in vitr:
            a.pos.x = -4.5 + ((t * 3 + a.pos.y) % 3)
        if vysledek == 'zbortil':
            s = min(1, t / 1.8)
            bortit(s * s)
            zatez.pos = vec(0.9 * s * s * 2.0, max(0.1, zatez.pos.y - 2 * dt), 0)
            if t >= 2.0:
                mode = 'done'
                for a in vitr:
                    a.visible = False
                stav("Přístřešek se zbortil! Někde je čtyřúhelník, který vítr zkosil, nebo uzel držený méně než dvěma tyčemi. Přidejte trojúhelníky (šikmé vzpěry).", "#b00000")
                zapis_pokus("zbortil se")
        else:
            sx = 0.02 * sin(25 * t) * max(0, 1 - t / 2)
            for k in range(NX * NY):
                p = uzel_pos(k)
                uzel_akt[k] = p + vec(sx * p.y, 0, 0)
            update_spejle()
            if t >= 2.0:
                for k in range(NX * NY):
                    uzel_akt[k] = uzel_pos(k)
                update_spejle()
                for a in vitr:
                    a.visible = False
                for kp in kapky:
                    nova_kapka(kp)
                mokro = 0
                t = 0
                mode = 'dest'

    elif mode == 'dest':
        t += dt
        stav("Konstrukce drží! Prší… přístřešek stojí už " + str(int(t)) + " s z 10 s", "#005a9e")
        for kp in kapky:
            if not kp.visible:
                continue
            kp.pos.y -= 4 * dt
            ys = strecha_y(kp.pos.x)
            if ys is not None and kp.pos.y <= ys + 0.05 and kp.pos.y > ys - 0.2:
                if t < 9.5:
                    nova_kapka(kp)
                else:
                    kp.visible = False
            elif kp.pos.y <= 0.03:
                if abs(kp.pos.x) < cfg['kryti'] and abs(kp.pos.z) < 0.4:
                    mokro += 1
                if t < 9.5:
                    nova_kapka(kp)
                else:
                    kp.visible = False
        if mokro > 8:
            louze.visible = True
            bedna.color = vec(0.4, 0.27, 0.15)
        if t >= 10:
            for kp in kapky:
                kp.visible = False
            mode = 'done'
            if vysledek == 'ok':
                stav("ÚSPĚCH! Přístřešek vydržel zátěž, vichřici i 10 s deště a zásoby jsou v suchu. Získáváte kartu „PŘÍSTŘEŠEK ZAJIŠTĚN“!", "#007a00")
                zapis_pokus("ÚSPĚCH – PŘÍSTŘEŠEK ZAJIŠTĚN")
            else:
                stav("Konstrukce vydržela, ale střecha nezakryje celé zásoby – na kraj prší! Rozšiřte střechu.", "#b06000")
                zapis_pokus("drží, ale zatéká")
