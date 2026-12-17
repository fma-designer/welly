#!/usr/bin/env python3
"""
Importa o mapa de turmas do estúdio «Pausa» (folha com um separador por mês) e a lista de membros (nusers.xls)
para o estúdio de demonstração «Pausa».

    pip install openpyxl xlrd

    python3 scripts/importar-pausa.py <mapa.xlsx> <nusers.xls>
        Anonimizado → shared/pausa.json (é o que está no repositório e na pré-visualização).
        Turmas, horários, lotações e quem está em que turma em cada mês são os reais; nomes, emails, telefones,
        datas de nascimento, professores e observações são trocados por fictícios.

    python3 scripts/importar-pausa.py <mapa.xlsx> <nusers.xls> --reais shared/pausa.local.json
        Dados reais, só neste computador: shared/pausa.local.json está no .gitignore e, quando existe, a app usa-o
        em vez do anonimizado. Nunca o envies para o repositório.
"""
import json
import random
import re
import sys
import unicodedata

import openpyxl
import xlrd

# Separadores da folha e o mês a que correspondem. «08_25» foi refeito; «FÉRIAS 2026» é o horário de verão (julho e agosto).
SHEETS = [
    ('06_25', '2025-06'), ('07_25', '2025-07'), ('Refeito -08_25', '2025-08'), ('11_25', '2025-11'), ('12_25', '2025-12'),
    ('01_26', '2026-01'), ('0226', '2026-02'), ('0326', '2026-03'), ('0426', '2026-04'), ('0526', '2026-05'), ('0626', '2026-06'),
    ('FÉRIAS 2026', '2026-07'), ('FÉRIAS 2026', '2026-08'), ('Setembro26', '2026-09'), ('Outubro26', '2026-10'), ('Novembro', '2026-11'),
    ('Dezembro26', '2026-12'), ('Janeiro27', '2027-01'),
]
MODALITIES = {
    'maquinas': {'name': 'Pilates Máquinas', 'color': '#AB9FF2', 'capacity': 4, 'description': 'Reformer, Cadillac e Chair em grupos de quatro.'},
    'fusion': {'name': 'Fusion', 'color': '#F4A7C3', 'capacity': 4, 'description': 'Pilates com treino funcional e mobilidade.'},
    'barre': {'name': 'Barre', 'color': '#8FD3C1', 'capacity': 4, 'description': 'Barra, Pilates e dança, em grupo pequeno.'},
}
HEADER = re.compile(r'^\s*(\d)\s*º?\s*f\b|^\s*s[áa]bado', re.I)
NOT_TEACHER = re.compile(r'maquina|fusion|barre|sabado|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|ferias')
SKIP_NAME = re.compile(r'^(vaga|-+|\?+|observa)', re.I)


def norm(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z ]', '', re.sub(r'\s+', ' ', s)).strip()


def clean_name(v):
    if not isinstance(v, str):
        return None
    s = re.sub(r'\(.*?\)|\?+', '', v)
    s = re.sub(r'\s+', ' ', s).strip(' .-')
    if not s or SKIP_NAME.match(s) or len(s) < 2 or any(ch.isdigit() for ch in s):
        return None
    return ' '.join(w if w.isupper() and len(w) <= 3 else w[:1].upper() + w[1:].lower() for w in s.split(' '))


def parse_header(text):
    t = text.strip()
    low = t.lower()
    if 'fecha' in low:
        return None
    m = re.match(r'^\s*(\d)', t)
    weekday = int(m.group(1)) - 1 if m else 6  # 2.ª feira = 1 … 6.ª = 5; sábado = 6
    if not 1 <= weekday <= 6:
        return None
    tm = re.search(r'(\d{1,2})\s*[:h]\s*(\d{2})', t) or re.search(r'(\d{1,2})\s*h\b', t)
    if not tm:
        return None
    hh = int(tm.group(1))
    mm = int(tm.group(2)) if tm.lastindex and tm.lastindex >= 2 else 0
    modality = 'fusion' if 'fusion' in low else 'barre' if 'barre' in low else 'maquinas'
    # Professor: o que vem depois da hora (ou de «Prof:»), antes da modalidade.
    rest = t[tm.end():]
    rest = re.sub(r'(?i)prof\s*:?', '', rest)
    parts = [p.strip(' ,') for p in re.split(r'-', rest) if p.strip(' ,')]
    teacher = None
    for p in parts:
        if NOT_TEACHER.search(norm(p)) or re.search(r'\d', p):
            continue
        teacher = clean_name(p)
        if teacher:
            break
    if not teacher:
        before = [p.strip() for p in re.split(r'-', t[:tm.start()]) if p.strip()]
        for p in before[1:]:
            if NOT_TEACHER.search(norm(p)):
                continue
            teacher = clean_name(re.sub(r'(?i)prof\s*:?', '', p))
            if teacher:
                break
    return {'weekday': weekday, 'time': f'{hh:02d}:{mm:02d}', 'modality': modality, 'teacher': teacher or 'Equipa'}


def read_sheet(ws):
    grid = {(c.row, c.column): c.value for row in ws.iter_rows() for c in row if c.value is not None}
    blocks = []
    for (r, c), v in sorted(grid.items()):
        if not (isinstance(v, str) and HEADER.search(v)):
            continue
        h = parse_header(v)
        if not h:
            continue
        people = []
        for rr in range(r + 1, r + 8):
            n = grid.get((rr, c))
            if not isinstance(n, (int, float)) or not 1 <= n <= 8:
                if people or rr > r + 2:
                    break
                continue
            name = clean_name(grid.get((rr, c + 1)))
            obs = grid.get((rr, c + 2))
            if name:
                people.append((name, obs.strip() if isinstance(obs, str) else ''))
        blocks.append({**h, 'people': people})
    return blocks


def status_from(obs):
    o = norm(obs)
    if 'cancel' in o or 'desist' in o or 'sai ' in o + ' ':
        return 'cancela'
    if 'suspen' in o:
        return 'suspensa'
    if 'inicia' in o or 'comeca' in o:
        return 'antes'
    return 'ativo'


def main():
    args = sys.argv[1:]
    real = '--reais' in args
    dest = args[args.index('--reais') + 1] if real else 'shared/pausa.json'
    mapa, nusers = [a for a in args if not a.startswith('--') and a != dest][:2]

    wb = openpyxl.load_workbook(mapa, data_only=True)
    members = {}
    sh = xlrd.open_workbook(nusers, encoding_override='cp1252').sheet_by_index(0)
    head = [str(x).strip() for x in sh.row_values(0)]
    for i in range(1, sh.nrows):
        row = dict(zip(head, sh.row_values(i)))
        name = clean_name(str(row.get('nome', '')))
        if name:
            b = re.match(r'(\d{1,2})/(\d{1,2})/(\d{4})', str(row.get('data_nasc', '')).strip())
            members[norm(name)] = {'gender': str(row.get('sexo', '')).strip().upper()[:1], 'birth': f'{b.group(3)}-{int(b.group(2)):02d}-{int(b.group(1)):02d}' if b else '', 'email': str(row.get('email', '')).strip()}

    clients, index = [], {}

    def client_for(name):
        key = norm(name)
        toks = key.split(' ')
        short = f'{toks[0]} {toks[-1]}' if len(toks) > 1 else key
        for k in (key, short):
            if k in index:
                return index[k]
        # Junta grafias diferentes da mesma pessoa (ex.: só o primeiro nome noutro mês) quando não há ambiguidade.
        same_first = [i for k, i in index.items() if k.split(' ')[0] == toks[0] and (len(toks) == 1 or len(k.split(' ')) == 1)]
        if len(set(same_first)) == 1:
            i = same_first[0]
            if len(toks) > len(clients[i]['name'].split(' ')):
                clients[i]['name'] = name
            index[key] = index[short] = i
            return i
        m = members.get(key) or next((v for k, v in members.items() if k.split(' ')[0] == toks[0] and k.split(' ')[-1] == toks[-1]), None)
        clients.append({'name': name, 'email': (m or {}).get('email', ''), 'gender': (m or {}).get('gender', ''), 'birth': (m or {}).get('birth', ''), 'months': [None] * len(SHEETS), 'notes': []})
        index[key] = index[short] = len(clients) - 1
        return len(clients) - 1

    series, teachers, tkeys = {}, [], []
    for col, (sheet, _) in enumerate(SHEETS):
        if sheet not in wb.sheetnames:
            continue
        for b in read_sheet(wb[sheet]):
            tkey = re.sub(r'(.)\1', r'\1', norm(b['teacher'])).rstrip('e')
            if tkey not in tkeys:
                tkeys.append(tkey)
                teachers.append(b['teacher'])
            key = (b['modality'], b['weekday'], b['time'])
            s = series.setdefault(key, {'modality': b['modality'], 'weekday': b['weekday'], 'time': b['time'], 'teacher': tkeys.index(tkey), 'months': {}})
            s['teacher'] = tkeys.index(tkey)
            for name, obs in b['people']:
                i = client_for(name)
                st = status_from(obs)
                prev = clients[i]['months'][col]
                order = ['antes', 'cancela', 'suspensa', 'ativo']
                clients[i]['months'][col] = st if prev is None or order.index(st) > order.index(prev) else prev
                if obs and col == len(SHEETS) - 2:
                    clients[i]['notes'].append(obs)
                if st in ('ativo', 'suspensa'):
                    s['months'].setdefault(col, []).append(i)

    # Turmas: as do mês atual (dezembro de 2026); quem lá está fica inscrito.
    cur = len(SHEETS) - 2
    out_series = [{'modality': s['modality'], 'weekday': s['weekday'], 'time': s['time'], 'teacher': s['teacher'], 'clients': sorted(set(s['months'].get(cur, [])))}
                  for s in series.values() if cur in s['months'] or any(c >= cur for c in s['months'])]
    # Turmas sem professor no cabeçalho ficam com quem dá mais turmas.
    if 'Equipa' in teachers:
        eq = teachers.index('Equipa')
        top = max(set(s['teacher'] for s in out_series) - {eq}, key=lambda t: sum(s['teacher'] == t for s in out_series))
        for s in out_series:
            if s['teacher'] == eq:
                s['teacher'] = top
    used_t = sorted({s['teacher'] for s in out_series})
    for s in out_series:
        s['teacher'] = used_t.index(s['teacher'])
    teachers = [teachers[i] for i in used_t]
    weekly = [[0] * len(SHEETS) for _ in clients]
    for s in series.values():
        for col, ids in s['months'].items():
            for i in ids:
                weekly[i][col] += 1

    data = {
        'anonymized': not real,
        'months': [m for _, m in SHEETS],
        'modalities': {k: v for k, v in MODALITIES.items() if any(s['modality'] == k for s in out_series)},
        'teachers': teachers,
        'series': sorted(out_series, key=lambda s: (s['weekday'], s['time'])),
        'clients': [{'name': c['name'], 'email': c['email'], 'phone': '', 'gender': c['gender'], 'birthDate': c['birth'], 'months': c['months'], 'weekly': weekly[i], 'notes': '; '.join(c['notes'])} for i, c in enumerate(clients)],
    }
    if not real:
        anonymize(data, members)
    with open(dest, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    act = sum(1 for c in data['clients'] if c['months'][cur] in ('ativo', 'suspensa'))
    print(f"{dest}: {len(data['clients'])} clientes ({act} no mês atual), {len(data['series'])} turmas, {len(data['teachers'])} professores, anonimizado={not real}")


FIRST_F = ['Beatriz', 'Carolina', 'Inês', 'Leonor', 'Mariana', 'Sofia', 'Rita', 'Joana', 'Teresa', 'Clara', 'Helena', 'Luísa', 'Marta', 'Raquel', 'Sara', 'Vera', 'Filipa', 'Patrícia', 'Sónia', 'Cláudia', 'Daniela', 'Íris', 'Laura', 'Mafalda', 'Rosa', 'Susana', 'Tânia', 'Vanessa', 'Yara', 'Lúcia']
FIRST_M = ['Afonso', 'Bernardo', 'Diogo', 'Duarte', 'Gonçalo', 'Henrique', 'Hugo', 'Luís', 'Miguel', 'Nuno', 'Ricardo', 'Tiago', 'Vasco', 'André', 'Bruno']
LAST = ['Almeida', 'Antunes', 'Baptista', 'Brito', 'Campos', 'Cardoso', 'Correia', 'Coelho', 'Faria', 'Figueiredo', 'Fonseca', 'Freitas', 'Guerreiro', 'Leal', 'Lobo', 'Macedo', 'Matos', 'Moreira', 'Morais', 'Nogueira', 'Pacheco', 'Pinto', 'Quintela', 'Ramos', 'Reis', 'Rocha', 'Sampaio', 'Seixas', 'Tavares', 'Teixeira', 'Valente', 'Vieira']
TEACHERS = ['Joana Lemos', 'Catarina Brás', 'Rita Seabra', 'Inês Matias', 'Sara Quintas', 'Mafalda Rego', 'Clara Viegas', 'Teresa Lago', 'Vera Ventura', 'Filipa Neto', 'Laura Calado', 'Yara Mendonça', 'Íris Galvão', 'Susana Bragança', 'Daniela Prates', 'Rosa Amaral']


def anonymize(data, members):
    rnd = random.Random(20261217)
    real = {norm(c['name']) for c in data['clients']} | set(members)
    real_tokens = {t for k in real for t in k.split(' ') if len(t) > 2}
    # Primeiros nomes fictícios que não sejam apelido nem segundo nome de ninguém real, nem nome de um professor real.
    later = {t for k in real for t in k.split(' ')[1:]} | {norm(t).split(' ')[0] for t in data['teachers']}
    first_f = [n for n in FIRST_F if norm(n) not in later]
    first_m = [n for n in FIRST_M if norm(n) not in later]
    real_births = {c['birthDate'] for c in data['clients'] if c['birthDate']} | {m['birth'] for m in members.values() if m['birth']}
    used = set()
    for c in data['clients']:
        male = c['gender'] == 'M'
        while True:
            name = f"{rnd.choice(first_m if male else first_f)} {rnd.choice(LAST)}"
            key = norm(name)
            # Nunca um nome real nem um apelido real.
            if key not in used and key not in real and norm(name.split(' ')[1]) not in real_tokens:
                used.add(key)
                break
        c['name'] = name
        slug = norm(name).replace(' ', '.')
        c['email'] = f'{slug}@exemplo.pt'
        c['phone'] = f'+351 9{rnd.choice("1236")}{rnd.randint(0, 9)} {rnd.randint(100, 999)} {rnd.randint(100, 999)}'
        m = re.search(r'(\d{4})', c['birthDate'] or '')
        year = (int(m.group(1)) if m else rnd.randint(1965, 1998)) + rnd.randint(-3, 3)
        while True:
            b = f'{year}-{rnd.randint(1, 12):02d}-{rnd.randint(1, 28):02d}'
            if b not in real_births:
                break
        c['birthDate'] = b
        c['notes'] = ''
    pool = [t for t in TEACHERS if norm(t).split(' ')[0] not in later and norm(t).split(' ')[1] not in real_tokens]
    data['teachers'] = [pool[i % len(pool)] for i in range(len(data['teachers']))]


if __name__ == '__main__':
    main()
