// The help shown beside the search box: what the search expressions are, with examples to click.
//
// The sections, their examples and their explanations follow Cockatrice's search help
// (https://github.com/Cockatrice/Cockatrice, licensed GPL-2.0): cockatrice/resources/help/card_search.md
// Notes in brackets are ours, where this app has no data for a search.

export interface HelpExample {
  query: string;
  means: string;
}
export interface HelpSection {
  title: string;
  examples: HelpExample[];
  note?: string;
}

export const SEARCH_HELP_INTRO =
  'The search bar recognizes a set of special commands similar to some other card databases. In this list of examples below, each entry has an explanation and can be clicked to test the query. Note that all searches are case insensitive.';

export const SEARCH_HELP: HelpSection[] = [
  {
    title: 'Name',
    examples: [
      { query: 'birds of paradise', means: 'Any card name containing the words birds, of, and paradise' },
      { query: '"birds of paradise"', means: 'Any card name containing the exact phrase "birds of paradise"' },
    ],
  },
  {
    title: 'Rules Text (o)',
    examples: [
      { query: 'o:flying', means: 'Any card text with the word flying' },
      { query: 'o:"first strike"', means: 'Any card text with the exact phrase "first strike"' },
      { query: 'o:"{T}" o:"add one mana of any color"', means: 'Any card text with the tap symbol and the phrase "add one mana of any color"' },
    ],
  },
  {
    title: 'Types (t)',
    examples: [
      { query: 't:angel', means: 'Any card type with the word angel' },
      { query: 't:angel t:legendary', means: 'Any card that is both an angel and legendary' },
      { query: 't:basic', means: 'Any card type with the word basic' },
      { query: 't:arcane t:instant', means: 'Any card type with the words arcane and instant' },
    ],
  },
  {
    title: 'Colors (c)',
    examples: [
      { query: 'c:w', means: 'Any card that is white' },
      { query: 'c:wu', means: 'Any card that is white or blue' },
      { query: 'c:wum', means: 'Any card that is white or blue, and multicolored' },
      { query: 'c!wu', means: 'Any card that is exactly white and blue' },
      { query: 'c:c', means: 'Any colorless card' },
      { query: 'ci:w', means: 'Any card whose color identity has white' },
    ],
  },
  {
    title: 'Power (pow), Toughness (tou), Mana Value (mv)',
    examples: [
      { query: 'tou:1', means: 'Any card with a toughness that is equal to 1' },
      { query: 'pow>=8', means: 'Any card with a power that is greater than or equal to 8' },
      { query: 'mv=7', means: 'Any card with a mana value that is equal to 7' },
    ],
  },
  {
    title: 'Rarity (r)',
    examples: [{ query: 'r:mythic', means: 'Any card that is of mythic rarity' }],
  },
  {
    title: 'Edition (e, set)',
    examples: [
      { query: 'set:lea', means: 'Any card that appeared in the set with the code LEA' },
      { query: 'e:lea OR e:leb', means: 'Any card that appeared in LEA or in LEB' },
      { query: 'e!lea', means: 'Any card that did not appear in LEA' },
    ],
  },
  {
    title: 'Negate (-)',
    examples: [{ query: 'c:wu -c:m', means: 'Any card that is white or blue, but not multicolored' }],
  },
  {
    title: 'Branching (OR)',
    examples: [{ query: 't:sliver OR o:changeling', means: 'Any card that is either a sliver or has changeling' }],
  },
  {
    title: 'Grouping ( )',
    examples: [{ query: 't:angel -(angel OR c:w)', means: 'Any angel that does not have angel in its name and is not white' }],
  },
  {
    title: 'Regular Expression (/ /)',
    examples: [
      { query: '/^fell/', means: 'Any card name that begins with "fell"' },
      { query: 'o:/counter target .* spell/', means: 'Any card text with "counter target *something* spell"' },
      { query: 'o:/for each .* and\\/or .*/', means: 'A "/" inside a regular expression is written "\\/"' },
    ],
  },
  {
    title: 'Other fields',
    note: 'Ours: any of these names can be searched with ":" or a comparison.',
    examples: [
      { query: 'layout:transform', means: 'Any card with that layout (also: maintype, manacost, pt, side, coloridentity)' },
      { query: 'loyalty>=5', means: 'Any card with a loyalty of 5 or more' },
    ],
  },
  {
    title: 'Tags, Format',
    note: 'These are read as Cockatrice reads them, but find nothing here: this app keeps no tags and no format legality for cards.',
    examples: [
      { query: 'tags:ramp', means: 'Any card tagged ramp' },
      { query: 'tags:draw OR tags:ramp', means: 'Any card tagged draw or ramp' },
      { query: 'f:standard', means: 'Any card legal in standard' },
      { query: 'banned:modern', means: 'Any card banned in modern' },
      { query: 'restricted:vintage', means: 'Any card restricted in vintage' },
      { query: 'legal:pauper', means: 'Any card legal in pauper' },
      { query: 'e<8ED', means: 'Any card from a set released before 8ED' },
    ],
  },
];
