// A canvas context that draws nothing and complains about numbers a real canvas would choke on.

export function fakeCanvas(): { ctx: CanvasRenderingContext2D; calls: () => number; bad: string[] } {
  const bad: string[] = [];
  let calls = 0;
  const check = (what: string, args: unknown[]): void => {
    if (args.some((a) => typeof a === 'number' && !Number.isFinite(a))) bad.push(`${what}(${args.join(',')})`);
    if (args.some((a) => typeof a === 'string' && /NaN|Infinity|undefined/.test(a))) bad.push(`${what}(${args.join(',')})`);
  };
  const gradient = { addColorStop: (at: number, color: string) => {
    check('addColorStop', [at, color]);
    if (at < 0 || at > 1) bad.push(`addColorStop(${at})`);
  } };
  const state: Record<string, unknown> = {};
  const ctx = new Proxy(state, {
    get(target, key: string) {
      if (key in target) return target[key];
      return (...args: unknown[]) => {
        calls++;
        check(key, args);
        // A real canvas throws on a negative radius.
        if (key === 'arc' && (args[2] as number) < 0) bad.push(`arc radius ${String(args[2])}`);
        if (key === 'createRadialGradient' && ((args[2] as number) < 0 || (args[5] as number) < 0)) bad.push('gradient radius');
        if (key === 'ellipse' && ((args[2] as number) < 0 || (args[3] as number) < 0)) bad.push('ellipse radius');
        if (key === 'arcTo' && (args[4] as number) < 0) bad.push('arcTo radius');
        if (key.startsWith('create')) return gradient;
        if (key === 'measureText') return { width: 0 };
        return undefined;
      };
    },
    set(target, key: string, value) {
      check(`set ${key}`, [value]);
      target[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, calls: () => calls, bad };
}
