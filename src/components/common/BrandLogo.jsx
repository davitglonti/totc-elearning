import React from 'react';
import { resolveBackendUrl } from '../../services/api/httpClient';

const SIZE_MAP = {
  xs: { full: 'h-6', icon: 'h-6 w-6', badge: 'text-[9px] px-1.5 py-0.5' },
  sm: { full: 'h-7', icon: 'h-7 w-7', badge: 'text-[10px] px-2 py-0.5' },
  md: { full: 'h-8', icon: 'h-8 w-8', badge: 'text-[10px] px-2 py-0.5' },
  lg: { full: 'h-10', icon: 'h-10 w-10', badge: 'text-[11px] px-2.5 py-0.5' },
};

const ASSET_MAP = {
  light: '/assets/unarai-logo-light.png',
  dark: '/assets/unarai-logo-dark.png',
  icon: '/assets/unarai-icon.png',
  badge: '/assets/unarai-app-icon.png',
};

/**
 * Reusable UnarAi Brand Logo component.
 * Renders the official UnarAi logo lockup (light/dark/icon/badge) with optional role pill.
 */
export default function BrandLogo({
  variant = 'light',
  size = 'md',
  customLogoUrl = '',
  siteName = 'UnarAi',
  badgeLabel = '',
  className = '',
}) {
  const styles = SIZE_MAP[size] || SIZE_MAP.md;
  const trimmedCustom = typeof customLogoUrl === 'string' ? customLogoUrl.trim() : '';
  const hasCustomOverride =
    trimmedCustom &&
    !trimmedCustom.includes('/assets/header_logo.png') &&
    !trimmedCustom.includes('/assets/footer_logo.png');

  const isDark = variant === 'dark';
  const isCompactMark = variant === 'icon' || variant === 'badge';
  const resolvedCustom = hasCustomOverride ? resolveBackendUrl(trimmedCustom) : '';
  const src = resolvedCustom || ASSET_MAP[variant] || ASSET_MAP.light;

  return (
    <span className={`inline-flex items-center gap-2 select-none ${className}`}>
      <img
        src={src}
        alt={siteName || 'UnarAi'}
        className={`${isCompactMark ? styles.icon : styles.full} w-auto object-contain shrink-0`}
        draggable={false}
      />
      {badgeLabel && (
        <span
          className={`inline-flex items-center rounded-full font-extrabold uppercase tracking-wider leading-none ${styles.badge} ${
            isDark
              ? 'bg-[#7C3AED]/25 text-[#D8B4FE] border border-[#A855F7]/35'
              : 'bg-[#F3EEFF] text-[#7C3AED] border border-[#7C3AED]/20'
          }`}
        >
          {badgeLabel}
        </span>
      )}
    </span>
  );
}
