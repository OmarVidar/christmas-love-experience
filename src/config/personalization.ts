/**
 * ============================================================================
 * PERSONALIZATION CONFIGURATION — THE CHRISTMAS LOVE EXPERIENCE
 * ============================================================================
 *
 * Edit this single file to customize every personal detail in the journey:
 * names, nicknames, greetings, flower discovery whispers, hidden secrets,
 * shared memories, optional photographs, and the full Christmas love letter.
 *
 * PRIVACY NOTE FOR PUBLIC HOSTING (GitHub Pages):
 * GitHub Pages repositories and sites are generally public on the web.
 * Before publishing real full names, deeply private letters, or personal
 * photographs to a public GitHub Pages site, review DEPLOYMENT.md for
 * privacy guidance (including Cloudflare Access protection options).
 */

export interface SharedMemory {
  date: string;
  title: string;
  note: string;
}

export interface LetterPhoto {
  /** Path relative to public/, e.g. "./photos/winter-walk.jpg" */
  src: string;
  caption: string;
  alt: string;
}

export interface FlowerWhisper {
  id: 'burgundy' | 'ivory' | 'pink' | 'blossom';
  name: string;
  whisper: string;
}

export interface PersonalizationConfig {
  /** Page title shown in browser tab */
  pageTitle: string;

  /** Names & affectionate terms */
  girlfriendName: string;
  boyfriendName: string;
  petName: string;

  /** Relationship metadata displayed delicately on the stationery */
  christmasDateLabel: string;
  relationshipSince: string;

  /** Chapter narrative copy (kept concise and poetic to match the visual aesthetic) */
  chapters: {
    ch1Greeting: string;
    ch1Subline: string;
    ch2Headline: string;
    ch2Subline: string;
    ch3TreeMessage: string;
    ch4ArchHeadline: string;
    ch4ArchSubline: string;
    ch5GardenHeadline: string;
    ch5GardenSubline: string;
    ch6BouquetMessage: string;
    ch6OfferSubline: string;
    ch7PondHeadline: string;
    ch7PondSubline: string;
    ch8WalkMessage: string;
    ch9MailboxHeadline: string;
    ch9EnvelopeHint: string;
    ch11FinalePrimary: string;
    ch11FinaleSecondary: string;
  };

  /** Short romantic whispers revealed as each of the 4 hero flowers blooms */
  flowerWhispers: FlowerWhisper[];

  /** Optional hidden discoveries throughout the miniature world */
  secrets: {
    /** Hidden carved heart tucked beneath the bench by the frozen pond */
    underBenchSecret: string;
    /** Touching the girlfriend while resting together on the bench */
    benchLookWhisper: string;
    /** Touching the glowing starlight heart constellation after the finale */
    finaleStarSecret: string;
  };

  /** The personal Christmas love letter revealed in Chapter 10 */
  letter: {
    greeting: string;
    paragraphs: string[];
    closing: string;
    signature: string;
    /** Optional small keepsake timeline shown gracefully below the letter */
    memories: SharedMemory[];
    /** Optional photographs placed in public/photos/ (leave empty if unused) */
    photos: LetterPhoto[];
  };

  /** Optional custom soundtrack URL placed in public/audio/ (leave null for built-in generative ambience) */
  optionalMusicUrl: string | null;
}

export const PERSONALIZATION: PersonalizationConfig = {
  pageTitle: 'For Turan — A Winter Night',
  girlfriendName: 'Billur',
  boyfriendName: 'Turan',
  petName: 'Turan',

  christmasDateLabel: 'Christmas Eve · December 25',
  relationshipSince: 'Every winter, and every season between',

  chapters: {
    ch1Greeting: 'Hey, Turan.',
    ch1Subline: 'I made something for you.',
    ch2Headline: 'Come walk with me.',
    ch2Subline: 'Follow the lanterns through the snow.',
    ch3TreeMessage: 'Everything feels warmer with you.',
    ch4ArchHeadline: 'I have a surprise.',
    ch4ArchSubline: 'Touch the sleeping rose by the arch.',
    ch5GardenHeadline: 'A flower for you.',
    ch5GardenSubline: 'Wake every bud in the quiet snow.',
    ch6BouquetMessage: 'For you. Always.',
    ch6OfferSubline: 'Just because it’s you, Turan.',
    ch7PondHeadline: 'Stay here a moment.',
    ch7PondSubline: 'Just the snow, the light, and us.',
    ch8WalkMessage: 'One last thing…',
    ch9MailboxHeadline: 'Something waiting for you.',
    ch9EnvelopeHint: 'Break the wax seal',
    ch11FinalePrimary: 'Merry Christmas, Turan.',
    ch11FinaleSecondary: 'Out of everyone in this world, I choose you.',
  },

  flowerWhispers: [
    {
      id: 'burgundy',
      name: 'Velvet Rose',
      whisper: 'For the quiet way you always make me feel safe, Turan.',
    },
    {
      id: 'ivory',
      name: 'Winter Ivory',
      whisper: 'For every small laugh we share when nobody else is watching.',
    },
    {
      id: 'pink',
      name: 'Blush Rose',
      whisper: 'For the gentleness you carry, even on ordinary days.',
    },
    {
      id: 'blossom',
      name: 'Frost Blossom',
      whisper: 'For every winter night I get to spend right beside you.',
    },
  ],

  secrets: {
    underBenchSecret: 'Secret found: I still smile every time your name lights up my screen, Turan.',
    benchLookWhisper: '“My favorite place in the world is right here with you.”',
    finaleStarSecret: 'P.S. Look up whenever you miss me — I’m always thinking of you. — Billur',
  },

  letter: {
    greeting: 'My dearest Turan,',
    paragraphs: [
      'I wanted to give you something that felt a little bit like what you give me every day — a quiet world where everything slows down and feels warm, even in the middle of winter.',
      'Thank you for being my calm when days get loud, for holding my hand without even thinking about it, and for turning ordinary evenings into the memories I keep closest.',
      'Every lantern we passed, every rose that opened in the snow, and every little footprint behind us is just a small way of saying how deeply grateful I am to walk through life beside you.',
      'No matter how many seasons change or how far the path winds ahead, you are still my favorite adventure, my safest home, and the easiest choice my heart has ever made.',
    ],
    closing: 'Always, yours.',
    signature: 'Billur',
    memories: [
      {
        date: 'First quiet laugh',
        title: 'The moment it felt effortless',
        note: 'When hours passed like minutes and I realized I didn’t want the night to end.',
      },
      {
        date: 'Late-night talks',
        title: 'Our own little world',
        note: 'Talking about everything and nothing until the world outside went completely still.',
      },
      {
        date: 'This Christmas',
        title: 'Still choosing you',
        note: 'Grateful for every step we’ve taken together — and all the snowy paths still ahead.',
      },
    ],
    photos: [],
  },

  optionalMusicUrl: null,
};
