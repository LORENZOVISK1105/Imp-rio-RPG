import { UrnaImpressa } from '@/components/UrnaImpressa';

export default function Urna() {
  return (
    <div className="mx-auto flex max-w-4xl flex-col items-center gap-4 py-2">
      <UrnaImpressa />
      <p className="text-center font-mono text-[11px] text-slate-500">Marque o oval com o clique (ou escreva o número) · revise · envelope de sigilo · scanner · fenda da urna</p>
    </div>
  );
}
