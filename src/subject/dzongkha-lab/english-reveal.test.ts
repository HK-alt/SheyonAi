import assert from 'node:assert/strict';

import {
  attachDzongkhaEnglishReveal,
  shouldOfferDzongkhaEnglishReveal,
  splitDzongkhaEnglishReveal,
  stripDzongkhaEnglishReveal,
} from './english-reveal.ts';

const dzongkha = 'སྐུ་གཟུགས་བཟང་པོ། ང་ཤེ་ཡོན་ཨེའི་རྫོང་ཁའི་རོགས་རམ་མི་ཨིན།';

assert.equal(shouldOfferDzongkhaEnglishReveal(dzongkha), true, 'uchen reply offers toggle');
assert.equal(
  shouldOfferDzongkhaEnglishReveal('Hello, I am Sheyon Ai. How can I help you today with this long English answer?'),
  false,
  'english-only reply skips toggle',
);
assert.equal(
  shouldOfferDzongkhaEnglishReveal('## Dzongkha\nང་སོབ་དཔོན་ཡིན།\n## English\nI am a teacher.'),
  false,
  'bilingual layout already shows English',
);

const attached = attachDzongkhaEnglishReveal(dzongkha, 'Hello. I am Sheyon Ai’s Dzongkha assistant.');
const split = splitDzongkhaEnglishReveal(attached);
assert.equal(split.visible, dzongkha);
assert.equal(split.english, 'Hello. I am Sheyon Ai’s Dzongkha assistant.');
assert.equal(stripDzongkhaEnglishReveal(attached), dzongkha);
assert.equal(stripDzongkhaEnglishReveal(dzongkha), dzongkha);

console.log('english-reveal tests passed');
