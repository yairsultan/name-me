import React from 'react'

export function IconDeck() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="7" y="3" width="13" height="16" rx="2.5" opacity=".45" />
      <rect x="3" y="6" width="13" height="16" rx="2.5" fill="var(--cream)" />
    </svg>
  )
}

export function IconHeart() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 21 C5.5 15.5 2 11.8 2 7.9 C2 4.9 4.4 2.7 7.2 2.7 C9 2.7 10.7 3.7 12 5.4 C13.3 3.7 15 2.7 16.8 2.7 C19.6 2.7 22 4.9 22 7.9 C22 11.8 18.5 15.5 12 21 Z" />
    </svg>
  )
}

export function IconStar() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2.5 L14.7 8.7 L21.4 9.5 L16.5 14 L18 20.6 L12 17.2 L6 20.6 L7.5 14 L2.6 9.5 L9.3 8.7 Z" />
    </svg>
  )
}

export function HeartPlain({ size = 18, color = '#C8684A' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
      <path d="M12 21 C5.5 15.5 2 11.8 2 7.9 C2 4.9 4.4 2.7 7.2 2.7 C9 2.7 10.7 3.7 12 5.4 C13.3 3.7 15 2.7 16.8 2.7 C19.6 2.7 22 4.9 22 7.9 C22 11.8 18.5 15.5 12 21 Z" />
    </svg>
  )
}
