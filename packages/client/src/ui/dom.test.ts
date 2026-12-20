// setChildren must not take a node that is staying out of the page: in a browser that drops a click
// that has started on it.
import { describe, expect, it } from 'vitest';
import { asElement, FakeElement } from '../testing/fakeDom.js';
import { isAssignable, setChildren } from './dom.js';

function row(...names: string[]) {
  const parent = new FakeElement('div');
  const nodes = new Map(names.map((n) => [n, new FakeElement(n)]));
  const set = (...wanted: string[]): void => {
    for (const name of wanted) if (!nodes.has(name)) nodes.set(name, new FakeElement(name));
    setChildren(asElement(parent), wanted.map((n) => nodes.get(n) as unknown as Node));
  };
  set(...names);
  const shown = (): string[] => parent.childNodes.map((n) => (n as FakeElement).tagName);
  const removals = (name: string): number => nodes.get(name)!.removals;
  return { set, shown, removals };
}

describe('setChildren', () => {
  it('adds, at either end or between, without disturbing what stays', () => {
    const r = row('b', 'd');
    r.set('a', 'b', 'c', 'd', 'e');
    expect(r.shown()).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect([r.removals('b'), r.removals('d')]).toEqual([0, 0]);
  });

  it('removes only what is no longer wanted', () => {
    const r = row('a', 'b', 'c');
    r.set('b', 'c');
    r.set('b');
    expect(r.shown()).toEqual(['b']);
    expect([r.removals('a'), r.removals('b'), r.removals('c')]).toEqual([1, 0, 1]);
  });

  it('puts nodes in the order asked for', () => {
    const r = row('a', 'b', 'c');
    r.set('c', 'a', 'b');
    expect(r.shown()).toEqual(['c', 'a', 'b']);
    expect([r.removals('a'), r.removals('b')]).toEqual([0, 0]);
  });
});

describe('isAssignable', () => {
  it('tells settable DOM properties from read-only ones such as an input list', () => {
    class Base {
      get list(): null {
        return null;
      }
      set title(_: string) {}
      get title(): string {
        return '';
      }
    }
    class Input extends Base {
      value = '';
    }
    const el = new Input();
    expect(['value', 'title', 'list', 'no-such-property'].map((p) => isAssignable(el, p))).toEqual([true, true, false, false]);
  });
});
