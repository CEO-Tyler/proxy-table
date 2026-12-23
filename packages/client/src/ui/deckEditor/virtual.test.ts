// The virtual list builds only the rows in view.
import { describe, expect, it } from 'vitest';
import { asFake } from '../../testing/fakeDom.js';
import { useFakeDom } from '../../testing/tableKit.js';
import { h } from '../dom.js';
import { VirtualList } from './virtual.js';

useFakeDom();

function make(count: number, height = 300) {
  let renders = 0;
  const list = new VirtualList({
    rowHeight: 30,
    overscan: 2,
    viewportHeight: () => height,
    renderRow: (i) => {
      renders += 1;
      return h('div.row', { dataset: { i: String(i) } }, 'row ' + i);
    },
  });
  list.setCount(count);
  const shown = (): number[] => asFake(list.element).elements().filter((el) => el.className === 'row').map((el) => Number(el.dataset.i)).sort((a, b) => a - b);
  return { list, shown, renders: () => renders };
}

describe('VirtualList', () => {
  it('builds only the rows in view of fifty thousand', () => {
    const { list, shown } = make(50000);
    expect(shown()).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(list.built).toBe(13);
    expect(asFake(list.element).elements()[0]?.style.height).toBe('1500000px');
  });

  it('places each row by its index', () => {
    const { list } = make(100);
    expect(asFake(list.rowElement(3)!).style).toMatchObject({ position: 'absolute', top: '90px', height: '30px' });
  });

  it('scrolling swaps the rows, keeping the ones still in view', () => {
    const { list, shown, renders } = make(50000);
    const before = renders();
    const kept = list.rowElement(10);
    list.element.scrollTop = 240;
    asFake(list.element).dispatch('scroll');
    expect(shown()).toEqual([6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
    expect(list.rowElement(10)).toBe(kept);
    expect(renders() - before).toBe(8);
    list.element.scrollTop = 900000;
    asFake(list.element).dispatch('scroll');
    expect(shown()[0]).toBe(29998);
    expect(list.built).toBe(15);
  });

  it('stops at the last row, and shows nothing for an empty list', () => {
    const { list, shown } = make(5);
    expect(shown()).toEqual([0, 1, 2, 3, 4]);
    list.setCount(0);
    expect(shown()).toEqual([]);
  });

  it('reveal scrolls just enough', () => {
    const { list, shown } = make(1000);
    list.reveal(5);
    expect(list.element.scrollTop).toBe(0);
    list.reveal(20);
    expect(list.element.scrollTop).toBe(330);
    expect(shown()).toContain(20);
    list.reveal(3);
    expect(list.element.scrollTop).toBe(90);
    expect(list.pageSize).toBe(10);
  });

  it('refresh rebuilds the rows in view, refreshRow one of them', () => {
    const { list, renders } = make(1000);
    const before = renders();
    const old = list.rowElement(2);
    list.refreshRow(2);
    expect(renders() - before).toBe(1);
    expect(list.rowElement(2)).not.toBe(old);
    list.refreshRow(500);
    expect(renders() - before).toBe(1);
    list.refresh();
    expect(renders() - before).toBe(14);
  });
});
