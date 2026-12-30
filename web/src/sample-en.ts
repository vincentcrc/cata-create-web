export const storyEn = `# The Letter Run

When the fog lifts, Kestrel has just one letter left. Lan has flown this island route every month for eight years. Last month, the lighthouse keeper slipped a brass cog into a letter. “Fit this and your little swallow will fly.”

Today Pip is making its first solo delivery. Lan levels the plane. The envelope is too thick for a beak, so Pip rolls over, grips it with both claws and follows the breaking waves to Gull Point. A slot opens up below.

Click.

One flash. Pip hangs in the air. Then another. Lan taught the bird what those two flashes mean. Received.

## Screen action

1. **Above the islands, dawn.** An orange seaplane flies right over the water. An engine rises through the sound of the wind. A sliver of teal appears under the wing.
2. **Port side.** Pip keeps pace with the wing, carrying a sealed letter. Lan nods and banks away as Pip dives toward the red postbox.
3. **Gull Point lighthouse.** Pip lets go. A soft metallic click. The lantern flashes twice.
4. **Heading home.** The plane turns out to sea. Pip rejoins it, empty-clawed. Hold on the two silhouettes as they recede.`

export const shotsEn = [
  [
    'High wide shot, pan right',
    'Kestrel enters from the left and races down a channel between islands.',
    'Waves and a short string phrase',
  ],
  [
    'Track from front left, descend under the wing',
    'Twin floats skim the waves. A thin teal stripe catches the light on the ivory and orange fuselage.',
    'Engine approaching',
  ],
  [
    'Eye level, close parallel tracking',
    'Pip reaches the cockpit, teal feathers turning, with a letter in its claws.',
    'Propeller beat and clockwork',
  ],
  [
    'High three-quarter view, follow Pip down',
    'Kestrel pitches up as Pip dives forward and right. Their paths separate.',
    'Engine fading',
  ],
  [
    'Low close-up, slight push in',
    'Light catches the wax seal. Tiny brass claws grip the top of the envelope.',
    'Music recedes',
  ],
  [
    'Over the shoulder, push toward the postbox',
    'Pip flies from the shore to the lighthouse path, lowers its wingtips and lines up with the slot.',
    'Wind and a soft ticking',
  ],
  [
    'Close-up, lower the camera slowly',
    'Pip hovers. The envelope slips through the slot. The swallow rises again.',
    'A small metal click',
  ],
  [
    'Close on the lantern, arc upward',
    'The Fresnel lens flashes twice. Warm light catches the inner rail.',
    'A pause between flashes',
  ],
  [
    'Wide, pan right',
    'Kestrel banks out to sea in front of the lighthouse. Pip catches up.',
    'The engine returns',
  ],
  [
    'Rear wide shot, ease to a stop',
    'The pair fly into the island sky. Pip’s claws are empty.',
    'Waves wash out',
  ],
]
export function notesEn(content: Record<string, string>) {
  const labels: Record<string, string> = {
    'lan-notes': 'Lan',
    'pip-notes': 'Pip',
    props: 'Kestrel',
    location: 'Gull Point',
    style: 'Art direction',
    sound: 'Sound design',
  }
  return Object.entries(labels)
    .map(
      ([k, title]) =>
        '## ' +
        title +
        '\n\n' +
        content[k]
          .split('\n')
          .filter((v) => /^[a-z]/i.test(v))
          .join('\n\n')
    )
    .join('\n\n')
}
