'use client';
import { animate, motion, useMotionValue, useTransform } from 'framer-motion';
import { useEffect, useMemo } from 'react';

interface Props {
  value: number;
  /** Segundos para "rolar" até o novo valor. Use ≈ intervalo entre lotes: o número nunca para, só troca de destino. */
  duration?: number;
  decimals?: number;
  suffix?: string;
  className?: string;
}

/**
 * Hodômetro fluido.
 * Design thinking: o olho lê PARADA como "travou". Por isso o número anima LINEARMENTE (ease linear) por toda a duração
 * do lote: quando o próximo lote chega, o contador continua do ponto exato onde está (sem salto e sem "freada").
 * Performance: o valor vive num MotionValue — o React NÃO re-renderiza a cada frame; o Framer escreve direto no DOM.
 */
export function FluidCounter({ value, duration = 4, decimals = 0, suffix = '', className = '' }: Props) {
  const nf = useMemo(() => new Intl.NumberFormat('pt-BR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }), [decimals]);
  const mv = useMotionValue(value);
  const text = useTransform(mv, (v) => nf.format(v) + suffix);
  useEffect(() => { const controls = animate(mv, value, { duration, ease: 'linear' }); return () => controls.stop(); }, [mv, value, duration]);
  return <motion.span className={`tabular-nums ${className}`}>{text}</motion.span>; // tabular-nums: dígitos de largura fixa, sem "tremer"
}
