import React from 'react';
import { Button } from '@/components/ui/button';
import { AlertTriangle } from 'lucide-react';

type Props = { onClick: () => void };

const FloatingSOS: React.FC<Props> = ({ onClick }) => {
  return (
    <div className="fixed bottom-6 right-6 z-50">
      <Button onClick={onClick} className="bg-red-600 hover:bg-red-700 text-white shadow-lg rounded-full h-14 w-14 p-0" aria-label="SOS">
        <AlertTriangle className="h-7 w-7" />
      </Button>
    </div>
  );
};

export default FloatingSOS;
