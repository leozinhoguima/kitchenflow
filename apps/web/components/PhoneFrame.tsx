/** Moldura de celular com a versão web do app (gerada em public/app por `npm run export:site -w @kitchenflow/mobile`). */
export function PhoneFrame() {
  return (
    <div className="mx-auto w-[338px] shrink-0 rounded-[3rem] border border-stone-700 bg-stone-950 p-3 shadow-2xl shadow-amber-500/10">
      <div className="overflow-hidden rounded-[2.4rem] bg-stone-950">
        <iframe
          src="/app"
          title="KitchenFlow rodando no navegador, dentro de uma moldura de celular"
          loading="lazy"
          className="block h-[640px] w-[314px] border-0 bg-stone-950"
        />
      </div>
    </div>
  );
}
