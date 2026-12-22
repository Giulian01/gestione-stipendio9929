import React from 'react';
import {
  Activity,
  BookOpen,
  Car,
  Clapperboard,
  Coffee,
  Dumbbell,
  Fuel,
  Gamepad2,
  Gift,
  GraduationCap,
  Heart,
  House,
  MoreHorizontal,
  Music,
  PawPrint,
  Plane,
  Repeat,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Tag,
  Train,
  TrendingUp,
  Utensils,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { categoryLook, textOn } from '../../utils/categoryStyle';

/** I nomi sono quelli salvati nei dati: non cambiarli. */
export const CATEGORY_ICONS: Record<string, { Icon: LucideIcon; label: string }> = {
  Tag: { Icon: Tag, label: 'Etichetta' },
  Fuel: { Icon: Fuel, label: 'Benzina' },
  ShoppingCart: { Icon: ShoppingCart, label: 'Carrello' },
  Train: { Icon: Train, label: 'Treno' },
  Plane: { Icon: Plane, label: 'Aereo' },
  Car: { Icon: Car, label: 'Auto' },
  Utensils: { Icon: Utensils, label: 'Posate' },
  Coffee: { Icon: Coffee, label: 'Caffè' },
  Clapperboard: { Icon: Clapperboard, label: 'Cinema' },
  Gamepad2: { Icon: Gamepad2, label: 'Giochi' },
  Music: { Icon: Music, label: 'Musica' },
  BookOpen: { Icon: BookOpen, label: 'Libro' },
  Repeat: { Icon: Repeat, label: 'Abbonamento' },
  Smartphone: { Icon: Smartphone, label: 'Telefono' },
  House: { Icon: House, label: 'Casa' },
  Wrench: { Icon: Wrench, label: 'Riparazioni' },
  ShoppingBag: { Icon: ShoppingBag, label: 'Borsa' },
  Shirt: { Icon: Shirt, label: 'Vestiti' },
  TrendingUp: { Icon: TrendingUp, label: 'Investimenti' },
  Gift: { Icon: Gift, label: 'Regalo' },
  Heart: { Icon: Heart, label: 'Cuore' },
  PawPrint: { Icon: PawPrint, label: 'Animali' },
  Activity: { Icon: Activity, label: 'Salute' },
  Dumbbell: { Icon: Dumbbell, label: 'Sport' },
  GraduationCap: { Icon: GraduationCap, label: 'Studio' },
  MoreHorizontal: { Icon: MoreHorizontal, label: 'Altro' },
};

/** Icona della categoria nel suo colore. Il nome è sempre scritto accanto. */
export const CategoryIcon: React.FC<{ name: string; className?: string }> = ({
  name,
  className = 'h-10 w-10',
}) => {
  const { state } = useFinance();
  const { colore, icona } = categoryLook(state.categories, name);
  const { Icon } = CATEGORY_ICONS[icona] ?? CATEGORY_ICONS.Tag;
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-full ${className}`}
      style={{ backgroundColor: colore, color: textOn(colore) }}
    >
      <Icon className="h-1/2 w-1/2" strokeWidth={2.1} />
    </span>
  );
};
