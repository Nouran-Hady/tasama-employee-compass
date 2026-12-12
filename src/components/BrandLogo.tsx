import logo from '@/assets/tasama-logo.png.asset.json';
import { cn } from '@/lib/utils';

export function BrandLogo({ className }: { className?: string }) {
  return <span className={cn('inline-flex rounded-md bg-brand-surface px-2 py-1', className)}>
    <img src={logo.url} alt="TASAMA Business Services" className="h-10 w-auto object-contain" />
  </span>;
}
