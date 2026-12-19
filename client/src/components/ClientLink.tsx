import { Link } from 'react-router-dom';
import { cx } from './ui';

/**
 * Nome de um cliente que abre a ficha dele. Usado em todas as listas onde aparece um cliente.
 * Não propaga o clique, para funcionar dentro de linhas clicáveis ou de caixas de seleção.
 */
export function ClientLink({ id, name, className, onNavigate }: { id: string | null | undefined; name: string; className?: string; onNavigate?: () => void }) {
  if (!id) return <span className={className}>{name}</span>;
  return (
    <Link to={`/clientes/${id}`} onClick={(e) => { e.stopPropagation(); onNavigate?.(); }}
      className={cx('rounded-sm underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent', className)}>
      {name}
    </Link>
  );
}

/**
 * Texto livre (atividade, título de tarefa) com os nomes de clientes transformados em links para a ficha.
 * Procura os nomes completos, do mais comprido para o mais curto, para «Ana Costa Silva» ganhar a «Ana Costa».
 */
export function TextWithClients({ text, clients }: { text: string; clients: Array<{ id: string; name: string }> }) {
  const named = clients.filter((c) => c.name && c.name.length >= 3 && text.includes(c.name)).sort((a, b) => b.name.length - a.name.length);
  if (!named.length) return <>{text}</>;
  const byName = new Map(named.map((c) => [c.name, c.id]));
  const pattern = new RegExp(`(${named.map((c) => c.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'g');
  return <>{text.split(pattern).map((part, i) => (byName.has(part) ? <ClientLink key={i} id={byName.get(part)} name={part} className="font-medium" /> : part))}</>;
}
