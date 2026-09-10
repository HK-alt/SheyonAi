import { BrandLogo } from '@/components/brand-logo';

type AssistantAvatarProps = {
  size?: number;
};

export function AssistantAvatar({ size = 32 }: AssistantAvatarProps) {
  return <BrandLogo size={size} rounded accessibilityLabel="Sheyon Ai" />;
}
