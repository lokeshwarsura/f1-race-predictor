export const COMPOUND_META = {
  SOFT: { letter: 'S', color: '#FF3B30', label: 'Soft' },
  MEDIUM: { letter: 'M', color: '#FFD60A', label: 'Medium' },
  HARD: { letter: 'H', color: '#E5E7EB', label: 'Hard' },
  INTERMEDIATE: { letter: 'I', color: '#34C759', label: 'Intermediate' },
  WET: { letter: 'W', color: '#3B82F6', label: 'Full Wet' },
}

export function getCompoundColor(compound) {
  return (COMPOUND_META[(compound || '').toUpperCase()] || COMPOUND_META.MEDIUM).color
}
