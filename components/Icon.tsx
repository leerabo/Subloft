import React from 'react';
import * as Lucide from 'lucide-react';

interface IconProps extends Lucide.LucideProps {
  name: keyof typeof Lucide;
  className?: string;
}

export const Icon: React.FC<IconProps> = ({ name, ...props }) => {
  const IconComponent = Lucide[name] as React.ElementType;
  if (!IconComponent) return null;
  return <IconComponent {...props} />;
};