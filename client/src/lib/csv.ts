/** Tabelas para Excel: CSV com «;» (o Excel em português usa a vírgula nas casas decimais) e BOM para os acentos. */
export type Cell = string | number | boolean | null | undefined;

const cell = (v: Cell, sep: string) => {
  const s = v == null ? '' : typeof v === 'boolean' ? (v ? 'Sim' : 'Não') : typeof v === 'number' ? String(v).replace('.', ',') : v;
  return new RegExp(`["\\n\\r${sep}]`).test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCsv(rows: Cell[][], sep = ';') {
  return rows.map((r) => r.map((v) => cell(v, sep)).join(sep)).join('\r\n');
}

/** Descarrega a tabela como ficheiro .csv que abre direto no Excel ou no Numbers. */
export function downloadCsv(name: string, rows: Cell[][]) {
  const blob = new Blob(['\ufeff' + toCsv(rows)], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** A mesma tabela separada por tabulações, para colar numa folha de cálculo. */
export const toTsv = (rows: Cell[][]) => toCsv(rows, '\t');
