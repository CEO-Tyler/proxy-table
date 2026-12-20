// An ability in quotation marks belongs to the token or permanent that gets it, not to the spell
// or ability that hands it out (CR 113.3): its targets are chosen when IT is activated or put on
// the stack (CR 601.2c, 602.2b, 603.3d), never while the outer spell is cast. The same holds for
// what a spell sets up for later: a reflexive or delayed triggered ability (CR 603.7, 603.12).
// Every card here is written as text, compiled, and played through engine.apply.
import { describe, expect, it } from 'vitest';
import { targetReqs } from './casting.js';
import { chars } from './characteristics.js';
import type { Prompt } from './prompts.js';
import { aimAt, both, fight, pick, playTable, readings, say, written, type PlayTable } from './testing/play.js';
import { basic, creature } from './testing/scenario.js';
import { compileText } from './text/compile.js';

const bear = creature('Test Bear', '{1}{G}', 2, 2);
const ogre = creature('Test Ogre', '{3}{R}', 4, 4);

/** The target phrases each targets prompt asked for, in the order they were asked. */
const targetsAsked = (t: PlayTable): string[][] =>
  t.asked.flatMap((p: Prompt) => (p.body.k === 'targets' ? [p.body.reqs.map((r) => r.text)] : []));

describe('quoted abilities keep their own targets', () => {
  it('a token with a triggered ability: the spell that makes it has no target; the trigger asks when it goes on the stack', () => {
    const drill = written('Test Drill', 'Sorcery', '{1}{W}', 'Create a 1/4 white Wall creature token with "Whenever this creature attacks, tap target creature."');
    expect(readings(drill)).toStrictEqual(['understood']);
    // No creature anywhere: a spell that wanted "target creature" could not even be cast.
    const t = playTable({ hands: [[drill], []], battlefield: [[], [ogre]] });
    t.cast(0, 'Test Drill');
    expect(targetsAsked(t)).toStrictEqual([]);
    const wall = t.sc.state.zones.battlefield.map((id) => chars(t.sc.state, t.sc.lib, id)).find((d) => d.subtypes.includes('Wall'));
    expect(wall).toMatchObject({ kind: 'token', power: 1, toughness: 4 });
    // Next turn of the same player the Wall attacks: now its ability asks, and taps what was chosen.
    t.sc.state.objects[wall!.id]!.controlSinceTurn = -1;
    t.sc.state.turn.step = 'main1';
    fight(t, [[wall!.name, 1]], [], aimAt(['Test Ogre']));
    expect(targetsAsked(t)).toStrictEqual([['target creature']]);
    expect(t.sc.find('Test Ogre').status.tapped).toBe(true);
  });

  it('a spell can make such a token while nothing could be targeted', () => {
    const drill = written('Test Drill', 'Sorcery', '{1}{W}', 'Create a 1/4 white Wall creature token with "Whenever this creature attacks, tap target creature."');
    const t = playTable({ hands: [[drill], []] });
    t.cast(0, 'Test Drill');
    expect(t.sc.state.zones.battlefield).toHaveLength(1);
  });

  it('a granted activated ability: casting asks for the creature only; activating asks for the ability\'s own target', () => {
    const lesson = written('Test Lesson', 'Instant', '{R}', 'Target creature gains "{T}: This creature deals 1 damage to any target." until end of turn.');
    expect(readings(lesson)).toStrictEqual(['understood']);
    const t = playTable({ hands: [[lesson], []], battlefield: [[bear], []] });
    t.cast(0, 'Test Lesson', aimAt(['Test Bear']));
    expect(targetsAsked(t)).toStrictEqual([['target creature']]);
    const granted = chars(t.sc.state, t.sc.lib, t.sc.id('Test Bear')).abilities.findIndex((a) => a.ir.kind === 'activated');
    expect(granted).toBeGreaterThanOrEqual(0);
    t.activate(0, 'Test Bear', granted, aimAt([1]));
    expect(targetsAsked(t)).toStrictEqual([['target creature'], ['any target']]);
    expect(t.life(1)).toBe(39);
  });

  it('an Aura that grants a targeted ability targets only what it enchants (CR 303.4a)', () => {
    const leash = written('Test Leash', 'Enchantment — Aura', '{U}', 'Enchant creature\nEnchanted creature has "{T}: Tap target creature."');
    expect(readings(leash)).toStrictEqual(['understood', 'understood']);
    const t = playTable({ hands: [[leash], []], battlefield: [[bear], [ogre]] });
    t.cast(0, 'Test Leash', aimAt(['Test Bear']));
    expect(targetsAsked(t)).toHaveLength(1);
    expect(targetsAsked(t)[0]).toHaveLength(1);
    expect(t.sc.find('Test Leash').attachedTo).toStrictEqual({ obj: t.sc.id('Test Bear') });
    const granted = chars(t.sc.state, t.sc.lib, t.sc.id('Test Bear')).abilities.findIndex((a) => a.ir.kind === 'activated');
    t.activate(0, 'Test Bear', granted, aimAt(['Test Ogre']));
    expect(targetsAsked(t)[1]).toStrictEqual(['target creature']);
    expect(t.sc.find('Test Ogre').status.tapped).toBe(true);
  });

  it('the words of a quoted ability do not change how the outer effect is read', () => {
    // "that player" inside the quotation is the token's business.
    const [made] = compileText('Create a 1/1 black Rat creature token with "Whenever a player casts a spell, that player loses 1 life."', { isSpell: true });
    expect(made).toMatchObject({ kind: 'spell', conf: 'understood', effect: { steps: [{ op: 'token' }] } });
    // An {X} inside the quotation is the granted ability's own X.
    const [where] = compileText('Target creature gains "{X}: This creature gets +X/+0 until end of turn." until end of turn. Draw X cards, where X is the number of lands you control.', { isSpell: true });
    expect(JSON.stringify(where)).toContain('"p":{"x":true}');
  });

  it('targetReqs walks the instructions of the object itself, and nothing an instruction hands out', () => {
    const [made] = compileText('Destroy target artifact. Create a 1/1 white Bird creature token with "Whenever this creature attacks, tap target creature." Target creature gains "{T}: This creature deals 1 damage to any target." until end of turn.', { isSpell: true });
    if (made?.kind !== 'spell') throw new Error('not read as a spell');
    expect(made.conf).toBe('understood');
    expect(targetReqs(made.effect.steps, []).map((r) => r.text)).toStrictEqual(['target artifact', 'target creature']);
  });
});

describe('abilities an effect sets up for later choose their targets later', () => {
  it('a reflexive trigger ("when you do") asks only once it exists (CR 603.12)', () => {
    const pyro = written('Test Pyro', 'Creature — Shaman', '{2}{R}', 'When Test Pyro enters, you may discard a card. When you do, Test Pyro deals 2 damage to any target.', { pt: '2/2' });
    const t = playTable({ hands: [[pyro, basic('Mountain')], []] });
    t.cast(0, 'Test Pyro', both(say(true), pick('Mountain'), aimAt([1])));
    expect(targetsAsked(t)).toStrictEqual([['any target']]);
    expect(t.life(1)).toBe(38);
    // Declined: nobody is asked for a target at all.
    const no = playTable({ hands: [[pyro, basic('Mountain')], []] });
    no.cast(0, 'Test Pyro', say(false));
    expect(targetsAsked(no)).toStrictEqual([]);
  });

  it('a reflexive trigger after a targeted instruction numbers its own targets from the start', () => {
    const smith = written('Test Smith', 'Creature — Dwarf', '{2}{R}', 'When Test Smith enters, destroy target artifact. You may discard a card. When you do, Test Smith deals 2 damage to any target.', { pt: '2/2' });
    expect(readings(smith)).toStrictEqual(['understood']);
    const relic = written('Test Relic', 'Artifact', '{1}', '');
    const t = playTable({ hands: [[smith, basic('Mountain')], []], battlefield: [[], [relic]] });
    t.cast(0, 'Test Smith', both(say(true), pick('Mountain'), (p, tt) => (p.body.k === 'targets' ? (p.body.reqs[0]?.text === 'target artifact' ? aimAt(['Test Relic'])(p, tt) : aimAt([1])(p, tt)) : undefined)));
    // The one artifact is the only choice for the first ability; the second ability asks for its own target 0.
    expect(targetsAsked(t)).toStrictEqual([['any target']]);
    expect(t.sc.find('Test Relic').zone).toBe('graveyard');
    expect(t.life(1)).toBe(38);
  });
});
