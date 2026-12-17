#!/usr/bin/env python3
"""
Importa a folha «Controlo de Pagamentos» (Excel usado antes do Welly) para o estúdio de demonstração «Ana Belchior».

Uso:
    python3 scripts/importar-excel.py <ficheiro.xlsx>
        Anonimizado → shared/belchior.json (é o que está no repositório e na pré-visualização).

    python3 scripts/importar-excel.py <ficheiro.xlsx> --reais shared/belchior.local.json
        Dados reais, só neste computador: shared/belchior.local.json está no .gitignore e, quando existe, a app usa-o
        em vez do anonimizado (npm run dev, npm run build:static e npm run db:reset). No Modo Demo já aberto no browser,
        usa «Repor dados demo» para ver o estúdio com os dados novos.

Precisa de Python 3 com openpyxl (pip install openpyxl).

Por omissão os nomes, telefones e emails passam a fictícios e as notas livres (que trazem dados de saúde) ficam de fora.
Mantém-se o que descreve o estúdio: modalidades, frequência, horários, e o estado de cada mês (pago, em falta,
suspensão, cancelamento, ainda não começou).
"""
import json
import random
import re
import sys
import unicodedata

import openpyxl

MONTHS = ['Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro', 'Janeiro']

# Modalidades do estúdio, pelo nome que aparece no Excel.
MODS = {
    'clinico': {'name': 'Pilates Clínico', 'color': '#6980FD', 'capacity': 6, 'description': 'Pilates clínico em grupo pequeno, com acompanhamento de perto.'},
    'maquinas': {'name': 'Pilates Máquinas', 'color': '#f59e8b', 'capacity': 4, 'description': 'Reformer, Cadillac e Chair em grupos de poucas pessoas.'},
    'stick': {'name': 'Pilates Stick', 'color': '#34d399', 'capacity': 8, 'description': 'Pilates com bastão, para postura e mobilidade.'},
    'aereo': {'name': 'Pilates Aéreo', 'color': '#38bdf8', 'capacity': 6, 'description': 'Pilates no tecido suspenso, para força e descompressão.'},
    'parto': {'name': 'Pré e pós-parto', 'color': '#c084fc', 'capacity': 6, 'description': 'Aulas adaptadas à gravidez e à recuperação pós-parto.'},
    'senior': {'name': 'Pilates Sénior', 'color': '#fbbf24', 'capacity': 8, 'description': 'Ritmo calmo, equilíbrio e força para o dia a dia.'},
    'particular': {'name': 'Sessão particular', 'color': '#f472b6', 'capacity': 1, 'description': 'Sessão individual com plano próprio.'},
}
# Preço mensal estimado por modalidade e frequência (o Excel não traz preços).
PRICE = {('clinico', 1): 45, ('clinico', 2): 75, ('maquinas', 1): 60, ('maquinas', 2): 100, ('stick', 1): 40, ('stick', 2): 65, ('stick', 3): 85,
         ('aereo', 1): 50, ('aereo', 2): 85, ('parto', 1): 45, ('parto', 2): 75, ('senior', 1): 40, ('senior', 2): 65, ('particular', 1): 160}

DAYS = {'2f': 1, '3f': 2, '4f': 3, '5f': 4, '6f': 5, 'sabado': 6, 'domingo': 7}


def norm(s):
    return unicodedata.normalize('NFD', str(s or '')).encode('ascii', 'ignore').decode().lower().strip()


def mod_keys(text):
    t = norm(text)
    keys = []
    for k, words in [('clinico', ['clinic', 'clinio', 'mat']), ('maquinas', ['maquin']), ('stick', ['stick']), ('aereo', ['aereo']),
                     ('parto', ['parto']), ('senior', ['senior']), ('particular', ['particular'])]:
        if any(w in t for w in words):
            keys.append(k)
    return keys


def freq(text):
    m = re.search(r'(\d)\s*x', norm(text))
    return int(m.group(1)) if m else 1


def status_of(v):
    t = norm(v)
    if not t:
        return None
    if t.startswith('pago') and 'taxa' not in t:
        return 'pago'
    if 'falta' in t and 'pag' in t or 'pagamento em falta' in t:
        return 'falta'
    if 'taxa' in t:
        return 'taxa'
    if 'cancel' in t:
        return 'cancela'
    if 'suspen' in t or 'bebe' in t:
        return 'suspensa'
    if 'nao ini' in t or 'nao inc' in t:
        return 'antes'
    return 'outro'


def slots(text, fallback):
    """'2f e 4f às 19h20', '4f 18h30 e Sábado 11h30 (aéreo)' → [(weekday, 'HH:MM', modKey)]."""
    t = norm(text).replace('sabados', 'sabado')
    out, pending, last = [], [], []
    for m in re.finditer(r'(2f|3f|4f|5f|6f|sabado|domingo)|(\d{1,2})\s*h\s*(\d{2})?|\(([^)]*)\)?', t):
        if m.group(1):
            pending.append(DAYS[m.group(1)])
        elif m.group(2):
            hh, mm = int(m.group(2)), int(m.group(3) or 0)
            if 6 <= hh <= 22 and pending:
                last = [(d, f'{hh:02d}:{mm:02d}') for d in pending]
                out += [[d, tm, None] for d, tm in last]
                pending = []
        elif m.group(4) is not None and last:
            keys = mod_keys(m.group(4))
            if keys:
                for s in out[-len(last):]:
                    s[2] = keys[0]
    for s in out:
        s[2] = s[2] or fallback
    return [tuple(s) for s in out]


FIRST_F = ['Ana', 'Beatriz', 'Carla', 'Daniela', 'Filipa', 'Helena', 'Inês', 'Joana', 'Lúcia', 'Margarida', 'Marta', 'Patrícia', 'Raquel',
           'Rita', 'Sofia', 'Teresa', 'Vera', 'Catarina', 'Cláudia', 'Diana', 'Isabel', 'Luísa', 'Mafalda', 'Paula', 'Sandra', 'Sílvia', 'Susana']
FIRST_M = ['André', 'Bruno', 'Carlos', 'Diogo', 'Duarte', 'Gonçalo', 'Hugo', 'João', 'Luís', 'Miguel', 'Nuno', 'Paulo', 'Pedro', 'Ricardo', 'Rui', 'Tiago']
LAST = ['Almeida', 'Antunes', 'Barbosa', 'Cardoso', 'Carvalho', 'Correia', 'Costa', 'Cunha', 'Dias', 'Esteves', 'Faria', 'Fernandes', 'Ferreira',
        'Fonseca', 'Freitas', 'Gomes', 'Leite', 'Lima', 'Lopes', 'Machado', 'Marques', 'Martins', 'Matos', 'Melo', 'Mendes', 'Moreira',
        'Morais', 'Neves', 'Nogueira', 'Nunes', 'Oliveira', 'Pacheco', 'Pereira', 'Pinheiro', 'Pinto', 'Ramos', 'Reis', 'Ribeiro',
        'Rocha', 'Santos', 'Silva', 'Soares', 'Sousa', 'Tavares', 'Teixeira', 'Valente', 'Vaz', 'Vieira']


def fake_person(rand, real_first, used, real_names=()):
    female = norm(real_first).endswith(('a', 'e', 'z')) and norm(real_first) not in ('jose', 'andre', 'duarte', 'henrique', 'jorge')
    while True:
        first = rand.choice(FIRST_F if female else FIRST_M)
        a, b = rand.sample(LAST, 2)
        name = f'{first} {a} {b}'
        # Nunca reutiliza um nome real, nem por coincidência (ex.: «Ana Costa» dentro de «Ana Costa Silva»).
        if name not in used and not any(r in norm(name) for r in real_names):
            used.add(name)
            slug = norm(f'{first}.{b}').replace(' ', '')
            email = f"{slug}{rand.randint(1, 99)}@{rand.choice(['gmail.com', 'sapo.pt', 'outlook.pt', 'hotmail.com'])}"
            phone = f"+351 9{rand.choice('1236')}{rand.randint(0, 9)} {rand.randint(100, 999)} {rand.randint(100, 999)}"
            return name, email, phone


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    src = sys.argv[1]
    real = '--reais' in sys.argv
    dest = sys.argv[sys.argv.index('--reais') + 1] if real else 'shared/belchior.json'
    ws = openpyxl.load_workbook(src, data_only=True).worksheets[0]
    rand = random.Random(20260317)
    used = set()
    clients, series = [], {}
    real_names = {norm(r[1]) for r in ws.iter_rows(min_row=2, values_only=True) if r[1] and len(norm(r[1])) > 5}
    for row in ws.iter_rows(min_row=2, values_only=True):
        name = str(row[1] or '').strip()
        if not name:
            continue
        modtext = str(row[5] or '')
        keys = mod_keys(modtext) or ['clinico']
        f = freq(modtext)
        months = [status_of(v) for v in row[6:16]]
        notes = str(row[16] or '').strip()
        if real:
            email, phone = str(row[4] or '').strip(), str(row[3] or '').strip()
            phone = f'+351 {phone}' if phone and not phone.startswith('+') else phone
        else:
            name, email, phone = fake_person(rand, name.split()[0], used, real_names)
        price = sum(PRICE.get((k, f), PRICE.get((k, 1), 45)) for k in keys) if len(keys) > 1 else PRICE.get((keys[0], f), 45 * f)
        if len(keys) > 1:
            price = round(price * 0.85)  # packs com desconto
        plan = ('Pack ' + ' + '.join(MODS[k]['name'].replace('Pilates ', '') for k in keys)) if len(keys) > 1 else (
            'Sessões particulares' if keys[0] == 'particular' else f"{MODS[keys[0]]['name']} {f}x/semana")
        my_slots = slots(row[2], keys[0]) if row[2] else []
        for wd, tm, mk in my_slots:
            series.setdefault((mk, wd, tm), []).append(len(clients))
        clients.append({'name': name, 'email': email, 'phone': phone, 'plan': plan, 'price': price, 'modalities': keys,
                        'months': months, 'notes': notes if real else ''})
    out = {
        'source': 'Controlo de Pagamentos (Excel)', 'anonymized': not real, 'months': MONTHS,
        'modalities': {k: v for k, v in MODS.items() if any(k in c['modalities'] for c in clients) or any(s[0] == k for s in series)},
        'series': [{'modality': k, 'weekday': wd, 'time': tm, 'clients': idx} for (k, wd, tm), idx in sorted(series.items(), key=lambda x: (x[0][1], x[0][2]))],
        'clients': clients,
    }
    with open(dest, 'w', encoding='utf-8') as fh:
        json.dump(out, fh, ensure_ascii=False, indent=1)
    print(f"{len(clients)} clientes, {len(out['series'])} turmas, {len(out['modalities'])} modalidades → {dest} ({'reais' if real else 'anonimizados'})")


if __name__ == '__main__':
    main()
