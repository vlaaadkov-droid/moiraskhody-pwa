import type { BankCode, ThemeAccent } from '@/types/finance';

export function formatRub(amount: number, showSign = false): string {
  const abs = Math.abs(amount);
  const formatted = new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: abs % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(abs);
  if (showSign && amount > 0) return `+${formatted} ₽`;
  if (amount < 0) return `-${formatted} ₽`;
  return `${formatted} ₽`;
}

export function formatShortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'short',
  });
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getDayGroupLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  const key = d.toISOString().slice(0, 10);
  if (key === today.toISOString().slice(0, 10)) return 'СЕГОДНЯ';
  if (key === yesterday.toISOString().slice(0, 10)) return 'ВЧЕРА';

  return d
    .toLocaleDateString('ru-RU', {
      day: 'numeric',
      month: 'long',
    })
    .toUpperCase();
}

export const BANK_VISUALS: Record<
  BankCode,
  {
    shortName: string;
    subtitle: string;
    cardGradient: string;
    ringColor: string;
    badgeBg: string;
    textAccent: string;
  }
> = {
  sber: {
    shortName: 'СберКарта',
    subtitle: 'Дебет',
    cardGradient: 'from-[#21A038] via-[#0B7A63] to-[#0A3D7A]',
    ringColor: 'border-emerald-400/40',
    badgeBg: 'bg-emerald-500/25 text-emerald-200',
    textAccent: 'text-emerald-400',
  },
  alfa: {
    shortName: 'Альфа-Карта',
    subtitle: 'Дебет',
    cardGradient: 'from-[#EF3124] via-[#B8140C] to-[#560705]',
    ringColor: 'border-red-400/40',
    badgeBg: 'bg-red-500/25 text-red-200',
    textAccent: 'text-rose-400',
  },
  halva: {
    shortName: 'Халва',
    subtitle: 'Совкомбанк',
    cardGradient: 'from-[#1B1D29] via-[#12141E] to-[#0B0C12]',
    ringColor: 'border-pink-500/40',
    badgeBg: 'bg-pink-500/25 text-pink-200',
    textAccent: 'text-pink-400',
  },
  yandex_pay: {
    shortName: 'Яндекс Пэй',
    subtitle: 'Кошелёк',
    cardGradient: 'from-[#1C1E26] via-[#111218] to-[#0A0B0F]',
    ringColor: 'border-amber-400/40',
    badgeBg: 'bg-amber-400/25 text-amber-200',
    textAccent: 'text-amber-300',
  },
  yandex_split: {
    shortName: 'Яндекс Сплит',
    subtitle: 'Рассрочка',
    cardGradient: 'from-[#171923] via-[#12131C] to-[#0B0C12]',
    ringColor: 'border-emerald-400/35',
    badgeBg: 'bg-pink-500/25 text-pink-200',
    textAccent: 'text-emerald-400',
  },
};

export const THEME_OPTIONS: {
  id: ThemeAccent;
  name: string;
  desc: string;
  primary: string;
  secondary: string;
}[] = [
  {
    id: 'emerald',
    name: 'Изумрудный графит',
    desc: 'Живые деньги и спокойный премиум-финтех',
    primary: '#10B981',
    secondary: '#059669',
  },
  {
    id: 'violet',
    name: 'Кибер-индиго',
    desc: 'Неоновый фиалково-индиго градиент',
    primary: '#8B5CF6',
    secondary: '#4F46E5',
  },
  {
    id: 'crimson',
    name: 'Рубиновый неон',
    desc: 'Насыщенный ало-рубиновый акцент на OLED-чёрном',
    primary: '#F43F5E',
    secondary: '#BE123C',
  },
  {
    id: 'teal',
    name: 'Электрик бирюза',
    desc: 'Чистый цианово-бирюзовый контраст',
    primary: '#06B6D4',
    secondary: '#0D9488',
  },
];
