/** Image formats Cockatrice custom art comes in, in the order they are tried. */
const IMAGE_EXTENSIONS = ['jpg', 'png', 'jpeg', 'webp'] as const;

/** Characters Windows forbids in file names; a card maker and Cockatrice art use `_` for them. */
const ILLEGAL_FILE_NAME_CHARS = /[<>:"/\\|?*]/g;

/** The on-disk image name (without extension) for a card name: `Foo: Bar` becomes `Foo_ Bar`. */
export function imageFileName(cardName: string): string {
  return cardName.replace(ILLEGAL_FILE_NAME_CHARS, '_');
}

/**
 * Where a custom card's art may live, relative to `pics/CUSTOM`, in try-order.
 * The flat form `<Set>/<name>.<ext>` comes first, then the nested form
 * `<Set>/<Set>/<name>.<ext>` (Aspen's art is one folder deeper). Paths use `/`.
 */
export function customImageCandidates(cardName: string, set: string): string[] {
  const file = imageFileName(cardName);
  const folder = imageFileName(set);
  const folders = [folder, `${folder}/${folder}`];
  return folders.flatMap((dir) => IMAGE_EXTENSIONS.map((ext) => `${dir}/${file}.${ext}`));
}
