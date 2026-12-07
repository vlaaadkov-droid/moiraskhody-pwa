'use client';

import {
  ArrowLeftRight,
  Car,
  Gift,
  HeartPulse,
  Receipt,
  ShoppingBag,
  ShoppingBasket,
  Sparkles,
  Tag,
  Utensils,
  Wallet,
} from 'lucide-react';

export function CategoryIcon({
  name,
  className = 'w-4 h-4',
}: {
  name?: string;
  className?: string;
}) {
  switch (name) {
    case 'ShoppingBasket':
      return <ShoppingBasket className={className} />;
    case 'Car':
      return <Car className={className} />;
    case 'Utensils':
      return <Utensils className={className} />;
    case 'ShoppingBag':
      return <ShoppingBag className={className} />;
    case 'Receipt':
      return <Receipt className={className} />;
    case 'HeartPulse':
      return <HeartPulse className={className} />;
    case 'Sparkles':
      return <Sparkles className={className} />;
    case 'Wallet':
      return <Wallet className={className} />;
    case 'Gift':
      return <Gift className={className} />;
    case 'ArrowLeftRight':
      return <ArrowLeftRight className={className} />;
    default:
      return <Tag className={className} />;
  }
}
