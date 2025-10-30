
import React from 'react';
import { Search, Edit, Share, Star } from 'lucide-react';
import { useI18n } from '@/i18n';

const steps = (t: (k: string) => string) => ([
  {
    icon: Search,
    title: t('how.discover'),
    description: t('how.discoverDesc'),
    color: "bg-blue-100 text-blue-600"
  },
  {
    icon: Edit,
    title: t('how.create'),
    description: t('how.createDesc'),
    color: "bg-green-100 text-green-600"
  },
  {
    icon: Share,
    title: t('how.share'),
    description: t('how.shareDesc'),
    color: "bg-purple-100 text-purple-600"
  },
  {
    icon: Star,
    title: t('how.recognized'),
    description: t('how.recognizedDesc'),
    color: "bg-orange-100 text-orange-600"
  }
]);

const HowItWorks = () => {
  const { t } = useI18n();
  return (
    <section className="py-16 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-12">
          <h2 className="text-3xl sm:text-4xl font-bold text-gray-900 mb-4">
            {t('how.title')}
          </h2>
          <p className="text-lg text-gray-600 max-w-2xl mx-auto">
            {t('how.subtitle')}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          {steps(t).map((step, index) => (
            <div key={index} className="text-center group">
              <div className="relative mb-6">
                <div className={`w-16 h-16 ${step.color} rounded-full flex items-center justify-center mx-auto group-hover:scale-110 transition-transform duration-300`}>
                  <step.icon className="h-8 w-8" />
                </div>
                {index < steps.length - 1 && (
                  <div className="hidden lg:block absolute top-8 left-1/2 w-full h-px bg-gray-300 transform translate-x-8"></div>
                )}
              </div>
              
              <h3 className="text-xl font-bold text-gray-900 mb-3">
                {step.title}
              </h3>
              
              <p className="text-gray-600 leading-relaxed">
                {step.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default HowItWorks;
