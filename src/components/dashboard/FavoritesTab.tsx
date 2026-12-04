import React from 'react';
import { motion } from 'motion/react';
import { ProductItem, ProductType, UserProfile } from '../../types/database';
import { Heart } from 'lucide-react';
import { ProductCard } from './ProductCard';

export interface FavoritesTabProps {
  isFa: boolean;
  products: ProductItem[];
  userFavorites: string[];
  onLaunchSim: (category: ProductType, presetId: string) => void;
  toggleFavorite: (productId: string) => void;
}

export function FavoritesTab({
  isFa,
  products,
  userFavorites,
  onLaunchSim,
  toggleFavorite,
}: FavoritesTabProps) {
  const favoriteProducts = products.filter(p => userFavorites.includes(p.id));

  return (
    <motion.div 
      key="fav" 
      initial={{ opacity: 0, y: 10 }} 
      animate={{ opacity: 1, y: 0 }} 
      exit={{ opacity: 0, y: -10 }}
      className="space-y-6"
    >
      <div className="space-y-1">
        <h3 className="text-base font-black text-[#1C1B18]">
          {isFa ? 'آثار نشان‌شده شما' : 'Your Bookmarked Artworks'}
        </h3>
        <p className="text-xs text-[#6E675F]">
          {isFa ? 'دسترسی سریع به آثار هنری مورد علاقه برای مشاهده و مقایسه.' : 'Quick access to your favorite artworks.'}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {favoriteProducts.length > 0 ? (
          favoriteProducts.map((prod, pIdx) => (
            <ProductCard 
              key={`${prod.id}-${pIdx}`} 
              product={prod} 
              isFa={isFa} 
              isLight={true}
              onLaunch={onLaunchSim} 
              onFavToggle={toggleFavorite} 
              isFav={true} 
            />
          ))
        ) : (
          <div className="col-span-full py-12 text-center space-y-3">
            <Heart className="w-12 h-12 text-[#8A8177] mx-auto" />
            <p className="text-sm text-[#6E675F]">
              {isFa ? 'فهرست علاقه‌مندی‌های شما در حال حاضر خالی است.' : 'No bookmarked artworks in your list yet.'}
            </p>
          </div>
        )}
      </div>
    </motion.div>
  );
}
