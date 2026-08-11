export type WidgetPosition =
  'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';
export type WidgetSize = 'small' | 'medium' | 'large';

export interface WidgetConfig {
  title: string;
  subtitle?: string;
  primaryColor: string;
  position: WidgetPosition;
  launcherText: string;
  placeholder: string;
  size: WidgetSize;
}

export const DEFAULT_WIDGET_CONFIG: WidgetConfig = {
  title: 'Chat with us',
  subtitle: 'Ask us anything about our product',
  primaryColor: '#4f46e5',
  position: 'bottom-right',
  launcherText: 'Chat with us',
  placeholder: 'Type your message...',
  size: 'medium',
};

const WIDGET_KEYS = Object.keys(
  DEFAULT_WIDGET_CONFIG,
) as (keyof WidgetConfig)[];

export function mergeWidgetConfig(
  stored?: Record<string, unknown> | null,
): WidgetConfig {
  const merged = { ...DEFAULT_WIDGET_CONFIG };
  if (!stored) return merged;
  for (const key of WIDGET_KEYS) {
    const value = stored[key];
    if (value !== undefined && value !== null && value !== '') {
      (merged as Record<string, unknown>)[key] = value;
    }
  }
  return merged;
}
