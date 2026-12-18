/**
 * IconStreamline — same API as `Icon` (Feather names), drawing the
 * Streamline Freehand duotone set (CC BY 4.0, see licenses/streamline-CC-BY-4.0.txt)
 * plus in-house icons drawn in the same pen style where the free set has no good match.
 *
 *   <IconStreamline name="check" size={18} color={colors.primary} />
 *
 * Props:
 *   - name, size (default 12), color (default '#000'), style: same as Icon/Feather.
 *   - duotone: the 2nd-color fill layer is ON by default (the set is duotone by design),
 *     except for white/light `color` (icon on a colored background → line-only);
 *     pass duotone={false} (or weight="regular"/"light"/"thin") for line-only.
 *     Rule (round 5): on any colored/tinted background use duotone={false}.
 *   - duotoneColor / duotoneOpacity: override the 2nd color. Default: brand yellow #e3b842;
 *     translucent fills at 0.35 and the Freehand 2nd-color strokes (eye outline, brackets…)
 *     opaque. When `color` is white/light the 2nd color is `color` itself (fills 0.15,
 *     Freehand strokes 0.55) so the icon still reads on dark/brand backgrounds.
 *   - weight: only used to switch the duotone layer off (see above).
 *
 * Icon data lives in ./icons/streamlineData.js (only the icons the app uses).
 * Unmapped names fall back to Feather with a dev warning, like Icon.js.
 */
import React from 'react';
import Svg, { Path } from 'react-native-svg';
import { Feather } from '@expo/vector-icons';
import { STREAMLINE_ICONS, STREAMLINE_NAMES } from './icons/streamlineData';

export const BRAND_DUO = '#e3b842';
const LINE_WEIGHTS = { regular: 1, light: 1, thin: 1 };

function parseColor(c) {
  if (typeof c !== 'string') return null;
  const s = c.trim().toLowerCase();
  if (s === 'white') return [255, 255, 255];
  let m = s.match(/^#([0-9a-f]{3,8})$/);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = h.split('').map((x) => x + x).join('');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  m = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  return null;
}

/** True for white / very light colors (relative luminance > 0.75). */
export function isLightColor(c) {
  const rgb = parseColor(c);
  if (!rgb) return false;
  const [r, g, b] = rgb.map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.75;
}

export function getStreamlineLayers(name) {
  const key = STREAMLINE_NAMES[name];
  return key ? STREAMLINE_ICONS[key] : null;
}

const warned = new Set();

export default function IconStreamline({
  name,
  size = 12,
  color = '#000',
  style,
  weight,
  duotone,
  duotoneColor,
  duotoneOpacity,
  ...rest
}) {
  const layers = getStreamlineLayers(name);
  if (!layers) {
    if (typeof __DEV__ !== 'undefined' && __DEV__ && !warned.has(name)) {
      warned.add(name);
      // eslint-disable-next-line no-console
      console.warn(`[IconStreamline] "${name}" has no Streamline mapping — falling back to Feather.`);
    }
    return <Feather name={name} size={size} color={color} style={style} {...rest} />;
  }

  const light = isLightColor(color);
  // Rodada 5: ícone branco/claro está sempre sobre fundo colorido/escuro; ali o
  // preenchimento de 2ª cor só "suja" o desenho. Sem duotone por padrão nesse caso
  // (passe duotone explicitamente para forçar).
  const showDuo = (duotone === undefined ? !light : duotone !== false) && !(weight && LINE_WEIGHTS[weight]);
  const duoColor = duotoneColor || (light ? color : BRAND_DUO);
  const duoOpacity = duotoneOpacity != null ? duotoneOpacity : light ? 0.15 : 0.35;
  const accentOpacity = duotoneOpacity != null ? duotoneOpacity : light ? 0.55 : 1;

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" style={style} {...rest}>
      {layers.map(([t, d], i) => {
        if (t === 's') {
          return (
            <Path
              key={i}
              d={d}
              fill="none"
              stroke={color}
              strokeWidth={1.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          );
        }
        if (t === 'a' || t === 'A') {
          // Freehand 2nd-color shapes: part of the drawing, kept even when duotone is off.
          return (
            <Path
              key={i}
              d={d}
              fill={showDuo ? duoColor : color}
              fillOpacity={showDuo ? accentOpacity : 1}
              fillRule={t === 'A' ? 'evenodd' : 'nonzero'}
            />
          );
        }
        if (t === 'd' || t === 'D') {
          if (!showDuo) return null;
          return (
            <Path
              key={i}
              d={d}
              fill={duoColor}
              fillOpacity={duoOpacity}
              fillRule={t === 'D' ? 'evenodd' : 'nonzero'}
            />
          );
        }
        return <Path key={i} d={d} fill={color} fillRule={t === 'P' ? 'evenodd' : 'nonzero'} />;
      })}
    </Svg>
  );
}

// Same helper as Icon.hasIcon.
IconStreamline.hasIcon = (name) => !!STREAMLINE_NAMES[name];
