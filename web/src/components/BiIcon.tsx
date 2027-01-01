import React from 'react';

/**
 * Set of Bootstrap Icon base names that have a dedicated `-fill` variant in bootstrap-icons.
 * When `fill={true}` is passed to <BiIcon>, it automatically uses `bi-${name}-fill`!
 */
const FILLABLE_ICONS = new Set<string>([
  'alarm',
  'award',
  'bar-chart',
  'bell',
  'book',
  'bookmark',
  'calendar-event',
  'camera',
  'caret-left',
  'caret-right',
  'chat-dots',
  'check-circle',
  'clipboard-check',
  'clock',
  'cloud-fog',
  'cloud-fog2',
  'compass',
  'cpu',
  'dice-5',
  'emoji-smile',
  'exclamation-triangle',
  'eye',
  'eye-slash',
  'fast-forward',
  'flag',
  'gear',
  'grid',
  'grid-3x3-gap',
  'hand-thumbs-up',
  'heart',
  'heartbreak',
  'house',
  'info-circle',
  'key',
  'layers',
  'lightbulb',
  'lightning',
  'lightning-charge',
  'lock',
  'megaphone',
  'mortarboard',
  'palette',
  'pause',
  'pencil',
  'people',
  'person',
  'phone',
  'phone-vibrate',
  'play',
  'puzzle',
  'question-circle',
  'rocket-takeoff',
  'send',
  'share',
  'shield',
  'shield-check',
  'skip-backward',
  'skip-end',
  'skip-forward',
  'skip-start',
  'square',
  'star',
  'stop',
  'trash',
  'trophy',
  'unlock',
  'volume-mute',
  'volume-up',
  'x-circle',
]);

export interface BiIconProps {
  name: string;
  /** Uses the solid `-fill` Bootstrap Icon variant when active / filled */
  fill?: boolean;
  className?: string;
  style?: React.CSSProperties;
  title?: string;
}

export const BiIcon: React.FC<BiIconProps> = ({
  name,
  fill = false,
  className = '',
  style,
  title,
}) => {
  let resolved = name;
  if (fill && !name.endsWith('-fill')) {
    if (name === 'shield-check') {
      resolved = 'shield-fill-check';
    } else if (FILLABLE_ICONS.has(name)) {
      resolved = `${name}-fill`;
    }
  }
  return (
    <i
      className={`bi bi-${resolved} ${className}`.trim()}
      style={style}
      title={title}
      aria-hidden={title ? undefined : true}
    />
  );
};
