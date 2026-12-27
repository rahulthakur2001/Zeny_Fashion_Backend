// Outfits for the Runway section. The pictures are in client/public/looks.
// x and y say where the label of a piece starts, in percent from the top left corner of the picture.
export const looks = [
  {
    title: 'Tee and baggy jean',
    note: 'Both cut wide. The tee stops at the hip, so the legs still look long.',
    image: '/looks/tee-baggy-jean.webp',
    pieces: [
      { garment: 'tee-charcoal', x: 70, y: 36 },
      { garment: 'jean-baggy-blue', x: 72, y: 70 },
    ],
  },
  {
    title: 'Cardigan and raw denim',
    note: 'The jean starts stiff and dark. After a few months it fades where you bend.',
    image: '/looks/cardigan-raw-denim.webp',
    pieces: [
      { garment: 'cardigan-oxblood', x: 70, y: 36 },
      { garment: 'jean-straight-raw', x: 70, y: 70 },
    ],
  },
  {
    title: 'Overshirt and pleats',
    note: 'The overshirt does the work of a jacket until the real cold comes.',
    image: '/looks/overshirt-pleats.webp',
    pieces: [
      { garment: 'overshirt-olive', x: 72, y: 36 },
      { garment: 'trouser-camel', x: 74, y: 70 },
    ],
  },
  {
    title: 'Hoodie and jogger',
    note: 'The same loopback cotton on top and below. For trains, flights and Sundays.',
    image: '/looks/hoodie-jogger.webp',
    pieces: [
      { garment: 'hoodie-ink', x: 72, y: 36 },
      { garment: 'jogger-grey', x: 70, y: 70 },
    ],
  },
  {
    title: 'Corduroy and olive',
    note: 'Leave the shirt open over a white tee, or button it and leave it out.',
    image: '/looks/corduroy-olive.webp',
    pieces: [
      { garment: 'shirt-cord-rust', x: 70, y: 36 },
      { garment: 'trouser-olive', x: 74, y: 70 },
    ],
  },
  {
    title: 'Denim over black',
    note: 'Two denims work when their colours are far apart.',
    image: '/looks/denim-over-black.webp',
    pieces: [
      { garment: 'jacket-denim', x: 70, y: 32 },
      { garment: 'jean-baggy-black', x: 72, y: 70 },
    ],
  },
  {
    title: 'Bomber and cargo',
    note: 'Short on top, wide below. Pull the cords at the hem to close it over boots.',
    image: '/looks/bomber-cargo.webp',
    pieces: [
      { garment: 'bomber-espresso', x: 70, y: 32 },
      { garment: 'cargo-stone', x: 74, y: 70 },
    ],
  },
];

// Photos of people for the landing page. They are free to use (Unsplash licence) and only a start:
// replace them with your own under Admin > Settings.
const photo = (id) => `https://images.unsplash.com/photo-${id}?w=1600&q=80&auto=format`;

export const lookbook = [
  {
    image: photo('1610035108052-74195fc6a986'),
    text: 'A white shirt and nothing else',
    link: '/category/shirts',
  },
  {
    image: photo('1673713409127-48877be47ebb'),
    text: 'Knitwear, one size up',
    link: '/category/knitwear',
  },
  {
    image: photo('1766103809717-f57039c6d0ce'),
    text: 'A short jacket over a dark knit',
    link: '/category/jackets',
  },
  {
    image: photo('1580760435403-3ffc7abd09ac'),
    text: 'Denim with boots',
    link: '/category/denim',
  },
  {
    image: photo('1667636101918-41bb76022ace'),
    text: 'Wide trousers, long coat',
    link: '/category/trousers',
  },
];
