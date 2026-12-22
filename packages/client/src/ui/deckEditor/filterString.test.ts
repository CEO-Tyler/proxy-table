// The search box's query language, clause by clause.
import { describe, expect, it } from 'vitest';
import { CardDb } from './cardDb.js';
import { parseFilterString } from './filterString.js';
import { testIndex } from './testKit.js';

const db = new CardDb(testIndex());
const find = (query: string): string[] => db.search(parseFilterString(query).accept).map((c) => c.name);

describe('the search expressions', () => {
  it('an empty search is every card', () => {
    expect(find('').length).toBe(db.cards.length);
    expect(parseFilterString('   ').empty).toBe(true);
  });

  it('bare words search the name, each word on its own', () => {
    expect(find('warden')).toEqual(['Copper Warden 2', 'Copper Warden 10']);
    expect(find('copper 10')).toEqual(['Copper Warden 10']);
    expect(find('"copper warden 1"')).toEqual(['Copper Warden 10']);
    expect(find("ilsa's")).toEqual(["Ilsa's Banner"]);
    expect(find('DAWN')).toEqual(['Dawn Recruit']);
  });

  it('o: searches the rules text', () => {
    expect(find('o:flying')).toEqual(['Spirit', 'Tidecaller Adept']);
    expect(find('o:"draw a card"')).toEqual(['Gloom Tithe', 'Mirror Sage', 'Tidecaller Adept']);
    expect(find('o:"{T}" o:"any color"')).toEqual(['Amber Idol']);
  });

  it('t: searches the type line by whole words', () => {
    expect(find('t:soldier')).toEqual(['Captain Ilsa Vane', 'Dawn Recruit']);
    expect(find('t:legendary t:creature')).toEqual(['Captain Ilsa Vane', 'Old Rootmother']);
    expect(find('type:golem')).toEqual(['Copper Warden 2', 'Copper Warden 10']);
    expect(find('t:wolf')).toEqual([]);
    expect(find('t:(giant, treefolk)')).toEqual(['Old Rootmother', 'Stormcrown Titan']);
  });

  it('c: is any of the colours, c! exactly them, m multicoloured, c colourless', () => {
    expect(find('c:r')).toEqual(['Ember Volley', 'Stormcrown Titan']);
    expect(find('c:wu t:creature -t:token')).toEqual(['Captain Ilsa Vane', 'Dawn Recruit', 'Tidecaller Adept']);
    expect(find('c!wu')).toEqual(['Captain Ilsa Vane']);
    expect(find('c:m')).toEqual(['Captain Ilsa Vane', 'Mirror Sage', 'Twin Paths // Broken Vow']);
    expect(find('c:wum')).toEqual(['Captain Ilsa Vane', 'Mirror Sage', 'Twin Paths // Broken Vow']);
    expect(find('c:c t:artifact')).toEqual(['Amber Idol', 'Copper Warden 2', 'Copper Warden 10']);
    expect(find('color:green t:legendary')).toEqual(['Old Rootmother']);
  });

  it('ci: asks the colour identity', () => {
    expect(find('ci:b')).toEqual(['Gloom Tithe', 'Mirror Sage', 'Old Rootmother']);
    expect(find('ci!w t:land')).toEqual(['Plains']);
    expect(find('ci:w t:land')).toEqual(['Harbor Gate', 'Plains']);
  });

  it('mv, cmc, pow and tou compare numbers', () => {
    expect(find('mv=7')).toEqual(['Stormcrown Titan']);
    expect(find('cmc>=6')).toEqual(['Copper Warden 10', 'Stormcrown Titan', 'Twin Paths // Broken Vow']);
    expect(find('mv<=1 t:creature -t:token')).toEqual(['Dawn Recruit', 'Night Howler']);
    expect(find('mv!=0 mv<2')).toEqual(['Dawn Recruit', "Ilsa's Banner"]);
    expect(find('pow>=8')).toEqual(['Copper Warden 10', 'Stormcrown Titan']);
    expect(find('power:3')).toEqual(['Captain Ilsa Vane', 'Copper Warden 2']);
    expect(find('tou:7')).toEqual(['Old Rootmother']);
    expect(find('toughness > 6')).toEqual(['Copper Warden 10', 'Old Rootmother']);
  });

  it('set: and e: ask the set, with lists and negation', () => {
    expect(find('set:home')).toEqual(['Harbor Gate']);
    expect(find('e:dm2')).toEqual(['Old Rootmother', 'Tidecaller Adept']);
    expect(find('e:dm2,home')).toEqual(['Harbor Gate', 'Old Rootmother', 'Tidecaller Adept']);
    expect(find('set!=dmo')).toEqual(['Harbor Gate', 'Old Rootmother']);
    expect(find('e<dmo')).toEqual([]);
  });

  it('r: asks the rarity', () => {
    expect(find('r:mythic')).toEqual(['Captain Ilsa Vane']);
    expect(find('r:r')).toEqual(['Harbor Gate', 'Old Rootmother', 'Tidecaller Adept']);
    expect(find('r:u')).toEqual(['Tidecaller Adept']);
  });

  it('a field of the card by its name', () => {
    expect(find('layout:split')).toEqual(['Twin Paths // Broken Vow']);
    expect(find('loyalty>3')).toEqual(['Mirror Sage']);
    expect(find('maintype:land')).toEqual(['Forest', 'Harbor Gate', 'Island', 'Plains']);
    expect(find('side:back')).toEqual(['Night Howler']);
    expect(find('nosuchfield:1')).toEqual([]);
  });

  it('- and NOT negate; OR branches; brackets group; AND is the default', () => {
    expect(find('t:legendary -t:creature')).toEqual(['Mirror Sage']);
    expect(find('t:legendary NOT t:creature')).toEqual(['Mirror Sage']);
    expect(find('t:giant OR t:treefolk')).toEqual(['Old Rootmother', 'Stormcrown Titan']);
    expect(find('t:instant AND c:r')).toEqual(['Ember Volley']);
    expect(find('t:creature -(c:w OR c:g OR c:c OR c:r)')).toEqual(['Tidecaller Adept']);
    expect(find('(t:instant OR t:sorcery) c:b')).toEqual(['Gloom Tithe']);
  });

  it('/regular expressions/ on the name and in o:', () => {
    expect(find('/^copper .* 2$/')).toEqual(['Copper Warden 2']);
    expect(find('o:/deals \\d+ damage/')).toEqual(['Ember Volley']);
    expect(find('/(/')).toEqual([]);
  });

  it('is not case sensitive in what it searches, and evens out spaces', () => {
    expect(find('  T:SOLDIER   o:VIGILANCE ')).toEqual(['Dawn Recruit']);
  });

  it('formats, legality and tags are read but match nothing here', () => {
    for (const query of ['f:commander', 'legal:pauper', 'banned:modern', 'restricted:vintage', 'tags:ramp', 'tag:draw']) {
      const parsed = parseFilterString(query);
      expect([query, parsed.error]).toEqual([query, null]);
      expect(find(query)).toEqual([]);
    }
  });

  it('a search that cannot be read matches nothing and says where it broke', () => {
    const parsed = parseFilterString('t:creature (c:w');
    expect(parsed.error).toMatch(/^Error at position \d+/);
    expect(db.search(parsed.accept)).toEqual([]);
    expect(parseFilterString('mv>').error).not.toBeNull();
    expect(parseFilterString('"open').error).not.toBeNull();
  });

  it('reads every example of the help', async () => {
    const { SEARCH_HELP } = await import('./searchHelp.js');
    const examples = SEARCH_HELP.flatMap((section) => section.examples.map((e) => e.query));
    expect(examples.length).toBeGreaterThan(30);
    for (const query of examples) expect([query, parseFilterString(query).error]).toEqual([query, null]);
  });
});
