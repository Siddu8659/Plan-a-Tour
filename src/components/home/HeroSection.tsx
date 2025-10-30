
import React from 'react';
import { Button } from '@/components/ui/button';
import { useNavigate } from 'react-router-dom';
import { Search, Map } from 'lucide-react';
import DynamicStats from './DynamicStats';
import { useI18n } from '@/i18n';

const HeroSection = () => {
  const navigate = useNavigate();
  const { t } = useI18n();

  return (
    <div className="relative min-h-screen flex items-center justify-center overflow-hidden">
      {/* Background Image with Overlay */}
      <div className="absolute inset-0 z-0">
        <div className="absolute inset-0 bg-gradient-to-r from-teal-900/70 to-orange-900/70 z-10"></div>
        <picture>
          {/* Modern formats first */}
          <source
            type="image/avif"
            srcSet="
              https://images.unsplash.com/photo-1488646953014-85cb44e25828?ixlib=rb-4.0.3&auto=format&fit=crop&w=640&q=60&fm=avif 640w,
              https://images.unsplash.com/photo-1488646953014-85cb44e25828?ixlib=rb-4.0.3&auto=format&fit=crop&w=1024&q=60&fm=avif 1024w,
              https://images.unsplash.com/photo-1488646953014-85cb44e25828?ixlib=rb-4.0.3&auto=format&fit=crop&w=1600&q=60&fm=avif 1600w,
              https://images.unsplash.com/photo-1488646953014-85cb44e25828?ixlib=rb-4.0.3&auto=format&fit=crop&w=2340&q=60&fm=avif 2340w
            "
            sizes="(max-width: 640px) 640px, (max-width: 1024px) 1024px, (max-width: 1600px) 1600px, 2340px"
          />
          <source
            type="image/webp"
            srcSet="
              https://images.unsplash.com/photo-1488646953014-85cb44e25828?ixlib=rb-4.0.3&auto=format&fit=crop&w=640&q=70&fm=webp 640w,
              https://images.unsplash.com/photo-1488646953014-85cb44e25828?ixlib=rb-4.0.3&auto=format&fit=crop&w=1024&q=70&fm=webp 1024w,
              https://images.unsplash.com/photo-1488646953014-85cb44e25828?ixlib=rb-4.0.3&auto=format&fit=crop&w=1600&q=70&fm=webp 1600w,
              https://images.unsplash.com/photo-1488646953014-85cb44e25828?ixlib=rb-4.0.3&auto=format&fit=crop&w=2340&q=70&fm=webp 2340w
            "
            sizes="(max-width: 640px) 640px, (max-width: 1024px) 1024px, (max-width: 1600px) 1600px, 2340px"
          />
          <img
            src="https://images.unsplash.com/photo-1488646953014-85cb44e25828?ixlib=rb-4.0.3&auto=format&fit=crop&w=1024&q=75"
            alt="Beautiful landscape"
            className="w-full h-full object-cover"
            loading="eager"
            fetchPriority="high"
            decoding="async"
            width={2340}
            height={1560}
          />
        </picture>
      </div>

      {/* Content */}
      <div className="relative z-20 text-center max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-white mb-6 leading-tight">
          {t('hero.title1')}
          <span className="block bg-gradient-to-r from-yellow-400 to-orange-500 bg-clip-text text-transparent">
            {t('hero.title2')}
          </span>
        </h1>
        
        <p className="text-xl sm:text-2xl text-gray-200 mb-8 max-w-2xl mx-auto">
          {t('hero.subtitle')}
        </p>

        <div className="flex flex-col sm:flex-row gap-4 justify-center mb-12">
          <Button
            size="lg"
            onClick={() => navigate('/discover')}
            className="bg-gradient-to-r from-teal-600 to-orange-500 hover:from-teal-700 hover:to-orange-600 text-white px-8 py-3 text-lg"
          >
            <Search className="mr-2 h-5 w-5" />
            {t('hero.explore')}
          </Button>
          <Button
            size="lg"
            variant="outline"
            onClick={() => navigate('/create-plan')}
            className="border-white text-white hover:bg-white hover:text-gray-900 px-8 py-3 text-lg"
          >
            <Map className="mr-2 h-5 w-5" />
            {t('hero.create')}
          </Button>
        </div>

        {/* Dynamic Stats */}
        <DynamicStats />
      </div>

      {/* Scroll indicator */}
      <div className="absolute bottom-8 left-1/2 transform -translate-x-1/2 z-20">
        <div className="animate-bounce">
          <div className="w-6 h-10 border-2 border-white rounded-full flex justify-center">
            <div className="w-1 h-3 bg-white rounded-full mt-2"></div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default HeroSection;
