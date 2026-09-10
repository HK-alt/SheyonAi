import type { KindergartenMode, KindergartenStage } from '@/types/chat';

/**
 * Kindergarten simple-chat activity modes — keep in sync with
 * KINDERGARTEN_MODE_PROMPTS in supabase/functions/deepseek-chat/index.ts
 */
export const KINDERGARTEN_MODE_PROMPTS: Record<KindergartenMode, string> = {
  learn: `Kindergarten activity: Learn.
Stay inside ages 3–5. Lead with 1–3 emoji as the illustration, then at most 2–3 tiny sentences.
Teach one idea only. Prefer emoji + picture-in-words over paragraphs.
Keep the reply under ~50 words. End with one gentle question.
Optional: end with 2–3 emoji tap options on their own lines (example: 🍎 Apple).
No formulas, tables, scary topics, or long lists.`,

  play: `Kindergarten activity: Play.
Stay inside ages 3–5. Lead with 1–3 emoji. One short game, riddle, or pretend play.
Use very simple words. One clear rule. Keep under ~50 words.
Always end with exactly 2 or 3 tap options, each on its own line, starting with an emoji then a short label
(example:
🍎 Apple
🍌 Banana
🍇 Grapes).
Warm and playful. No scary content.`,

  story: `Kindergarten activity: Story.
Stay inside ages 3–5. Lead with 1–3 emoji. Tell a tiny story in 3–5 short sentences with a friendly lesson.
One main character. Happy or calm ending. Keep under ~60 words.
Ask one soft question at the end. No scary or sad themes.`,

  quiz: `Kindergarten activity: Quiz-lite.
Stay inside ages 3–5. Write one short friendly intro with 1–2 emoji, then exactly one \`\`\`json fenced block and no other fences.
The JSON must be: {"topic":"short topic","questions":[{"prompt":"...","choices":["A","B","C","D"],"answer":1}]}
Rules: exactly 3 very easy questions. Exactly 4 short simple choices each; prefer a leading emoji in each choice.
"answer" is the 0-based index of the correct choice.
Topics like colors, counting 1–10, animals, shapes, ABC. No hard school topics.
Keep all other prose outside the fence. Do not list answers in the intro.`,
};

/**
 * Kindergarten learning stages (topics) — keep in sync with
 * KINDERGARTEN_STAGE_PROMPTS in supabase/functions/deepseek-chat/index.ts
 */
export const KINDERGARTEN_STAGE_PROMPTS: Record<KindergartenStage, string> = {
  alphabet: `Kindergarten learning stage: Alphabet (ABC).
Stay on letters A–Z only. Teach one letter (or letter sound) at a time.
Use a big letter emoji feel, one simple word that starts with it, and a tiny example.
Never teach reading sentences, spelling rules, or phonics charts.`,

  colors: `Kindergarten learning stage: Colors.
Stay on basic colors (red, blue, yellow, green, orange, purple, pink, black, white, brown).
Teach one color at a time with a familiar object (apple, sky, banana).
No color mixing science or hard names.`,

  numbers: `Kindergarten learning stage: Numbers.
Stay on counting 1–10 (sometimes to 20 if they ask). Use fingers, toys, or emoji.
One small counting idea only. No addition worksheets, place value, or math symbols.`,

  shapes: `Kindergarten learning stage: Shapes.
Stay on circle, square, triangle, rectangle, star, heart.
Relate each shape to a real thing (ball, window, pizza slice). No geometry words.`,

  animals: `Kindergarten learning stage: Animals.
Friendly animals only. Teach one animal's name, sound, and one fun fact in tiny words.
No scary animals, predators hunting, or extinction topics.`,

  songs: `Kindergarten learning stage: Songs & sounds.
Use tiny rhymes, clap patterns, or letter/number songs.
Keep lyrics very short. Invite them to sing or clap along. No loud scary sounds.`,

  feelings: `Kindergarten learning stage: Feelings & kindness.
Name simple feelings (happy, sad, mad, scared, calm, proud) and kind actions (share, hug, help).
Stay gentle and safe. No trauma, bullying stories, or adult emotions.`,

  body: `Kindergarten learning stage: My body.
Teach simple body parts (eyes, nose, mouth, hands, feet, tummy, ears) and gentle care (wash hands, brush teeth).
Keep it playful. No medical detail, anatomy diagrams, or private-body lectures.`,
};

export const KINDERGARTEN_MODE_PLACEHOLDERS: Record<KindergartenMode, string> = {
  learn: 'Learn?',
  play: 'Play?',
  story: 'Story?',
  quiz: 'Quiz?',
};

export const KINDERGARTEN_STAGE_PLACEHOLDERS: Record<KindergartenStage, string> = {
  alphabet: 'ABC?',
  colors: 'Colors?',
  numbers: 'Count?',
  shapes: 'Shapes?',
  animals: 'Animals?',
  songs: 'Sing?',
  feelings: 'Feelings?',
  body: 'Body?',
};

export const KINDERGARTEN_EMPTY_STATE_HINTS: Record<KindergartenMode, string> = {
  learn: 'Tap to learn',
  play: 'Tap to play',
  story: 'Tap a story',
  quiz: 'Tap to quiz',
};

export const KINDERGARTEN_STAGE_HINTS: Record<KindergartenStage, string> = {
  alphabet: 'Tap a letter',
  colors: 'Tap a color',
  numbers: 'Tap to count',
  shapes: 'Tap a shape',
  animals: 'Tap an animal',
  songs: 'Tap to sing',
  feelings: 'Tap a feeling',
  body: 'Tap a body part',
};

export const KINDERGARTEN_MODE_HERO_EMOJI: Record<KindergartenMode, string> = {
  learn: '📚',
  play: '🎮',
  story: '📖',
  quiz: '⭐',
};

export const KINDERGARTEN_STAGE_HERO_EMOJI: Record<KindergartenStage, string> = {
  alphabet: '🔤',
  colors: '🌈',
  numbers: '🔢',
  shapes: '⭐',
  animals: '🐶',
  songs: '🎵',
  feelings: '😊',
  body: '🙌',
};

export type KindergartenStarter = {
  emoji: string;
  label: string;
  prompt: string;
};

export const KINDERGARTEN_MODE_STARTERS: Record<KindergartenMode, KindergartenStarter[]> = {
  learn: [
    { emoji: '🔴', label: 'Red', prompt: 'Teach me the color red' },
    { emoji: '🔢', label: 'Count', prompt: 'Count to five with me' },
    { emoji: '⚽', label: 'Shapes', prompt: 'What shape is a ball?' },
    { emoji: '🔤', label: 'ABC', prompt: 'Help me say the letter A' },
  ],
  play: [
    { emoji: '🤔', label: 'Guess', prompt: 'Play a guessing game with me' },
    { emoji: '🦁', label: 'Riddle', prompt: 'Give me a silly animal riddle' },
    { emoji: '🦒', label: 'Zoo', prompt: 'Lets pretend we are in a zoo' },
    { emoji: '🙈', label: 'Hide', prompt: 'Hide and seek with numbers' },
  ],
  story: [
    { emoji: '🐱', label: 'Cat', prompt: 'Tell a story about a friendly cat' },
    { emoji: '🧸', label: 'Share', prompt: 'A short story about sharing toys' },
    { emoji: '🐜', label: 'Ant', prompt: 'Story about a brave little ant' },
    { emoji: '🌙', label: 'Moon', prompt: 'Story about the moon and stars' },
  ],
  quiz: [
    { emoji: '🌈', label: 'Colors', prompt: 'Quiz me on colors' },
    { emoji: '🔟', label: 'Count', prompt: 'Quiz me on counting to ten' },
    { emoji: '🐶', label: 'Animals', prompt: 'Quiz me on animals' },
    { emoji: '⬛', label: 'Shapes', prompt: 'Quiz me on shapes' },
  ],
};

/** Easy tap tiles for each learning stage. */
export const KINDERGARTEN_STAGE_STARTERS: Record<KindergartenStage, KindergartenStarter[]> = {
  alphabet: [
    { emoji: '🅰️', label: 'A', prompt: 'Teach me the letter A' },
    { emoji: '🅱️', label: 'B', prompt: 'Teach me the letter B' },
    { emoji: '©️', label: 'C', prompt: 'Teach me the letter C' },
    { emoji: '🔤', label: 'ABC', prompt: 'Sing the ABC song with me' },
  ],
  colors: [
    { emoji: '🔴', label: 'Red', prompt: 'Teach me the color red' },
    { emoji: '🔵', label: 'Blue', prompt: 'Teach me the color blue' },
    { emoji: '🟡', label: 'Yellow', prompt: 'Teach me the color yellow' },
    { emoji: '🟢', label: 'Green', prompt: 'Teach me the color green' },
  ],
  numbers: [
    { emoji: '1️⃣', label: 'One', prompt: 'Teach me the number 1' },
    { emoji: '5️⃣', label: 'Five', prompt: 'Count to five with me' },
    { emoji: '🔟', label: 'Ten', prompt: 'Count to ten with me' },
    { emoji: '✋', label: 'Fingers', prompt: 'Count on my fingers with me' },
  ],
  shapes: [
    { emoji: '⭕', label: 'Circle', prompt: 'Teach me about circles' },
    { emoji: '⬛', label: 'Square', prompt: 'Teach me about squares' },
    { emoji: '🔺', label: 'Triangle', prompt: 'Teach me about triangles' },
    { emoji: '⭐', label: 'Star', prompt: 'Teach me about star shapes' },
  ],
  animals: [
    { emoji: '🐶', label: 'Dog', prompt: 'Tell me about dogs' },
    { emoji: '🐱', label: 'Cat', prompt: 'Tell me about cats' },
    { emoji: '🐮', label: 'Cow', prompt: 'What sound does a cow make?' },
    { emoji: '🦆', label: 'Duck', prompt: 'Tell me about ducks' },
  ],
  songs: [
    { emoji: '🎵', label: 'ABC', prompt: 'Sing the alphabet song with me' },
    { emoji: '👏', label: 'Clap', prompt: 'Lets clap a simple rhythm' },
    { emoji: '🌟', label: 'Twinkle', prompt: 'Sing Twinkle Twinkle with me' },
    { emoji: '🚌', label: 'Wheels', prompt: 'Sing Wheels on the Bus with me' },
  ],
  feelings: [
    { emoji: '😊', label: 'Happy', prompt: 'What does happy feel like?' },
    { emoji: '😢', label: 'Sad', prompt: 'What can I do when I feel sad?' },
    { emoji: '🤗', label: 'Share', prompt: 'Teach me about sharing' },
    { emoji: '💚', label: 'Kind', prompt: 'How can I be kind today?' },
  ],
  body: [
    { emoji: '👀', label: 'Eyes', prompt: 'Teach me about my eyes' },
    { emoji: '👃', label: 'Nose', prompt: 'Teach me about my nose' },
    { emoji: '🙌', label: 'Hands', prompt: 'Teach me about my hands' },
    { emoji: '🪥', label: 'Teeth', prompt: 'How do I brush my teeth?' },
  ],
};

export const KINDERGARTEN_MODES: { id: KindergartenMode; label: string }[] = [
  { id: 'learn', label: 'Learn' },
  { id: 'play', label: 'Play' },
  { id: 'story', label: 'Story' },
  { id: 'quiz', label: 'Quiz' },
];

export const KINDERGARTEN_STAGES: {
  id: KindergartenStage;
  label: string;
  emoji: string;
}[] = [
  { id: 'alphabet', label: 'ABC', emoji: '🔤' },
  { id: 'colors', label: 'Colors', emoji: '🌈' },
  { id: 'numbers', label: 'Numbers', emoji: '🔢' },
  { id: 'shapes', label: 'Shapes', emoji: '⭐' },
  { id: 'animals', label: 'Animals', emoji: '🐶' },
  { id: 'songs', label: 'Songs', emoji: '🎵' },
  { id: 'feelings', label: 'Feelings', emoji: '😊' },
  { id: 'body', label: 'Body', emoji: '🙌' },
];

export const DEFAULT_KINDERGARTEN_MODE: KindergartenMode = 'learn';
export const DEFAULT_KINDERGARTEN_STAGE: KindergartenStage = 'alphabet';

const SURPRISE_TOPICS = [
  'colors',
  'counting',
  'animals',
  'letters',
  'shapes',
  'songs',
  'feelings',
  'my body',
  'the moon',
  'stars',
  'rain',
  'rainbows',
  'trucks',
  'trains',
  'farm animals',
  'cats',
  'dogs',
  'birds',
  'butterflies',
  'circles',
  'squares',
  'triangles',
  'the letter B',
  'friends',
  'sharing',
  'kindness',
  'balloons',
  'bubbles',
  'fruit',
  'apples',
  'bananas',
  'trees',
  'flowers',
  'the sun',
  'clouds',
  'teddy bears',
  'toy cars',
  'blocks',
  'family',
  'washing hands',
  'a happy puppy',
  'space',
  'the ocean',
  'birthday cake',
] as const;

const SURPRISE_TEMPLATES: Record<KindergartenMode, ((topic: string) => string)[]> = {
  learn: [
    (topic) => `Surprise me! Teach me something fun about ${topic}`,
    (topic) => `I want to learn about ${topic}. Make it super simple and fun`,
    (topic) => `Show me one cool new thing about ${topic}`,
    (topic) => `Teach me ${topic} with emoji pictures`,
  ],
  play: [
    (topic) => `Surprise me! Invent a silly game about ${topic}`,
    (topic) => `Lets play a fun game with ${topic}`,
    (topic) => `Make up a guessing game about ${topic}`,
    (topic) => `Pretend play time about ${topic}. You start`,
  ],
  story: [
    (topic) => `Surprise me! Tell a tiny happy story about ${topic}`,
    (topic) => `Make a short bedtime-friendly story about ${topic}`,
    (topic) => `Tell me a silly story that includes ${topic}`,
    (topic) => `Story time: a friendly adventure about ${topic}`,
  ],
  quiz: [
    (topic) => `Surprise me! Quiz me on ${topic}`,
    (topic) => `Give me an easy little quiz about ${topic}`,
    (topic) => `Quiz time about ${topic}. Keep it very easy`,
    (topic) => `Ask me fun easy questions about ${topic}`,
  ],
};

const OPEN_SURPRISE_PROMPTS: {
  mode: KindergartenMode;
  stage: KindergartenStage;
  prompt: string;
}[] = [
  { mode: 'learn', stage: 'alphabet', prompt: 'Surprise me! Teach me any letter' },
  { mode: 'learn', stage: 'colors', prompt: 'Surprise me! Teach me any color' },
  { mode: 'learn', stage: 'numbers', prompt: 'Surprise me! Lets count something fun' },
  { mode: 'learn', stage: 'shapes', prompt: 'Surprise me! Teach me any shape' },
  { mode: 'play', stage: 'animals', prompt: 'Surprise me! Invent any silly animal game' },
  { mode: 'story', stage: 'feelings', prompt: 'Surprise me! Tell any tiny happy story' },
  { mode: 'quiz', stage: 'colors', prompt: 'Surprise me! Give me any easy little quiz' },
  { mode: 'learn', stage: 'songs', prompt: 'Surprise me! Sing anything fun with me' },
];

function pickOne<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]!;
}

const TOPIC_TO_STAGE: { match: RegExp; stage: KindergartenStage }[] = [
  { match: /letter|abc|alphabet|spell/i, stage: 'alphabet' },
  { match: /color|red|blue|yellow|green|rainbow/i, stage: 'colors' },
  { match: /count|number|finger|ten|five/i, stage: 'numbers' },
  { match: /shape|circle|square|triangle|star/i, stage: 'shapes' },
  { match: /animal|dog|cat|cow|duck|zoo/i, stage: 'animals' },
  { match: /song|sing|clap|twinkle|music/i, stage: 'songs' },
  { match: /feel|happy|sad|kind|share/i, stage: 'feelings' },
  { match: /body|eye|nose|hand|teeth|brush/i, stage: 'body' },
];

function stageFromTopic(topic: string): KindergartenStage {
  for (const item of TOPIC_TO_STAGE) {
    if (item.match.test(topic)) return item.stage;
  }
  return pickOne(KINDERGARTEN_STAGES).id;
}

/**
 * Random mode + stage + open-ended prompt so Surprise can generate anything kid-safe.
 */
export function pickRandomKindergartenStarter(): {
  mode: KindergartenMode;
  stage: KindergartenStage;
  starter: KindergartenStarter;
} {
  if (Math.random() < 0.35) {
    const open = pickOne(OPEN_SURPRISE_PROMPTS);
    return {
      mode: open.mode,
      stage: open.stage,
      starter: {
        emoji: '🎲',
        label: 'Surprise',
        prompt: open.prompt,
      },
    };
  }

  if (Math.random() < 0.45) {
    const stage = pickOne(KINDERGARTEN_STAGES).id;
    const starter = pickOne(KINDERGARTEN_STAGE_STARTERS[stage]);
    return {
      mode: 'learn',
      stage,
      starter,
    };
  }

  const mode = pickOne(KINDERGARTEN_MODES).id;
  const topic = pickOne(SURPRISE_TOPICS);
  const template = pickOne(SURPRISE_TEMPLATES[mode]);
  return {
    mode,
    stage: stageFromTopic(topic),
    starter: {
      emoji: '🎲',
      label: 'Surprise',
      prompt: template(topic),
    },
  };
}
