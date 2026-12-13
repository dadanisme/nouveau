import { RNHostView } from '@expo/ui/jetpack-compose';
import { clip, fillMaxWidth, height, padding, Shapes } from '@expo/ui/jetpack-compose/modifiers';
import { Image } from 'expo-image';

import type { FormImageRowProps } from '@/components/form-extras-types';

const PREVIEW_HEIGHT = 220;

/**
 * An image preview as a list row: full width inside the 16dp list margins, aspect-fit. expo-image
 * (hosted in the row) decodes at the displayed size: the Compose `Image` decodes the whole file,
 * and a 48 MP photo (192 MB bitmap) crashed the share screen ("trying to draw too large").
 */
export function FormImageRow({ uri, accessibilityLabel }: FormImageRowProps) {
  return (
    <RNHostView
      modifiers={[
        padding(16, 8, 16, 8),
        fillMaxWidth(),
        height(PREVIEW_HEIGHT),
        clip(Shapes.RoundedCorner(12)),
      ]}
    >
      <Image
        source={{ uri }}
        contentFit="contain"
        accessibilityLabel={accessibilityLabel}
        style={{ flex: 1 }}
      />
    </RNHostView>
  );
}
