import React, { useState } from 'react';
import { Grains, Plant, Leaf } from '@phosphor-icons/react';
import { CropCategory, resolveCropPhotoUrl } from '../../data/indianCrops';

interface CropVisualProps {
  cropId: string;
  commodityCode?: string;
  category?: CropCategory;
  alt: string;
  className?: string;
}

export const CropVisual: React.FC<CropVisualProps> = ({
  cropId,
  commodityCode,
  category,
  alt,
  className = 'w-16 h-16 rounded-lg',
}) => {
  const photoUrl = resolveCropPhotoUrl(cropId, commodityCode);
  const [imgFailed, setImgFailed] = useState(false);

  if (photoUrl && !imgFailed) {
    return (
      <div className={`overflow-hidden border border-line bg-surface-subtle shrink-0 ${className}`}>
        <img
          src={photoUrl}
          alt={alt}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  const isSpiceOrOil = category === 'Spices' || category === 'Oilseeds';
  const Icon = category === 'Cereals' || category === 'Millets' ? Grains : isSpiceOrOil ? Leaf : Plant;

  return (
    <div
      className={`border border-line flex items-center justify-center shrink-0 ${
        isSpiceOrOil
          ? 'bg-saffron-soft text-saffron-text'
          : 'bg-canopy-soft text-canopy dark:text-canopy-bright'
      } ${className}`}
      aria-hidden="true"
    >
      <Icon weight="duotone" className="w-7 h-7" />
    </div>
  );
};
