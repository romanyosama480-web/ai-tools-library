# Customisation inventory

Measured from the stylesheet, not estimated. Source: `src/theme.css`, parsed for visual
declarations only (colour, surface, type, spacing, size, radius, border, shadow, motion,
layout, opacity, layer, effect). Run the parser again after adding controls.

## The number

- 1,184 visual declarations across 187 components (selectors).
- 380 of them read a token (32%). 804 are literals (68%), so most of the site's look is
  currently unreachable from the panel.
- Literal colours: 2. Colour is essentially fully tokenised; the gap is size, spacing,
  radius, border, weight and layout.

## By category (declarations)

| category | count | reachable today |
|---|---|---|
| layout (display, grid, order, alignment) | 178 | no (order/visibility held) |
| colour | 144 | yes, 24 tokens + 4 area surfaces |
| size (width, height, min/max) | 130 | partly: mark, header, rail |
| spacing (margin, gap) | 126 | one global density multiplier |
| surface (background) | 116 | yes, 4 area surfaces + tokens |
| border (width, colour, style) | 97 | one global border weight |
| radius | 85 | 3 global radii |
| padding | 79 | one global density multiplier |
| type size | 75 | one global scale + heading scale |
| type weight | 41 | no |
| shadow | 33 | one global depth |
| line height | 20 | one global value |
| motion | 13 | global duration, curve, strength |
| type face | 12 | text + heading, two controls |
| letter spacing | 9 | no |
| alignment | 9 | no |
| opacity | 7 | no |
| layer | 6 | no |
| case | 3 | no |
| effect (filter) | 1 | no |

## Biggest gaps, ranked

1. **Spacing and padding (205)** — one density slider moves everything at once. Nothing
   controls card padding, list row gaps, form spacing or section rhythm separately.
2. **Layout (178)** — order and alignment. The order/visibility slice exists but is held
   (show/hide does not restore; see WORK-LEDGER).
3. **Component sizes (130)** — control height, button height, icon size, badge, avatar,
   table row height. Only mark, header and rail are exposed.
4. **Per-role type (125)** — sizes and weights for body, small, label, heading, button,
   badge, plus letter spacing and case. One global scale is too blunt.
5. **Border and radius per family (182)** — card, panel, button, field, rail and menu
   each want their own radius and border, not three global values.
6. **Elevation per level (33)** — card, panel, rail, menu and dialog shadows separately.
7. **Motion per component (13)** — the page animates as one; menus, dialogs and cards
   could differ.
8. **Per-page and per-device overrides** — nothing today; this is the layer that makes
   the rest multiplicative rather than additive.

## Proposed slices, largest gap first

- S1 per-role type: 6 sizes + 6 weights + letter spacing + case (~125 declarations).
- S2 spacing scale: page padding, card padding, row gap, form gap, section gap (~205).
- S3 component sizes: control height, button height, icon size, badge, avatar, row
  height (~130).
- S4 border and radius per family: 6 radii + border width/style per family (~182).
- S5 elevation per level: 5 shadows (~33).
- S6 layout: order/visibility (after the bug), alignment options (~178).
- S7 per-page and per-device overrides, applied as a scope layer over S1–S6.

Each slice ships with a harness check that sets the control on a freshly mounted panel and
reads the change back off the page.
