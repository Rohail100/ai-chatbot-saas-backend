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
