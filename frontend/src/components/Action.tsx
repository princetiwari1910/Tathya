import { Link, type LinkProps } from 'react-router-dom';
import { clsx } from 'clsx';
import { cva } from 'class-variance-authority';
import { twMerge } from 'tailwind-merge';

const action = cva(
  'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors min-h-11 px-5',
  {
    variants: {
      tone: {
        primary: 'bg-[#85f5cc] text-[#071614] hover:bg-[#baffea]',
        quiet: 'text-[#85f5cc] hover:bg-white/5',
      },
    },
    defaultVariants: { tone: 'primary' },
  },
);
export function Action({
  tone,
  className,
  ...props
}: LinkProps & { tone?: 'primary' | 'quiet' }) {
  return (
    <Link {...props} className={twMerge(clsx(action({ tone }), className))} />
  );
}
