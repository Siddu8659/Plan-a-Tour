import React from 'react';

const FAQ: React.FC = () => {
  const faqs = [
    { q: 'How do I plan a custom trip?', a: 'Use Create Plan to add destinations, dates, budget, and activities. Save and share your itinerary.' },
    { q: 'Can I collaborate with friends?', a: 'Yes, share your plan link or use communities to get feedback and suggestions.' },
    { q: 'Do you support mobile?', a: 'Absolutely. The app is optimized for phones and tablets and supports offline-friendly exports.' },
  ];

  return (
    <section aria-labelledby="faq-heading" className="py-12">
      <div className="max-w-5xl mx-auto px-4">
        <h2 id="faq-heading" className="text-2xl font-bold mb-6">Frequently asked questions</h2>
        <dl className="space-y-4">
          {faqs.map((f, i) => (
            <div key={i}>
              <dt className="font-semibold">{f.q}</dt>
              <dd className="text-gray-600">{f.a}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
};

export default FAQ;
