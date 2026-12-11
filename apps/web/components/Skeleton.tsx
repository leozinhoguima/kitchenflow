/** Formato do conteúdo enquanto os dados chegam (sem mensagem de "carregando"). */
export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-lg bg-stone-800 ${className}`} />;
}
